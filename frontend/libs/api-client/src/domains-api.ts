import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type DomainType = 'PLATFORM_SUBDOMAIN' | 'CUSTOM';
export type DomainStatus = 'PENDING_VERIFICATION' | 'VERIFIED' | 'ACTIVE' | 'FAILED' | 'REMOVED';

export interface StoreDomain {
  id: string;
  hostname: string;
  type: DomainType;
  status: DomainStatus;
  primary: boolean;
  createdAt: string;
  /** Certificate status reported by Cloudflare (e.g. initializing, pending_validation, active). */
  sslStatus: string | null;
  /** Optional TXT record proving ownership before traffic is switched. */
  ownershipTxtName: string | null;
  ownershipTxtValue: string | null;
  lastError: string | null;
  lastCheckedAt: string | null;
}

export interface DomainsOverview {
  /** False when the platform has no Cloudflare for SaaS configured: custom domains cannot be added. */
  available: boolean;
  cnameTarget: string;
  limit: number;
  domains: StoreDomain[];
}

@Injectable({ providedIn: 'root' })
export class DomainsApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/domains`;
  }

  list(t: string): Observable<DomainsOverview> {
    return this.http.get<DomainsOverview>(this.base(t));
  }

  add(t: string, hostname: string): Observable<StoreDomain> {
    return this.http.post<StoreDomain>(this.base(t), { hostname });
  }

  check(t: string, id: string): Observable<StoreDomain> {
    return this.http.post<StoreDomain>(`${this.base(t)}/${encodeURIComponent(id)}/check`, {});
  }

  makePrimary(t: string, id: string): Observable<StoreDomain> {
    return this.http.post<StoreDomain>(`${this.base(t)}/${encodeURIComponent(id)}/primary`, {});
  }

  remove(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/${encodeURIComponent(id)}`);
  }
}
