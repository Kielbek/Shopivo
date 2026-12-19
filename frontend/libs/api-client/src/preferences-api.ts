import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type SoldOutDisplay = 'SHOW' | 'LAST' | 'HIDE';
export type ListSort = 'NEWEST' | 'BESTSELLERS' | 'PRICE_ASC' | 'PRICE_DESC' | 'NAME';
export type PhoneField = 'REQUIRED' | 'OPTIONAL' | 'HIDDEN';
export type SaleBadge = 'PERCENT' | 'AMOUNT' | 'TEXT' | 'OFF';

export interface CatalogPreferences {
  soldOut: SoldOutDisplay;
  defaultSort: ListSort;
  pageSize: number;
  newBadgeDays: number;
  lowStockBadge: number;
  showStockCount: boolean;
  saleBadge: SaleBadge;
}

export interface CheckoutPreferences {
  minOrderMinor: number | null;
  maxQuantity: number | null;
  phoneField: PhoneField;
  companyField: boolean;
  noteField: boolean;
  orderPrefix: string;
}

export interface AftersalePreferences {
  returnDays: number;
  reviewsEnabled: boolean;
  reviewsAutoMin: number;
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
