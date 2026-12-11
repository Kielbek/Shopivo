import { Injectable, inject } from '@angular/core';
import { AllegroApi, BaseLinkerApi, GoogleSignInApi, InvoicingApi, OnlinePaymentsApi, ShippingApi, StoreTracking, TrackingApi } from '@shopivo/api-client';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import { IntegrationDef } from './integration-catalog';

/** On: working in the store. Set: connected, not switched on. Off: not connected. Unavailable: not offered on this platform. */
export type IntegrationState = 'on' | 'set' | 'off' | 'unavailable';
export interface IntegrationStatus { state: IntegrationState; label: string; }

/** Status of every integration, read from each module's own settings (a failed read shows the tile without a status). */
@Injectable({ providedIn: 'root' })
export class IntegrationStatuses {
  private readonly payments = inject(OnlinePaymentsApi);
  private readonly shipping = inject(ShippingApi);
  private readonly allegro = inject(AllegroApi);
  private readonly baselinker = inject(BaseLinkerApi);
  private readonly invoicing = inject(InvoicingApi);
  private readonly google = inject(GoogleSignInApi);
  private readonly tracking = inject(TrackingApi);

  load(tenant: string, published: boolean, list: IntegrationDef[]): Observable<Record<string, IntegrationStatus | null>> {
    const safe = <T>(o: Observable<T>) => o.pipe(catchError(() => of(null)));
    return forkJoin({
      payments: safe(this.payments.overview(tenant)),
      carriers: safe(this.shipping.carriers(tenant)),
      allegro: safe(this.allegro.get(tenant)),
      baselinker: safe(this.baselinker.get(tenant)),
      invoicing: safe(this.invoicing.get(tenant)),
      google: safe(this.google.get(tenant)),
      tracking: safe(this.tracking.get(tenant)),
    }).pipe(map((d) => {
      const out: Record<string, IntegrationStatus | null> = {};
      for (const i of list) {
        let s: IntegrationStatus | null = null;
        switch (i.category) {
          case 'payments': {
            if (!d.payments) break;
            const op = d.payments.operators.find((o) => o.id === i.slug);
            const cur = d.payments.current?.providerId === i.slug ? d.payments.current : null;
            s = cur?.enabled ? { state: 'on', label: 'Włączone' }
              : !op || (op.connect && op.available === false && !cur) ? { state: 'unavailable', label: 'Niedostępne' }
              : cur ? { state: 'set', label: cur.verifiedAt ? 'Połączono — wyłączone' : 'Do dokończenia' }
              : { state: 'off', label: 'Nie połączono' };
            break;
          }
          case 'shipping': {
            if (!d.carriers) break;
            const acc = d.carriers.accounts.find((a) => a.carrierId === i.slug);
            s = !d.carriers.carriers.some((c) => c.id === i.slug) ? { state: 'unavailable', label: 'Niedostępne' }
              : acc?.enabled ? { state: 'on', label: 'Włączone' }
              : acc ? { state: 'set', label: acc.verifiedAt ? 'Połączono — wyłączone' : 'Do sprawdzenia' }
              : { state: 'off', label: 'Nie połączono' };
            break;
          }
          case 'marketing':
            if (i.slug in TRACKING_KEYS) {
              if (!d.tracking) break;
              s = d.tracking[TRACKING_KEYS[i.slug]] ? { state: 'on', label: 'Działa (po zgodzie)' } : { state: 'off', label: 'Nie połączono' };
              break;
            }
            s = published ? { state: 'on', label: 'Plik gotowy' } : { state: 'off', label: 'Po publikacji' };
            break;
          default:
            s = this.other(i.slug, d);
        }
        out[i.slug] = s;
      }
      return out;
    }));
  }

  private other(slug: string, d: {
    allegro: { available: boolean; connected: boolean; enabled: boolean } | null;
    baselinker: { connected: boolean; enabled: boolean } | null;
    invoicing: { connected: boolean } | null;
    google: { secretSet: boolean; enabled: boolean } | null;
  }): IntegrationStatus | null {
    switch (slug) {
      case 'allegro':
        if (!d.allegro) return null;
        if (!d.allegro.available) return { state: 'unavailable', label: 'Wkrótce' };
        return !d.allegro.connected ? { state: 'off', label: 'Nie połączono' }
          : d.allegro.enabled ? { state: 'on', label: 'Włączone' } : { state: 'set', label: 'Połączono — wyłączone' };
      case 'baselinker':
        if (!d.baselinker) return null;
        return !d.baselinker.connected ? { state: 'off', label: 'Nie połączono' }
          : d.baselinker.enabled ? { state: 'on', label: 'Włączone' } : { state: 'set', label: 'Do skonfigurowania' };
      case 'fakturownia':
        if (!d.invoicing) return null;
        return d.invoicing.connected ? { state: 'on', label: 'Połączono' } : { state: 'off', label: 'Nie połączono' };
      case 'logowanie-google':
        if (!d.google) return null;
        return d.google.enabled ? { state: 'on', label: 'Włączone' }
          : d.google.secretSet ? { state: 'set', label: 'Wyłączone' } : { state: 'off', label: 'Nie skonfigurowano' };
      default:
        return null;
    }
  }
}

export const STATE_PILL: Record<IntegrationState, string> = {
  on: '!bg-success-soft !text-success-ink',
  set: '!bg-warning-soft !text-warning-ink',
  off: '',
  unavailable: '!bg-canvas !text-ink-muted',
};

/** Tag integrations and their field in the store's tracking settings. */
export const TRACKING_KEYS: Record<string, keyof StoreTracking> = { 'google-analytics': 'ga4Id', 'google-tag-manager': 'gtmId', 'meta-pixel': 'metaPixelId' };
