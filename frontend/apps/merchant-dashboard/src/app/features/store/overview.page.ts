import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  CatalogApi, ContentApi, OnlinePaymentsApi, OrdersApi, ReturnsApi, ReviewsApi, SessionStore, StorefrontAdminApi, TenantApi,
} from '@shopivo/api-client';
import { DailySales, ORDER_STATUS_LABELS, OrderStatus } from '@shopivo/shared-models';
import {
  BadgeComponent, BadgeTone, ButtonComponent, ChartSeries, DatePipe, IconName, LineChartComponent, MoneyPipe, formatMoney, icons, plural,
} from '@shopivo/shared-ui';
import { catchError, of } from 'rxjs';
import { StoreContext } from './store-context';
import { StorePublicationComponent } from '../storefront/store-publication';

interface SetupStep {
  id: string;
  icon: IconName;
  title: string;
  text: string;
  action: string;
  link: string | unknown[];
  done: boolean;
}

interface Todo { icon: IconName; label: string; count: number; link: unknown[]; tone: 'warn' | 'plain' }

type Metric = 'revenue' | 'orders' | 'aov' | 'todo';

/** "+12%", "−5%", "nowe" (nothing before) — compared with the previous period of the same length. */
function change(now: number, before: number, known: boolean): { tone: 'up' | 'down' | 'flat'; text: string } | null {
  if (!known) return null;
  if (before === 0) return now === 0 ? { tone: 'flat', text: '0%' } : { tone: 'up', text: 'nowe' };
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? { tone: 'flat', text: '0%' } : { tone: pct > 0 ? 'up' : 'down', text: `${Math.abs(pct)}%` };
}


const DAY = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
const ORDER_TONE: Record<OrderStatus, BadgeTone> = {
  NEW: 'info', PROCESSING: 'warning', SHIPPED: 'violet', COMPLETED: 'success', CANCELED: 'neutral',
};

/**
 * Store home: setup guide until the store is ready, 30-day performance with one chart, the to-do list (only real
 * counts) and the latest orders and stock alerts. Widgets the role cannot read are left out.
 */
