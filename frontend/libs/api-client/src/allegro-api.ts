import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Allegro on the merchant's own account (signed in through Shopivo's Allegro application). Tokens never leave the server. */
export interface AllegroSettings {
  available: boolean; connected: boolean; sandbox: boolean; login: string | null; enabled: boolean; offers: number; sales: number;
  lastSyncAt: string | null; lastSyncStatus: 'OK' | 'WARNING' | 'ERROR' | null; lastSyncMessage: string | null; version: number;
}
export interface AllegroOffer { variantId: string; variantTitle: string; ean: string | null; status: 'LISTED' | 'FAILED' | null; offerId: string | null; url: string | null; error: string | null; }
export interface AllegroSyncResult { status: 'OK' | 'WARNING' | 'ERROR'; message: string; offersUpdated: number; salesApplied: number; }

@Injectable({ providedIn: 'root' })
export class AllegroApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}`;
  }

  get(t: string): Observable<AllegroSettings> {
    return this.http.get<AllegroSettings>(`${this.base(t)}/integrations/allegro`);
  }

  /** The Allegro sign-in address (the browser goes there, Allegro sends it back to the panel). */
  connect(t: string): Observable<{ url: string }> {
    return this.http.post<{ url: string }>(`${this.base(t)}/integrations/allegro/connect`, null);
  }

  setEnabled(t: string, enabled: boolean, version: number): Observable<AllegroSettings> {
    return this.http.put<AllegroSettings>(`${this.base(t)}/integrations/allegro/settings`, { enabled, version });
  }

  sync(t: string): Observable<AllegroSyncResult> {
    return this.http.post<AllegroSyncResult>(`${this.base(t)}/integrations/allegro/sync`, null);
  }

  disconnect(t: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/integrations/allegro`);
  }

  offers(t: string, productId: string): Observable<AllegroOffer[]> {
    return this.http.get<AllegroOffer[]>(`${this.base(t)}/products/${encodeURIComponent(productId)}/allegro`);
  }

  list(t: string, productId: string): Observable<AllegroOffer[]> {
    return this.http.post<AllegroOffer[]>(`${this.base(t)}/products/${encodeURIComponent(productId)}/allegro`, null);
  }
}
