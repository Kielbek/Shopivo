import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type DiscountKind = 'PRODUCTS' | 'ORDER' | 'BUY_X_GET_Y' | 'FREE_SHIPPING';
export type DiscountValueType = 'PERCENT' | 'AMOUNT';
export type DiscountScope = 'ALL' | 'PRODUCTS' | 'CATEGORIES';
export type DiscountCodeStatus = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'USED_UP' | 'DISABLED';

/** A discount code customers type at checkout; the server computes the discount. */
export interface DiscountCode {
  id: string; code: string; kind: DiscountKind; valueType: DiscountValueType | null;
  /** Whole percent, or minor units (0 for free delivery). */
  value: number;
  scope: DiscountScope; products: { id: string; name: string }[]; categories: { id: string; name: string }[];
  buyQuantity: number | null; getQuantity: number | null; excludeSale: boolean; minSubtotalMinor: number | null;
  startsAt: string | null; endsAt: string | null; usageLimit: number | null; oncePerCustomer: boolean; usedCount: number;
  active: boolean; status: DiscountCodeStatus; version: number;
}

/** startsAt/endsAt: Polish local time "YYYY-MM-DDTHH:mm" or null (no limit). */
export interface DiscountCodeInput {
  code: string; kind: DiscountKind; valueType: DiscountValueType | null; value: number; scope: DiscountScope; productIds: string[];
  categoryIds: string[]; buyQuantity: number | null; getQuantity: number | null; excludeSale: boolean; minSubtotalMinor: number | null;
  startsAt: string | null; endsAt: string | null; usageLimit: number | null; oncePerCustomer: boolean; active: boolean; version?: number;
}

@Injectable({ providedIn: 'root' })
export class DiscountCodesApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/discount-codes`;
  }

  list(t: string): Observable<DiscountCode[]> {
    return this.http.get<DiscountCode[]>(this.base(t));
  }

  get(t: string, id: string): Observable<DiscountCode> {
    return this.http.get<DiscountCode>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }

  create(t: string, input: DiscountCodeInput): Observable<DiscountCode> {
    return this.http.post<DiscountCode>(this.base(t), input);
  }

  update(t: string, id: string, input: DiscountCodeInput): Observable<DiscountCode> {
    return this.http.put<DiscountCode>(`${this.base(t)}/${encodeURIComponent(id)}`, input);
  }

  remove(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }
}
