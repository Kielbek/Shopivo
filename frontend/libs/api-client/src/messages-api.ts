import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Page } from '@shopivo/shared-models';
import { Observable } from 'rxjs';

/** Which messages a list shows (OPEN = not archived). */
export type StoreMessageFilter = 'OPEN' | 'UNREAD' | 'UNANSWERED' | 'ANSWERED' | 'ARCHIVED' | 'ALL';

export interface StoreMessageSummary {
  id: string; name: string; email: string; subject: string | null; preview: string;
  createdAt: string; readAt: string | null; repliedAt: string | null; archivedAt: string | null;
}

export interface StoreMessageReply { id: string; body: string; sentByName: string | null; createdAt: string; }

export interface StoreMessage {
  id: string; name: string; email: string; phone: string | null; orderNumber: string | null; subject: string | null; message: string;
  createdAt: string; readAt: string | null; repliedAt: string | null; archivedAt: string | null; replies: StoreMessageReply[];
}

export interface StoreMessageCounts { unread: number; unanswered: number; archived: number; all: number; }

/** Messages customers send through the store's contact form, and the store's replies (e-mailed to the customer). */
@Injectable({ providedIn: 'root' })
export class MessagesApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/messages`;
  }

  list(t: string, filter: StoreMessageFilter, q: string, page: number): Observable<Page<StoreMessageSummary>> {
    let params = new HttpParams().set('filter', filter).set('page', page).set('size', 25);
    if (q.trim()) params = params.set('q', q.trim());
    return this.http.get<Page<StoreMessageSummary>>(this.base(t), { params });
  }

  counts(t: string): Observable<StoreMessageCounts> {
    return this.http.get<StoreMessageCounts>(`${this.base(t)}/summary`);
  }

  /** Opening a message marks it read. */
  get(t: string, id: string): Observable<StoreMessage> {
    return this.http.get<StoreMessage>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }

  reply(t: string, id: string, body: string): Observable<StoreMessage> {
    return this.http.post<StoreMessage>(`${this.base(t)}/${encodeURIComponent(id)}/replies`, { body });
  }

  setRead(t: string, id: string, value: boolean): Observable<StoreMessage> {
    return this.http.put<StoreMessage>(`${this.base(t)}/${encodeURIComponent(id)}/read`, { value });
  }

  setArchived(t: string, id: string, value: boolean): Observable<StoreMessage> {
    return this.http.put<StoreMessage>(`${this.base(t)}/${encodeURIComponent(id)}/archived`, { value });
  }

  delete(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }
}
