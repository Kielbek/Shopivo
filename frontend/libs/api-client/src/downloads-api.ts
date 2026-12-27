import { HttpClient, HttpEvent, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** A file of a digital product, delivered to the buyer after payment. */
export interface ProductFile { id: string; name: string; contentType: string; sizeBytes: number; createdAt: string; }

/** The order's files: when the link went out, until when it works and how often each file was downloaded. */
export interface OrderDelivery {
  sentAt: string | null; expiresAt: string | null; expired: boolean; limit: number;
  files: { id: string; name: string; sizeBytes: number; downloads: number }[];
}

@Injectable({ providedIn: 'root' })
export class DownloadsApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}`;
  }

  files(t: string, productId: string): Observable<ProductFile[]> {
    return this.http.get<ProductFile[]>(`${this.base(t)}/products/${productId}/files`);
  }

  /** Sends the file as the raw body, with progress events (large files are allowed, up to 500 MB). */
  upload(t: string, productId: string, file: File): Observable<HttpEvent<ProductFile>> {
    const params = new HttpParams().set('name', file.name).set('type', file.type || 'application/octet-stream');
    return this.http.post<ProductFile>(`${this.base(t)}/products/${productId}/files`, file, {
      params, headers: { 'Content-Type': 'application/octet-stream' }, reportProgress: true, observe: 'events',
    });
  }

  remove(t: string, productId: string, fileId: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/products/${productId}/files/${fileId}`);
  }

  /** Null when the order has no files to deliver. */
  delivery(t: string, orderId: string): Observable<OrderDelivery | null> {
    return this.http.get<OrderDelivery>(`${this.base(t)}/orders/${orderId}/downloads`, { observe: 'response' })
      .pipe(map((r: HttpResponse<OrderDelivery>) => (r.status === 204 ? null : r.body)));
  }

  resend(t: string, orderId: string): Observable<OrderDelivery> {
    return this.http.post<OrderDelivery>(`${this.base(t)}/orders/${orderId}/downloads/resend`, {});
  }
}
