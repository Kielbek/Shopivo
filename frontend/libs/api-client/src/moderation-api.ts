import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type ModerationSignal = 'NEW_STORE' | 'MISSING_LEGAL' | 'MANY_RETURNS' | 'MANY_CANCELLATIONS';
export type ModerationKind = 'NOTE' | 'OK' | 'WARNING' | 'SUSPENDED';
export type ModerationDecision = Exclude<ModerationKind, 'NOTE'>;

/** Why a store may need a look: counts over the last {@link ModerationThresholds.windowDays} days. */
export interface StoreSignals {
  tenantId: string;
  storeName: string;
  tenantStatus: string;
  publishedAt: string | null;
  orders: number;
  returns: number;
  cancellations: number;
  /** Legal pages not published: 'TERMS', 'PRIVACY'. */
  missingLegal: string[];
  signals: ModerationSignal[];
  lastDecision: { kind: ModerationDecision; at: string } | null;
}

export interface ModerationThresholds {
  newStoreDays: number;
  windowDays: number;
  minReturns: number;
  returnsPercent: number;
  minCancellations: number;
  cancellationsPercent: number;
  quietDays: number;
}

export interface ModerationEvent {
  id: string;
  kind: ModerationKind;
  body: string | null;
  /** The signals the store had when this was written. */
  signals: ModerationSignal[];
  createdByName: string | null;
  createdAt: string;
}

export interface RecentModerationDecision {
  tenantId: string;
  storeName: string;
  kind: ModerationDecision;
  body: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface ModerationQueue {
  queue: StoreSignals[];
  recent: RecentModerationDecision[];
  thresholds: ModerationThresholds;
}

export interface StoreModeration {
  signals: StoreSignals;
  events: ModerationEvent[];
  thresholds: ModerationThresholds;
}

/** Store moderation for platform staff (notes for everyone on the team, decisions for administrators). */
@Injectable({ providedIn: 'root' })
export class AdminModerationApi {
  private readonly http = inject(HttpClient);

  queue(): Observable<ModerationQueue> {
    return this.http.get<ModerationQueue>('/api/v1/admin/moderation');
  }

  store(tenantId: string): Observable<StoreModeration> {
    return this.http.get<StoreModeration>(this.base(tenantId));
  }

  note(tenantId: string, body: string): Observable<ModerationEvent> {
    return this.http.post<ModerationEvent>(`${this.base(tenantId)}/notes`, { body });
  }

  decide(tenantId: string, kind: ModerationDecision, body: string | null): Observable<ModerationEvent> {
    return this.http.post<ModerationEvent>(`${this.base(tenantId)}/decisions`, { kind, body });
  }

  private base(tenantId: string): string {
    return `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/moderation`;
  }
}
