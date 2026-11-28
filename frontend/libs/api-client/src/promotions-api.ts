import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type PromotionType = 'PERCENT' | 'AMOUNT';
export type PromotionScope = 'ALL' | 'PRODUCTS' | 'CATEGORIES';
export type PromotionStatus = 'SCHEDULED' | 'ACTIVE' | 'ENDED';

export interface PromotionRef { id: string; name: string; }

/** A timed promotion; the discounted prices are applied by the server from startsAt to endsAt. */
export interface Promotion {
  id: string; name: string; type: PromotionType;
  /** Whole percent, or an amount in minor units. */
  value: number;
  scope: PromotionScope; products: PromotionRef[]; categories: PromotionRef[];
  startsAt: string; endsAt: string; status: PromotionStatus;
  /** Active products covered now. */
  productCount: number;
  /** Scheduled, or ended over 30 days ago (kept until then for the Omnibus price). */
  deletable: boolean;
  version: number;
}

/** startsAt/endsAt: Polish local time "YYYY-MM-DDTHH:mm"; an empty start means "now". */
export interface PromotionInput {
  name: string; type: PromotionType; value: number; scope: PromotionScope; productIds: string[]; categoryIds: string[];
  startsAt: string | null; endsAt: string; version?: number;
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
