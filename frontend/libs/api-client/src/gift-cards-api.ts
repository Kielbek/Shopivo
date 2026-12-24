import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type GiftCardStatus = 'ACTIVE' | 'USED' | 'EXPIRED' | 'DISABLED';
export type GiftCardTransactionKind = 'ISSUED' | 'REDEEMED' | 'REFUNDED' | 'ADJUSTED';

/** A gift card: only the last 4 characters of its code are ever shown again after it is issued. */
export interface GiftCard {
  id: string; last4: string; initialMinor: number; balanceMinor: number; currency: string; expiresAt: string | null;
  status: GiftCardStatus; recipientEmail: string | null; recipientName: string | null; message: string | null;
  /** MANUAL: issued in the panel; ORDER: bought in the store (orderId, orderNumber). */
  source: 'MANUAL' | 'ORDER'; orderId: string | null; orderNumber: number | null; sentAt: string | null; createdAt: string;
}

/** amountMinor: + onto the card, − spent or corrected down. */
export interface GiftCardTransaction {
  amountMinor: number; kind: GiftCardTransactionKind; orderId: string | null; orderNumber: number | null; note: string | null;
  actorName: string | null; createdAt: string;
}

export interface GiftCardDetail { card: GiftCard; transactions: GiftCardTransaction[]; }

/** The full code comes back only here, once. */
export interface IssuedGiftCard { card: GiftCard; code: string; }

/** expiresOn: last day of validity (YYYY-MM-DD) or null; send: e-mail the code to recipientEmail. */
export interface GiftCardInput {
  amountMinor: number; recipientEmail: string | null; recipientName: string | null; message: string | null; expiresOn: string | null; send: boolean;
}

@Injectable({ providedIn: 'root' })
export class GiftCardsApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/gift-cards`;
  }

  list(t: string, q = '', status: GiftCardStatus | null = null): Observable<GiftCard[]> {
    let params = new HttpParams();
    if (q.trim()) params = params.set('q', q.trim());
    if (status) params = params.set('status', status);
    return this.http.get<GiftCard[]>(this.base(t), { params });
  }

  get(t: string, id: string): Observable<GiftCardDetail> {
    return this.http.get<GiftCardDetail>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }

  issue(t: string, input: GiftCardInput): Observable<IssuedGiftCard> {
    return this.http.post<IssuedGiftCard>(this.base(t), input);
  }

  adjust(t: string, id: string, deltaMinor: number, note: string): Observable<GiftCardDetail> {
    return this.http.post<GiftCardDetail>(`${this.base(t)}/${encodeURIComponent(id)}/adjust`, { deltaMinor, note });
  }

  setDisabled(t: string, id: string, disabled: boolean): Observable<GiftCardDetail> {
    return this.http.post<GiftCardDetail>(`${this.base(t)}/${encodeURIComponent(id)}/${disabled ? 'disable' : 'enable'}`, {});
  }

  setExpiry(t: string, id: string, expiresOn: string | null): Observable<GiftCardDetail> {
    return this.http.put<GiftCardDetail>(`${this.base(t)}/${encodeURIComponent(id)}/expiry`, { expiresOn });
  }

  send(t: string, id: string, email: string | null): Observable<GiftCardDetail> {
    return this.http.post<GiftCardDetail>(`${this.base(t)}/${encodeURIComponent(id)}/send`, { email });
  }

  ofOrder(t: string, orderId: string): Observable<GiftCard[]> {
    return this.http.get<GiftCard[]>(`${this.base(t)}/by-order/${encodeURIComponent(orderId)}`);
  }
}
