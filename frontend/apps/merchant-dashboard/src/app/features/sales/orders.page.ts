import type { IllustrationName } from '@shopivo/shared-ui';
import { SectionTabsComponent } from '../store/section-tabs';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, OrdersApi } from '@shopivo/api-client';
import { firstValueFrom } from 'rxjs';
import { ListKeysDirective, ListKeysHintComponent } from '../../shared/list-keys';
import {
  ORDER_STATUS_LABELS, Order, OrderPaymentStatus, OrderRow, OrderStatus, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS,
} from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, LoadingComponent, MoneyPipe,
  SelectComponent, SelectOption, TabOption, TabsComponent, ToastService, formatMoney, icons, plural,
} from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { ORDER_TONE, PAYMENT_TONE } from './order-tones';

const ORDERS_EMPTY: Record<string, { title: string; text: string; ill: IllustrationName }> = {
  '': { title: 'Brak zamówień', text: 'Zamówienia ze sklepu pojawią się tutaj. Możesz też dodać zamówienie telefoniczne ręcznie.', ill: 'orders' },
  NEW: { title: 'Brak nowych zamówień', text: 'Nowe zamówienia ze sklepu pojawią się tu od razu po złożeniu.', ill: 'orders-new' },
  PROCESSING: { title: 'Nic w realizacji', text: 'Tu trafiają zamówienia, które przyjmiesz do przygotowania i spakowania.', ill: 'orders-processing' },
  SHIPPED: { title: 'Brak wysłanych zamówień', text: 'Wysłane zamówienia są tu, dopóki nie dotrą do klienta — z numerem przesyłki.', ill: 'orders-shipped' },
  COMPLETED: { title: 'Brak zrealizowanych zamówień', text: 'Doręczone i zamknięte zamówienia zostają tu jako historia sprzedaży.', ill: 'orders-completed' },
  CANCELED: { title: 'Brak anulowanych zamówień', text: 'Anulowane zamówienia — zarezerwowane produkty wracają wtedy do sprzedaży.', ill: 'orders-canceled' },
};

