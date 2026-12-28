import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type AnnouncementTone = 'INFO' | 'WARNING';
export type AnnouncementAudience = 'ALL' | 'PLANS' | 'STORES';
export type AnnouncementStatus = 'SCHEDULED' | 'ACTIVE' | 'ENDED';

/** An announcement as a store's panel shows it. */
export interface StoreNotice {
  id: string;
  title: string;
  body: string;
  tone: AnnouncementTone;
  /** A path in the store's panel (starting with "/") or a full https:// address. */
  linkUrl: string | null;
  linkLabel: string | null;
  dismissible: boolean;
  startsAt: string;
}

/** An announcement as platform staff manage it. */
export interface AdminAnnouncement extends StoreNotice {
  audience: AnnouncementAudience;
  planCodes: string[];
  stores: { id: string; name: string }[];
  endsAt: string | null;
  status: AnnouncementStatus;
  /** Stores it is meant for (active stores for "all" and "plans"). */
  reach: number;
  /** People who closed it. */
  dismissals: number;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AnnouncementInput {
  title: string;
  body: string;
  tone: AnnouncementTone;
  linkUrl: string | null;
  linkLabel: string | null;
  audience: AnnouncementAudience;
  planCodes: string[];
  tenantIds: string[];
  startsAt: string | null;
  endsAt: string | null;
  dismissible: boolean;
}

/** Announcements shown above the merchant panel. */
@Injectable({ providedIn: 'root' })
export class AnnouncementsApi {
  private readonly http = inject(HttpClient);

  forStore(tenantId: string): Observable<StoreNotice[]> {
    return this.http.get<StoreNotice[]>(`/api/v1/tenants/${encodeURIComponent(tenantId)}/announcements`);
  }

  dismiss(tenantId: string, id: string): Observable<void> {
    return this.http.post<void>(`/api/v1/tenants/${encodeURIComponent(tenantId)}/announcements/${encodeURIComponent(id)}/dismiss`, {});
  }
}

/** Platform staff: writing announcements for merchants. */
@Injectable({ providedIn: 'root' })
export class AdminAnnouncementsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/admin/announcements';

  list(): Observable<AdminAnnouncement[]> {
    return this.http.get<AdminAnnouncement[]>(this.base);
  }

  get(id: string): Observable<AdminAnnouncement> {
    return this.http.get<AdminAnnouncement>(`${this.base}/${encodeURIComponent(id)}`);
  }

  create(input: AnnouncementInput): Observable<AdminAnnouncement> {
    return this.http.post<AdminAnnouncement>(this.base, input);
  }

  update(id: string, input: AnnouncementInput): Observable<AdminAnnouncement> {
    return this.http.put<AdminAnnouncement>(`${this.base}/${encodeURIComponent(id)}`, input);
  }

  end(id: string): Observable<AdminAnnouncement> {
    return this.http.post<AdminAnnouncement>(`${this.base}/${encodeURIComponent(id)}/end`, {});
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${encodeURIComponent(id)}`);
  }
}
