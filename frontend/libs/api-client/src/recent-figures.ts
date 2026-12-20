import { Injectable, inject } from '@angular/core';
import { Observable, concat, of, tap } from 'rxjs';
import { SessionStore } from './session-store';

/** Figures older than this are not shown even for a moment. */
const MAX_AGE_MS = 10 * 60_000;
const MAX_ENTRIES = 100;

/**
 * The last answer to a report request, kept in this tab's memory: opening the overview again shows it at once, and
 * the fresh answer replaces it as soon as it arrives (stale-while-revalidate). Entries belong to the signed-in user,
 * so another account in the same tab never sees them.
 */
@Injectable({ providedIn: 'root' })
export class RecentFigures {
  private readonly session = inject(SessionStore);
  private readonly entries = new Map<string, { at: number; value: unknown }>();

  get<T>(url: string, fresh: Observable<T>): Observable<T> {
    const user = this.session.user()?.id;
    if (!user) return fresh;
    const key = `${user} ${url}`;
    const live = fresh.pipe(tap((value) => this.remember(key, value)));
    const hit = this.entries.get(key);
    return hit && Date.now() - hit.at < MAX_AGE_MS ? concat(of(hit.value as T), live) : live;
  }

  private remember(key: string, value: unknown): void {
    this.entries.delete(key);
    this.entries.set(key, { at: Date.now(), value });
    if (this.entries.size > MAX_ENTRIES) this.entries.delete(this.entries.keys().next().value as string);
  }
}
