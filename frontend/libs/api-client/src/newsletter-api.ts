import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { NewsletterStatus, NewsletterSubscriber, Page } from '@shopivo/shared-models';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class NewsletterApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/newsletter`;
  }

  list(t: string, status: NewsletterStatus | null, q: string, page: number): Observable<Page<NewsletterSubscriber>> {
    let params = new HttpParams().set('page', page).set('size', 25);
    if (status) params = params.set('status', status);
    if (q.trim()) params = params.set('q', q.trim());
    return this.http.get<Page<NewsletterSubscriber>>(this.base(t), { params });
  }

  summary(t: string): Observable<{ counts: Partial<Record<NewsletterStatus, number>> }> {
    return this.http.get<{ counts: Partial<Record<NewsletterStatus, number>> }>(`${this.base(t)}/summary`);
  }

  exportCsv(t: string): Observable<Blob> {
    return this.http.get(`${this.base(t)}/export.csv`, { responseType: 'blob' });
  }

  delete(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }
}

export type CampaignStatus = 'DRAFT' | 'SENDING' | 'SENT' | 'CANCELED';

export interface Campaign {
  id: string;
  subject: string;
  preheader: string | null;
  heading: string | null;
  body: string;
  buttonLabel: string | null;
  buttonUrl: string | null;
  status: CampaignStatus;
  recipientsCount: number;
  sentCount: number;
  failedCount: number;
  createdAt: string;
  updatedAt: string;
  sendingAt: string | null;
  sentAt: string | null;
  version: number;
}

export interface CampaignInput {
  subject: string;
  preheader: string | null;
  heading: string | null;
  body: string;
  buttonLabel: string | null;
  buttonUrl: string | null;
  version: number;
}

export interface CartRecoverySettings {
  enabled: boolean;
  delayHours: number;
  sent30d: number;
  recovered30d: number;
}

/** E-mail campaigns to confirmed newsletter subscribers and abandoned cart reminders. */
@Injectable({ providedIn: 'root' })
export class CampaignsApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/newsletter/campaigns`;
  }

  list(t: string): Observable<{ audience: number; campaigns: Campaign[] }> {
    return this.http.get<{ audience: number; campaigns: Campaign[] }>(this.base(t));
  }

  get(t: string, id: string): Observable<Campaign> {
    return this.http.get<Campaign>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }

  create(t: string, input: CampaignInput): Observable<Campaign> {
    return this.http.post<Campaign>(this.base(t), input);
  }

  update(t: string, id: string, input: CampaignInput): Observable<Campaign> {
    return this.http.put<Campaign>(`${this.base(t)}/${encodeURIComponent(id)}`, input);
  }

  delete(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }

  sendTest(t: string, id: string): Observable<{ sentTo: string }> {
    return this.http.post<{ sentTo: string }>(`${this.base(t)}/${encodeURIComponent(id)}/test`, {});
  }

  send(t: string, id: string, version: number): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.base(t)}/${encodeURIComponent(id)}/send`, { version });
  }

  cancel(t: string, id: string): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.base(t)}/${encodeURIComponent(id)}/cancel`, {});
  }

  cartRecovery(t: string): Observable<CartRecoverySettings> {
    return this.http.get<CartRecoverySettings>(`/api/v1/tenants/${encodeURIComponent(t)}/marketing/cart-recovery`);
  }

  saveCartRecovery(t: string, enabled: boolean, delayHours: number): Observable<CartRecoverySettings> {
    return this.http.put<CartRecoverySettings>(`/api/v1/tenants/${encodeURIComponent(t)}/marketing/cart-recovery`, { enabled, delayHours });
  }
}
