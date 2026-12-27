import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Whether this server sends push notifications, and the key browsers subscribe with. */
export interface PushConfig { enabled: boolean; publicKey: string | null; }

/** A browser where the signed-in user turned on push notifications. */
export interface PushDevice { id: string; label: string; createdAt: string; lastUsedAt: string | null; }

/** PushSubscription.toJSON() of the browser. */
export interface PushSubscriptionJson { endpoint: string; keys: { p256dh: string; auth: string }; }

@Injectable({ providedIn: 'root' })
export class PushApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/account/push';

  config(): Observable<PushConfig> {
    return this.http.get<PushConfig>(`${this.base}/config`);
  }

  devices(): Observable<PushDevice[]> {
    return this.http.get<PushDevice[]>(`${this.base}/devices`);
  }

  subscribe(subscription: PushSubscriptionJson): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${this.base}/devices`, subscription);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/devices/${encodeURIComponent(id)}`);
  }

  sendTest(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/devices/${encodeURIComponent(id)}/test`, null);
  }
}
