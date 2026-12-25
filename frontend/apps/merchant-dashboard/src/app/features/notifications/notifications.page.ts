import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { StoreActivityItem, StoreActivityKind } from '@shopivo/api-client';
import { ButtonComponent, DatePipe, IllustrationComponent, MoneyPipe, NavIconComponent, icons } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { DigestCard } from './digest-card';
import { PushCard } from './push-card';
import { InvitationCard } from './invitation-card';
import { InvitationInbox } from './invitation-inbox';

const TYPES = {
  ORDER: { label: 'Zamówienia', icon: 'orders', tint: 'bg-primary-soft text-primary', compactTint: 'bg-[#303e54] text-[#96bbff]' },
  MESSAGE: { label: 'Wiadomości', icon: 'mail', tint: 'bg-[#e7f5f4] text-[#216661]', compactTint: 'bg-[#223f3b] text-[#7ad5c1]' },
  LOW_STOCK: { label: 'Niski stan', icon: 'inventory', tint: 'bg-warning-soft text-warning-ink', compactTint: 'bg-[#473724] text-[#f6bf7c]' },
  RETURN: { label: 'Zwroty', icon: 'undo', tint: 'bg-canvas text-ink-soft', compactTint: 'bg-[#343938] text-[#d0d6d4]' },
  PAYMENT_FAILED: { label: 'Nieudane płatności', icon: 'payments', tint: 'bg-danger-soft text-danger-ink', compactTint: 'bg-[#4b2d2e] text-[#ffa5a1]' },
} as const satisfies Record<StoreActivityKind, { label: string; icon: keyof typeof icons; tint: string; compactTint: string }>;

