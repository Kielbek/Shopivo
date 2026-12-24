import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** A store API key; the token itself is shown only once, on creation. */
export interface ApiKey {
  id: string; name: string; prefix: string; scopes: string[]; createdByName: string | null; createdAt: string;
  lastUsedAt: string | null; revokedAt: string | null;
}

export interface CreatedApiKey { key: ApiKey; token: string; }

export interface WebhookEndpoint {
  id: string; url: string; description: string | null; events: string[]; enabled: boolean; createdAt: string;
  lastStatus: WebhookDeliveryStatus | null; lastAt: string | null;
}

/** The signing secret is returned only on creation and rotation. */
export interface WebhookEndpointWithSecret { endpoint: WebhookEndpoint; secret: string; }

export type WebhookDeliveryStatus = 'PENDING' | 'DELIVERED' | 'FAILED';

export interface WebhookDelivery {
  id: string; eventType: string; status: WebhookDeliveryStatus; attempts: number; lastStatus: number | null; lastError: string | null;
  durationMs: number | null; createdAt: string; deliveredAt: string | null; nextAttemptAt: string | null; payload: string;
}

export interface WebhookEventType { type: string; label: string; }

export interface WebhookInput { url: string; description: string; events: string[]; enabled?: boolean; }

/** API keys and webhooks of a store (Integracje → API i webhooki). */
@Injectable({ providedIn: 'root' })
export class DeveloperApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}`;
  }

  keys(t: string): Observable<ApiKey[]> {
    return this.http.get<ApiKey[]>(`${this.base(t)}/api-keys`);
  }

  scopes(t: string): Observable<string[]> {
    return this.http.get<{ scopes: string[] }>(`${this.base(t)}/api-keys/scopes`).pipe(map((r) => r.scopes));
  }

  createKey(t: string, name: string, scopes: string[]): Observable<CreatedApiKey> {
    return this.http.post<CreatedApiKey>(`${this.base(t)}/api-keys`, { name, scopes });
  }

  revokeKey(t: string, id: string): Observable<ApiKey> {
    return this.http.delete<ApiKey>(`${this.base(t)}/api-keys/${encodeURIComponent(id)}`);
  }

  webhooks(t: string): Observable<WebhookEndpoint[]> {
    return this.http.get<WebhookEndpoint[]>(`${this.base(t)}/webhooks`);
  }

  events(t: string): Observable<WebhookEventType[]> {
    return this.http.get<WebhookEventType[]>(`${this.base(t)}/webhooks/events`);
  }

  createWebhook(t: string, body: WebhookInput): Observable<WebhookEndpointWithSecret> {
    return this.http.post<WebhookEndpointWithSecret>(`${this.base(t)}/webhooks`, body);
  }

  updateWebhook(t: string, id: string, body: WebhookInput): Observable<WebhookEndpoint> {
    return this.http.put<WebhookEndpoint>(`${this.base(t)}/webhooks/${encodeURIComponent(id)}`, body);
  }

  deleteWebhook(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/webhooks/${encodeURIComponent(id)}`);
  }

  rotateSecret(t: string, id: string): Observable<WebhookEndpointWithSecret> {
    return this.http.post<WebhookEndpointWithSecret>(`${this.base(t)}/webhooks/${encodeURIComponent(id)}/rotate-secret`, {});
  }

  test(t: string, id: string): Observable<WebhookDelivery> {
    return this.http.post<WebhookDelivery>(`${this.base(t)}/webhooks/${encodeURIComponent(id)}/test`, {});
  }

  deliveries(t: string, id: string): Observable<WebhookDelivery[]> {
    return this.http.get<WebhookDelivery[]>(`${this.base(t)}/webhooks/${encodeURIComponent(id)}/deliveries`);
  }

  retry(t: string, deliveryId: string): Observable<WebhookDelivery> {
    return this.http.post<WebhookDelivery>(`${this.base(t)}/webhooks/deliveries/${encodeURIComponent(deliveryId)}/retry`, {});
  }
}
