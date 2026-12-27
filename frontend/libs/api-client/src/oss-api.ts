import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** A country's VAT: the built-in standard rate and the merchant's own standard and reduced rates (null = not set). */
export interface OssCountryRate { country: string; name: string; defaultStandardBps: number; standardBps: number | null; reducedBps: number | null; }

export interface OssYearSales { year: number; netPlnMinor: number; unknownRate: number; }

export interface OssThreshold { limitPlnMinor: number; currentYear: OssYearSales; previousYear: OssYearSales; exceeded: boolean; }

export interface OssSettings { enabled: boolean; rates: OssCountryRate[]; threshold: OssThreshold; }

export interface OssRateUpdate { country: string; standardBps: number | null; reducedBps: number | null; }

export interface OssReportRow {
  country: string; countryName: string; rateBps: number; currency: string; grossMinor: number; netMinor: number; vatMinor: number;
  netPlnMinor: number | null; vatPlnMinor: number | null; netEur: number | null; vatEur: number | null;
}

export interface OssCountryTotal { country: string; countryName: string; vatPlnMinor: number | null; vatEur: number | null; }

export interface OssReport {
  year: number; quarter: number; from: string; to: string; ecbRate: number | null; orders: number; unknownRate: number;
  rows: OssReportRow[]; countries: OssCountryTotal[]; totalVatEur: number | null;
}

/** Ustawienia → VAT OSS. */
@Injectable({ providedIn: 'root' })
export class OssApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/oss`;
  }

  settings(t: string): Observable<OssSettings> {
    return this.http.get<OssSettings>(this.base(t));
  }

  update(t: string, enabled: boolean, rates: OssRateUpdate[]): Observable<OssSettings> {
    return this.http.put<OssSettings>(this.base(t), { enabled, rates });
  }

  report(t: string, year: number, quarter: number, ecbRate: number | null): Observable<OssReport> {
    let params = new HttpParams().set('year', year).set('quarter', quarter);
    if (ecbRate != null) params = params.set('ecbRate', ecbRate);
    return this.http.get<OssReport>(`${this.base(t)}/report`, { params });
  }
}
