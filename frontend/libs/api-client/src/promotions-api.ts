import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type PromotionType = 'PERCENT' | 'AMOUNT';
export type PromotionScope = 'ALL' | 'PRODUCTS' | 'CATEGORIES';
export type PromotionStatus = 'SCHEDULED' | 'ACTIVE' | 'ENDED';

export interface PromotionRef { id: string; name: string; }

/** A chosen product: its own discount (null: the promotion's), lowest base price and photo. */
export interface PromotionProduct extends PromotionRef { value: number | null; priceMinor: number | null; thumbnailUrl: string | null; }

/** A timed promotion; the discounted prices are applied by the server from startsAt to endsAt. */
export interface Promotion {
  id: string; name: string; type: PromotionType;
  /** Whole percent, or an amount in minor units. */
  value: number;
  scope: PromotionScope; products: PromotionProduct[]; categories: PromotionRef[];
  startsAt: string; endsAt: string; status: PromotionStatus;
  /** Active products covered now. */
  productCount: number;
  /** Scheduled, or ended over 30 days ago (kept until then for the Omnibus price). */
  deletable: boolean;
  version: number;
  /** Smallest and largest discount given (they differ when chosen products have their own). */
  valueMin: number; valueMax: number;
  /** Calendar occasion (black_week, valentines…), or null. */
  occasion: string | null;
}

/** startsAt/endsAt: Polish local time "YYYY-MM-DDTHH:mm"; an empty start means "now". */
export interface PromotionInput {
  name: string; type: PromotionType; value: number; scope: PromotionScope; productIds: string[]; categoryIds: string[];
  startsAt: string | null; endsAt: string; version?: number;
  /** Chosen products with a discount of their own (same unit as value). */
  productValues?: Record<string, number>;
  occasion?: string | null;
}

@Injectable({ providedIn: 'root' })
export class PromotionsApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/promotions`;
  }

  list(t: string): Observable<Promotion[]> {
    return this.http.get<Promotion[]>(this.base(t));
  }

  get(t: string, id: string): Observable<Promotion> {
    return this.http.get<Promotion>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }

  create(t: string, input: PromotionInput): Observable<Promotion> {
    return this.http.post<Promotion>(this.base(t), input);
  }

  update(t: string, id: string, input: PromotionInput): Observable<Promotion> {
    return this.http.put<Promotion>(`${this.base(t)}/${encodeURIComponent(id)}`, input);
  }

  /** Ends a running promotion now. */
  end(t: string, id: string): Observable<Promotion> {
    return this.http.post<Promotion>(`${this.base(t)}/${encodeURIComponent(id)}/end`, {});
  }

  remove(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }
}
