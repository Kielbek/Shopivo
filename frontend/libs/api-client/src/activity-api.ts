import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type StoreActivityKind = 'ORDER' | 'MESSAGE' | 'RETURN' | 'PAYMENT_FAILED' | 'LOW_STOCK';

/** One entry of the bell's feed. `ref`: the order / message / return / product it opens. */
export interface StoreActivityItem {
  id: string; kind: StoreActivityKind; at: string; ref: string; number: number | null; title: string; detail: string;
  amountMinor: number | null; currency: string | null;
}

@Injectable({ providedIn: 'root' })
export class ActivityApi {
  private readonly http = inject(HttpClient);

  recent(t: string): Observable<StoreActivityItem[]> {
    return this.http.get<StoreActivityItem[]>(`/api/v1/tenants/${encodeURIComponent(t)}/activity`);
  }
}
