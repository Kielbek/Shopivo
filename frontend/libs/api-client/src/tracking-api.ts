import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Public ids of the store's analytics and advertising tags (loaded in the store only after the visitor's consent). */
export interface StoreTracking {
  ga4Id: string | null;
  gtmId: string | null;
  metaPixelId: string | null;
}

@Injectable({ providedIn: 'root' })
export class TrackingApi {
  private readonly http = inject(HttpClient);

  get(t: string): Observable<StoreTracking> {
    return this.http.get<StoreTracking>(`/api/v1/tenants/${encodeURIComponent(t)}/tracking`);
  }

  save(t: string, tracking: StoreTracking): Observable<StoreTracking> {
    return this.http.put<StoreTracking>(`/api/v1/tenants/${encodeURIComponent(t)}/tracking`, tracking);
  }
}
