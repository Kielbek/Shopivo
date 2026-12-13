import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Furgonetka.pl "Własne": Furgonetka pulls the store's orders to ship and sends parcel numbers back. The merchant pastes
 * {@code url} ("Adres sklepu") and {@code token} into Furgonetka.
 */
export interface FurgonetkaFeedSettings {
  enabled: boolean; url: string; token: string | null; createdAt: string | null;
  lastPullAt: string | null; lastPullCount: number | null; lastTrackingAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class FurgonetkaFeedApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/furgonetka-feed`;
  }

  get(t: string): Observable<FurgonetkaFeedSettings> {
    return this.http.get<FurgonetkaFeedSettings>(this.base(t));
  }

  /** Turns the integration on with a new token (the previous one stops working). */
  generateToken(t: string): Observable<FurgonetkaFeedSettings> {
    return this.http.post<FurgonetkaFeedSettings>(`${this.base(t)}/token`, null);
  }

  disable(t: string): Observable<void> {
    return this.http.delete<void>(this.base(t));
  }
}
