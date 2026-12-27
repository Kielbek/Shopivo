import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Customer, CustomerImportResult, CustomerInput, DailySales, ReportSummary, TopProduct, Order, OrderAddress, OrderBilling, OrderPaymentMethod, OrderPaymentStatus, OrderRow, OrderStats, OrderStatus,
  Page, ShippingMethod, ShippingType, StorePaymentSettings,
} from '@shopivo/shared-models';
import { Observable } from 'rxjs';
import { RecentFigures } from './recent-figures';

export interface OrderCustomerInput {
  email: string; phone: string | null; firstName: string; lastName: string; shippingAddress: OrderAddress | null;
  billing: OrderBilling | null; shippingMethodId: string | null; paymentMethod: OrderPaymentMethod; customerNote: string | null;
  termsAccepted: boolean; marketingConsent: boolean;
}

export interface OrderRefund { id: string; amountMinor: number; currency: string; status: 'PENDING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED'; error: string | null; createdAt: string; }
/** Refunds through the payment operator: whether possible (and why not), how much was paid and already refunded. */
export interface OrderRefunds {
  refundable: boolean; providerName: string | null; unavailableReason: string | null; paidMinor: number; refundedMinor: number; pendingMinor: number;
  currency: string | null; refunds: OrderRefund[];
}

export interface FreeShippingRule { fromMinor: number | null; methodIds: string[]; }

export interface ShippingInput {
  name: string; description: string | null; type: ShippingType; priceMinor: number; freeFromMinor: number | null; active: boolean;
  position: number | null; version: number; carrier: string | null;
  /** Where it delivers; null keeps what is saved (Poland for a new method). */
  countries?: string[] | null;
}
/** A country a method can deliver to (Poland and the other EU countries), named in Polish. */
export interface ShippingCountry { code: string; name: string; }

/** What can be changed in a placed order now (with the reason when not), and the payment difference of a paid order. */
export interface OrderEditState {
  itemsEditable: boolean; itemsReason: string | null; addressEditable: boolean; addressReason: string | null;
  paidMinor: number | null; balanceMinor: number | null;
}
/** A line of the edited order: itemId for a line already in it, variantId for an added product. */
export interface OrderEditLine { itemId?: string | null; variantId?: string | null; quantity: number; }
export interface OrderEditPreviewLine {
  itemId: string | null; variantId: string | null; name: string; variantTitle: string | null; sku: string | null; quantity: number;
  previousQuantity: number; unitPriceMinor: number; lineTotalMinor: number; discountMinor: number; problem: string | null;
}
/** balanceMinor: > 0 the customer pays more, < 0 the store returns, null when the order is not paid. */
export interface OrderEditPreview {
  lines: OrderEditPreviewLine[]; subtotalMinor: number; discountMinor: number; feesMinor: number; totalMinor: number; taxMinor: number;
  previousTotalMinor: number; balanceMinor: number | null; changed: boolean; valid: boolean;
}

