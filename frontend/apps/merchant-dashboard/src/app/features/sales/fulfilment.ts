import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Order, OrderItem, ShipmentInput } from '@shopivo/shared-models';

export interface Rules {
  acceptPaid: boolean;
  shipOnScan: boolean;
  reminderHours: number;
  staleDays: number;
  vipMinor: number;
  version: number;
}
export interface Plan {
  lines: {
    id: string;
    ean: string | null;
    grams: number | null;
    length: number | null;
    width: number | null;
    height: number | null;
    digital: boolean;
    delivery?: string | null;
  }[];
  packedAt: string | null;
  parcels: number;
  tag: string | null;
  reminder: string | null;
  delayed: boolean;
}

@Injectable({ providedIn: 'root' })
export class FulfilmentApi {
  private readonly http = inject(HttpClient);
  private base(t: string) {
    return '/api/v1/tenants/' + encodeURIComponent(t);
  }
  plan(t: string, id: string) {
    return this.http.get<Plan>(this.base(t) + '/orders/' + encodeURIComponent(id) + '/packing');
  }
  pack(t: string, o: Order, counts: Record<string, number>, parcels: number) {
    return this.http.post<Plan>(this.base(t) + '/orders/' + encodeURIComponent(o.id) + '/packing', {
      counts,
      parcels,
      version: o.version,
    });
  }
  tag(t: string, id: string, tag: string) {
    return this.http.put<Plan>(this.base(t) + '/orders/' + encodeURIComponent(id) + '/tag', { tag });
  }
  retry(t: string, id: string) {
    return this.http.post<void>(this.base(t) + '/orders/' + encodeURIComponent(id) + '/retry-files', {});
  }
  rules(t: string) {
    return this.http.get<Rules>(this.base(t) + '/order-rules');
  }
  save(t: string, rules: Rules) {
    return this.http.put<Rules>(this.base(t) + '/order-rules', rules);
  }
  labels(t: string, ids: string[]) {
    return this.http.post(this.base(t) + '/shipments/labels', ids, { responseType: 'blob' });
  }
}

export function physical(o: Order, p: Plan) {
  return o.items.filter((item) => !p.lines.find((l) => l.id === item.id)?.digital);
}

// Conservative single stack, longest sides aligned. Never guess missing dimensions or a split parcel's contents.
export function suggest(o: Order, p: Plan): ShipmentInput | null {
  const items = physical(o, p);
  if (!items.length || p.parcels !== 1) return null;
  let lengthMm = 0,
    widthMm = 0,
    heightMm = 0,
    weightGrams = 0;
  for (const item of items) {
    const v = p.lines.find((l) => l.id === item.id);
    if (!v?.length || !v.width || !v.height || !v.grams) return null;
    const [l, w, h] = [v.length, v.width, v.height].sort((a, b) => b - a);
    lengthMm = Math.max(lengthMm, l);
    widthMm = Math.max(widthMm, w);
    heightMm += h * item.quantity;
    weightGrams += v.grams * item.quantity;
  }
  const [l, w, h] = [lengthMm, widthMm, heightMm].map((d) => Math.ceil((d + 20) / 10) * 10).sort((a, b) => b - a);
  weightGrams += 150;
  const sendingMethod = 'PARCEL_LOCKER';
  if (o.pickupPoint) {
    if (l > 640 || w > 380 || h > 410 || weightGrams > 25000) return null;
    return {
      template: h <= 80 ? 'small' : h <= 190 ? 'medium' : 'large',
      weightGrams: null,
      lengthMm: null,
      widthMm: null,
      heightMm: null,
      sendingMethod,
    };
  }
  if (l > 3000 || weightGrams > 30000) return null;
  return { template: null, lengthMm: l, widthMm: w, heightMm: h, weightGrams, sendingMethod };
}

export function scanned(items: OrderItem[], p: Plan, code: string) {
  const match = items.filter((i) => i.sku === code || p.lines.find((l) => l.id === i.id)?.ean === code);
  return match.length === 1 ? match[0] : null;
}