@Component({
  selector: 'sv-notification-feed',
  imports: [RouterLink, LucideDynamicIcon, NavIconComponent, IllustrationComponent, InvitationCard, DatePipe, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0', '[class.compact]': 'compact()' },
  styles: [`
    .bar, .tools, .tabs, .event, .visit, .stamp { display: flex; align-items: center; }
    .bar { flex-wrap: wrap; gap: 12px; padding: 16px 20px; justify-content: space-between; }
    .tools { gap: 8px; flex-wrap: wrap; }
    .tabs { gap: 4px; }
    .tabs button, select, .search { font-size: 13px; border-radius: 20px; min-height: 34px; padding: 6px 12px; }
    .tabs button { font-weight: 500; color: var(--color-ink-soft); }
    .tabs button:hover, .tabs button[aria-pressed=true] { color: var(--color-ink); background: var(--color-chip); }
    select, .search { border: 1px solid var(--color-line-strong); }
    .search { display: flex; align-items: center; gap: 7px; color: var(--color-ink-muted); }
    input { outline: none; width: 140px; min-width: 0; color: var(--color-ink); }
    .search:focus-within { outline: 2px solid #2e59ae; }
    .event, .heading, .invite { border-top: 1px solid var(--color-line); }
    .heading { padding: 9px 20px; background: var(--color-canvas); font-size: 12px; font-weight: 550; color: var(--color-ink-muted); }
    .event { padding-right: 14px; }
    .event:hover { background: var(--color-hover); }
    .visit { min-width: 0; flex: 1; padding: 17px 12px 17px 20px; gap: 14px; }
    .stamp { gap: 8px; color: var(--color-ink-muted); font-size: 12px; flex: none; }
    .subject { font-size: 14px; line-height: 20px; font-weight: 500; overflow-wrap: anywhere; }
    .fresh .subject { font-weight: 620; }
    .detail { color: var(--color-ink-soft); font-size: 13px; margin-top: 2px; overflow-wrap: anywhere; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #2e59ae; flex: none; }
    .mark { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; color: var(--color-ink-muted); }
    .mark:hover { background: var(--color-primary-soft); color: var(--color-primary); }
    .invite { padding: 16px 20px; overflow-wrap: anywhere; }
    .empty { display: flex; flex-direction: column; justify-content: center; align-items: center;
      min-height: max(340px, calc(100dvh - 260px)); padding: 32px 16px; }
    .empty sv-illustration { width: 176px; height: 110px; margin-bottom: 18px; }
    .empty-title { color: var(--color-ink); font-size: 17px; font-weight: 600; letter-spacing: -.025em; }
    :host(.compact) .empty { min-height: 0; padding: 24px 16px; }
    :host(.compact) .empty sv-illustration { width: 96px; height: 60px; margin-bottom: 12px; }
    :host(.compact) .empty-title { font-size: 14px; }
    .compact-time { display: none; font-size: 11.5px; color: var(--color-ink-muted); }
    :host(.compact) .visit { padding: 13px 16px; gap: 11px; align-items: flex-start; }
    :host(.compact) .subject { font-size: 13px; }
    :host(.compact) .event { padding: 0; }
    :host(.compact) .event:hover { background: var(--color-hover); }
    :host(.compact) .dot { background: var(--color-primary); }
    :host(.compact) .detail { color: #c3c8c6; font-size: 12.5px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    :host(.compact) .compact-time { color: var(--color-ink-muted); display: block; margin-top: 3px; }
    @media (max-width: 680px) {
      .empty { min-height: max(300px, calc(100dvh - 340px)); }
      .bar { padding: 12px; gap: 10px; }
      .tools { width: 100%; }
      .search { flex: 1; min-width: 0; }
      select { width: 140px; }
      input { width: 100%; }
      .visit { padding: 14px 6px 14px 12px; align-items: flex-start; gap: 10px; }
      .event { padding-right: 6px; }
      .stamp { display: none; }
      .compact-time { display: block; margin-top: 4px; }
    }
  `],
  template: `
    @if (store && !compact()) {
      <div class="bar">
        <div class="tabs" role="group" aria-label="Stan przeczytania">
          <button type="button" [attr.aria-pressed]="!onlyNew()" (click)="onlyNew.set(false)">Wszystkie</button>
          <button type="button" [attr.aria-pressed]="onlyNew()" (click)="onlyNew.set(true)">Nieprzeczytane ({{ store.unseen() }})</button>
        </div>
        <div class="tools">
          <label class="search"><sv-nav-icon name="search" [size]="16" />
            <input #search type="search" aria-label="Szukaj powiadomień" placeholder="Szukaj" [value]="query()" (input)="query.set(search.value)" />
          </label>
          <select #type aria-label="Rodzaj powiadomienia" [value]="kind()" (change)="kind.set(type.value)">
            <option value="">Wszystkie typy</option>
            @for (key of kinds; track key) {<option [value]="key">{{ types[key].label }}</option>}
          </select>
        </div>
      </div>
    }
    @if (inbox.failedToLoad() || store?.activityFailed()) {
      <div class="px-4 py-3 text-[13px] text-danger-ink" role="alert">
        {{ inbox.failedToLoad() ? 'Nie udało się odświeżyć zaproszeń.' : '' }}
        {{ store?.activityFailed() ? 'Nie udało się odświeżyć zdarzeń.' : '' }}
        <button type="button" class="underline" (click)="retry()">Spróbuj ponownie</button>
      </div>
    }
    @if (inbox.items().length && !onlyNew() && !kind() && !query()) {
      @if (compact()) {
        <a class="flex items-center gap-3 border-t border-line px-4 py-3 text-[13px] font-medium text-primary hover:bg-hover"
          [routerLink]="inboxLink()" (click)="follow.emit()"><svg [lucideIcon]="icons.userPlus" [size]="17" />
          Zaproszenia do zespołu ({{ inbox.items().length }})<svg class="ml-auto" [lucideIcon]="icons.chevronRight" [size]="15" /></a>
      } @else {
        <h2 class="heading">Zaproszenia do zespołu</h2>
        @for (inv of inbox.items(); track inv.id) {
          <div class="invite"><sv-invitation-card [inv]="inv" /></div>
        }
      }
    }
    @if (store) {
      @for (group of groups(); track group.day) {
        @if (!compact()) {<h2 class="heading">{{ group.day }}</h2>}
        <ul>
          @for (a of group.items; track a.id) {
            @let fresh = store.isUnread(a);
            <li class="event" [class.fresh]="fresh">
              <a class="visit" [routerLink]="link(a)" [queryParams]="a.kind === 'RETURN' ? { sprawa: a.ref } : null"
                (click)="store.markActivitySeen([a]); follow.emit()">
                <span class="flex size-9 shrink-0 items-center justify-center rounded-full" [class]="compact() ? types[a.kind].compactTint : types[a.kind].tint">
                  <sv-nav-icon [name]="types[a.kind].icon" [size]="21" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="flex items-center gap-2">
                    <span class="subject">{{ a.title }}</span>
                    @if (fresh) {<span class="dot"><span class="sr-only">Nieprzeczytane</span></span>}
                  </span>
                  <span class="detail block">{{ a.detail }}</span>
                  <span class="compact-time">{{ a.at | svDate: 'relative' }}@if (a.amountMinor !== null) { · {{ a.amountMinor | svMoney: a.currency ?? 'PLN' }} }</span>
                </span>
                @if (!compact()) {
                  <span class="stamp">
                    @if (a.amountMinor !== null) {<span class="mr-3 font-medium tabular-nums text-ink">{{ a.amountMinor | svMoney: a.currency ?? 'PLN' }}</span>}
                    <time class="min-w-24 text-right" [attr.datetime]="a.at" [title]="a.at | svDate">{{ a.at | svDate: 'relative' }}</time>
                  </span>
                }
              </a>
              @if (!compact()) {
                @let action = fresh ? 'Oznacz jako przeczytane' : 'Oznacz jako nieprzeczytane';
                <button type="button" class="mark" [title]="action" [attr.aria-label]="action + ' – ' + a.title" (click)="store.markActivitySeen([a], fresh)">
                  <svg [lucideIcon]="fresh ? icons.mailOpen : icons.mail" [size]="16" />
                </button>
              }
            </li>
          }
        </ul>
      }
    }
    @if (!groups().length && (!inbox.items().length || onlyNew() || kind() || query())) {
      @if (!inbox.failedToLoad() && !store?.activityFailed()) {
        <div class="border-t border-line text-center text-[13px] text-ink-soft">
          @if (!inbox.loaded() || store?.activity() === null) {
            <p class="px-4 py-9" role="status">Wczytywanie powiadomień…</p>
          } @else {
            @let filtered = !!(query() || kind());
            <div class="empty">
              <sv-illustration [name]="filtered ? 'search' : onlyNew() ? 'notifications-read' : 'notifications'" />
              <div role="status">
                <p class="empty-title">{{ filtered ? 'Brak pasujących powiadomień' : onlyNew() ? 'Wszystko przeczytane' : 'Jesteś na bieżąco' }}</p>
                <p class="mt-1">{{ filtered ? 'Zmień filtry lub wyszukaj inną frazę.' : onlyNew() ? 'Nie masz nieprzeczytanych powiadomień.' :
                  store ? 'Tu pojawią się nowe zdarzenia w sklepie.' : 'Nie masz oczekujących zaproszeń.' }}</p>
              </div>
              @if (filtered || onlyNew()) {
                <button type="button" class="mt-3 font-medium text-primary hover:underline" (click)="reset()">Pokaż wszystkie</button>
              }
            </div>
          }
        </div>
      }
    }
  `,
})
export class NotificationFeed {
  protected readonly store = inject(StoreContext, { optional: true });
  protected readonly inbox = inject(InvitationInbox);
  protected readonly icons = icons;
  protected readonly types = TYPES;
  protected readonly kinds = Object.keys(TYPES) as StoreActivityKind[];
  readonly compact = input(false);
  readonly follow = output<void>();
  protected readonly onlyNew = signal(false);
  protected readonly kind = signal('');
  protected readonly query = signal('');
  protected readonly inboxLink = computed(() => this.store ? ['/sklep', this.store.tenantId(), 'powiadomienia'] : ['/powiadomienia']);

  protected readonly groups = computed(() => {
    const q = this.query().trim().toLocaleLowerCase('pl');
    const items = (this.store?.activity() ?? []).filter(a =>
      (!this.onlyNew() || this.store?.isUnread(a)) && (!this.kind() || this.kind() === a.kind) &&
      (!q || [a.title, a.detail, a.number].join(' ').toLocaleLowerCase('pl').includes(q))
    ).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    if (this.compact()) return items.length ? [{ day: '', items: items.slice(0, 5) }] : [];
    const date = new Intl.DateTimeFormat('pl-PL', { timeZone: this.store?.store()?.timezone, day: 'numeric', month: 'long', year: 'numeric' });
    const days = new Map<string, StoreActivityItem[]>();
    for (const item of items) {
      const day = date.format(new Date(item.at));
      if (!days.has(day)) days.set(day, []);
      days.get(day)!.push(item);
    }
    return Array.from(days, ([day, items]) => ({ day, items }));
  });

  protected retry(): void {
    void this.inbox.refresh(true);
    void this.store?.refreshActivity();
  }

  protected reset(): void {
    this.onlyNew.set(false);
    this.kind.set('');
    this.query.set('');
  }

  protected link(a: StoreActivityItem): unknown[] {
    const base = ['/sklep', this.store!.tenantId()];
    switch (a.kind) {
      case 'ORDER': case 'PAYMENT_FAILED': return [...base, 'zamowienia', a.ref];
      case 'MESSAGE': return [...base, 'wiadomosci', a.ref];
      case 'RETURN': return [...base, 'zwroty'];
      case 'LOW_STOCK': return [...base, 'produkty', a.ref];
      default: return base;
    }
  }
}

@Component({
  selector: 'sv-notifications-page',
  imports: [NotificationFeed, DigestCard, PushCard, RouterLink, LucideDynamicIcon, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div [class]="store ? '' : 'mx-auto max-w-3xl px-4 py-8'">
      @if (!store) {<a class="mb-5 inline-flex items-center gap-2 text-sm text-primary" routerLink="/sklepy"><svg [lucideIcon]="icons.arrowLeft" [size]="16" />Moje sklepy</a>}
      <header class="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-[25px] font-semibold tracking-[-0.03em] text-ink">Powiadomienia</h1>
          <p class="mt-1 text-[13px] text-ink-muted">{{ store ? 'Ostatnie 14 dni' : 'Zaproszenia do zespołów sklepów' }}@if (store) { · Nieprzeczytane: {{ store.unseen() }} }</p>
        </div>
        <div class="flex items-center gap-2">
          <button sv-button variant="secondary" size="icon" aria-label="Odśwież powiadomienia" title="Odśwież" [disabled]="refreshing()" (click)="refresh()">
            <svg [lucideIcon]="icons.refresh" [class.animate-spin]="refreshing()" />
          </button>
          @if (store) {
            <button sv-button aria-label="Oznacz wszystkie jako przeczytane" [disabled]="!store.unseen()" (click)="store.markActivitySeen()"><svg [lucideIcon]="icons.check" /><span class="hidden sm:inline">Oznacz wszystkie jako przeczytane</span><span class="sm:hidden">Przeczytaj wszystkie</span></button>
          }
        </div>
      </header>
      <sv-push-card class="mb-4 block" />
      @if (store) {<sv-digest-card class="mb-4 block" />}
      <section class="sv-card"><sv-notification-feed /></section>
    </div>
  `,
})
export class NotificationsPage {
  protected readonly store = inject(StoreContext, { optional: true });
  private readonly inbox = inject(InvitationInbox);
  protected readonly icons = icons;
  protected readonly refreshing = signal(false);

  constructor() { void this.inbox.refresh(); }

  protected async refresh(): Promise<void> {
    this.refreshing.set(true);
    try { await Promise.all([this.inbox.refresh(true), this.store?.refreshActivity()]); }
    finally { this.refreshing.set(false); }
  }
}
