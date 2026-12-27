import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface ExchangeRate { currency: string; mid: number; effectiveDate: string; tableNo: string; }

/** The store's main currency, the extra ones it sells in, the ones it may add and their newest NBP rates. */
export interface CurrencySettings { main: string; extra: string[]; supported: string[]; rates: ExchangeRate[]; }

export interface CurrencyPrice { priceMinor: number; compareAtMinor: number | null; }

export interface VariantCurrencyPrices {
  variantId: string; title: string; priceMinor: number; compareAtMinor: number | null; prices: Record<string, CurrencyPrice>;
}

export interface ProductCurrencyPrices { mainCurrency: string; currencies: string[]; variants: VariantCurrencyPrices[]; }

export interface CurrencyCoverage { currency: string; missing: number; total: number; }

export type CurrencyRounding = 'NONE' | 'WHOLE' | 'NINETY_NINE';

/** Ustawienia → Waluty, prices of products and deliveries in the extra currencies. */
@Injectable({ providedIn: 'root' })
export class CurrenciesApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}`;
  }

  settings(t: string): Observable<CurrencySettings> {
    return this.http.get<CurrencySettings>(`${this.base(t)}/currencies`);
  }

  update(t: string, currencies: string[]): Observable<CurrencySettings> {
    return this.http.put<CurrencySettings>(`${this.base(t)}/currencies`, { currencies });
  }

  coverage(t: string): Observable<CurrencyCoverage[]> {
    return this.http.get<CurrencyCoverage[]>(`${this.base(t)}/currency-prices/coverage`);
  }

  fill(t: string, currency: string, rounding: CurrencyRounding, overwrite: boolean): Observable<{ variants: number }> {
    return this.http.post<{ variants: number }>(`${this.base(t)}/currency-prices/fill`, { currency, rounding, overwrite });
  }

  productPrices(t: string, productId: string): Observable<ProductCurrencyPrices> {
    return this.http.get<ProductCurrencyPrices>(`${this.base(t)}/products/${encodeURIComponent(productId)}/currency-prices`);
  }

  saveProductPrices(t: string, productId: string, prices: Record<string, Record<string, CurrencyPrice>>): Observable<ProductCurrencyPrices> {
    return this.http.put<ProductCurrencyPrices>(`${this.base(t)}/products/${encodeURIComponent(productId)}/currency-prices`, prices);
  }

  shippingPrices(t: string, methodId: string): Observable<Record<string, number>> {
    return this.http.get<Record<string, number>>(`${this.base(t)}/shipping-methods/${encodeURIComponent(methodId)}/currency-prices`);
  }

  saveShippingPrices(t: string, methodId: string, prices: Record<string, number>): Observable<Record<string, number>> {
    return this.http.put<Record<string, number>>(`${this.base(t)}/shipping-methods/${encodeURIComponent(methodId)}/currency-prices`, prices);
  }
}