@Component({
  selector: 'sv-orders-page',
  imports: [SectionTabsComponent, FormsModule, RouterLink, LucideDynamicIcon, CardComponent, BadgeComponent, ButtonComponent,
    AlertComponent, LoadingComponent, TabsComponent, SelectComponent, DatePipe, MoneyPipe, ListKeysDirective, ListKeysHintComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div><h1 class="text-[30px] font-semibold leading-tight tracking-[-0.04em] text-ink sm:text-[34px]">Zamówienia</h1>
        <p class="mt-1.5 text-[13px] text-ink-soft">Zarządzaj zamówieniami i śledź ich realizację.</p></div>
      @if (canWrite) {<a sv-button size="lg" routerLink="nowe"><svg [lucideIcon]="icons.plus" />Dodaj zamówienie</a>}
    </header>
    <sv-section-tabs section="zamowienia" />

    @if (showStats()) {
      <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Podsumowanie zamówień">
        @for (k of [
          { label: 'Nowe', icon: icons.orders, value: stat('newOrders'), caption: 'Czekają na realizację' },
          { label: 'W realizacji', icon: icons.shipping, value: stat('processing'), caption: 'Do wysłania' },
          { label: 'Nieopłacone', icon: icons.wallet, value: stat('unpaid'), caption: 'Oczekują na płatność' },
          { label: 'Sprzedaż 30 dni', icon: icons.dollar, value: revenue(), caption: ordersCaption() }
        ]; track k.label) {
          <section class="orders-stat min-w-0 p-4 sm:p-5">
            <div class="flex items-center justify-between gap-2"><h2 class="text-[13px] font-medium text-ink-soft">{{ k.label }}</h2>
              <span class="orders-stat-icon"><svg [lucideIcon]="k.icon" [size]="18" /></span></div>
            @if (stats.isLoading() && k.value === null) {<span class="sv-shimmer mt-2 block h-8 w-24 rounded-md"></span>}
            @else {<p class="mt-2 break-words text-[26px] font-semibold tracking-[-0.04em] tabular-nums text-ink">{{ k.value ?? '—' }}</p>}
            <p class="mt-1 text-[12px] text-ink-muted">{{ k.caption }}</p>
          </section>
        }
      </div>
    }

    <sv-card class="orders-list mt-5" [flush]="true">
      <div class="flex flex-col gap-4 border-b border-line px-4 py-4 sm:px-5">
        <sv-tabs label="Status zamówień" [tabs]="tabs" [active]="tab()" (activeChange)="tab.set($event); page.set(0)" />
        <div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div class="relative min-w-0 sm:w-80">
            <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input class="sv-input pl-9" type="search" placeholder="Numer, klient lub e-mail…" aria-label="Szukaj zamówień"
              [ngModel]="query()" (ngModelChange)="query.set($event); page.set(0)" />
          </div>
          <sv-select class="sm:w-52" [options]="paymentOptions" [value]="payment()" (valueChange)="payment.set($event || ''); page.set(0)" ariaLabel="Płatność" />
          @if (filtered()) {<button sv-button variant="ghost" size="sm" type="button" (click)="query.set(''); payment.set(''); tab.set(''); page.set(0); toggleAll(false)"><svg [lucideIcon]="icons.close" />Wyczyść filtry</button>}
          <span class="sm:ml-auto text-[12px] text-ink-muted">{{ ordersCount() }}</span>
        </div>
      </div>
      @if (rows.isLoading() && !rows.value()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (rows.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać zamówień.</sv-alert></div>
      } @else if (!rows.value()?.items?.length) {
        <div class="orders-empty">
          @if (searched()) {
            <span class="orders-search-icon" aria-hidden="true"><svg [lucideIcon]="icons.search" [size]="28" [strokeWidth]="1.5" /></span>
          } @else {
            <svg class="orders-illustration" viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="55" fill="#f3efff"/>
              <path d="M25 51 60 41 95 51 60 63Z" fill="#b73ceb"/>
              <rect x="43" y="19" width="35" height="51" rx="4" fill="white"/>
              <path d="M49 29h15M49 36h23M49 43h19" stroke="#a9a0c6" stroke-width="2.5" stroke-linecap="round"/>
              <path d="m25 51 35 12v37L25 88Z" fill="#793ef5"/>
              <path d="m60 63 35-12v37l-35 12Z" fill="#4e60f5"/>
              <path d="m25 51 35 12-10 15-35-13Z" fill="#a16bf7"/>
              <path d="m60 63 35-12 10 14-35 13Z" fill="#eb259d"/>
              <rect x="33" y="79" width="16" height="10" rx="2" fill="white" opacity=".92"/>
              <circle cx="83" cy="26" r="11" fill="#ff7656"/>
              <path d="M79 26h8M83 22v8" stroke="white" stroke-width="2" stroke-linecap="round"/>
            </svg>
          }
          <h2 class="mt-4 text-[19px] font-semibold tracking-[-0.025em] text-ink">{{ empty().title }}</h2>
          <p class="mt-1.5 max-w-sm text-[13px] leading-relaxed text-ink-soft">{{ empty().text }}</p>
          @if (searched()) {
            <button sv-button variant="secondary" class="mt-5" (click)="query.set(''); payment.set(''); page.set(0)">Wyczyść wyszukiwanie</button>
          } @else if (canWrite && !tab()) {
            <a sv-button class="mt-5" routerLink="nowe"><svg [lucideIcon]="icons.plus" />Dodaj zamówienie</a>
          }
        </div>
      } @else {
        @if (selected().size > 0 && canWrite) {
          <div class="mx-5 mt-4 flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] bg-primary-soft px-4 py-2.5 text-[13px]" role="region" aria-label="Akcje na zaznaczonych">
            <span class="font-medium text-primary-strong">Zaznaczono: {{ selected().size }}</span>
            <button type="button" class="text-[12.5px] text-ink-soft underline-offset-2 hover:underline" (click)="toggleAll(false)">Odznacz</button>
            <span class="flex-1"></span>
            <button sv-button size="sm" variant="secondary" [loading]="bulkBusy() === 'PROCESSING'" (click)="bulk('PROCESSING')">Przyjmij do realizacji</button>
            <button sv-button size="sm" variant="secondary" [loading]="bulkBusy() === 'PAID'" (click)="bulk('PAID')">Oznacz jako opłacone</button>
            <button sv-button size="sm" variant="secondary" [loading]="bulkBusy() === 'SHIPPED'" (click)="bulk('SHIPPED')">Oznacz jako wysłane</button>
            <button sv-button size="sm" variant="secondary" [loading]="bulkBusy() === 'COMPLETED'" (click)="bulk('COMPLETED')">Oznacz jako zrealizowane</button>
          </div>
        }
        <div class="sv-table-scroll" svListKeys>
          <table class="sv-table orders-table min-w-[760px]">
            <thead><tr>
              @if (canWrite) {<th scope="col" class="w-10"><input type="checkbox" class="sv-checkbox" aria-label="Zaznacz wszystkie na stronie"
                [checked]="allSelected()" [indeterminate]="selected().size > 0 && !allSelected()" (change)="toggleAll($any($event.target).checked)" /></th>}
              <th scope="col">Zamówienie</th><th scope="col">Klient</th><th scope="col">Status</th><th scope="col">Płatność</th>
              <th scope="col" class="text-right">Kwota</th><th scope="col" class="text-right">Data</th></tr></thead>
            <tbody>
              @for (o of rows.value()!.items; track o.id) {
                <tr class="cursor-pointer" data-row tabindex="0" [class.!bg-primary-soft]="selected().has(o.id)" (click)="open(o)" [attr.aria-label]="'Zamówienie #' + o.number">
                  @if (canWrite) {<td (click)="$event.stopPropagation()"><input type="checkbox" class="sv-checkbox" [attr.aria-label]="'Zaznacz zamówienie #' + o.number"
                    [checked]="selected().has(o.id)" (change)="toggle(o.id, $any($event.target).checked)" /></td>}
                  <td (mouseenter)="hover(o, $event)" (mouseleave)="unhover()">
                    <a class="font-medium text-ink hover:text-primary-strong" [routerLink]="[o.id]" (click)="$event.stopPropagation()" (focus)="hover(o, $event)" (blur)="unhover()">#{{ o.number }}</a>
                    <p class="text-[12px] text-ink-muted">{{ o.itemCount }} szt.</p>
                  </td>
                  <td><p class="text-ink">{{ o.customerName }}</p><p class="text-[12px] text-ink-muted">{{ o.email }}</p></td>
                  <td><sv-badge [tone]="orderTone[o.status]">{{ statusLabels[o.status] }}</sv-badge></td>
                  <td><sv-badge [tone]="paymentTone[o.paymentStatus]">{{ paymentLabels[o.paymentStatus] }}</sv-badge>
                    <p class="mt-0.5 text-[11px] text-ink-muted">{{ methodLabels[o.paymentMethod] }}</p></td>
                  <td class="whitespace-nowrap text-right font-medium tabular-nums">{{ o.totalMinor | svMoney: o.currency }}</td>
                  <td class="whitespace-nowrap text-right tabular-nums text-ink-muted">{{ o.createdAt | svDate }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (preview(); as pv) {
          <div class="fixed z-50 w-[320px] rounded-[14px] border border-line bg-card p-4 text-left shadow-[var(--shadow-pop)]" [style.top.px]="pv.top" [style.left.px]="pv.left" (mouseenter)="keep()" (mouseleave)="unhover()" role="tooltip">
            @if (previewOrder(); as d) {
              <p class="text-[12px] font-medium uppercase tracking-[0.05em] text-ink-muted">Zawartość</p>
              <ul class="mt-2 space-y-1.5">
                @for (it of d.items.slice(0, 5); track it.id) {
                  <li class="flex gap-2 text-[12.5px]"><span class="tabular-nums text-ink-muted">{{ it.quantity }}×</span>
                    <span class="min-w-0 flex-1 truncate text-ink">{{ it.name }}@if (it.variantTitle) {<span class="text-ink-muted"> · {{ it.variantTitle }}</span>}</span>
                    <span class="tabular-nums text-ink-soft">{{ it.lineTotalMinor | svMoney: d.currency }}</span></li>
                }
                @if (d.items.length > 5) {<li class="text-[12px] text-ink-muted">i {{ d.items.length - 5 }} więcej…</li>}
              </ul>
              <dl class="mt-3 space-y-1 border-t border-line pt-3 text-[12.5px]">
                @if (d.shippingMethodName) {<div class="flex justify-between gap-3"><dt class="text-ink-muted">Dostawa</dt><dd class="truncate text-ink">{{ d.shippingMethodName }}</dd></div>}
                @if (d.shippingAddress) {<div class="flex justify-between gap-3"><dt class="text-ink-muted">Do</dt><dd class="truncate text-ink">{{ d.shippingAddress.city }}</dd></div>}
                @if (d.customerNote) {<div class="flex justify-between gap-3"><dt class="text-ink-muted">Uwagi</dt><dd class="truncate text-ink">{{ d.customerNote }}</dd></div>}
              </dl>
            } @else {
              <p class="text-[12.5px] text-ink-muted">Wczytywanie…</p>
            }
          </div>
        }

        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4 text-[13px] text-ink-muted">
          <span class="flex items-center gap-5">{{ ordersCount() }}<sv-list-keys-hint [select]="canWrite" /></span>
          <div class="flex gap-2">
            <button sv-button size="sm" variant="secondary" [disabled]="page() === 0" (click)="page.set(page() - 1)">Poprzednia</button>
            <button sv-button size="sm" variant="secondary" [disabled]="page() + 1 >= (rows.value()?.totalPages ?? 1)" (click)="page.set(page() + 1)">Następna</button>
          </div>
        </div>
      }
    </sv-card>
  `,
})
export class OrdersPage {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(OrdersApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly statusLabels = ORDER_STATUS_LABELS;
  protected readonly paymentLabels = PAYMENT_STATUS_LABELS;
  protected readonly methodLabels = PAYMENT_METHOD_LABELS;
  protected readonly orderTone = ORDER_TONE;
  protected readonly paymentTone = PAYMENT_TONE;
  protected readonly canWrite = this.ctx.can('ORDERS_WRITE');

  protected readonly tabs: TabOption[] = [{ id: '', label: 'Wszystkie' },
    ...(['NEW', 'PROCESSING', 'SHIPPED', 'COMPLETED', 'CANCELED'] as OrderStatus[]).map((s) => ({ id: s, label: ORDER_STATUS_LABELS[s] }))];
  protected readonly paymentOptions: SelectOption[] = [{ value: '', label: 'Każda płatność' },
    ...(['UNPAID', 'PAID', 'REFUNDED'] as OrderPaymentStatus[]).map((s) => ({ value: s, label: PAYMENT_STATUS_LABELS[s] }))];

  protected readonly tab = signal('');
  protected readonly query = signal('');
  protected readonly payment = signal('');
  protected readonly page = signal(0);

  protected readonly stats = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.stats(params) });
  protected readonly rows = rxResource({
    params: () => ({ t: this.ctx.tenantId(), q: this.query(), status: (this.tab() || null) as OrderStatus | null,
      paymentStatus: (this.payment() || null) as OrderPaymentStatus | null, page: this.page() }),
    stream: ({ params }) => this.api.orders(params.t, params),
  });

  protected readonly filtered = computed(() => !!this.tab() || !!this.query().trim() || !!this.payment());
  /** Search or payment filter: "no results"; a status tab: what that tab is for. */
  protected readonly searched = computed(() => !!this.query().trim() || !!this.payment());
  protected readonly empty = computed(() => this.searched() ? { title: 'Brak wyników', text: 'Zmień wyszukiwanie lub filtr płatności.', ill: 'orders' as IllustrationName } : ORDERS_EMPTY[this.tab()] ?? ORDERS_EMPTY['']);
  protected readonly revenue = computed(() => (this.stats.value() ? formatMoney(this.stats.value()!.revenue30dMinor) : null));
  protected readonly ordersCaption = computed(() => (this.stats.value() ? plural(this.stats.value()!.orders30d, 'zamówienie', 'zamówienia', 'zamówień') : ''));

  protected ordersCount(): string {
    return plural(this.rows.value()?.totalItems ?? 0, 'zamówienie', 'zamówienia', 'zamówień');
  }

  /** A store with no orders yet shows no row of zeros — the list's own empty state says what comes next. */
  protected readonly showStats = computed(() => {
    const s = this.stats.value();
    return this.stats.isLoading() || !s || s.newOrders + s.processing + s.unpaid + s.orders30d > 0 || (this.rows.value()?.totalItems ?? 1) > 0;
  });

  protected stat(key: 'newOrders' | 'processing' | 'unpaid'): string | null {
    const s = this.stats.value();
    return s ? String(s[key]) : null;
  }

  /** Ticked orders (this page) and bulk actions on them — each order goes through the same rules as on its own page. */
  protected readonly selected = signal(new Set<string>());
  protected readonly bulkBusy = signal<'PROCESSING' | 'PAID' | 'SHIPPED' | 'COMPLETED' | null>(null);
  protected readonly allSelected = computed(() => {
    const items = this.rows.value()?.items ?? [];
    return items.length > 0 && items.every((o) => this.selected().has(o.id));
  });

  protected toggle(id: string, on: boolean): void {
    const next = new Set(this.selected());
    if (on) next.add(id); else next.delete(id);
    this.selected.set(next);
  }

  protected toggleAll(on: boolean): void {
    this.selected.set(on ? new Set((this.rows.value()?.items ?? []).map((o) => o.id)) : new Set());
  }

  protected async bulk(action: 'PROCESSING' | 'PAID' | 'SHIPPED' | 'COMPLETED'): Promise<void> {
    const ids = [...this.selected()];
    const rows = (this.rows.value()?.items ?? []).filter((o) => ids.includes(o.id));
    const t = this.ctx.tenantId();
    this.bulkBusy.set(action);
    const failed: string[] = [];
    let done = 0;
    for (const row of rows) {
      try {
        const o = await firstValueFrom(this.api.order(t, row.id));
        if (action === 'PAID') await firstValueFrom(this.api.markPaid(t, o.id, o.version));
        else await firstValueFrom(this.api.changeStatus(t, o.id, action, o.version));
        done++;
      } catch (e) {
        failed.push(`#${row.number}: ${ApiError.from(e).message}`);
      }
    }
    this.bulkBusy.set(null);
    this.selected.set(new Set());
    this.rows.reload();
    this.stats.reload();
    if (done) this.toast.success(`Zmieniono ${plural(done, 'zamówienie', 'zamówienia', 'zamówień')}.`);
    if (failed.length) this.toast.error(`Nie zmieniono ${failed.length}: ${failed.slice(0, 3).join(' · ')}${failed.length > 3 ? '…' : ''}`);
  }

  /** Hover preview of an order's contents (fetched once per order, after a short pause). */
  protected readonly preview = signal<{ id: string; top: number; left: number } | null>(null);
  private readonly details = signal<Record<string, Order>>({});
  protected readonly previewOrder = computed(() => (this.preview() ? this.details()[this.preview()!.id] ?? null : null));
  private hoverTimer: ReturnType<typeof setTimeout> | null = null;

  protected hover(o: OrderRow, e: Event): void {
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
    const cell = (e.currentTarget as HTMLElement).closest('td') ?? (e.currentTarget as HTMLElement);
    const r = cell.getBoundingClientRect();
    // below the cell, or above it near the bottom of the window
    const top = r.bottom + 220 > window.innerHeight ? Math.max(8, r.top - 228) : r.bottom - 4;
    this.hoverTimer = setTimeout(() => {
      this.preview.set({ id: o.id, top, left: Math.max(8, r.left + 8) });
      if (!this.details()[o.id]) {
        firstValueFrom(this.api.order(this.ctx.tenantId(), o.id))
          .then((d) => this.details.update((all) => ({ ...all, [o.id]: d })))
          .catch(() => this.preview.set(null));
      }
    }, 350);
  }

  protected unhover(): void {
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
    // a moment to move the pointer onto the preview itself
    this.hoverTimer = setTimeout(() => this.preview.set(null), 120);
  }

  protected keep(): void {
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
  }

  protected open(o: OrderRow): void {
    void this.router.navigate(['/sklep', this.ctx.tenantId(), 'zamowienia', o.id]);
  }
}
