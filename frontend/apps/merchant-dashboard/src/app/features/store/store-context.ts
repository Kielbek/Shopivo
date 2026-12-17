import { Injectable, computed, inject, signal } from '@angular/core';
import { ActivityApi, ApiError, BillingApi, MessagesApi, StoreActivityItem, StoreMessageCounts, StoresApi, TenantApi } from '@shopivo/api-client';
import { MyStore, Store, StorePermission, Subscription } from '@shopivo/shared-models';
import { firstValueFrom } from 'rxjs';

/** State of the store currently opened in the dashboard. Provided by the store shell. */
@Injectable()
export class StoreContext {
  private readonly storesApi = inject(StoresApi);
  private readonly tenantApi = inject(TenantApi);
  private readonly billingApi = inject(BillingApi);
  private readonly messagesApi = inject(MessagesApi);
  private readonly activityApi = inject(ActivityApi);

  private readonly _membership = signal<MyStore | null>(null);
  private readonly _store = signal<Store | null>(null);
  private readonly _allStores = signal<MyStore[]>([]);
  private readonly _subscription = signal<Subscription | null>(null);
  readonly error = signal<ApiError | null>(null);
  readonly loading = signal(true);

  readonly membership = this._membership.asReadonly();
  readonly store = this._store.asReadonly();
  readonly allStores = this._allStores.asReadonly();
  /** Subscription summary for status banners; null while loading or when it could not be read. */
  readonly subscription = this._subscription.asReadonly();
  readonly readOnly = computed(() => this._subscription()?.access === 'READ_ONLY');
  readonly tenantId = computed(() => this._membership()?.tenantId ?? '');
  private readonly _inbox = signal<StoreMessageCounts | null>(null);
  /** Counters of the contact form inbox (navigation badge, overview); null when unknown or not permitted. */
  readonly inbox = this._inbox.asReadonly();
  /** In-memory reply drafts die with the store shell, never persist customer data to local storage. */
  readonly replyDrafts = new Map<string, string>();
  readonly inboxFailed = signal(false);
  private inboxSequence = 0;

  private readonly _activity = signal<StoreActivityItem[] | null>(null);
  /** The bell's feed (new orders, messages, returns, failed payments, low stock); null until first loaded. */
  readonly activity = this._activity.asReadonly();
  /** When the merchant last opened the bell in this store (kept per browser). */
  private readonly _seenAt = signal(0);
  readonly unseen = computed(() => (this._activity() ?? []).filter((a) => Date.parse(a.at) > this._seenAt()).length);
  readonly seenAt = this._seenAt.asReadonly();

  /**
   * Whether the plan includes an on/off function (e.g. `marketing.tools`). True while the subscription is unknown —
   * the server enforces it anyway (HTTP 402), the panel only explains it up front.
   */
  hasFeature(key: string): boolean {
    const e = this._subscription()?.entitlements.find((x) => x.key === key);
    return !e || e.value === 'true';
  }

  can(permission: StorePermission): boolean {
    return this._membership()?.permissions.includes(permission) ?? false;
  }

  async load(tenantId: string): Promise<void> {
    this.replyDrafts.clear();
    this.inboxSequence++;
    this._inbox.set(null);
    this.inboxFailed.set(false);
    this.loading.set(true);
    this.error.set(null);
    try {
      const stores = await firstValueFrom(this.storesApi.myStores());
      this._allStores.set(stores);
      const membership = stores.find((s) => s.tenantId === tenantId && s.tenantStatus === 'ACTIVE');
      if (!membership) {
        throw new ApiError(404, 'NOT_FOUND', 'Nie znaleziono sklepu lub nie masz do niego dostępu.');
      }
      this._membership.set(membership);
      this._store.set(await firstValueFrom(this.tenantApi.store(tenantId)));
      void this.refreshSubscription();
      void this.refreshInbox();
    } catch (e) {
      this._membership.set(null);
      this._store.set(null);
      this.error.set(ApiError.from(e));
    } finally {
      this.loading.set(false);
    }
  }

  /** Re-reads the subscription (after a payment or plan change). Failures only hide the banner. */
  async refreshSubscription(): Promise<Subscription | null> {
    const tenantId = this.tenantId();
    if (!tenantId) return null;
    try {
      const sub = await firstValueFrom(this.billingApi.subscription(tenantId));
      this._subscription.set(sub);
      return sub;
    } catch {
      this._subscription.set(null);
      return null;
    }
  }

  /** Re-reads the inbox counters (after opening, answering or archiving a message, and on navigation). */
  async refreshActivity(): Promise<void> {
    const tenantId = this.tenantId();
    if (!tenantId) return;
    if (!this._seenAt()) {
      try { this._seenAt.set(Number(localStorage.getItem('sv-activity-seen:' + tenantId)) || 1); } catch { this._seenAt.set(1); }
    }
    try {
      this._activity.set(await firstValueFrom(this.activityApi.recent(tenantId)));
    } catch {
      // The feed is a hint; each list shows its own errors.
    }
  }

  markActivitySeen(): void {
    const now = Date.now();
    this._seenAt.set(now);
    try { localStorage.setItem('sv-activity-seen:' + this.tenantId(), String(now)); } catch { /* per-browser only */ }
  }

  async refreshInbox(): Promise<void> {
    const sequence = ++this.inboxSequence;
    const tenantId = this.tenantId();
    if (!tenantId || !this.can('CUSTOMERS_READ')) {
      this._inbox.set(null);
      return;
    }
    try {
      const counts = await firstValueFrom(this.messagesApi.counts(tenantId));
      if (sequence !== this.inboxSequence || tenantId !== this.tenantId()) return;
      this._inbox.set(counts);
      this.inboxFailed.set(false);
    } catch {
      if (sequence === this.inboxSequence && tenantId === this.tenantId()) this.inboxFailed.set(true);
    }
  }

  setSubscription(sub: Subscription): void {
    this._subscription.set(sub);
  }

  updateStore(store: Store): void {
    this._store.set(store);
    this._membership.update((m) => (m ? { ...m, name: store.name } : m));
  }
}
