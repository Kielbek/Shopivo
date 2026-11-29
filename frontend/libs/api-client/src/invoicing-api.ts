import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** Invoicing account (Fakturownia). The token is write-only: responses never contain it. */
export interface InvoicingSettings {
  connected: boolean; provider: 'FAKTUROWNIA' | null; domain: string | null; mode: 'AUTO' | 'MANUAL'; scope: 'ALL' | 'COMPANY';
  sendEmail: boolean; issued: number; version: number;
}
export interface OrderInvoice { status: 'ISSUED' | 'FAILED'; number: string | null; viewUrl: string | null; pdfUrl: string | null; error: string | null; createdAt: string; }

@Injectable({ providedIn: 'root' })
export class InvoicingApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}`;
  }

  get(t: string): Observable<InvoicingSettings> {
    return this.http.get<InvoicingSettings>(`${this.base(t)}/integrations/invoicing`);
  }

  /** An empty token keeps the saved one. */
  save(t: string, input: { domain: string; token: string; mode: 'AUTO' | 'MANUAL'; scope: 'ALL' | 'COMPANY'; sendEmail: boolean; version: number }): Observable<InvoicingSettings> {
    return this.http.put<InvoicingSettings>(`${this.base(t)}/integrations/invoicing`, input);
  }

  disconnect(t: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/integrations/invoicing`);
  }

  /** The order's invoice, or null when there is none yet. */
  invoice(t: string, orderId: string): Observable<OrderInvoice | null> {
    return this.http.get<OrderInvoice>(`${this.base(t)}/orders/${encodeURIComponent(orderId)}/invoice`, { observe: 'response' })
      .pipe(map((r: HttpResponse<OrderInvoice>) => (r.status === 204 ? null : r.body)));
  }

  issue(t: string, orderId: string): Observable<OrderInvoice> {
    return this.http.post<OrderInvoice>(`${this.base(t)}/orders/${encodeURIComponent(orderId)}/invoice`, null);
  }
}
