import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Page } from '@shopivo/shared-models';
import { Observable } from 'rxjs';

/** OPEN waits for the Sklepoo team, ANSWERED waits for the store, CLOSED is done (a new message reopens it). */
export type SupportStatus = 'OPEN' | 'ANSWERED' | 'CLOSED';
export type SupportCategory = 'ACCOUNT' | 'BILLING' | 'STORE' | 'PAYMENTS' | 'SHIPPING' | 'INTEGRATIONS' | 'OTHER';

export const SUPPORT_CATEGORIES: Record<SupportCategory, string> = {
  ACCOUNT: 'Konto i logowanie',
  BILLING: 'Plan i rozliczenia',
  STORE: 'Sklep i jego wygląd',
  PAYMENTS: 'Płatności',
  SHIPPING: 'Wysyłka',
  INTEGRATIONS: 'Integracje',
  OTHER: 'Inna sprawa',
};

export interface SupportTicketSummary {
  id: string; number: number; tenantId: string; storeName: string; subject: string; category: SupportCategory; status: SupportStatus;
  authorName: string | null; createdAt: string; lastMessageAt: string; lastFromStaff: boolean;
}

export interface SupportMessage { id: string; fromStaff: boolean; authorName: string | null; body: string; createdAt: string; }

export interface SupportTicket {
  id: string; number: number; tenantId: string; storeName: string; subject: string; category: SupportCategory; status: SupportStatus;
  authorName: string | null; authorEmail: string | null; createdAt: string; lastMessageAt: string; closedAt: string | null;
  messages: SupportMessage[];
}

export interface AdminSupportList { counts: Record<SupportStatus, number>; page: Page<SupportTicketSummary>; }

/** Support tickets of a store (merchant panel, "Zgłoszenia"). */
@Injectable({ providedIn: 'root' })
export class HelpdeskApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/support-tickets`;
  }

  list(t: string, status: SupportStatus | null, page: number): Observable<Page<SupportTicketSummary>> {
    let params = new HttpParams().set('page', page).set('size', 25);
    if (status) params = params.set('status', status);
    return this.http.get<Page<SupportTicketSummary>>(this.base(t), { params });
  }

  create(t: string, body: { subject: string; category: SupportCategory; body: string }): Observable<SupportTicket> {
    return this.http.post<SupportTicket>(this.base(t), body);
  }

  get(t: string, id: string): Observable<SupportTicket> {
    return this.http.get<SupportTicket>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }

  reply(t: string, id: string, body: string): Observable<SupportTicket> {
    return this.http.post<SupportTicket>(`${this.base(t)}/${encodeURIComponent(id)}/messages`, { body });
  }

  close(t: string, id: string): Observable<SupportTicket> {
    return this.http.post<SupportTicket>(`${this.base(t)}/${encodeURIComponent(id)}/close`, {});
  }
}

/** All stores' support tickets (admin panel, "Zgłoszenia"). */
@Injectable({ providedIn: 'root' })
export class AdminHelpdeskApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/admin/support-tickets';

  list(status: SupportStatus | null, q: string, page: number): Observable<AdminSupportList> {
    let params = new HttpParams().set('page', page).set('size', 25);
    if (status) params = params.set('status', status);
    if (q.trim()) params = params.set('q', q.trim());
    return this.http.get<AdminSupportList>(this.base, { params });
  }

  /** Tickets waiting for staff (navigation badge). */
  summary(): Observable<{ open: number }> {
    return this.http.get<{ open: number }>(`${this.base}/summary`);
  }

  get(id: string): Observable<SupportTicket> {
    return this.http.get<SupportTicket>(`${this.base}/${encodeURIComponent(id)}`);
  }

  reply(id: string, body: string): Observable<SupportTicket> {
    return this.http.post<SupportTicket>(`${this.base}/${encodeURIComponent(id)}/messages`, { body });
  }

  setClosed(id: string, closed: boolean): Observable<SupportTicket> {
    return this.http.put<SupportTicket>(`${this.base}/${encodeURIComponent(id)}/closed`, { closed });
  }
}
