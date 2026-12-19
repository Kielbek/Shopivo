import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Visitors of the store (one per person and day, counted without cookies) and how far they got. */
export interface TrafficTotals {
  visitors: number; pageViews: number; productViewers: number; cartAdders: number; checkouts: number; buyers: number;
  /** Orders placed by these visitors (without canceled ones) and their value. */
  orders: number; revenueMinor: number;
}
export interface TrafficDay { day: string; visitors: number; pageViews: number; orders: number; }
/** A breakdown row: `key` is the group (e.g. SOCIAL), `name` an optional detail (e.g. Instagram). */
export interface TrafficRow { key: string; name: string | null; visitors: number; buyers: number; orders: number; revenueMinor: number; }
export interface TrafficProduct { productId: string; name: string; thumbnailUrl: string | null; views: number; adds: number; unitsSold: number; }
export interface TrafficSearch { term: string; searches: number; zeroResults: number; }
export interface TrafficReport {
  totals: TrafficTotals; daily: TrafficDay[]; sources: TrafficRow[]; sourceNames: TrafficRow[]; campaigns: TrafficRow[]; devices: TrafficRow[];
  landings: TrafficRow[]; products: TrafficProduct[]; searches: TrafficSearch[]; missing: TrafficSearch[];
  /** The first day with any counted visit (null: nothing counted yet). */
  firstDay: string | null;
}

/** Statistics of one store (periods are the store's calendar days "YYYY-MM-DD", both included). */
@Injectable({ providedIn: 'root' })
export class AnalyticsApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/analytics`;
  }

  traffic(t: string, from: string, to: string): Observable<TrafficReport> {
    return this.http.get<TrafficReport>(`${this.base(t)}/traffic`, { params: { from, to } });
  }

  trafficTotals(t: string, from: string, to: string): Observable<TrafficTotals> {
    return this.http.get<TrafficTotals>(`${this.base(t)}/traffic/totals`, { params: { from, to } });
  }
}
