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

export type CampaignStatus = 'DRAFT' | 'SCHEDULED' | 'SENDING' | 'SENT' | 'CANCELED';

/** Who gets the campaign: every confirmed subscriber, or those who have (not) ordered, or bought from one category. */
export type CampaignAudience = 'ALL' | 'CUSTOMERS' | 'NON_CUSTOMERS' | 'CATEGORY_BUYERS';

export interface CampaignLinkStat {
  /** Address without the newsletter UTM tags. */
  url: string;
  clickers: number;
  clicks: number;
}

/**
 * What a sent campaign brought: people who clicked a link, all clicks, and orders placed with a clicking address within
 * seven days of their first click. {@code links} is only filled for a single campaign.
 */
export interface CampaignStats {
  clickers: number;
  clicks: number;
  orders: number;
  revenueMinor: number;
  links: CampaignLinkStat[];
}

export interface CampaignImage {
  id: string;
  alt: string | null;
  urls: Record<string, string>;
}

export interface Campaign {
  id: string;
  subject: string;
  preheader: string | null;
  heading: string | null;
  body: string;
  buttonLabel: string | null;
  buttonUrl: string | null;
  image: CampaignImage | null;
  productIds: string[];
  scheduledAt: string | null;
  audience: CampaignAudience;
  audienceCategoryId: string | null;
  status: CampaignStatus;
  recipientsCount: number;
  sentCount: number;
  failedCount: number;
  createdAt: string;
  updatedAt: string;
  sendingAt: string | null;
  sentAt: string | null;
  stats: CampaignStats | null;
  version: number;
}

export interface CampaignInput {
  subject: string;
  preheader: string | null;
  heading: string | null;
  body: string;
  buttonLabel: string | null;
  buttonUrl: string | null;
  productIds: string[];
  audience: CampaignAudience;
  audienceCategoryId: string | null;
  version: number;
}

/** Last 30 days of one automatic e-mail: e-mails sent, orders placed with its personal codes and their value. */
export interface RetentionStats {
  sent: number;
  orders: number;
  revenueMinor: number;
}

/** Welcome code in the newsletter welcome (with a reminder before it expires) and "we miss you" to lapsed customers. */
export interface RetentionInput {
  welcomeEnabled: boolean;
  welcomePercent: number;
  welcomeValidDays: number;
  welcomeReminder: boolean;
  winbackEnabled: boolean;
  winbackDays: number;
  /** 0 = the e-mail goes without a code */
  winbackPercent: number;
  winbackValidDays: number;
}

export interface RetentionSettings extends RetentionInput {
  welcome: RetentionStats;
  winback: RetentionStats;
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

  list(t: string, tab = 'all', page = 0) {
    return this.http.get<{ audience: number; campaigns: Campaign[]; counts: Record<string, number> }>(this.base(t), { params: { tab, page } });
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

  /** Confirmed subscribers in the group right now. */
  audienceCount(t: string, type: CampaignAudience, categoryId: string | null): Observable<{ count: number }> {
    let params = new HttpParams().set('type', type);
    if (categoryId) params = params.set('categoryId', categoryId);
    return this.http.get<{ count: number }>(`${this.base(t)}/audience`, { params });
  }

  /** A new draft with the same content, recipients, products and photo. */
  duplicate(t: string, id: string): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.base(t)}/${encodeURIComponent(id)}/duplicate`, {});
  }

  /** A test to up to three addresses; without any, to the signed-in user. */
  sendTest(t: string, id: string, to: string[] = []): Observable<{ sentTo: string }> {
    return this.http.post<{ sentTo: string }>(`${this.base(t)}/${encodeURIComponent(id)}/test`, to.length ? { to } : {});
  }

  send(t: string, id: string, version: number): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.base(t)}/${encodeURIComponent(id)}/send`, { version });
  }

  schedule(t: string, id: string, at: string, version: number): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.base(t)}/${encodeURIComponent(id)}/schedule`, { at, version });
  }

  unschedule(t: string, id: string): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.base(t)}/${encodeURIComponent(id)}/unschedule`, {});
  }

  uploadImage(t: string, id: string, file: File, alt: string | null): Observable<Campaign> {
    const form = new FormData();
    form.append('file', file);
    if (alt) form.append('alt', alt);
    return this.http.post<Campaign>(`${this.base(t)}/${encodeURIComponent(id)}/image`, form);
  }

  describeImage(t: string, id: string, alt: string): Observable<Campaign> {
    return this.http.put<Campaign>(`${this.base(t)}/${encodeURIComponent(id)}/image`, { alt });
  }

  removeImage(t: string, id: string): Observable<Campaign> {
    return this.http.delete<Campaign>(`${this.base(t)}/${encodeURIComponent(id)}/image`);
  }

  cancel(t: string, id: string): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.base(t)}/${encodeURIComponent(id)}/cancel`, {});
  }

  cartRecovery(t: string): Observable<CartRecoverySettings> {
    return this.http.get<CartRecoverySettings>(`/api/v1/tenants/${encodeURIComponent(t)}/marketing/cart-recovery`);
  }

  retention(t: string): Observable<RetentionSettings> {
    return this.http.get<RetentionSettings>(`/api/v1/tenants/${encodeURIComponent(t)}/marketing/retention`);
  }

  saveRetention(t: string, input: RetentionInput): Observable<RetentionSettings> {
    return this.http.put<RetentionSettings>(`/api/v1/tenants/${encodeURIComponent(t)}/marketing/retention`, input);
  }

  saveCartRecovery(t: string, enabled: boolean, delayHours: number): Observable<CartRecoverySettings> {
    return this.http.put<CartRecoverySettings>(`/api/v1/tenants/${encodeURIComponent(t)}/marketing/cart-recovery`, { enabled, delayHours });
  }
}
