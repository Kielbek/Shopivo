import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AdminGrowth, AdminOverview, AdminTenantDetails, AdminTenantRow, AdminUserDetails, AuditLogEntry, Page, PlatformRole, SystemStatusReport, TenantStatus, TenantView, UserView } from '@shopivo/shared-models';
import { Observable, catchError, map, of, switchMap, timer } from 'rxjs';

/** One configuration value; {@code env} names the variable that changes it. */
export interface AdminSetting {
  label: string;
  value: string | null;
  set: boolean;
  env: string | null;
  hint: string | null;
}

export interface AdminSettingsSection {
  key: string;
  title: string;
  description: string;
  settings: AdminSetting[];
}

/** An integration as platform staff see it: connected stores, switched on, needing attention. */
export interface AdminIntegration {
  key: string;
  name: string;
  category: string;
  stores: number;
  active: number;
  problems: number;
}

export interface AdminIntegrationStore {
  tenantId: string;
  storeName: string;
  active: boolean;
  status: 'OK' | 'WARNING' | 'ERROR' | null;
  lastAt: string | null;
  message: string | null;
  detail: string | null;
}

export interface AdminIntegrationDetail {
  integration: AdminIntegration;
  stores: AdminIntegrationStore[];
}

/** A store template as platform staff see it. {@code stores}: active stores using it. */
export interface AdminTemplate {
  code: string;
  name: string;
  description: string;
  colors: string[];
  version: string | null;
  sections: number;
  stores: number;
  available: boolean;
  isDefault: boolean;
}

