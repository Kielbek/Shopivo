import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { RecentFigures } from './recent-figures';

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

/** Money of a period's orders (canceled ones apart); see the Sales report on the server. */
export interface SalesTotals {
  orders: number; units: number; productsMinor: number; discountsMinor: number; shippingMinor: number; feesMinor: number;
  totalMinor: number; taxMinor: number; refundsMinor: number; canceled: number; canceledMinor: number; customers: number;
}
export interface SalesDay { day: string; orders: number; units: number; revenueMinor: number; }
export interface SalesRow { key: string; name: string | null; orders: number; units: number; revenueMinor: number; }
export interface SalesProduct { productId: string | null; name: string; thumbnailUrl: string | null; orders: number; units: number; revenueMinor: number; }
/** Orders placed on a weekday (1 = Monday) at an hour (store time). */
export interface SalesCell { weekday: number; hour: number; orders: number; revenueMinor: number; }
/** Orders of one calendar day and hour (store time); sent for periods of up to 31 days. */
export interface SalesDayHour { day: string; hour: number; orders: number; revenueMinor: number; }
export interface SalesReport {
  totals: SalesTotals; daily: SalesDay[]; heatmap: SalesCell[]; hourly?: SalesDayHour[]; categories: SalesRow[]; brands: SalesRow[]; payments: SalesRow[];
  shipping: SalesRow[]; sources: SalesRow[]; statuses: SalesRow[]; products: SalesProduct[];
}

/** A product of the period: sales, profit of the units with a purchase cost, returns, views and stock. */
export interface ProductStat {
  productId: string; name: string; status: string; thumbnailUrl: string | null; orders: number; units: number; revenueMinor: number;
  revenueWithCostMinor: number; costMinor: number; returnedUnits: number; views: number;
  /** Units in stock minus reservations (null: no variant tracks stock). */
  available: number | null;
  /** Days the stock lasts at the period's pace (null: no sales or untracked stock). */
  daysOfStock: number | null;
  stockCostMinor: number; stockValueMinor: number;
}
export interface ProductStatsTotals {
  units: number; revenueMinor: number; revenueWithCostMinor: number; costMinor: number; returnedUnits: number; productsSold: number;
  productsActive: number; productsNotSelling: number; stockUnits: number; stockCostMinor: number; stockValueMinor: number; unitsWithoutCost: number;
}
export interface ProductStatsReport {
  totals: ProductStatsTotals; products: ProductStat[]; runningOut: ProductStat[]; notSelling: ProductStat[]; returns: ProductStat[]; days: number;
  recommended: RecommendedSales;
}
/** „Sprzedaż z poleceń”: order lines added from SIMILAR („Podobne produkty”), TOGETHER („Często kupowane razem”), CART („Pasuje do Twojego koszyka”),
 * FOR_YOU („Dla Ciebie”), RECENT („Ostatnio oglądane”). */
export interface RecommendedSales {
  orders: number; units: number; revenueMinor: number;
  /** How many times a recommendation block was shown to a visitor and how many clicks on its products it got. */
  views: number; clicks: number;
  bySource: { source: 'SIMILAR' | 'TOGETHER' | 'CART' | 'FOR_YOU' | 'RECENT'; orders: number; units: number; revenueMinor: number; views: number; clicks: number }[];
}

/** Statistics of one store (periods are the store's calendar days "YYYY-MM-DD", both included). */
export interface CustomerStatsTotals {
  customers: number; newCustomers: number; returningCustomers: number; orders: number; ordersNew: number; ordersReturning: number;
  revenueMinor: number; revenueNewMinor: number; revenueReturningMinor: number; withAccount: number; allCustomers: number;
  repeatCustomers: number; allOrders: number; allRevenueMinor: number; medianDaysToSecond: number | null;
}
export interface CustomerStatsDay { day: string; firstOrders: number; repeatOrders: number }
export interface CustomerStatsBucket { orders: number; customers: number }
export interface CustomerCohort { month: string; size: number; active: number[]; revenueMinor: number[] }
export interface CustomerPlace { key: string; name: string; customers: number; orders: number; revenueMinor: number }
export interface TopCustomer {
  customerId: string | null; name: string; email: string; orders: number; revenueMinor: number; allOrders: number; allRevenueMinor: number;
  firstOrder: string; lastOrder: string;
}
export interface CustomerStatsReport {
  totals: CustomerStatsTotals; daily: CustomerStatsDay[]; frequency: CustomerStatsBucket[];
  /** Null when the plan has no advanced analytics. */
  cohorts: CustomerCohort[] | null; countries: CustomerPlace[]; cities: CustomerPlace[]; top: TopCustomer[];
}

