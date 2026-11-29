import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** BaseLinker on the merchant's own account. The API token is write-only: responses only say whether one is saved. */
export interface BaseLinkerSettings {
  connected: boolean; inventoryId: number | null; priceGroupId: number | null; warehouseId: string | null; enabled: boolean;
  lastSyncAt: string | null; lastSyncStatus: 'OK' | 'WARNING' | 'ERROR' | null; lastSyncMessage: string | null;
  linkedProducts: number; marketplaceSales: number; version: number;
}
export interface BaseLinkerOption { id: string; name: string; }
export interface BaseLinkerCatalogue { id: number; name: string; isDefault: boolean; priceGroups: BaseLinkerOption[]; warehouses: BaseLinkerOption[]; }
export interface BaseLinkerSyncResult {
  status: 'OK' | 'WARNING' | 'ERROR'; message: string; productsWritten: number; productsPending: number; variantsUpdated: number; salesApplied: number;
}

@Injectable({ providedIn: 'root' })
export class BaseLinkerApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/integrations/baselinker`;
  }

  get(t: string): Observable<BaseLinkerSettings> {
    return this.http.get<BaseLinkerSettings>(this.base(t));
  }

  catalogues(t: string): Observable<BaseLinkerCatalogue[]> {
    return this.http.get<BaseLinkerCatalogue[]>(`${this.base(t)}/catalogues`);
  }

  /** Checks the token with BaseLinker and saves it; answers with the account's catalogues. */
  connect(t: string, token: string): Observable<BaseLinkerCatalogue[]> {
    return this.http.put<BaseLinkerCatalogue[]>(`${this.base(t)}/token`, { token });
  }

  configure(t: string, input: { inventoryId: number; priceGroupId: number; warehouseId: string; enabled: boolean; version: number }): Observable<BaseLinkerSettings> {
    return this.http.put<BaseLinkerSettings>(`${this.base(t)}/settings`, input);
  }

  sync(t: string): Observable<BaseLinkerSyncResult> {
    return this.http.post<BaseLinkerSyncResult>(`${this.base(t)}/sync`, null);
  }

  disconnect(t: string): Observable<void> {
    return this.http.delete<void>(this.base(t));
  }
}
