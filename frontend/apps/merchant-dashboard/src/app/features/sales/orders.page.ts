import type { IllustrationName } from '@shopivo/shared-ui';
import { SectionTabsComponent } from '../store/section-tabs';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, OrdersApi } from '@shopivo/api-client';
import { firstValueFrom } from 'rxjs';
import { ListKeysDirective, ListKeysHintComponent } from '../../shared/list-keys';
import {
  ORDER_STATUS_LABELS, Order, OrderPaymentStatus, OrderRow, OrderStatus, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS,
} from '@shopivo/shared-models';
import { DialogComponent, PagerComponent,
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, EmptyStateComponent, LoadingComponent, MenuComponent, MenuItemComponent, MoneyPipe,
  PageHeaderComponent, SelectComponent, SelectOption, StatCardComponent, TabOption, TabsComponent, ToastService, formatMoney, icons, plural, rxResource } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { ORDER_TONE, PAYMENT_TONE } from './order-tones';

type BatchAction = 'PROCESSING' | 'PAID' | 'SHIPPED' | 'COMPLETED';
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
  imports: [DialogComponent, PagerComponent, MenuComponent, MenuItemComponent, SectionTabsComponent, FormsModule, RouterLink, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent,
    AlertComponent, LoadingComponent, EmptyStateComponent, TabsComponent, SelectComponent, StatCardComponent, DatePipe, MoneyPipe, ListKeysDirective, ListKeysHintComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Zamówienia" class="max-sm:!flex-row max-sm:items-center max-sm:justify-between">
      @if (canWrite) {<a sv-button routerLink="nowe" aria-label="Dodaj zamówienie"><svg [lucideIcon]="icons.plus" /><span class="sm:hidden">Dodaj</span><span class="max-sm:hidden">Dodaj zamówienie</span></a>}
    </sv-page-header>
    <sv-section-tabs section="zamowienia" />

    @if (showStats()) {
      <button type="button" class="sv-card mt-4 flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 text-left sm:hidden"
        [attr.aria-expanded]="statsExpanded()" aria-controls="order-stats" (click)="statsExpanded.set(!statsExpanded())">
        <span class="text-[12px] text-ink-soft">Wartość zamówień · 30 dni</span>
        <span class="flex items-center gap-2 font-semibold tabular-nums [overflow-wrap:anywhere]">
          {{ revenue() ?? '—' }} <svg [lucideIcon]="icons.chevronDown" [size]="16" [class.rotate-180]="statsExpanded()" />
        </span>
      </button>
      <div id="order-stats" class="mt-3 grid gap-3 sm:mt-6 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4" [class]="statsExpanded() ? '' : 'max-sm:hidden'">
        @if (ordersCaption()) {<p class="px-1 text-[13px] text-ink-soft sm:hidden">Ostatnie 30 dni · {{ ordersCaption() }}</p>}
        <sv-stat-card [loading]="stats.isLoading()" label="Nowe" icon="orders" tone="violet" [value]="stat('newOrders')" caption="Czekają na realizację" />
        <sv-stat-card [loading]="stats.isLoading()" label="W realizacji" icon="shipping" tone="blue" [value]="stat('processing')" caption="Do wysłania" />
        <sv-stat-card [loading]="stats.isLoading()" label="Nieopłacone" icon="alert" tone="orange" [value]="stat('unpaid')" caption="Bez pobrań i anulowanych" />
        <sv-stat-card class="max-sm:!hidden" [loading]="stats.isLoading()" label="Wartość zamówień · 30 dni" icon="dollar" tone="green" [value]="revenue()" [caption]="ordersCaption()" />
      </div>
    }

    <div class="mt-3 flex flex-wrap gap-1 sm:mt-4 sm:gap-2" aria-label="Kolejki zamówień" role="group">
      @for (q of queues; track q.id) {
        <button type="button" class="rounded-full border border-line px-1.5 py-2 text-[11.5px] min-[360px]:px-2.5 min-[360px]:text-[12px] sm:px-3 sm:py-1.5 sm:text-[13px] font-medium hover:bg-hover"
          [class.bg-primary-soft]="queue() === q.id" [class.text-primary-strong]="queue() === q.id"
          [attr.aria-pressed]="queue() === q.id" (click)="setQueue(q.id)">
          <span class="sm:hidden">{{ q.short }}</span><span class="max-sm:hidden">{{ q.label }}</span>
          @if (q.id && stats.value(); as st) { · {{ q.id === 'PREPAYMENT' ? st.unpaid : st.refundDue ?? 0 }} }
        </button>
      }
    </div>
    @if (queue() === 'REFUND_DUE') {
      <p class="mt-2 text-[13px] text-ink-soft">Anulowane zamówienia z wpłatą. Otwórz zamówienie, sprawdź historię operatora i rozlicz pozostałą kwotę.</p>
    }
    @if (failures().length) {
      <section class="sv-card mt-4 p-4 text-[13px]" role="alert">
        <h2 class="font-semibold">Wymagają sprawdzenia ({{ failures().length }})</h2>
        <ul class="my-2 max-h-52 space-y-1 overflow-auto">
          @for (f of failures(); track f.row.id) {
            <li><a class="sv-link" [routerLink]="[f.row.id]">#{{ f.row.number }}</a> · {{ f.message }}</li>
          }
        </ul>
        <button type="button" class="sv-link" (click)="failures.set([])">Zamknij raport</button>
      </section>
    }
    <sv-card class="mt-4" [flush]="true">
      <div class="flex flex-col gap-2 px-3 pt-3 sm:gap-3 sm:px-5 sm:pt-5">
        <sv-tabs class="flex-wrap max-sm:[&_button]:px-2 max-sm:[&_button]:text-[12px]" label="Status zamówień" [panels]="false" [tabs]="tabs" [active]="tab()" (activeChange)="tab.set($event); resetList()" />
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div class="relative sm:w-80">
            <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input class="sv-input pl-9" type="search" placeholder="Numer, klient lub e-mail…" aria-label="Szukaj zamówień"
              [ngModel]="query()" (ngModelChange)="query.set($event); resetList()" />
          </div>
          <sv-select class="sm:w-56" [options]="paymentOptions" [value]="payment()" (valueChange)="payment.set($event || ''); resetList()" ariaLabel="Płatność" />
        </div>
      </div>
      @if (rows.isLoading() && !rows.value()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (rows.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać zamówień.</sv-alert></div>
      } @else if (!rows.value()?.items?.length) {
        <sv-empty-state icon="orders" [illustration]="searched() ? undefined : empty().ill" [title]="empty().title" [description]="empty().text" />
      } @else {
        @if (selected().size > 0 && canWrite) {
          <div class="mx-5 mt-4 flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] bg-primary-soft px-4 py-2.5 text-[13px]" role="region" aria-label="Akcje na zaznaczonych">
            <span class="font-medium text-primary-strong">Zaznaczono łącznie: {{ selected().size }}</span>
            <button type="button" class="text-[12.5px] text-ink-soft underline-offset-2 hover:underline" (click)="clearSelected()">Odznacz</button>
            <span class="flex-1"></span>
            <button sv-button size="sm" variant="secondary" [loading]="bulkBusy() === 'PROCESSING'" (click)="bulk('PROCESSING')">Przyjmij do realizacji</button>
            <button sv-button size="sm" variant="secondary" [loading]="bulkBusy() === 'PAID'" (click)="bulk('PAID')">Oznacz jako opłacone</button>
            <button sv-button size="sm" variant="secondary" [loading]="bulkBusy() === 'SHIPPED'" (click)="bulk('SHIPPED')">Oznacz jako wysłane</button>
            <button sv-button size="sm" variant="secondary" [loading]="bulkBusy() === 'COMPLETED'" (click)="bulk('COMPLETED')">Oznacz jako zrealizowane</button>
          </div>
        }
        <div class="sv-table-scroll mx-3 my-2 sm:mx-5 sm:my-3" svListKeys>
          <table class="sv-table sv-table--cards min-w-[860px]">
            <thead><tr>
              @if (canWrite) {<th scope="col" data-card="all"><label><input type="checkbox" class="sv-checkbox" aria-label="Zaznacz wszystkie na stronie"
                [checked]="allSelected()" [indeterminate]="selected().size > 0 && !allSelected()" (change)="toggleAll($any($event.target).checked)" /><span>Zaznacz wszystkie na stronie</span></label></th>}
              <th scope="col">Zamówienie</th><th scope="col">Klient</th><th scope="col">Status</th><th scope="col">Płatność</th>
              <th scope="col" class="text-right">Kwota</th><th scope="col" class="text-right">Data</th><th scope="col" class="w-12"><span class="sr-only">Akcje</span></th></tr></thead>
            <tbody>
              @for (o of rows.value()!.items; track o.id) {
                <tr class="cursor-pointer" data-row tabindex="0" [class.!bg-primary-soft]="selected().has(o.id)" (click)="open(o)" [attr.aria-label]="'Zamówienie #' + o.number">
                  @if (canWrite) {<td data-card="select" (click)="$event.stopPropagation()"><label><input type="checkbox" class="sv-checkbox" [attr.aria-label]="'Zaznacz zamówienie #' + o.number"
                    [checked]="selected().has(o.id)" (change)="toggle(o, $any($event.target).checked)" /></label></td>}
                  <td data-card="number" (mouseenter)="hover(o, $event)" (mouseleave)="unhover()">
                    <a class="font-medium text-ink hover:text-primary-strong" [routerLink]="[o.id]" (click)="$event.stopPropagation()" (focus)="hover(o, $event)" (blur)="unhover()">#{{ o.number }}</a>
                    <p class="text-[12px] text-ink-muted">{{ o.itemCount }} szt.</p>
                  </td>
                  <td data-card="full"><p class="text-ink">{{ o.customerName }}</p><p class="text-[12px] text-ink-muted">{{ o.email }}</p></td>
                  <td><sv-badge [tone]="orderTone[o.status]">{{ statusLabels[o.status] }}</sv-badge></td>
                  <td><sv-badge [tone]="paymentTone[o.paymentStatus]">{{ queue() === 'REFUND_DUE' ? 'Do rozliczenia' : paymentLabels[o.paymentStatus] }}</sv-badge>
                    <p class="mt-0.5 text-[11px] text-ink-muted">{{ methodLabels[o.paymentMethod] }}</p></td>
                  <td data-card="amount" class="whitespace-nowrap text-right font-medium tabular-nums">{{ o.totalMinor | svMoney: o.currency }}</td>
                  <td class="whitespace-nowrap text-right tabular-nums text-ink-muted" data-card="full">{{ o.createdAt | svDate: 'datetime': zone() }}</td>
                  <td class="text-right" data-card="actions" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
                    <sv-menu floating [label]="'Akcje: zamówienie #' + o.number" triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-hover hover:text-ink">
                      <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
                      <a sv-menu-item [routerLink]="[o.id]"><svg [lucideIcon]="icons.eye" />Otwórz</a>
                      @if (canWrite) {
                        @if (o.status === 'NEW') {<button sv-menu-item type="button" (click)="rowAction(o, 'PROCESSING')"><svg [lucideIcon]="icons.box" />Przyjmij do realizacji</button>}
                        @if (o.paymentStatus === 'UNPAID' && o.status !== 'CANCELED') {<button sv-menu-item type="button" (click)="rowAction(o, 'PAID')"><svg [lucideIcon]="icons.check" />Oznacz jako opłacone</button>}
                        @if (o.status === 'NEW' || o.status === 'PROCESSING') {<button sv-menu-item type="button" (click)="rowAction(o, 'SHIPPED')"><svg [lucideIcon]="icons.shipping" />Oznacz jako wysłane</button>}
                        @if (o.status === 'SHIPPED') {<button sv-menu-item type="button" (click)="rowAction(o, 'COMPLETED')"><svg [lucideIcon]="icons.check" />Oznacz jako zrealizowane</button>}
                      }
                      <a sv-menu-item [href]="'mailto:' + o.email + '?subject=' + mailSubject(o)"><svg [lucideIcon]="icons.mail" />Napisz do klienta</a>
                      <button sv-menu-item type="button" (click)="copyNumber(o)"><svg [lucideIcon]="icons.copy" />Kopiuj numer</button>
                    </sv-menu>
                  </td>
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

        <sv-pager [(page)]="page" [totalPages]="rows.value()?.totalPages ?? 1">{{ ordersCount() }}<sv-list-keys-hint [select]="canWrite" /></sv-pager>
      }
    </sv-card>
    @if (pending(); as batch) {
      <sv-dialog [open]="true" [heading]="actions[batch.action]" (closed)="pending.set(null)">
        <p class="text-[14px]">Wybrane zamówienia ze wszystkich stron: <b>{{ batch.rows.length }}</b></p>
        @if (batch.action === 'SHIPPED') {
          <p class="mt-2 text-[13px]">Zostanie rozliczony stan magazynu. Klienci otrzymają powiadomienia o wysyłce.</p>
        }
        @if (batch.unpaid && (batch.action === 'SHIPPED' || batch.action === 'PROCESSING')) {
          <sv-alert class="mt-3 block" tone="warning">Bez potwierdzonej wpłaty: {{ batch.unpaid }}. Pobrania są liczone osobno. Po przyjęciu do realizacji automatyczne anulowanie nie działa.</sv-alert>
        }
        <ul class="my-3 max-h-60 divide-y divide-line overflow-auto text-[13px]">
          @for (row of batch.rows; track row.id) {
            <li class="flex flex-wrap justify-between gap-2 py-2">
              <strong>#{{ row.number }}</strong>
              <span>{{ methodLabels[row.paymentMethod] }} · {{ paymentLabels[row.paymentStatus] }}</span>
              <span>{{ row.totalMinor | svMoney: row.currency }}</span>
            </li>
          }
        </ul>
        <ng-container dialog-actions>
          <button type="button" sv-button variant="secondary" (click)="pending.set(null)">Wróć</button>
          <button type="button" sv-button (click)="confirmBatch(batch.rows, batch.action)">{{ actions[batch.action] }} ({{ batch.rows.length }})</button>
        </ng-container>
      </sv-dialog>
    }
  `,
})
export class OrdersPage {
  private readonly presetSearch = effect(() => {
    const q = this.szukaj();
    if (q) untracked(() => { this.query.set(q); this.page.set(0); });
  });
  /** `?status=` / `?platnosc=` (links from the overview's to-do list) open the list already filtered. */
  private readonly presetFilters = effect(() => {
    const st = this.status(), pay = this.platnosc();
    untracked(() => {
      if (st && st in ORDER_STATUS_LABELS) this.tab.set(st);
      if (pay && pay in PAYMENT_STATUS_LABELS) this.payment.set(pay);
      if (st || pay) this.page.set(0);
    });
  });
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(OrdersApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly zone = computed(() => this.ctx.store()?.timezone ?? 'Europe/Warsaw');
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
  /** `?szukaj=` (links from a customer or a message) fills the search box. */
  readonly szukaj = input<string>();
  readonly status = input<string>();
  readonly platnosc = input<string>();
  readonly kolejka = input<string>();
  protected readonly queues = [
    { id: '', label: 'Wszystkie zamówienia', short: 'Wszystkie' },
    { id: 'PREPAYMENT', label: 'Czekają na przedpłatę', short: 'Przedpłata' },
    { id: 'REFUND_DUE', label: 'Anulowane do rozliczenia', short: 'Do rozliczenia' },
  ];
  protected readonly queue = signal('');
  private readonly queuePreset = effect(() => {
    const value = this.kolejka();
    if (value && this.queues.some((q) => q.id === value)) untracked(() => this.setQueue(value));
  });

  protected setQueue(value: string): void {
    this.queue.set(value);
    this.tab.set('');
    this.payment.set('');
    this.query.set('');
    this.resetList();
  }

  protected resetList(): void {
    this.clearSelected();
    this.page.set(0);
  }
  protected readonly query = signal('');
  protected readonly payment = signal('');
  protected readonly page = signal(0);

  protected readonly statsExpanded = signal(false);
  protected readonly stats = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.stats(params) });
  protected readonly rows = rxResource({
    params: () => ({ t: this.ctx.tenantId(), q: this.query(), queue: this.queue(), status: (this.tab() || null) as OrderStatus | null,
      paymentStatus: (this.payment() || null) as OrderPaymentStatus | null, page: this.page() }),
    stream: ({ params }) => this.api.orders(params.t, params),
  });

  protected readonly filtered = computed(() => !!this.tab() || !!this.query().trim() || !!this.payment());
  /** Search or payment filter: "no results"; a status tab: what that tab is for. */
  protected readonly searched = computed(() => !!this.queue() || !!this.query().trim() || !!this.payment());
  protected readonly empty = computed(() => this.searched() ? { title: 'Brak wyników', text: 'Zmień wyszukiwanie lub filtr płatności.', ill: 'orders' as IllustrationName } : ORDERS_EMPTY[this.tab()] ?? ORDERS_EMPTY['']);
  protected readonly revenue = computed(() => (this.stats.value() ? formatMoney(this.stats.value()!.revenue30dMinor, this.stats.value()!.currency) : null));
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
  protected readonly selected = signal(new Map<string, OrderRow>());
  protected readonly actions: Record<BatchAction, string> = {
    PROCESSING: 'Przyjmij do realizacji', PAID: 'Oznacz jako opłacone', SHIPPED: 'Oznacz jako wysłane', COMPLETED: 'Oznacz jako zrealizowane',
  };
  protected readonly pending = signal<{ rows: OrderRow[]; action: BatchAction; unpaid: number } | null>(null);
  protected readonly failures = signal<{ row: OrderRow; message: string }[]>([]);
  protected readonly bulkBusy = signal<'PROCESSING' | 'PAID' | 'SHIPPED' | 'COMPLETED' | null>(null);
  protected readonly allSelected = computed(() => {
    const items = this.rows.value()?.items ?? [];
    return items.length > 0 && items.every((o) => this.selected().has(o.id));
  });

  protected toggle(row: OrderRow, on: boolean): void {
    const next = new Map(this.selected());
    if (on) next.set(row.id, row); else next.delete(row.id);
    this.selected.set(next);
  }

  protected toggleAll(on: boolean): void {
    const next = new Map(this.selected());
    for (const row of this.rows.value()?.items ?? []) {
      if (on) next.set(row.id, row); else next.delete(row.id);
    }
    this.selected.set(next);
  }

  protected clearSelected(): void { this.selected.set(new Map()); }

  private prepare(rows: OrderRow[], action: BatchAction): void {
    if (!rows.length || this.bulkBusy()) return;
    this.pending.set({ rows, action, unpaid: rows.filter((o) => o.paymentMethod !== 'COD' && o.paymentStatus === 'UNPAID').length });
  }

  protected confirmBatch(rows: OrderRow[], action: BatchAction): void {
    this.pending.set(null);
    void this.apply(rows, action);
  }

  protected rowAction(o: OrderRow, action: 'PROCESSING' | 'PAID' | 'SHIPPED' | 'COMPLETED'): void {
    this.prepare([o], action);
  }

  protected mailSubject(o: OrderRow): string {
    return encodeURIComponent(`Zamówienie #${o.number}`);
  }

  protected async copyNumber(o: OrderRow): Promise<void> {
    try {
      await navigator.clipboard.writeText(String(o.number));
      this.toast.success(`Skopiowano numer #${o.number}.`);
    } catch {
      this.toast.error('Nie udało się skopiować numeru.');
    }
  }

  protected async bulk(action: 'PROCESSING' | 'PAID' | 'SHIPPED' | 'COMPLETED'): Promise<void> {
    this.prepare([...this.selected().values()], action);
  }

  private async apply(rows: OrderRow[], action: 'PROCESSING' | 'PAID' | 'SHIPPED' | 'COMPLETED'): Promise<void> {
    const t = this.ctx.tenantId();
    this.bulkBusy.set(action);
    const failed: { row: OrderRow; message: string }[] = [];
    let done = 0;
    for (const row of rows) {
      try {
        const o = await firstValueFrom(this.api.order(t, row.id));
        if (o.status !== row.status || o.paymentStatus !== row.paymentStatus || o.totalMinor !== row.totalMinor) {
          failed.push({ row, message: 'Dane zmieniły się. Sprawdź bieżący stan zamówienia.' });
          continue;
        }
        if (action === 'PAID') await firstValueFrom(this.api.markPaid(t, o.id, o.version));
        else await firstValueFrom(this.api.changeStatus(t, o.id, action, o.version));
        done++;
      } catch (e) {
        failed.push({ row, message: ApiError.from(e).message });
      }
    }
    this.bulkBusy.set(null);
    this.failures.set(failed);
    const remaining = new Map(this.selected());
    for (const row of rows) remaining.delete(row.id);
    this.selected.set(remaining);
    this.rows.reload();
    this.stats.reload();
    if (done) this.toast.success(`Zmieniono ${plural(done, 'zamówienie', 'zamówienia', 'zamówień')}.`);
    if (failed.length) this.toast.error(`Nie zmieniono ${failed.length} zamówień. Sprawdź raport nad listą.`);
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