export interface MarketingTotals {
  orders: number; revenueMinor: number; codeOrders: number; codeRevenueMinor: number; discountsMinor: number; subscribers: number;
  subscribed: number; unsubscribed: number; campaigns: number; emailsSent: number; clickers: number; campaignOrders: number;
  campaignRevenueMinor: number; remindersSent: number; recoveredOrders: number; recoveredRevenueMinor: number; cartRecoveryOn: boolean;
}
export interface MarketingCode {
  id: string | null; code: string; kind: string | null; active: boolean; orders: number; revenueMinor: number; discountMinor: number; newCustomers: number;
}
export interface MarketingPromotion {
  id: string; name: string; discountType: 'PERCENT' | 'AMOUNT'; discountValue: number; startsAt: string; endsAt: string; orders: number; units: number; revenueMinor: number;
}
export interface MarketingCampaign { id: string; subject: string; sentAt: string; sent: number; clickers: number; orders: number; revenueMinor: number }
export interface MarketingDay { day: string; subscribed: number; unsubscribed: number }
export interface MarketingReport {
  totals: MarketingTotals; codes: MarketingCode[]; promotions: MarketingPromotion[]; campaigns: MarketingCampaign[]; newsletter: MarketingDay[];
}

export interface FulfillmentTotals {
  orders: number; shipped: number; medianHours: number | null; avgHours: number | null; dispatchDays: number | null; dispatchCutoff: string;
  judged: number; onTime: number; canceled: number; canceledMinor: number; ordersAll: number; withdrawals: number; complaints: number;
  resolveDays: number | null; reviews: number; avgRating: number | null; pendingReviews: number; waiting: number; waitingLate: number; awaitingPayment: number;
}
export interface FulfillmentBucket { key: string; orders: number }
export interface FulfillmentDay { day: string; placed: number; shipped: number }
export interface FulfillmentMethod { name: string; shipped: number; medianHours: number | null; judged: number; onTime: number }
export interface FulfillmentLate { orderId: string; number: string; placedAt: string; promised: string; workingDaysLate: number; totalMinor: number; status: string }
export interface FulfillmentReport {
  totals: FulfillmentTotals; times: FulfillmentBucket[]; daily: FulfillmentDay[]; methods: FulfillmentMethod[];
  cancelReasons: { reason: string; orders: number }[]; returnStatuses: FulfillmentBucket[]; ratings: number[]; late: FulfillmentLate[];
}

@Injectable({ providedIn: 'root' })
export class AnalyticsApi {
  private readonly http = inject(HttpClient);
  private readonly recent = inject(RecentFigures);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/analytics`;
  }

  traffic(t: string, from: string, to: string): Observable<TrafficReport> {
    return this.recent.get(`${this.base(t)}/traffic?${from}&${to}`, this.http.get<TrafficReport>(`${this.base(t)}/traffic`, { params: { from, to } }));
  }

  trafficTotals(t: string, from: string, to: string): Observable<TrafficTotals> {
    return this.recent.get(`${this.base(t)}/traffic/totals?${from}&${to}`, this.http.get<TrafficTotals>(`${this.base(t)}/traffic/totals`, { params: { from, to } }));
  }

  sales(t: string, from: string, to: string): Observable<SalesReport> {
    return this.recent.get(`${this.base(t)}/sales?${from}&${to}`, this.http.get<SalesReport>(`${this.base(t)}/sales`, { params: { from, to } }));
  }

  products(t: string, from: string, to: string): Observable<ProductStatsReport> {
    return this.recent.get(`${this.base(t)}/products?${from}&${to}`, this.http.get<ProductStatsReport>(`${this.base(t)}/products`, { params: { from, to } }));
  }

  customers(t: string, from: string, to: string): Observable<CustomerStatsReport> {
    return this.recent.get(`${this.base(t)}/customers?${from}&${to}`, this.http.get<CustomerStatsReport>(`${this.base(t)}/customers`, { params: { from, to } }));
  }

  customerTotals(t: string, from: string, to: string): Observable<CustomerStatsTotals> {
    return this.recent.get(`${this.base(t)}/customers/totals?${from}&${to}`, this.http.get<CustomerStatsTotals>(`${this.base(t)}/customers/totals`, { params: { from, to } }));
  }

  marketing(t: string, from: string, to: string): Observable<MarketingReport> {
    return this.recent.get(`${this.base(t)}/marketing?${from}&${to}`, this.http.get<MarketingReport>(`${this.base(t)}/marketing`, { params: { from, to } }));
  }

  marketingTotals(t: string, from: string, to: string): Observable<MarketingTotals> {
    return this.recent.get(`${this.base(t)}/marketing/totals?${from}&${to}`, this.http.get<MarketingTotals>(`${this.base(t)}/marketing/totals`, { params: { from, to } }));
  }

  fulfillment(t: string, from: string, to: string): Observable<FulfillmentReport> {
    return this.recent.get(`${this.base(t)}/fulfillment?${from}&${to}`, this.http.get<FulfillmentReport>(`${this.base(t)}/fulfillment`, { params: { from, to } }));
  }
}
