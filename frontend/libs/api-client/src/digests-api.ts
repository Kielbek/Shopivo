import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type DigestFrequency = 'OFF' | 'DAILY' | 'WEEKLY';
export type DigestSection = 'SALES' | 'ORDERS' | 'STOCK';

/** The signed-in member's own summary e-mail for a store; `sections` follow their role (empty — not available). */
export interface DigestSetting { frequency: DigestFrequency; email: string; sections: DigestSection[]; }

@Injectable({ providedIn: 'root' })
export class DigestsApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/digest`;
  }

  get(t: string): Observable<DigestSetting> {
    return this.http.get<DigestSetting>(this.base(t));
  }

  set(t: string, frequency: DigestFrequency): Observable<DigestSetting> {
    return this.http.put<DigestSetting>(this.base(t), { frequency });
  }

  sendTest(t: string, frequency: DigestFrequency): Observable<void> {
    return this.http.post<void>(`${this.base(t)}/test`, { frequency });
  }
}