/** Orders, customers, shipping and payment settings of one store. */
@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly http = inject(HttpClient);
  private readonly recent = inject(RecentFigures);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}`;
  }

  orders(t: string, q: { q?: string; status?: OrderStatus | null; paymentStatus?: OrderPaymentStatus | null; queue?: string; paymentMethod?: string | null; customerId?: string | null; page: number; size?: number })
    : Observable<Page<OrderRow>> {
    let params = new HttpParams().set('page', q.page).set('size', q.size ?? 25);
    if (q.q?.trim()) params = params.set('q', q.q.trim());
    if (q.status) params = params.set('status', q.status);
    if (q.queue) params = params.set('queue', q.queue);
    if (q.paymentStatus) params = params.set('paymentStatus', q.paymentStatus);
    if (q.paymentMethod) params = params.set('paymentMethod', q.paymentMethod);
    if (q.customerId) params = params.set('customerId', q.customerId);
    return this.http.get<Page<OrderRow>>(`${this.base(t)}/orders`, { params });
  }

  stats(t: string): Observable<OrderStats> {
    const url = `${this.base(t)}/orders/stats`;
    return this.recent.get(url, this.http.get<OrderStats>(url));
  }

  daily(t: string, days: number): Observable<DailySales[]> {
    return this.http.get<DailySales[]>(`${this.base(t)}/orders/daily`, { params: { days } });
  }

  /** Figures of any period (Polish calendar days "YYYY-MM-DD", both included). */
  reportSummary(t: string, from: string, to: string): Observable<ReportSummary> {
    const url = `${this.base(t)}/reports/summary`;
    return this.recent.get(`${url}?${from}&${to}`, this.http.get<ReportSummary>(url, { params: { from, to } }));
  }

  reportDaily(t: string, from: string, to: string): Observable<DailySales[]> {
    const url = `${this.base(t)}/reports/daily`;
    return this.recent.get(`${url}?${from}&${to}`, this.http.get<DailySales[]>(url, { params: { from, to } }));
  }

  reportTop(t: string, from: string, to: string, limit = 5): Observable<TopProduct[]> {
    const url = `${this.base(t)}/reports/top-products`;
    return this.recent.get(`${url}?${from}&${to}&${limit}`, this.http.get<TopProduct[]>(url, { params: { from, to, limit } }));
  }

  /** Best sellers of the last `days` days, by revenue. */
  topProducts(t: string, days: number, limit = 5): Observable<TopProduct[]> {
    return this.http.get<TopProduct[]>(`${this.base(t)}/orders/top-products`, { params: { days, limit } });
  }

  order(t: string, id: string): Observable<Order> {
    return this.http.get<Order>(`${this.base(t)}/orders/${encodeURIComponent(id)}`);
  }

  create(t: string, lines: { variantId: string; quantity: number }[], customer: OrderCustomerInput): Observable<Order> {
    return this.http.post<Order>(`${this.base(t)}/orders`, { lines, customer });
  }

  changeStatus(t: string, id: string, status: OrderStatus, version: number, extra: { trackingNumber?: string | null; reason?: string | null } = {})
    : Observable<Order> {
    return this.http.post<Order>(`${this.base(t)}/orders/${encodeURIComponent(id)}/status`, { status, version, ...extra });
  }

  markPaid(t: string, id: string, version: number): Observable<Order> {
    return this.http.post<Order>(`${this.base(t)}/orders/${encodeURIComponent(id)}/paid`, { version });
  }

  markRefunded(t: string, id: string, version: number): Observable<Order> {
    return this.http.post<Order>(`${this.base(t)}/orders/${encodeURIComponent(id)}/refunded`, { version });
  }

  refunds(t: string, id: string): Observable<OrderRefunds> {
    return this.http.get<OrderRefunds>(`${this.base(t)}/orders/${encodeURIComponent(id)}/refunds`);
  }

  refreshRefund(t: string, id: string, refundId: string): Observable<OrderRefunds> {
    return this.http.post<OrderRefunds>(`${this.base(t)}/orders/${encodeURIComponent(id)}/refunds/${encodeURIComponent(refundId)}/refresh`, {});
  }

  refund(t: string, id: string, amountMinor: number): Observable<OrderRefunds> {
    return this.http.post<OrderRefunds>(`${this.base(t)}/orders/${encodeURIComponent(id)}/refunds`, { amountMinor });
  }

  editState(t: string, id: string): Observable<OrderEditState> {
    return this.http.get<OrderEditState>(`${this.base(t)}/orders/${encodeURIComponent(id)}/edit`);
  }

  previewEdit(t: string, id: string, lines: OrderEditLine[]): Observable<OrderEditPreview> {
    return this.http.post<OrderEditPreview>(`${this.base(t)}/orders/${encodeURIComponent(id)}/edit/preview`, { lines });
  }

  applyEdit(t: string, id: string, lines: OrderEditLine[], version: number, notifyCustomer: boolean): Observable<Order> {
    return this.http.post<Order>(`${this.base(t)}/orders/${encodeURIComponent(id)}/edit`, { lines, version, notifyCustomer });
  }

  changeShippingAddress(t: string, id: string, address: OrderAddress, version: number): Observable<Order> {
    return this.http.put<Order>(`${this.base(t)}/orders/${encodeURIComponent(id)}/shipping-address`, { address, version });
  }

  /** The extra payment was collected or the difference returned (outside the store). */
  settleBalance(t: string, id: string, version: number): Observable<Order> {
    return this.http.post<Order>(`${this.base(t)}/orders/${encodeURIComponent(id)}/balance/settled`, { version });
  }

  addNote(t: string, id: string, message: string): Observable<Order> {
    return this.http.post<Order>(`${this.base(t)}/orders/${encodeURIComponent(id)}/notes`, { message });
  }

  shippingMethods(t: string): Observable<ShippingMethod[]> {
    return this.http.get<ShippingMethod[]>(`${this.base(t)}/shipping-methods`);
  }

  shippingCountries(t: string): Observable<ShippingCountry[]> {
    return this.http.get<ShippingCountry[]>(`${this.base(t)}/shipping-countries`);
  }

  /** The store's free-shipping rule: one threshold (null = off) for the listed methods. */
  freeShipping(t: string): Observable<FreeShippingRule> {
    return this.http.get<FreeShippingRule>(`${this.base(t)}/shipping-methods/free-shipping`);
  }

  setFreeShipping(t: string, rule: FreeShippingRule): Observable<FreeShippingRule> {
    return this.http.put<FreeShippingRule>(`${this.base(t)}/shipping-methods/free-shipping`, rule);
  }

  createShipping(t: string, input: ShippingInput): Observable<ShippingMethod> {
    return this.http.post<ShippingMethod>(`${this.base(t)}/shipping-methods`, input);
  }

  updateShipping(t: string, id: string, input: ShippingInput): Observable<ShippingMethod> {
    return this.http.put<ShippingMethod>(`${this.base(t)}/shipping-methods/${encodeURIComponent(id)}`, input);
  }

  deleteShipping(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/shipping-methods/${encodeURIComponent(id)}`);
  }

  paymentSettings(t: string): Observable<StorePaymentSettings> {
    return this.http.get<StorePaymentSettings>(`${this.base(t)}/payment-settings`);
  }

  updatePaymentSettings(t: string, s: StorePaymentSettings): Observable<StorePaymentSettings> {
    return this.http.put<StorePaymentSettings>(`${this.base(t)}/payment-settings`, s);
  }

  customers(t: string, q: string, marketing: boolean, sort: string, page: number, tag?: string | null): Observable<Page<Customer>> {
    let params = new HttpParams().set('page', page).set('size', 25).set('sort', sort);
    if (q.trim()) params = params.set('q', q.trim());
    if (marketing) params = params.set('marketing', true);
    if (tag) params = params.set('tag', tag);
    return this.http.get<Page<Customer>>(`${this.base(t)}/customers`, { params });
  }

  customer(t: string, id: string): Observable<Customer> {
    return this.http.get<Customer>(`${this.base(t)}/customers/${encodeURIComponent(id)}`);
  }

  updateCustomerNote(t: string, id: string, note: string, version: number): Observable<Customer> {
    return this.http.patch<Customer>(`${this.base(t)}/customers/${encodeURIComponent(id)}/note`, { note, version });
  }

  createCustomer(t: string, input: CustomerInput): Observable<Customer> {
    return this.http.post<Customer>(`${this.base(t)}/customers`, input);
  }

  updateCustomer(t: string, id: string, customer: CustomerInput, version: number): Observable<Customer> {
    return this.http.put<Customer>(`${this.base(t)}/customers/${encodeURIComponent(id)}`, { customer, version });
  }

  customerTags(t: string): Observable<string[]> {
    return this.http.get<string[]>(`${this.base(t)}/customers/tags`);
  }

  tagCustomers(t: string, ids: string[], tag: string): Observable<{ changed: number }> {
    return this.http.post<{ changed: number }>(`${this.base(t)}/customers/tags`, { ids, tag });
  }

  /** All customers, or only `ids`. */
  /** GDPR: everything the store holds about this customer, as a JSON file. Audited. */
  customerDataExport(t: string, id: string): Observable<Blob> {
    return this.http.get(`${this.base(t)}/customers/${id}/privacy/export`, { responseType: 'blob' });
  }

  /** GDPR erasure: removes the customer's personal data; orders (sales documents) stay. `email` confirms the customer. */
  eraseCustomerData(t: string, id: string, email: string): Observable<CustomerErasure> {
    return this.http.post<CustomerErasure>(`${this.base(t)}/customers/${id}/privacy/erase`, { email });
  }

  customersExport(t: string, ids: string[], all = false): Observable<Blob> {
    return this.http.post(`${this.base(t)}/customers/export.csv`, { ids, all }, { responseType: 'blob' });
  }

  importCustomers(t: string, file: File, consentConfirmed: boolean): Observable<CustomerImportResult> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<CustomerImportResult>(`${this.base(t)}/customers/import`, body, { params: new HttpParams().set('consentConfirmed', consentConfirmed) });
  }

  marketingExport(t: string): Observable<Blob> {
    return this.http.get(`${this.base(t)}/customers/marketing-export.csv`, { responseType: 'blob' });
  }
}

/** What a GDPR erasure removed (counts only). */
export interface CustomerErasure { accounts: number; newsletter: number; messages: number; carts: number; reviews: number; orders: number }