@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/admin';

  overview(days = 30): Observable<AdminOverview> {
    return this.http.get<AdminOverview>(`${this.base}/overview`, { params: { days } });
  }

  growth(days = 30): Observable<AdminGrowth> {
    return this.http.get<AdminGrowth>(`${this.base}/stats/growth`, { params: { days } });
  }

  tenants(query: string, status: TenantStatus | null, page: number, size = 25): Observable<Page<AdminTenantRow>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (query.trim()) params = params.set('q', query.trim());
    if (status) params = params.set('status', status);
    return this.http.get<Page<AdminTenantRow>>(`${this.base}/tenants`, { params });
  }

  tenantDetails(id: string): Observable<AdminTenantDetails> {
    return this.http.get<AdminTenantDetails>(`${this.base}/tenants/${encodeURIComponent(id)}/details`);
  }

  suspendTenant(id: string, reason: string): Observable<TenantView> {
    return this.http.post<TenantView>(`${this.base}/tenants/${encodeURIComponent(id)}/suspend`, { reason });
  }

  reactivateTenant(id: string): Observable<TenantView> {
    return this.http.post<TenantView>(`${this.base}/tenants/${encodeURIComponent(id)}/reactivate`, null);
  }

  users(query: string, page: number, size = 25): Observable<Page<UserView>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (query.trim()) params = params.set('q', query.trim());
    return this.http.get<Page<UserView>>(`${this.base}/users`, { params });
  }

  userDetails(id: string): Observable<AdminUserDetails> {
    return this.http.get<AdminUserDetails>(`${this.base}/users/${encodeURIComponent(id)}`);
  }

  sendPasswordReset(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/users/${encodeURIComponent(id)}/password-reset`, null);
  }

  resetMfa(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/users/${encodeURIComponent(id)}/mfa-reset`, null);
  }

  suspendUser(id: string): Observable<UserView> {
    return this.http.post<UserView>(`${this.base}/users/${encodeURIComponent(id)}/suspend`, null);
  }

  reactivateUser(id: string): Observable<UserView> {
    return this.http.post<UserView>(`${this.base}/users/${encodeURIComponent(id)}/reactivate`, null);
  }

  staff(): Observable<UserView[]> {
    return this.http.get<UserView[]>(`${this.base}/staff`);
  }

  addStaff(email: string, role: PlatformRole): Observable<UserView> {
    return this.http.post<UserView>(`${this.base}/staff`, { email, role });
  }

  changeStaffRole(userId: string, role: PlatformRole): Observable<UserView> {
    return this.http.put<UserView>(`${this.base}/staff/${encodeURIComponent(userId)}`, { role });
  }

  removeStaff(userId: string): Observable<UserView> {
    return this.http.delete<UserView>(`${this.base}/staff/${encodeURIComponent(userId)}`);
  }

  auditLogs(page: number, tenantId?: string, size = 50): Observable<Page<AuditLogEntry>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (tenantId) params = params.set('tenantId', tenantId);
    return this.http.get<Page<AuditLogEntry>>(`${this.base}/audit-logs`, { params });
  }

  /** Platform configuration (read-only, from environment variables; secrets only as set / not set). */
  settings(): Observable<AdminSettingsSection[]> {
    return this.http.get<AdminSettingsSection[]>(`${this.base}/settings`);
  }

  /** Integrations stores connected, with counts and problems. */
  integrations(): Observable<AdminIntegration[]> {
    return this.http.get<AdminIntegration[]>(`${this.base}/integrations`);
  }

  integration(key: string): Observable<AdminIntegrationDetail> {
    return this.http.get<AdminIntegrationDetail>(`${this.base}/integrations/${encodeURIComponent(key)}`);
  }

  /** Store templates with usage and whether new stores may choose them. */
  templates(): Observable<AdminTemplate[]> {
    return this.http.get<AdminTemplate[]>(`${this.base}/templates`);
  }

  /** Hide a template from the gallery and the new-store wizard (stores using it keep it), or show it again. */
  setTemplateAvailable(code: string, available: boolean): Observable<AdminTemplate[]> {
    return this.http.put<AdminTemplate[]>(`${this.base}/templates/${encodeURIComponent(code)}/availability`, { available });
  }

  /** Database, Redis and background queues (read-only, for all platform staff). */
  systemStatus(): Observable<SystemStatusReport> {
    return this.http.get<SystemStatusReport>(`${this.base}/system-status`);
  }

  /** How long the audit log is kept; months null = without limit. */
  auditRetention(): Observable<AuditRetentionState> {
    return this.http.get<AuditRetentionState>(`${this.base}/audit-retention`);
  }

  saveAuditRetention(months: number | null): Observable<AuditRetentionState> {
    return this.http.put<AuditRetentionState>(`${this.base}/audit-retention`, { months });
  }

  contactMessages(page: number, handled: boolean | null, size = 25): Observable<Page<ContactMessage>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (handled !== null) params = params.set('handled', handled);
    return this.http.get<Page<ContactMessage>>(`${this.base}/contact-messages`, { params });
  }

  setContactMessageHandled(id: string, handled: boolean): Observable<void> {
    return this.http.put<void>(`${this.base}/contact-messages/${encodeURIComponent(id)}/handled`, { handled });
  }
  /** Contact form messages not yet handled (navigation badge). */
  contactSummary(): Observable<{ unhandled: number }> {
    return this.http.get<{ unhandled: number }>(`${this.base}/contact-messages/summary`);
  }


  articles(): Observable<PlatformArticleRow[]> {
    return this.http.get<PlatformArticleRow[]>(`${this.base}/blog`);
  }

  article(id: string): Observable<PlatformArticle> {
    return this.http.get<PlatformArticle>(`${this.base}/blog/${encodeURIComponent(id)}`);
  }

  createArticle(input: PlatformArticleInput): Observable<PlatformArticle> {
    return this.http.post<PlatformArticle>(`${this.base}/blog`, input);
  }

  updateArticle(id: string, input: PlatformArticleInput): Observable<PlatformArticle> {
    return this.http.put<PlatformArticle>(`${this.base}/blog/${encodeURIComponent(id)}`, input);
  }

  deleteArticle(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/blog/${encodeURIComponent(id)}`);
  }
}

/** An article of Sklepo's blog as the admin panel edits it. */
export interface PlatformArticleInput {
  title: string;
  slug: string | null;
  excerpt: string;
  category: 'START' | 'MARKETING' | 'MANAGEMENT' | 'INDUSTRIES';
  cover: string | null;
  body: string;
  seoTitle: string | null;
  seoDescription: string | null;
  status: 'DRAFT' | 'PUBLISHED';
  featured: boolean;
}

export interface PlatformArticle extends PlatformArticleInput {
  id: string;
  slug: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformArticleRow {
  id: string;
  slug: string;
  title: string;
  category: PlatformArticleInput['category'];
  cover: string | null;
  status: PlatformArticleInput['status'];
  featured: boolean;
  publishedAt: string | null;
  updatedAt: string;
  words: number;
}

/** A message from the contact form on Sklepo's website. */
export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  topic: 'OFFER' | 'SUPPORT' | 'MIGRATION' | 'PARTNERSHIP' | 'PRIVACY' | 'OTHER';
  message: string;
  createdAt: string;
  handledAt: string | null;
}

/** "Zaloguj się przez Google" in the merchant panel, as the platform admin sees it. The secret is never returned. */
export interface GoogleLoginSettings {
  provider: 'google';
  enabled: boolean;
  clientId: string | null;
  secretConfigured: boolean;
  /** panel = saved here; environment = GOOGLE_CLIENT_ID/SECRET on the server; none = not configured. */
  source: 'panel' | 'environment' | 'none';
  redirectUri: string;
  javascriptOrigin: string;
  updatedAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminLoginProvidersApi {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/v1/admin/login-providers/google';

  google(): Observable<GoogleLoginSettings> {
    return this.http.get<GoogleLoginSettings>(this.url);
  }

  saveGoogle(enabled: boolean, clientId: string, clientSecret: string): Observable<GoogleLoginSettings> {
    return this.http.put<GoogleLoginSettings>(this.url, { enabled, clientId, clientSecret });
  }
}

/** Stripe Connect keys of the platform (admin panel). The secret key is never returned, only a short hint. */
export interface StripePlatformSettings {
  /** panel = saved here; environment = SHOPIVO_STRIPE_* on the server; none = not configured. */
  source: 'panel' | 'environment' | 'none';
  configured: boolean;
  testMode: boolean;
  keyHint: string | null;
  accountId: string | null;
  accountName: string | null;
  /** Platform fee in basis points (100 = 1%). */
  applicationFeeBps: number;
  /** AUTO = registered by Sklepo through the Stripe API; ENVIRONMENT = secret from the server env; NONE = no webhook. */
  webhook: 'AUTO' | 'ENVIRONMENT' | 'NONE';
  webhookUrl: string | null;
  expectedWebhookUrl: string;
  /** Whether Stripe can reach the API address (https, public host). */
  apiPublic: boolean;
  connectedStores: number;
  updatedAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminStripeApi {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/v1/admin/stripe-connect';

  settings(): Observable<StripePlatformSettings> {
    return this.http.get<StripePlatformSettings>(this.url);
  }

  save(secretKey: string, applicationFeeBps: number, confirmAccountChange: boolean): Observable<StripePlatformSettings> {
    return this.http.put<StripePlatformSettings>(this.url, { secretKey, applicationFeeBps, confirmAccountChange });
  }

  registerWebhook(): Observable<StripePlatformSettings> {
    return this.http.post<StripePlatformSettings>(`${this.url}/webhook`, {});
  }

  remove(): Observable<StripePlatformSettings> {
    return this.http.delete<StripePlatformSettings>(this.url);
  }
}

export interface AuditRetentionState {
  months: number | null;
  updatedAt: string;
  oldestEntryAt: string | null;
  /** Entries already older than the period (removed in the next nightly run). */
  toRemove: number;
}

/** Platform maintenance: while on, the API refuses writes of stores and shoppers (503 MAINTENANCE). */
export interface MaintenanceState {
  enabled: boolean;
  /** Shown to merchants and shoppers (max 300 characters). */
  message: string | null;
  /** Planned end (ISO); shown as the time to try again. */
  until: string | null;
  updatedAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminMaintenanceApi {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/v1/admin/maintenance';

  state(): Observable<MaintenanceState> {
    return this.http.get<MaintenanceState>(this.url);
  }

  save(enabled: boolean, message: string | null, until: string | null): Observable<MaintenanceState> {
    return this.http.put<MaintenanceState>(this.url, { enabled, message, until });
  }
}

/** The public notice (no sign-in): what the panels show in a bar while maintenance is on. */
export type MaintenanceNotice = Omit<MaintenanceState, 'updatedAt'>;

@Injectable({ providedIn: 'root' })
export class MaintenanceNoticeApi {
  private readonly http = inject(HttpClient);

  notice(): Observable<MaintenanceNotice> {
    return this.http.get<MaintenanceNotice>('/api/v1/maintenance');
  }
}

/**
 * The maintenance notice as a signal, read now and every minute (call in an injection context, e.g. a component field).
 * A failed read keeps the last value: a hiccup must not flash the bar on or off.
 */
export function maintenanceNotice(everyMs = 60_000): Signal<MaintenanceNotice | null> {
  const api = inject(MaintenanceNoticeApi);
  let last: MaintenanceNotice | null = null;
  return toSignal(timer(0, everyMs).pipe(
    switchMap(() => api.notice().pipe(catchError(() => of(last)))),
    map((n) => (last = n)),
  ), { initialValue: null });
}

/** Who runs the platform: shown on the contact page and in the legal documents. Missing values are null. */
export interface OperatorData {
  name: string | null; address: string | null; taxId: string | null; registry: string | null; email: string | null;
  hostingProvider: string | null; mailProvider: string | null;
}

/** `source` PANEL after a save here, CONFIG while the server configuration (shopivo.operator.*) is used. */
export interface OperatorState { operator: OperatorData; source: 'PANEL' | 'CONFIG'; savedAt: string | null; config: OperatorData; }

@Injectable({ providedIn: 'root' })
export class AdminOperatorApi {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/v1/admin/operator';

  state(): Observable<OperatorState> {
    return this.http.get<OperatorState>(this.url);
  }

  save(data: OperatorData): Observable<OperatorState> {
    return this.http.put<OperatorState>(this.url, data);
  }

  /** Back to the server configuration values. */
  reset(): Observable<OperatorState> {
    return this.http.delete<OperatorState>(this.url);
  }
}