@Component({
  selector: 'sv-overview-page',
  imports: [RouterLink, LucideDynamicIcon, StorePublicationComponent, LineChartComponent, BadgeComponent, ButtonComponent, DatePipe, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="text-[13px] font-medium text-ink-muted first-letter:uppercase"><time [attr.datetime]="isoToday">{{ today }}</time></p>
        <h1 class="mt-1 text-[24px] font-semibold tracking-[-0.02em] text-ink">{{ greeting() }}{{ firstName() ? ', ' + firstName() : '' }}</h1>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        @if (canOrders) {
          <div class="inline-flex rounded-[10px] bg-canvas p-0.5" role="radiogroup" aria-label="Okres">
            @for (p of periods; track p.days) {
              <button type="button" role="radio" [attr.aria-checked]="days() === p.days" (click)="days.set(p.days)"
                class="h-8 rounded-[8px] px-3 text-[13px] font-medium transition-colors"
                [class]="days() === p.days ? 'bg-card text-ink shadow-[var(--shadow-card)]' : 'text-ink-soft hover:text-ink'">{{ p.label }}</button>
            }
          </div>
        }
        @if (canProducts) {<a sv-button size="sm" [routerLink]="['/sklep', ctx.tenantId(), 'produkty', 'nowy']"><svg [lucideIcon]="icons.plus" />Dodaj produkt</a>}
      </div>
    </header>

    <sv-store-publication />

    <!-- Setup guide -->
    @if (showGuide()) {
      <section class="sv-card mt-6 overflow-hidden" aria-labelledby="guide-h">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
          <div class="min-w-[240px] flex-1">
            <h2 id="guide-h" class="text-[15px] font-semibold text-ink">Przewodnik konfiguracji</h2>
            <p class="mt-0.5 text-[13px] text-ink-soft">Kilka kroków, po których sklep jest gotowy do sprzedaży.</p>
          </div>
          <div class="flex w-full items-center gap-3 sm:w-auto">
            <span class="text-[12.5px] font-medium tabular-nums text-ink-soft">{{ doneCount() }} z {{ steps().length }} ukończonych</span>
            <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-canvas sm:w-28 sm:flex-none" role="progressbar" [attr.aria-valuenow]="doneCount()"
              aria-valuemin="0" [attr.aria-valuemax]="steps().length" aria-label="Postęp konfiguracji">
              <span class="block h-full rounded-full bg-night transition-[width]" [style.width.%]="(doneCount() / steps().length) * 100"></span>
            </span>
            <button type="button" class="rounded-full p-1.5 text-ink-muted hover:bg-hover hover:text-ink" [attr.aria-expanded]="guideOpen()"
              aria-controls="guide-steps" [attr.aria-label]="guideOpen() ? 'Zwiń przewodnik' : 'Rozwiń przewodnik'" (click)="guideOpen.set(!guideOpen())">
              <svg [lucideIcon]="icons.chevronDown" [size]="18" class="transition-transform" [class.rotate-180]="guideOpen()" /></button>
          </div>
        </div>
        @if (guideOpen()) {
          <ol id="guide-steps" class="border-t border-line p-2">
            @for (s of visibleSteps(); track s.id) {
              @let open = openStep() === s.id;
              <li class="rounded-[12px] transition-colors" [class.bg-canvas]="open">
                <button type="button" class="flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left hover:bg-hover"
                  [class.hover:bg-transparent]="open" [attr.aria-expanded]="open" (click)="openStep.set(open ? null : s.id)">
                  <span class="flex size-[22px] shrink-0 items-center justify-center rounded-full"
                    [class]="s.done ? 'bg-night text-neon' : 'border-[1.5px] border-dashed border-[#B5B9B1]'">
                    @if (s.done) {<svg [lucideIcon]="icons.check" [size]="13" [strokeWidth]="3" />}
                  </span>
                  <span class="flex-1 text-[13.5px]" [class]="s.done && !open ? 'text-ink-muted' : 'font-medium text-ink'">{{ s.title }}
                    <span class="sr-only">{{ s.done ? '(ukończone)' : '' }}</span></span>
                </button>
                @if (open) {
                  <div class="flex items-start gap-5 px-3 pb-4 pl-[46px]">
                    <div class="min-w-0 flex-1">
                      <p class="max-w-xl text-[13px] leading-[1.6] text-ink-soft">{{ s.text }}</p>
                      <a sv-button size="sm" class="mt-3" [variant]="s.done ? 'secondary' : 'primary'" [routerLink]="s.link">{{ s.done ? 'Zobacz' : s.action }}</a>
                    </div>
                    <span class="hidden size-[72px] shrink-0 items-center justify-center rounded-[18px] bg-card text-ink shadow-[0_1px_0_rgba(15,18,16,0.06),0_8px_20px_-12px_rgba(15,18,16,0.25)] sm:flex" aria-hidden="true">
                      <svg [lucideIcon]="icons[s.icon]" [size]="28" [strokeWidth]="1.5" />
                    </span>
                  </div>
                }
              </li>
            }
          </ol>
          @if (doneCount() && !showDone()) {
            <button type="button" class="flex w-full items-center gap-2 border-t border-line px-5 py-2.5 text-[12.5px] font-medium text-ink-soft hover:bg-hover hover:text-ink" (click)="showDone.set(true)">
              <svg [lucideIcon]="icons.check" [size]="14" />Pokaż ukończone ({{ doneCount() }})</button>
          }
        }
      </section>
    }

    <!-- Key figures of the period, each compared with the period before -->
    @if (canOrders) {
      <div class="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4" role="tablist" aria-label="Wskaźnik na wykresie">
        @for (k of kpis(); track k.id) {
          <button type="button" role="tab" [attr.aria-selected]="metric() === k.id" (click)="k.id === 'todo' ? openOrders() : metric.set(k.id)"
            class="sv-card group relative min-w-0 overflow-hidden p-4 text-left transition-shadow"
             [class]="metric() === k.id ? 'ring-[1.5px] ring-ink' : 'hover:shadow-[var(--shadow-card),0_6px_16px_-10px_rgba(15,18,16,0.25)]'">
            <span class="block truncate text-[12.5px] font-medium text-ink-soft">{{ k.label }}</span>
            @if (daily.isLoading() && !daily.hasValue()) {
              <span class="sv-shimmer mt-2 block h-7 w-28 rounded-[6px]"></span>
              <span class="sv-shimmer mt-2 block h-4 w-20 rounded-[6px]"></span>
            } @else {
              <span class="mt-1 block truncate text-[24px] font-semibold tabular-nums tracking-[-0.02em] text-ink">{{ k.value }}</span>
              <span class="mt-1 flex items-center gap-1.5 text-[12px]">
                @if (k.id === 'todo') {
                  <span class="truncate text-ink-muted">{{ k.change?.text }}</span>
                } @else if (k.change; as c) {
                  <span class="inline-flex items-center gap-0.5 rounded-full px-1.5 py-px font-semibold tabular-nums"
                    [class]="c.tone === 'up' ? 'bg-success-soft text-success-ink' : c.tone === 'down' ? 'bg-danger-soft text-danger-ink' : 'bg-canvas text-ink-soft'">
                    @if (c.tone !== 'flat') {<svg [lucideIcon]="c.tone === 'up' ? icons.arrowUp : icons.arrowDown" [size]="12" [strokeWidth]="2.5" />}{{ c.text }}</span>
                }
                @if (k.id !== 'todo') {<span class="truncate text-ink-muted">vs poprzednie {{ periodLabel() }}</span>}
              </span>
            }
          </button>
        }
      </div>
    }

    <div class="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <!-- Chart of the chosen figure -->
      @if (canOrders) {
        <section class="sv-card min-w-0 overflow-hidden" aria-labelledby="perf-h">
          <div class="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
            <div>
              <h2 id="perf-h" class="text-[15px] font-semibold text-ink">{{ metricLabel() }}</h2>
              <p class="mt-0.5 text-[12.5px] text-ink-muted">Ostatnie {{ periodLabel() }}, {{ days() >= 90 ? 'tydzień po tygodniu' : 'dzień po dniu' }}</p>
            </div>
            <div class="flex items-center gap-4 text-[12px] text-ink-soft" aria-hidden="true">
              <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 rounded-full bg-night"></span>Ten okres</span>
              <span class="flex items-center gap-1.5"><span class="w-4 border-t-[1.5px] border-dashed border-[#A9AEA6]"></span>Poprzedni okres</span>
            </div>
          </div>
          <div class="px-5 pb-4 pt-4">
            <sv-line-chart [labels]="labels()" [series]="series()" [height]="270" [format]="axis()" [ariaLabel]="'Wykres: ' + metricLabel() + ', ostatnie ' + periodLabel()">
              <div class="text-center">
                <p class="text-[13px] font-medium text-ink">Brak sprzedaży w tym okresie</p>
                <p class="mt-0.5 text-[12px] text-ink-muted">Wykres pojawi się po pierwszych zamówieniach.</p>
              </div>
            </sv-line-chart>
          </div>
        </section>
      }

      <!-- To do -->
      <section class="sv-card self-start overflow-hidden" aria-labelledby="todo-h">
        <div class="flex items-center justify-between px-5 pb-3 pt-4">
          <h2 id="todo-h" class="text-[15px] font-semibold text-ink">Do zrobienia</h2>
          @if (stats.value(); as st) {<span class="text-[12px] text-ink-muted">Dziś: <b class="font-semibold tabular-nums text-ink">{{ st.revenueTodayMinor | svMoney }}</b> · {{ ordersWord(st.ordersToday) }}</span>}
        </div>
        @if (todos().length) {
          <ul>
            @for (t of todos(); track t.label) {
              <li>
                <a [routerLink]="t.link" class="group flex items-center gap-3 border-t border-line px-5 py-3 transition-colors hover:bg-hover">
                  <span class="flex size-8 shrink-0 items-center justify-center rounded-[9px]"
                    [class]="t.tone === 'warn' ? 'bg-warning-soft text-warning-ink' : 'bg-canvas text-ink-soft'">
                    <svg [lucideIcon]="icons[t.icon]" [size]="16" /></span>
                  <span class="flex-1 text-[13.5px] text-ink">{{ t.label }}</span>
                  <span class="min-w-7 rounded-full bg-night px-2 py-0.5 text-center text-[12px] font-semibold tabular-nums text-white">{{ t.count }}</span>
                  <svg [lucideIcon]="icons.chevronRight" [size]="16" class="text-ink-muted transition-transform group-hover:translate-x-0.5" />
                </a>
              </li>
            }
          </ul>
        } @else if (todosLoading()) {
          <div class="space-y-2 px-5 pb-5">@for (i of [1, 2, 3]; track i) {<span class="sv-shimmer block h-10 rounded-[10px]"></span>}</div>
        } @else {
          <div class="flex items-center gap-3 border-t border-line px-5 py-5">
            <span class="flex size-9 items-center justify-center rounded-full bg-night text-neon"><svg [lucideIcon]="icons.check" [size]="17" [strokeWidth]="2.5" /></span>
            <div><p class="text-[13.5px] font-medium text-ink">Wszystko załatwione</p>
              <p class="text-[12.5px] text-ink-muted">Nowe zamówienia, zwroty i opinie pojawią się tutaj.</p></div>
          </div>
        }
      </section>
    </div>

    @if (canOrders || canProducts) {
      <div class="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        @if (canOrders) {
          <section class="sv-card min-w-0 self-start overflow-hidden" aria-labelledby="recent-h">
            <div class="flex items-center justify-between px-5 py-4">
              <h2 id="recent-h" class="text-[15px] font-semibold text-ink">Ostatnie zamówienia</h2>
              <a [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia']" class="text-[13px] font-medium text-ink-soft hover:text-ink">Wszystkie</a>
            </div>
            @if (recent.isLoading() && !recent.hasValue()) {
              <div class="space-y-2 px-5 pb-5">@for (i of [1, 2, 3, 4]; track i) {<span class="sv-shimmer block h-11 rounded-[10px]"></span>}</div>
            } @else if (!recent.value()?.items?.length) {
              <div class="mx-5 mb-5 sv-empty-box"><p>Tu zobaczysz zamówienia, gdy klienci zaczną kupować.</p></div>
            } @else {
              <div class="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-4 border-t border-line bg-canvas/60 px-5 py-2 text-[11.5px] font-medium uppercase tracking-[0.06em] text-ink-muted sm:grid-cols-[72px_minmax(0,1fr)_120px_120px_100px]" aria-hidden="true">
                <span>Nr</span><span>Klient</span><span class="hidden sm:block">Data</span><span class="hidden sm:block">Status</span><span class="text-right">Kwota</span>
              </div>
              <ul>
                @for (o of recent.value()!.items; track o.id) {
                  <li>
                    <a [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', o.id]" class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 border-t border-line px-5 py-3 transition-colors hover:bg-hover sm:grid-cols-[72px_minmax(0,1fr)_120px_120px_100px]">
                      <span class="text-[13px] font-semibold tabular-nums text-ink">#{{ o.number }}</span>
                      <span class="truncate text-[13px] text-ink">{{ o.customerName }}</span>
                      <span class="hidden text-[12.5px] text-ink-muted sm:block">{{ o.createdAt | svDate: 'relative' }}</span>
                      <span class="hidden sm:block"><sv-badge [tone]="orderTone[o.status]">{{ statusLabels[o.status] }}</sv-badge></span>
                      <span class="text-right text-[13px] font-medium tabular-nums text-ink">{{ o.totalMinor | svMoney }}</span>
                    </a>
                  </li>
                }
              </ul>
            }
          </section>
        }
        <div class="min-w-0 space-y-5 self-start">
          @if (canOrders) {
            <section class="sv-card overflow-hidden" aria-labelledby="top-h">
              <div class="flex items-center justify-between px-5 py-4">
                <h2 id="top-h" class="text-[15px] font-semibold text-ink">Najlepiej sprzedające się</h2>
                <span class="text-[12px] text-ink-muted">{{ periodLabel() }}</span>
              </div>
              @if (top.isLoading() && !top.hasValue()) {
                <div class="space-y-2 px-5 pb-5">@for (i of [1, 2, 3]; track i) {<span class="sv-shimmer block h-11 rounded-[10px]"></span>}</div>
              } @else if (!top.value()?.length) {
                <p class="border-t border-line px-5 py-4 text-[13px] text-ink-muted">Brak sprzedaży w tym okresie.</p>
              } @else {
                <ol>
                  @for (p of top.value()!; track $index; let i = $index) {
                    <li>
                      <a [routerLink]="p.productId ? ['/sklep', ctx.tenantId(), 'produkty', p.productId] : null"
                        class="flex items-center gap-3 border-t border-line px-5 py-2.5" [class.hover:bg-hover]="!!p.productId">
                        <span class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-canvas text-ink-muted">
                          @if (p.thumbnailUrl) {<img [src]="p.thumbnailUrl" alt="" class="size-full object-cover" loading="lazy" />} @else {<svg [lucideIcon]="icons.image" [size]="15" />}
                        </span>
                        <span class="min-w-0 flex-1">
                          <span class="block truncate text-[13px] font-medium text-ink">{{ p.name }}</span>
                          <span class="mt-1 block h-1 overflow-hidden rounded-full bg-canvas"><span class="block h-full rounded-full bg-night/80" [style.width.%]="share(p.revenueMinor)"></span></span>
                        </span>
                        <span class="shrink-0 text-right">
                          <span class="block text-[13px] font-medium tabular-nums text-ink">{{ p.revenueMinor | svMoney }}</span>
                          <span class="block text-[11.5px] tabular-nums text-ink-muted">{{ p.quantity }} szt.</span>
                        </span>
                      </a>
                    </li>
                  }
                </ol>
              }
            </section>
          }
          @if (canProducts) {
            <section class="sv-card overflow-hidden" aria-labelledby="stock-h">
              <div class="flex items-center justify-between px-5 py-4">
                <h2 id="stock-h" class="text-[15px] font-semibold text-ink">Niski stan</h2>
                <a [routerLink]="['/sklep', ctx.tenantId(), 'magazyn']" class="text-[13px] font-medium text-ink-soft hover:text-ink">Magazyn</a>
              </div>
              @if (!lowStock.value()?.items?.length) {
                <p class="border-t border-line px-5 py-4 text-[13px] text-ink-muted">Stany w porządku — warianty poniżej progu pojawią się tutaj.</p>
              } @else {
                <ul>
                  @for (r of lowStock.value()!.items; track r.variantId) {
                    <li>
                      <a [routerLink]="['/sklep', ctx.tenantId(), 'produkty', r.productId]" class="flex items-center gap-3 border-t border-line px-5 py-2.5 hover:bg-hover">
                        <span class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-canvas text-ink-muted">
                          @if (r.thumbnailUrl) {<img [src]="r.thumbnailUrl" alt="" class="size-full object-cover" loading="lazy" />} @else {<svg [lucideIcon]="icons.image" [size]="14" />}
                        </span>
                        <span class="min-w-0 flex-1">
                          <span class="block truncate text-[13px] font-medium text-ink">{{ r.productName }}</span>
                          <span class="block truncate text-[12px] text-ink-muted">{{ r.variantTitle || r.sku || 'Bez wariantów' }}</span>
                        </span>
                        <span class="rounded-full px-2 py-0.5 text-[12px] font-semibold tabular-nums"
                          [class]="r.available <= 0 ? 'bg-danger-soft text-danger-ink' : 'bg-warning-soft text-warning-ink'">{{ r.available <= 0 ? 'brak' : r.available + ' szt.' }}</span>
                      </a>
                    </li>
                  }
                </ul>
              }
            </section>
          }
        </div>
      </div>
    }
  `,
})
export class OverviewPage {
  protected readonly ctx = inject(StoreContext);
  private readonly tenantApi = inject(TenantApi);
  private readonly ordersApi = inject(OrdersApi);
  private readonly catalogApi = inject(CatalogApi);
  private readonly contentApi = inject(ContentApi);
  private readonly themeApi = inject(StorefrontAdminApi);
  private readonly onlineApi = inject(OnlinePaymentsApi);
  private readonly returnsApi = inject(ReturnsApi);
  private readonly reviewsApi = inject(ReviewsApi);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly statusLabels = ORDER_STATUS_LABELS;
  protected readonly orderTone = ORDER_TONE;

  protected readonly today = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  protected readonly isoToday = new Date().toISOString().slice(0, 10);
  protected readonly canOrders = this.ctx.can('ORDERS_READ');
  protected readonly canProducts = this.ctx.can('PRODUCTS_READ');
  protected readonly firstName = computed(() => this.session.user()?.firstName ?? '');
  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 5 ? 'Dobry wieczór' : h < 18 ? 'Dzień dobry' : 'Dobry wieczór';
  });

  // --------------------------------------------------------------------------------------------- data
  private readonly t = computed(() => this.ctx.tenantId());
  protected readonly stats = rxResource({ params: () => (this.canOrders ? this.t() : undefined), stream: ({ params }) => this.ordersApi.stats(params) });
  /** The chosen period and the one before it (for the comparison), in one request. */
  protected readonly daily = rxResource({
    params: () => (this.canOrders ? { t: this.t(), days: this.days() } : undefined),
    stream: ({ params }) => this.ordersApi.daily(params.t, params.days * 2),
  });
  protected readonly top = rxResource({
    params: () => (this.canOrders ? { t: this.t(), days: this.days() } : undefined),
    stream: ({ params }) => this.ordersApi.topProducts(params.t, params.days, 5),
  });
  protected readonly recent = rxResource({ params: () => (this.canOrders ? this.t() : undefined), stream: ({ params }) => this.ordersApi.orders(params, { page: 0, size: 6 }) });
  protected readonly catalog = rxResource({ params: () => (this.canProducts ? this.t() : undefined), stream: ({ params }) => this.catalogApi.stats(params) });
  protected readonly lowStock = rxResource({ params: () => (this.canProducts ? this.t() : undefined), stream: ({ params }) => this.catalogApi.inventory(params, '', true, 0, 6) });
  private readonly openReturns = rxResource({ params: () => (this.canOrders ? this.t() : undefined), stream: ({ params }) => this.returnsApi.openCount(params) });
  private readonly pendingReviews = rxResource({ params: () => (this.canProducts ? this.t() : undefined), stream: ({ params }) => this.reviewsApi.pendingCount(params) });
  private readonly settings = rxResource({ params: () => this.t(), stream: ({ params }) => this.tenantApi.settings(params) });
  // Setup checks — each one degrades to "unknown" (null) instead of failing the page.
  private readonly shipping = rxResource({ params: () => this.t(), stream: ({ params }) => this.ordersApi.shippingMethods(params).pipe(catchError(() => of(null))) });
  private readonly payments = rxResource({ params: () => this.t(), stream: ({ params }) => this.ordersApi.paymentSettings(params).pipe(catchError(() => of(null))) });
  private readonly online = rxResource({ params: () => this.t(), stream: ({ params }) => this.onlineApi.overview(params).pipe(catchError(() => of(null))) });
  private readonly legal = rxResource({ params: () => this.t(), stream: ({ params }) => this.contentApi.legal(params).pipe(catchError(() => of(null))) });
  private readonly theme = rxResource({ params: () => this.t(), stream: ({ params }) => this.themeApi.theme(params).pipe(catchError(() => of(null))) });
  private readonly members = rxResource({
    params: () => (this.ctx.can('TEAM_READ') ? this.t() : undefined),
    stream: ({ params }) => this.tenantApi.members(params).pipe(catchError(() => of(null))),
  });

  // --------------------------------------------------------------------------------------------- setup guide
  protected readonly steps = computed<SetupStep[]>(() => {
    const base = ['/sklep', this.t()];
    const s = this.settings.value();
    const pay = this.payments.value();
    const legal = this.legal.value() ?? [];
    const required = legal.filter((l) => l.requiredForPublish);
    const theme = this.theme.value();
    const steps: SetupStep[] = [
      { id: 'company', icon: 'company', title: 'Uzupełnij dane firmy', action: 'Uzupełnij dane',
        text: 'Pełna nazwa, NIP i adres są wymagane przy sprzedaży na odległość — pokazujemy je w stopce, regulaminie i e-mailach.',
        link: [...base, 'ustawienia', 'firma'], done: !!s?.legalCompanyName && !!s?.taxId && !!s?.addressLine1 },
      { id: 'product', icon: 'products', title: 'Dodaj pierwszy produkt', action: 'Dodaj produkt',
        text: 'Zdjęcia, opis, cena i warianty (np. rozmiary). Podpowiemy opcje typowe dla Twojej branży.',
        link: [...base, 'produkty', 'nowy'], done: (this.catalog.value()?.products ?? 0) > 0 },
      { id: 'shipping', icon: 'shipping', title: 'Ustaw sposoby dostawy', action: 'Dodaj dostawę',
        text: 'Kurier, paczkomat albo odbiór osobisty — z ceną i progiem darmowej dostawy.',
        link: [...base, 'wysylka'], done: (this.shipping.value() ?? []).some((m) => m.active) },
      { id: 'payments', icon: 'payments', title: 'Włącz płatności', action: 'Ustaw płatności',
        text: 'Przelew, płatność przy odbiorze albo płatności online (BLIK, karty) przez Twoje konto u operatora.',
        link: [...base, 'platnosci'], done: !!pay?.bankTransferEnabled || !!pay?.codEnabled || !!this.online.value()?.current?.enabled },
      { id: 'legal', icon: 'legal', title: 'Opublikuj regulamin i politykę prywatności', action: 'Przygotuj dokumenty',
        text: 'Wzory wypełniamy danymi Twojej firmy — przeczytaj je, uzupełnij braki i opublikuj.',
        link: [...base, 'tresci'], done: required.length > 0 && required.every((l) => l.entry?.status === 'PUBLISHED' && !l.missing.length) },
      { id: 'theme', icon: 'appearance', title: 'Wybierz wygląd sklepu', action: 'Wybierz szablon',
        text: 'Darmowe szablony do wyboru; baner, sekcje strony głównej i kolory zmienisz w edytorze z podglądem na żywo.',
        link: [...base, 'wyglad'], done: !!theme && theme.state.version >= 0 },
      { id: 'mfa', icon: 'shieldCheck', title: 'Zabezpiecz konto weryfikacją dwuetapową', action: 'Włącz 2FA',
        text: 'Kod z aplikacji przy logowaniu chroni sklep, nawet gdy ktoś pozna Twoje hasło.',
        link: '/konto', done: !!this.session.user()?.mfaEnabled },
    ];
    if (this.ctx.can('TEAM_MANAGE')) {
      steps.push({ id: 'team', icon: 'userPlus', title: 'Zaproś osoby do zespołu', action: 'Zaproś',
        text: 'Każda osoba ma własne konto i rolę — widzi tylko to, czego potrzebuje do pracy.',
        link: [...base, 'zespol'], done: (this.members.value()?.length ?? 0) > 1 });
    }
    return steps;
  });
  protected readonly doneCount = computed(() => this.steps().filter((s) => s.done).length);
  private readonly checksLoaded = computed(() => this.settings.hasValue() && !this.shipping.isLoading() && !this.legal.isLoading() && !this.theme.isLoading());
  protected readonly showGuide = computed(() => this.checksLoaded() && this.doneCount() < this.steps().length);
  protected readonly guideOpen = signal(true);
  protected readonly showDone = signal(false);
  protected readonly visibleSteps = computed(() => (this.showDone() ? this.steps() : this.steps().filter((s) => !s.done)));
  protected readonly openStep = signal<string | null>(null);

  // --------------------------------------------------------------------------------------------- performance
  protected readonly periods = [{ days: 7, label: '7 dni' }, { days: 30, label: '30 dni' }, { days: 90, label: '90 dni' }];
  protected readonly days = signal(this.savedPeriod());
  protected readonly periodLabel = computed(() => `${this.days()} dni`);
  protected readonly metric = signal<Metric>('revenue');
  /** Daily points of the chosen period and of the one before it. */
  private readonly current = computed(() => (this.daily.value() ?? []).slice(-this.days()));
  private readonly previous = computed(() => {
    const d = this.daily.value() ?? [];
    return d.length >= this.days() * 2 ? d.slice(0, this.days()) : [];
  });
  private sum(d: DailySales[], m: Metric): number {
    const orders = d.reduce((n, x) => n + x.orders, 0);
    const revenue = d.reduce((n, x) => n + x.revenueMinor, 0);
    return m === 'orders' ? orders : m === 'revenue' ? revenue : orders ? Math.round(revenue / orders) : 0;
  }
  private value(d: DailySales, m: Metric): number {
    return m === 'orders' ? d.orders : m === 'revenue' ? d.revenueMinor / 100 : d.orders ? d.revenueMinor / 100 / d.orders : 0;
  }
  protected readonly kpis = computed(() => {
    const cur = this.current();
    const prev = this.previous();
    const s = this.stats.value();
    const figure = (id: Metric, label: string) => {
      const a = this.sum(cur, id);
      const b = this.sum(prev, id);
      return { id, label, value: id === 'orders' ? a.toLocaleString('pl-PL') : formatMoney(a), change: change(a, b, prev.length > 0) };
    };
    return [
      figure('revenue', 'Przychód'),
      figure('orders', 'Zamówienia'),
      figure('aov', 'Średnia wartość zamówienia'),
      { id: 'todo' as Metric, label: 'Do realizacji', value: s ? String(s.newOrders + s.processing) : '—',
        change: s ? { tone: 'flat' as const, text: `${s.unpaid} czeka na płatność` } : null },
    ];
  });
  protected readonly metricLabel = computed(() => ({ revenue: 'Przychód', orders: 'Zamówienia', aov: 'Średnia wartość zamówienia', todo: 'Zamówienia' })[this.metric()]);
  /** Points of the chart: days, or weeks for 90 days (daily points would be mostly empty spikes). */
  private bucket(d: DailySales[]): DailySales[] {
    if (this.days() < 90) return d;
    const out: DailySales[] = [];
    for (let i = 0; i < d.length; i += 7) {
      const w = d.slice(i, i + 7);
      out.push({ day: w[0].day, orders: w.reduce((n, x) => n + x.orders, 0), revenueMinor: w.reduce((n, x) => n + x.revenueMinor, 0) });
    }
    return out;
  }
  protected readonly labels = computed(() => this.bucket(this.current()).map((d) => (this.days() >= 90 ? 'tydz. od ' : '') + DAY.format(new Date(d.day + 'T12:00:00'))));
  protected readonly series = computed<ChartSeries[]>(() => {
    const cur = this.current();
    const prev = this.previous();
    if (!cur.some((x) => x.orders > 0) && !prev.some((x) => x.orders > 0)) return [];
    const m = this.metric() === 'todo' ? 'orders' : this.metric();
    return [
      { name: 'Ten okres', color: '#0F1210', values: this.bucket(cur).map((x) => this.value(x, m)) },
      ...(prev.length ? [{ name: 'Poprzedni okres', color: '#A9AEA6', dashed: true, values: this.bucket(prev).map((x) => this.value(x, m)) }] : []),
    ];
  });
  protected readonly axis = computed(() => (this.metric() === 'orders' || this.metric() === 'todo'
    ? (v: number) => String(Math.round(v))
    : (v: number) => `${Math.round(v).toLocaleString('pl-PL')} zł`));
  /** Share of the best seller's revenue (the bars of the list). */
  protected share(revenue: number): number {
    const max = Math.max(1, ...(this.top.value() ?? []).map((p) => p.revenueMinor));
    return Math.max(4, Math.round((revenue / max) * 100));
  }

  protected openOrders(): void {
    void this.router.navigate(['/sklep', this.t(), 'zamowienia']);
  }

  private savedPeriod(): number {
    try {
      const v = Number(localStorage.getItem('sv-overview-days'));
      return [7, 30, 90].includes(v) ? v : 30;
    } catch {
      return 30;
    }
  }

  // --------------------------------------------------------------------------------------------- to do
  protected readonly todos = computed<Todo[]>(() => {
    const base = ['/sklep', this.t()];
    const s = this.stats.value();
    const list: Todo[] = [
      { icon: 'orders', label: 'Zamówienia do realizacji', count: s ? s.newOrders + s.processing : 0, link: [...base, 'zamowienia'], tone: 'plain' },
      { icon: 'wallet', label: 'Czekają na płatność', count: s?.unpaid ?? 0, link: [...base, 'zamowienia'], tone: 'plain' },
      { icon: 'undo', label: 'Zwroty i reklamacje', count: this.openReturns.value()?.count ?? 0, link: [...base, 'zwroty'], tone: 'warn' },
      { icon: 'star', label: 'Opinie do sprawdzenia', count: this.pendingReviews.value()?.count ?? 0, link: [...base, 'opinie'], tone: 'plain' },
      { icon: 'inventory', label: 'Brak lub niski stan', count: (this.catalog.value()?.lowStockVariants ?? 0) + (this.catalog.value()?.outOfStockVariants ?? 0),
        link: [...base, 'magazyn'], tone: 'warn' },
    ];
    return list.filter((t) => t.count > 0);
  });
  protected readonly todosLoading = computed(() => (this.canOrders && this.stats.isLoading()) || (this.canProducts && this.catalog.isLoading()));

  constructor() {
    effect(() => {
      const d = this.days();
      try { localStorage.setItem('sv-overview-days', String(d)); } catch { /* private mode */ }
    });
    // The first unfinished step starts expanded.
    effect(() => {
      if (this.openStep() === null && this.checksLoaded()) {
        this.openStep.set(this.steps().find((s) => !s.done)?.id ?? null);
      }
    });
  }

  protected ordersWord(n: number): string {
    return plural(n, 'zamówienie', 'zamówienia', 'zamówień');
  }
}
