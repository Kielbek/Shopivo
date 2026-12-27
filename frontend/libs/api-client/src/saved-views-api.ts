import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type SavedViewList = 'orders' | 'products';

/** A named set of list filters, shared by the store's team. */
export interface SavedView { id: string; name: string; filters: Record<string, string>; }

@Injectable({ providedIn: 'root' })
export class SavedViewsApi {
  private readonly http = inject(HttpClient);

  private base(t: string, list: SavedViewList): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}/${list}/views`;
  }

  list(t: string, list: SavedViewList): Observable<SavedView[]> {
    return this.http.get<SavedView[]>(this.base(t, list));
  }

  create(t: string, list: SavedViewList, name: string, filters: Record<string, string>): Observable<SavedView> {
    return this.http.post<SavedView>(this.base(t, list), { name, filters });
  }

  update(t: string, list: SavedViewList, id: string, name: string, filters: Record<string, string>): Observable<SavedView> {
    return this.http.put<SavedView>(`${this.base(t, list)}/${encodeURIComponent(id)}`, { name, filters });
  }

  remove(t: string, list: SavedViewList, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t, list)}/${encodeURIComponent(id)}`);
  }
}
