import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type SoldOutDisplay = 'SHOW' | 'LAST' | 'HIDE';
export type ListSort = 'NEWEST' | 'BESTSELLERS' | 'PRICE_ASC' | 'PRICE_DESC' | 'NAME';
export type PhoneField = 'REQUIRED' | 'OPTIONAL' | 'HIDDEN';
/** Customer accounts in the storefront: optional, required to order, or switched off. */
export type CustomerAccounts = 'OPTIONAL' | 'REQUIRED' | 'DISABLED';
export type SaleBadge = 'PERCENT' | 'AMOUNT' | 'TEXT' | 'OFF';
export type ReviewSort = 'NEWEST' | 'HIGHEST' | 'LOWEST';

export interface CatalogPreferences {
  soldOut: SoldOutDisplay;
  defaultSort: ListSort;
  pageSize: number;
  newBadgeDays: number;
  lowStockBadge: number;
  showStockCount: boolean;
  saleBadge: SaleBadge;
  /** Stars (average and number of reviews) on product cards. */
  cardRatings: boolean;
  /** „Zamówiono N razy w ostatnich 30 dniach” on the product page from this many orders; 0 = off. */
  soldCountMin: number;
  /** „Udostępnij” on the product page: Facebook, Pinterest, WhatsApp, X, e-mail and „Kopiuj link”. */
  shareButtons: boolean;
  /** „Często kupowane razem” on the product page (pairs from the store's own orders). */
  boughtTogether: boolean;
  /** „Powiadom mnie, gdy wróci” on sold-out products: one e-mail when the variant is back. */
  backInStock: boolean;
}

export interface CheckoutPreferences {
  minOrderMinor: number | null;
  maxQuantity: number | null;
  phoneField: PhoneField;
  companyField: boolean;
  noteField: boolean;
  orderPrefix: string;
  /** The discount code field in the cart and checkout. */
  discountField: boolean;
  /** The newsletter consent checkbox in the checkout. */
  marketingConsent: boolean;
  customerAccounts: CustomerAccounts;
  /** A break in taking orders: the storefront shows the message and the checkout is closed. */
  ordersPaused: boolean;
  pauseMessage: string | null;
  /** Orders are taken again from this day (YYYY-MM-DD, Polish date); null = until switched off. */
  ordersResumeOn: string | null;
  /** Working days until the order ships, shown on the product page (0 = same day); null = not shown. */
  dispatchDays: number | null;
  /** Orders until this hour (HH:MM, Polish time) count as placed today. */
  dispatchCutoff: string;
  /** 18+ store: visitors confirm their age before entering; the checkout asks for the customer's statement. */
  ageGate: boolean;
  /** „To prezent? Dodaj liścik” in the checkout. */
  giftNote: boolean;
  /** The note's price, gross, in minor units; 0 = free. */
  giftNoteFeeMinor: number;
  /** „Zapakuj na prezent” in the checkout. */
  giftWrap: boolean;
  /** Its price, gross, in minor units; 0 = free. */
  giftWrapFeeMinor: number;
  /** „Pasuje do Twojego koszyka”: product suggestions in the cart drawer and on the cart page. */
  cartSuggestions: boolean;
}

export interface AftersalePreferences {
  returnDays: number;
  reviewsEnabled: boolean;
  reviewsAutoMin: number;
  /** Days after completion when the review invitation is e-mailed (0 = right away). */
  reviewInviteDays: number;
  reviewsSort: ReviewSort;
  /** Days after shipping when a shipped order is completed by itself (0 = off). */
  autoCompleteDays: number;
}

export interface StorePreferences {
  catalog: CatalogPreferences;
  checkout: CheckoutPreferences;
  aftersale: AftersalePreferences;
}

export interface OrderNumbering {
  nextNumber: number;
  lowestAllowed: number;
}

/** Store-wide shopping settings: product lists, cart and checkout, returns and reviews, order numbering. */
@Injectable({ providedIn: 'root' })
export class PreferencesApi {
  private readonly http = inject(HttpClient);

  private base(tenantId: string): string {
    return `/api/v1/tenants/${encodeURIComponent(tenantId)}`;
  }

  preferences(tenantId: string): Observable<StorePreferences> {
    return this.http.get<StorePreferences>(`${this.base(tenantId)}/preferences`);
  }

  saveCatalog(tenantId: string, body: CatalogPreferences): Observable<StorePreferences> {
    return this.http.put<StorePreferences>(`${this.base(tenantId)}/preferences/catalog`, body);
  }

  saveCheckout(tenantId: string, body: CheckoutPreferences): Observable<StorePreferences> {
    return this.http.put<StorePreferences>(`${this.base(tenantId)}/preferences/checkout`, body);
  }

  saveAftersale(tenantId: string, body: AftersalePreferences): Observable<StorePreferences> {
    return this.http.put<StorePreferences>(`${this.base(tenantId)}/preferences/aftersale`, body);
  }

  orderNumbering(tenantId: string): Observable<OrderNumbering> {
    return this.http.get<OrderNumbering>(`${this.base(tenantId)}/order-numbering`);
  }

  saveOrderNumbering(tenantId: string, nextNumber: number): Observable<OrderNumbering> {
    return this.http.put<OrderNumbering>(`${this.base(tenantId)}/order-numbering`, { nextNumber });
  }
}
