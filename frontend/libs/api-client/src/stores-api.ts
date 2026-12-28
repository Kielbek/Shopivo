import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  StoreIndustry,
  AuditLogEntry, IncomingInvitation, InvitableRole, Invitation, MembershipStatus, MyStore, Page, SlugAvailability, Store,
  StoreRole, StoreSettings, TaxCheckResult, TeamMember,
} from '@shopivo/shared-models';
import { Observable } from 'rxjs';

export interface StoreUpdate {
  name: string;
  contactEmail: string | null;
  defaultLocale: string;
  defaultCurrency: string;
  timezone: string;
  version: number;
}

@Injectable({ providedIn: 'root' })
export class StoresApi {
  private readonly http = inject(HttpClient);

  config(): Observable<{ platformDomain: string; storefrontUrlTemplate: string }> {
    return this.http.get<{ platformDomain: string; storefrontUrlTemplate: string }>('/api/v1/stores/config');
  }

  /** Template codes the platform took out of the gallery (the new-store wizard does not offer them). */
  hiddenTemplates(): Observable<{ hidden: string[] }> {
    return this.http.get<{ hidden: string[] }>('/api/v1/template-availability');
  }

  myStores(): Observable<MyStore[]> {
    return this.http.get<MyStore[]>('/api/v1/stores');
  }

  /** `industries`: primary first (up to 5). */
  create(name: string, slug: string, industries: StoreIndustry[] = []): Observable<Store> {
    return this.http.post<Store>('/api/v1/stores', { name, slug, industries });
  }

  slugAvailability(slug: string): Observable<SlugAvailability> {
    return this.http.get<SlugAvailability>('/api/v1/stores/slug-availability', { params: { slug } });
  }

  acceptInvitation(token: string): Observable<{ tenantId: string }> {
    return this.http.post<{ tenantId: string }>('/api/v1/invitations/accept', { token });
  }

  /** Pending invitations addressed to the logged-in user's e-mail. */
  myInvitations(): Observable<IncomingInvitation[]> {
    return this.http.get<IncomingInvitation[]>('/api/v1/invitations/mine');
  }

  acceptInvitationById(id: string): Observable<{ tenantId: string }> {
    return this.http.post<{ tenantId: string }>(`/api/v1/invitations/${id}/accept`, {});
  }

  declineInvitation(id: string): Observable<void> {
    return this.http.post<void>(`/api/v1/invitations/${id}/decline`, {});
  }
}

/** Endpoints scoped to one store (tenant). The backend verifies membership for every call. */
@Injectable({ providedIn: 'root' })
export class TenantApi {
  private readonly http = inject(HttpClient);

  private base(tenantId: string): string {
    return `/api/v1/tenants/${encodeURIComponent(tenantId)}`;
  }

  store(tenantId: string): Observable<Store> {
    return this.http.get<Store>(`${this.base(tenantId)}/store`);
  }

  updateStore(tenantId: string, update: StoreUpdate): Observable<Store> {
    return this.http.patch<Store>(`${this.base(tenantId)}/store`, update);
  }

  setIndustries(tenantId: string, industries: StoreIndustry[]): Observable<Store> {
    return this.http.put<Store>(`${this.base(tenantId)}/store/industry`, { industries });
  }

  settings(tenantId: string): Observable<StoreSettings> {
    return this.http.get<StoreSettings>(`${this.base(tenantId)}/store/settings`);
  }

  updateSettings(tenantId: string, settings: StoreSettings): Observable<StoreSettings> {
    return this.http.put<StoreSettings>(`${this.base(tenantId)}/store/settings`, settings);
  }

  /** Checks a tax number in the public register (MF for Poland, VIES for the EU); limited to a few checks an hour. */
  checkTaxNumber(tenantId: string, countryCode: string, taxNumber: string): Observable<TaxCheckResult> {
    return this.http.post<TaxCheckResult>(`${this.base(tenantId)}/store/settings/tax-check`, { countryCode, taxNumber });
  }

  members(tenantId: string): Observable<TeamMember[]> {
    return this.http.get<TeamMember[]>(`${this.base(tenantId)}/members`);
  }

  updateMember(tenantId: string, membershipId: string, change: { role?: StoreRole; status?: MembershipStatus }): Observable<unknown> {
    return this.http.patch(`${this.base(tenantId)}/members/${encodeURIComponent(membershipId)}`, change);
  }

  removeMember(tenantId: string, membershipId: string): Observable<void> {
    return this.http.delete<void>(`${this.base(tenantId)}/members/${encodeURIComponent(membershipId)}`);
  }

  invitations(tenantId: string): Observable<Invitation[]> {
    return this.http.get<Invitation[]>(`${this.base(tenantId)}/invitations`);
  }

  invite(tenantId: string, email: string, role: InvitableRole): Observable<Invitation> {
    return this.http.post<Invitation>(`${this.base(tenantId)}/invitations`, { email, role });
  }

  resendInvitation(tenantId: string, invitationId: string): Observable<void> {
    return this.http.post<void>(`${this.base(tenantId)}/invitations/${encodeURIComponent(invitationId)}/resend`, null);
  }

  revokeInvitation(tenantId: string, invitationId: string): Observable<void> {
    return this.http.delete<void>(`${this.base(tenantId)}/invitations/${encodeURIComponent(invitationId)}`);
  }

  auditLogs(tenantId: string, page: number, size = 50): Observable<Page<AuditLogEntry>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<AuditLogEntry>>(`${this.base(tenantId)}/audit-logs`, { params });
  }
}
