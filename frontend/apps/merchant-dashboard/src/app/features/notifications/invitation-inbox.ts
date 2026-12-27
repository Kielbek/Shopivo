import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiError, SessionStore, StoresApi } from '@shopivo/api-client';
import { IncomingInvitation } from '@shopivo/shared-models';
import { ToastService } from '@shopivo/shared-ui';

/** Minimum gap between automatic refreshes (window focus, opening a page). */
const REFRESH_GAP_MS = 30_000;

/**
 * Pending team invitations of the logged-in user — the panel's notifications. Shared by the bell in the headers and the
 * list on the store picker; refreshed when a page with the bell opens and when the browser tab regains focus.
 */
@Injectable({ providedIn: 'root' })
export class InvitationInbox {
  private readonly api = inject(StoresApi);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly items = signal<IncomingInvitation[]>([]);
  readonly failedToLoad = signal(false);
  readonly loaded = signal(false);
  /** Invitation currently being accepted or declined. */
  readonly busy = signal<string | null>(null);

  private loadedAt = 0;
  private loadedFor: string | null = null;
  private inflight: Promise<void> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', () => void this.refresh());
    }
  }

  refresh(force = false): Promise<void> {
    const userId = this.session.user()?.id ?? null;
    if (!userId) {
      this.failedToLoad.set(false);
      this.items.set([]);
      this.loaded.set(false);
      this.loadedFor = null;
      return Promise.resolve();
    }
    const fresh = this.loadedFor === userId && Date.now() - this.loadedAt < REFRESH_GAP_MS;
    if ((fresh && !force) || this.inflight) {
      return this.inflight ?? Promise.resolve();
    }
    if (this.loadedFor !== userId) {
      this.items.set([]);
    }
    this.inflight = firstValueFrom(this.api.myInvitations())
      .then((list) => {
        if (this.session.user()?.id !== userId) return;
        this.failedToLoad.set(false);
        this.items.set(list);
        this.loaded.set(true);
        this.loadedAt = Date.now();
        this.loadedFor = userId;
      })
      .catch(() => { this.failedToLoad.set(true); })
      .finally(() => (this.inflight = null));
    return this.inflight;
  }

  /** Joins the store and opens it. Returns false when it failed (the reason is shown as a toast). */
  async accept(inv: IncomingInvitation): Promise<boolean> {
    this.busy.set(inv.id);
    try {
      const { tenantId } = await firstValueFrom(this.api.acceptInvitationById(inv.id));
      this.drop(inv.id);
      this.toast.success(`Dołączono do zespołu sklepu ${inv.storeName}.`);
      await this.router.navigate(['/sklep', tenantId]);
      return true;
    } catch (e) {
      this.failed(e, inv);
      return false;
    } finally {
      this.busy.set(null);
    }
  }

  async decline(inv: IncomingInvitation): Promise<boolean> {
    this.busy.set(inv.id);
    try {
      await firstValueFrom(this.api.declineInvitation(inv.id));
      this.drop(inv.id);
      this.toast.success(`Odrzucono zaproszenie do sklepu ${inv.storeName}.`);
      return true;
    } catch (e) {
      this.failed(e, inv);
      return false;
    } finally {
      this.busy.set(null);
    }
  }

  private drop(id: string): void {
    this.items.update((list) => list.filter((i) => i.id !== id));
  }

  private failed(e: unknown, inv: IncomingInvitation): void {
    const err = ApiError.from(e);
    this.toast.error(err.message || 'Nie udało się wykonać operacji.');
    // Expired, withdrawn or already used elsewhere: it should not linger in the list.
    if (err.status === 404 || err.code === 'INVITATION_INVALID') {
      this.drop(inv.id);
    }
  }
}

/** "przed chwilą", "5 min temu", "3 godz. temu", "wczoraj", "4 dni temu". */
export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (min < 1) return 'przed chwilą';
  if (min < 60) return `${min} min temu`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} godz. temu`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'wczoraj' : `${d} dni temu`;
}

/** "ważne jeszcze 6 dni", "wygasa jutro", "wygasa dziś". */
export function expiresIn(iso: string, now = Date.now()): string {
  const hours = (new Date(iso).getTime() - now) / 3_600_000;
  if (hours < 24) return 'wygasa dziś';
  if (hours < 48) return 'wygasa jutro';
  return `ważne jeszcze ${Math.floor(hours / 24)} dni`;
}
