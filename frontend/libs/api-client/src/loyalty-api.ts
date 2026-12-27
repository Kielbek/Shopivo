import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** pointsPerZloty for each full złoty of products; pointsPerReward points = rewardMinor off; points wait pendingDays. */
export interface LoyaltySettings {
  enabled: boolean; inStore?: boolean; pointsPerZloty: number; pointsPerReward: number; rewardMinor: number; pendingDays: number;
}

export type LoyaltyKind = 'IN_STORE' | 'EARNED' | 'REVOKED' | 'REDEEMED' | 'ADJUSTED';

export interface LoyaltyTransaction {
  points: number; kind: LoyaltyKind; orderNumber: number | null; orderId: string | null; code: string | null; note: string | null;
  actorName: string | null; availableAt: string; createdAt: string;
}

/** A customer account with points: balance is what can be spent now, pending waits for its date. */
export interface LoyaltyMember {
  accountId: string; email: string; name: string; balance: number; pending: number; lastActivity: string | null;
}

export interface LoyaltyMemberDetail { member: LoyaltyMember; transactions: LoyaltyTransaction[]; }

@Injectable({ providedIn: 'root' })
export class LoyaltyApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/loyalty`;
  }

  settings(t: string): Observable<LoyaltySettings> {
    return this.http.get<LoyaltySettings>(`${this.base(t)}/settings`);
  }

  saveSettings(t: string, s: LoyaltySettings): Observable<LoyaltySettings> {
    return this.http.put<LoyaltySettings>(`${this.base(t)}/settings`, s);
  }

  members(t: string, q: string): Observable<LoyaltyMember[]> {
    const params = q ? new HttpParams().set('q', q) : undefined;
    return this.http.get<LoyaltyMember[]>(`${this.base(t)}/members`, { params });
  }

  member(t: string, accountId: string): Observable<LoyaltyMemberDetail> {
    return this.http.get<LoyaltyMemberDetail>(`${this.base(t)}/members/${encodeURIComponent(accountId)}`);
  }

  card(t: string, card: string): Observable<LoyaltyMemberDetail> {
    return this.http.post<LoyaltyMemberDetail>(`${this.base(t)}/card`, { card });
  }

  sale(t: string, accountId: string, amountMinor: number, receipt: string, expectedPoints: number): Observable<LoyaltyMemberDetail> {
    return this.http.post<LoyaltyMemberDetail>(`${this.base(t)}/members/${encodeURIComponent(accountId)}/sales`, { amountMinor, receipt, expectedPoints });
  }

  adjust(t: string, accountId: string, points: number, note: string): Observable<LoyaltyMemberDetail> {
    return this.http.post<LoyaltyMemberDetail>(`${this.base(t)}/members/${encodeURIComponent(accountId)}/adjust`, { points, note });
  }
}
