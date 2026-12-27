import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  CatalogApi, ContentApi, OnlinePaymentsApi, OrdersApi, ReturnsApi, ReviewsApi, SessionStore, StorefrontAdminApi, TenantApi,
} from '@shopivo/api-client';
import { DailySales, ORDER_STATUS_LABELS, OrderPaymentMethod, OrderStatus, PAYMENT_METHOD_LABELS, ReportSplit, ReportSummary } from '@shopivo/shared-models';
import {
  BadgeComponent, BadgeTone, ButtonComponent, ChartSeries, DatePipe, IconName, LineChartComponent, MoneyPipe, PeriodPickerComponent, PeriodValue,
  comparePeriod, daysBetween, PERIOD_PRESETS, formatMoney, icons, periodLabel, plural, refreshPeriod, todayPl, rxResource, AlertComponent } from '@shopivo/shared-ui';
import { catchError, of } from 'rxjs';
import { StoreContext } from './store-context';
import { PlanLock } from './plan-lock';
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

interface Todo { icon: IconName; label: string; count: number; link: unknown[]; tone: 'warn' | 'plain'; query?: Record<string, string> }

type Metric = 'revenue' | 'orders' | 'aov';

/** "+12%", "−5%", "nowe" (nothing before) — compared with the previous period of the same length. */
function change(now: number, before: number, known: boolean): { tone: 'up' | 'down' | 'flat'; text: string } | null {
  if (!known) return null;
  if (before === 0) return now === 0 ? null : { tone: 'up', text: 'nowe' };
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? { tone: 'flat', text: '0%' } : { tone: pct > 0 ? 'up' : 'down', text: `${Math.abs(pct)}%` };
}


const DAY = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
const ORDER_TONE: Record<OrderStatus, BadgeTone> = {
  NEW: 'warning', PROCESSING: 'info', SHIPPED: 'neutral', COMPLETED: 'success', CANCELED: 'neutral',
};

/**
 * Store home: setup guide until the store is ready, 30-day performance with one chart, the to-do list (only real
 * counts) and the latest orders and stock alerts. Widgets the role cannot read are left out.
 */
@Component({
  selector: 'sv-overview-page',
  imports: [PlanLock, RouterLink, LucideDynamicIcon, StorePublicationComponent, LineChartComponent, PeriodPickerComponent, BadgeComponent, ButtonComponent, AlertComponent, DatePipe, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display: block; --ov-line: var(--color-line); --ov-brand: var(--color-primary); }
    .overview-card { border-radius: var(--radius-card); box-shadow: var(--shadow-card); background: var(--color-card); }
    .overview-heading { color: var(--color-ink); font-weight: 600; letter-spacing: -.01em; font-size: 14.5px; line-height: 1.35; }
    .overview-kpis { display: grid; grid-template-columns: 1.3fr 1fr 1.1fr; border-bottom: 1px solid var(--ov-line); }
    .overview-kpi { min-width: 0; padding: 18px 20px; text-align: left; overflow-wrap: anywhere; }
    .overview-kpi:hover { background: var(--color-hover); }
    .overview-kpi[aria-pressed="true"] { box-shadow: inset 0 -3px #2e59ae; background: var(--color-primary-soft); }
    .overview-kpi[aria-pressed="true"] .overview-kpi-label { color: var(--color-primary-strong); }
    @media (max-width: 639px) {
      .overview-kpis { grid-template-columns: 1fr 1fr; }
      .overview-kpi { padding: 12px 16px; }
      .overview-kpi:first-child { grid-column: span 2; }
      .overview-kpi:first-child .overview-kpi-value { font-size: 25px; }
    }
    .ov-delta { display: inline-flex; align-items: center; gap: 2px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .ov-delta.up { color: var(--color-success-ink); } .ov-delta.down { color: var(--color-danger-ink); } .ov-delta.flat { color: var(--color-ink-muted); }
    .overview-progress { background: var(--ov-brand); }
    .overview-card a[sv-button], .overview-card button[sv-button] { min-height: 34px; font-weight: 600; }
    .overview-card a:focus-visible, .overview-card button:focus-visible { outline: 2px solid var(--ov-brand); outline-offset: -2px; }
    .overview-empty { display: flex; align-items: flex-start; gap: 12px; padding: 18px 20px 20px; border-top: 1px solid var(--color-line); font-size: 13px; line-height: 1.5; color: var(--color-ink-muted); }
    .ov-empty-icon { display: flex; flex: none; align-items: center; justify-content: center; width: 32px; height: 32px; border: 1px solid var(--color-line); border-radius: 50%; background: #f7f8fa; color: #596679; }
    .overview-empty strong { display: block; color: var(--color-ink); font-weight: 600; }
    .overview-orders { container-type: inline-size; }
    .overview-order-row { display: grid; grid-template-columns: auto minmax(0,1fr) auto; gap: 12px; align-items: center; }
    .overview-order-meta { display: none; }
    @container (min-width: 560px) { .overview-order-row { grid-template-columns: 64px minmax(0,1fr) 116px 100px 90px; } .overview-order-meta { display: block; } }
    @media (max-width: 639px) {
      header a[sv-button] { font-size: 12px; padding-inline: 10px; flex: auto; }
    }
    .overview-link { color: var(--ov-brand); font-weight: 600; font-size: 13px; }
    .overview-link:hover { text-decoration: underline; text-underline-offset: 3px; }
    .ov-task-icon { display: grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 50%; background: var(--color-primary-soft); color: var(--color-primary); }
    .ov-task-icon.is-warn { background: var(--color-warning-soft); color: var(--color-warning-ink); }
    .ov-count { min-width: 20px; text-align: right; font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .ov-swatch { width: 10px; height: 10px; border-radius: 2px; flex: none; }
  `],
  template: `
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        <p class="text-[12.5px] font-medium text-ink-muted first-letter:uppercase"><time [attr.datetime]="isoToday">{{ today }}</time></p>
        <h1 class="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[28px]">{{ greeting() }}{{ firstName() ? ', ' + firstName() : '' }}</h1>
      </div>
      @if (canOrders || canCreateOrder || canCreateProduct) {
        <div class="flex flex-wrap items-center gap-2">
          @if (canOrders) {<sv-period-picker class="max-sm:order-last max-sm:w-full" [timeZone]="zone()" [value]="period()" (valueChange)="setPeriod($event)" />}
          @if (canCreateOrder) {
            <a sv-button variant="secondary" [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', 'nowe']">
              <svg [lucideIcon]="icons.plus" /><span>Dodaj zamówienie</span>
            </a>
          }
          @if (canCreateProduct) {
            <a sv-button variant="accent" [routerLink]="['/sklep', ctx.tenantId(), 'produkty', 'nowy']">
              <svg [lucideIcon]="icons.plus" /><span>Dodaj produkt</span>
            </a>
          }
        </div>
      }
    </header>

    <sv-store-publication [theme]="theme.value()" />

    <div class="flex flex-col xl:block">
    <!-- Key figures of the period, each compared with the period before -->
    @if (canOrders) {
      @if (loadFailed()) {
        <sv-alert tone="error" class="mt-3 block">Nie udało się wczytać części danych — liczby poniżej mogą być niepełne.
          <button type="button" class="ml-1 font-medium underline underline-offset-2" (click)="reloadAll()">Spróbuj ponownie</button></sv-alert>
      }
      @if (historyLocked()) {
        <sv-plan-lock class="mt-3 block" feature="analytics.advanced" />
      } @else if (compareLocked()) {
        <p class="mt-2 text-[12.5px] text-ink-muted">Porównanie z okresem sprzed ponad 60 dni jest w planie z zaawansowanymi statystykami — wyniki pokazujemy bez porównania.</p>
      }
    }

    <div class="contents xl:mt-5 xl:grid xl:items-start xl:gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <!-- Chart of the chosen figure -->
      @if (canOrders) {
        <section class="overview-card min-w-0 overflow-hidden max-xl:mt-5" aria-labelledby="perf-h">
          <h2 id="perf-h" class="sr-only">{{ metricLabel() }}</h2>
          <div class="overview-kpis" role="group" aria-label="Wskaźniki sprzedaży">
            @for (k of kpis(); track k.id) {
              <button type="button" class="overview-kpi" [attr.aria-pressed]="metric() === k.id" (click)="metric.set(k.id)">
                <span class="overview-kpi-label flex items-center gap-1.5 text-[12.5px] font-medium text-ink-muted">
                  <svg [lucideIcon]="k.icon" [size]="16" [strokeWidth]="2" aria-hidden="true" />{{ k.label }}
                </span>
                @if (summary.isLoading() && !summary.hasValue()) {
                  <span class="sv-shimmer mt-2 block h-7 w-28 rounded-[6px]"></span>
                  <span class="sv-shimmer mt-2 block h-4 w-20 rounded-[6px]"></span>
                } @else {
                  <span class="overview-kpi-value mt-1.5 block break-words text-[clamp(18px,1.8vw,27px)] font-semibold tabular-nums tracking-[-0.03em] text-ink">{{ k.value }}</span>
                  <span class="mt-1 flex min-h-[18px] items-center gap-1.5 text-[12px] text-ink-muted">
                    @if (k.change; as c) {
                      <span class="ov-delta" [class]="c.tone">@if (c.tone !== 'flat' && c.text !== 'nowe') {
                        <svg [lucideIcon]="c.tone === 'up' ? icons.arrowUp : icons.arrowDown" [size]="14" [strokeWidth]="2.5" aria-hidden="true" />
                        <span class="sr-only">{{ c.tone === 'up' ? 'Wzrost o ' : 'Spadek o ' }}</span>
                      }{{ c.text }}</span>
                      <span class="sr-only">{{ vsText() }}</span>
                    }
                  </span>
                }
              </button>
            }
          </div>
          @if (lastOrderOutside(); as last) {
            <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3 text-[13px]">
              <span class="text-ink-soft">W tym okresie nie ma zamówień. Ostatnie: {{ last.label }}.</span>
              <button sv-button type="button" size="sm" variant="secondary" (click)="setPeriod(last.period)">Pokaż {{ last.periodLabel }}</button>
            </div>
          }
          <div class="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
            <span class="text-[12px] font-medium text-ink">{{ rangeText() }}</span>
            <div class="flex items-center gap-4 text-[12px] text-ink-soft" aria-hidden="true">
              <span class="flex items-center gap-1.5"><span class="ov-swatch bg-[#2e59ae]"></span>Ten okres</span>
              @if (series().length > 1 && compareRange(); as c) {<span class="flex items-center gap-1.5"><span class="ov-swatch bg-[#98b6e4]"></span>{{ compareText(c) }}</span>}
            </div>
          </div>
          <div class="px-5 pb-4 pt-4">
            @if (historyLocked() || daily.error()) {
              <p class="py-10 text-center text-sm text-ink-muted">Wykres niedostępny dla tego okresu</p>
            } @else if (daily.isLoading()) {
              <div class="sv-shimmer h-60"></div>
            } @else {
              <sv-line-chart [kind]="labels().length > 1 ? 'line' : 'bar'" [labels]="labels()" [series]="series()" [height]="245" [format]="axis()" [ariaLabel]="'Wykres: ' + metricLabel() + ', ' + rangeText()">
                <div class="flex flex-col items-center text-center">
                  <span class="mb-2.5 flex size-10 items-center justify-center rounded-full border border-line bg-canvas text-ink-muted" aria-hidden="true"><svg [lucideIcon]="icons.chartLine" [size]="18" [strokeWidth]="1.6" /></span>
                  <p class="text-[13px] font-medium text-ink">Brak sprzedaży w tym okresie</p>
                  <p class="mt-0.5 text-[12px] text-ink-muted">Wykres pojawi się po pierwszych zamówieniach.</p>
                </div>
              </sv-line-chart>
            }
          </div>
          @if (peak(); as best) {
            <div class="mx-5 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary-soft px-4 py-4 text-[13px]">
              <span class="flex items-center gap-2">
                <svg [lucideIcon]="icons.chartLine" [size]="17" class="text-primary" />
                {{ best.label }} · {{ best.date }}
              </span>
              <strong class="font-semibold tabular-nums">{{ best.result }}</strong>
            </div>
          }
          <details class="border-t border-line px-5 py-3 text-[12px] text-ink-muted">
            <summary class="cursor-pointer hover:text-ink">Jak liczymy wartość zamówień?</summary>
            <p class="mt-2">Uwzględniamy zamówienia złożone w wybranym okresie ({{ zone() }}), również nieopłacone. Pomijamy anulowane. Pokazujemy pełne kwoty przed zwrotami. Częściowy zwrot nie zmienia statusu „Opłacone”.</p>
          </details>
        </section>
      }

      <div class="contents xl:block xl:min-w-0 xl:space-y-4">
        @if (paymentRows(); as rows) {
          <section class="overview-card px-5 py-4 max-xl:mt-5" aria-labelledby="payments-h">
            <h2 id="payments-h" class="overview-heading">Status płatności</h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
            <div class="my-4 flex h-2 overflow-hidden rounded-full bg-chip" aria-hidden="true">
              @for (row of rows; track row.label) {
                <span [style.flex-grow]="row.amount" [style.background]="row.color"></span>
              }
            </div>
            <ul class="space-y-2 text-[13px] tabular-nums">
              @for (row of rows; track row.label) {
                <li class="flex items-center gap-2">
                  <span class="ov-swatch" [style.background]="row.color"></span>
                  <span>{{ row.label }} <span class="text-ink-muted">({{ row.count }})</span></span>
                  <span class="ml-auto text-right font-medium">{{ row.amount | svMoney: currency() }}</span>
                </li>
              }
            </ul>
          </section>
        }
        <!-- Setup guide -->
        @if (showGuide()) {
          <section class="overview-card overflow-hidden max-xl:mt-5" [class.order-first]="firstVisit" aria-labelledby="guide-h">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4">
              <div class="min-w-0 flex-1">
                <h2 id="guide-h" class="overview-heading">Konfiguracja sklepu</h2>
                <p class="mt-0.5 text-[13px] text-ink-soft">Dokończ przygotowania do sprzedaży.</p>
              </div>
              <div class="flex w-full items-center gap-2">
                <span class="text-[12.5px] font-medium tabular-nums text-ink-soft">{{ doneCount() }} z {{ steps().length }} ukończonych</span>
                <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-canvas " role="progressbar" [attr.aria-valuenow]="doneCount()"
                  aria-valuemin="0" [attr.aria-valuemax]="steps().length" aria-label="Postęp konfiguracji">
                  <span class="overview-progress block h-full rounded-full transition-[width]" [style.width.%]="(doneCount() / steps().length) * 100"></span>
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
                    <button type="button" class="flex w-full items-center gap-3 rounded-[10px] px-2 py-2 text-left hover:bg-hover"
                      [class.hover:bg-transparent]="open" [attr.aria-expanded]="open" (click)="openStep.set(open ? null : s.id)">
                      <span class="flex size-[22px] shrink-0 items-center justify-center rounded-full"
                        [class]="s.done ? 'bg-ink text-card' : 'border-[1.5px] border-dashed border-field-hover'">
                        @if (s.done) {<svg [lucideIcon]="icons.check" [size]="13" [strokeWidth]="3" />}
                      </span>
                      <span class="flex-1 text-[13.5px]" [class]="s.done && !open ? 'text-ink-muted' : 'font-medium text-ink'">{{ s.title }}
                        <span class="sr-only">{{ s.done ? '(ukończone)' : '' }}</span></span><svg [lucideIcon]="icons.chevronDown" [size]="16" class="shrink-0 text-ink-muted transition-transform" [class.rotate-180]="open" />
                    </button>
                    @if (open) {
                      <div class="flex items-start px-2 pb-3 pl-[42px]">
                        <div class="min-w-0 flex-1">
                          <p class="max-w-xl text-[13px] leading-[1.6] text-ink-soft">{{ s.text }}</p>
                          <a sv-button size="sm" class="mt-3" [variant]="s.done ? 'secondary' : 'primary'" [routerLink]="s.link">{{ s.done ? 'Zobacz' : s.action }}</a>
                        </div>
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

      <!-- To do -->
      <section class="overview-card overflow-hidden max-xl:mt-5" aria-labelledby="todo-h">
        <div class="flex flex-wrap items-center justify-between gap-1 px-5 pb-3 pt-4">
          <h2 id="todo-h" class="overview-heading">Do zrobienia</h2>
          @if (stats.value(); as st) {<span class="text-[12px] text-ink-muted">Dziś: <b class="font-semibold tabular-nums text-ink">{{ st.revenueTodayMinor | svMoney: currency() }}</b> · {{ ordersWord(st.ordersToday) }}</span>}
        </div>
        @if (todos().length) {
          <ul id="overview-tasks">
            @for (t of todos(); track t.label; let i = $index) {
              <li [class]="i >= 3 && !showAllTasks() ? 'max-xl:hidden' : ''">
                <a [routerLink]="t.link" [queryParams]="t.query" class="group flex items-center gap-2.5 border-t border-line px-5 py-2 transition-colors hover:bg-hover">
                  <span class="ov-task-icon" [class.is-warn]="t.tone === 'warn'" aria-hidden="true">
                    <svg [lucideIcon]="icons[t.icon]" [size]="16" [strokeWidth]="2" />
                  </span>
                  <span class="flex-1 text-[13.5px] text-ink">{{ t.label }}</span>
                  <span class="ov-count">{{ t.count }}</span>
                  <svg [lucideIcon]="icons.chevronRight" [size]="15" class="text-ink-muted transition-transform group-hover:translate-x-0.5" />
                </a>
              </li>
            }
          </ul>
          @if (todos().length > 3) {
            <button type="button" class="overview-link w-full border-t border-line px-5 py-3 text-left xl:hidden"
              aria-controls="overview-tasks" [attr.aria-expanded]="showAllTasks()" (click)="showAllTasks.set(!showAllTasks())">
              {{ showAllTasks() ? 'Pokaż mniej' : 'Pokaż wszystkie zadania (' + todos().length + ')' }}
            </button>
          }
        } @else if (todosLoading()) {
          <div class="space-y-2 px-5 pb-5">@for (i of [1, 2, 3]; track i) {<span class="sv-shimmer block h-10 rounded-[10px]"></span>}</div>
        } @else if (loadFailed()) {
          <p class="px-5 pb-5 text-[13px] text-ink-soft">Część zadań jest niedostępna. <button class="sv-link" (click)="reloadAll()">Ponów</button></p>
        } @else {
          <div class="overview-empty"><span class="ov-empty-icon" aria-hidden="true"><svg [lucideIcon]="icons.check" [size]="16" [strokeWidth]="1.7" /></span><div><strong>Wszystko załatwione</strong>Nowe zamówienia, zwroty, wiadomości i opinie pojawią się tutaj.</div></div>
        }
      </section>
      </div>
    </div>
    </div>

    @if (canOrders || canProducts) {
      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        @if (canOrders) {
          <section class="overview-card overview-orders min-w-0 self-start overflow-hidden" aria-labelledby="recent-h">
            <div class="flex items-center justify-between px-5 py-4">
              <h2 id="recent-h" class="overview-heading">Ostatnie zamówienia</h2>
              <a [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia']" class="overview-link">Wszystkie</a>
            </div>
            @if (recent.isLoading() && !recent.hasValue()) {
              <div class="space-y-2 px-5 pb-5">@for (i of [1, 2, 3, 4]; track i) {<span class="sv-shimmer block h-11 rounded-[10px]"></span>}</div>
            } @else if (!recent.value()?.items?.length) {
              <div class="overview-empty"><span class="ov-empty-icon" aria-hidden="true"><svg [lucideIcon]="icons.orders" [size]="16" [strokeWidth]="1.7" /></span><div><strong>Nie masz jeszcze zamówień</strong>Tu pojawią się zamówienia od Twoich klientów.</div></div>
            } @else {
              <div class="overview-order-row border-t border-line bg-canvas/60 px-5 py-2 text-[11.5px] font-medium uppercase tracking-[0.06em] text-ink-muted" aria-hidden="true">
                <span>Nr</span><span>Klient</span><span class="overview-order-meta">Data</span><span class="overview-order-meta">Status</span><span class="text-right">Kwota</span>
              </div>
              <ul>
                @for (o of recent.value()!.items; track o.id) {
                  <li>
                    <a [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', o.id]" class="overview-order-row border-t border-line px-5 py-3 transition-colors hover:bg-hover">
                      <span class="text-[13px] font-semibold tabular-nums text-ink">#{{ o.number }}</span>
                      <span class="truncate text-[13px] text-ink">{{ o.customerName }}</span>
                      <span class="overview-order-meta text-[12.5px] text-ink-muted"><time [attr.datetime]="o.createdAt" [title]="o.createdAt | svDate: 'datetime': zone()">{{ o.createdAt | svDate: 'relative' }}</time></span>
                      <span class="overview-order-meta"><sv-badge [tone]="orderTone[o.status]">{{ statusLabels[o.status] }}</sv-badge></span>
                      <span class="text-right text-[13px] font-medium tabular-nums text-ink">{{ o.totalMinor | svMoney: o.currency }}</span>
                    </a>
                  </li>
                }
              </ul>
            }
          </section>
        }
        <div class="min-w-0 space-y-5 self-start">
          @if (canOrders) {
            <section class="overview-card overflow-hidden" aria-labelledby="top-h">
              <div class="flex items-center justify-between px-5 py-4">
                <h2 id="top-h" class="overview-heading">Bestsellery</h2>
                <span class="truncate text-[12px] text-ink-muted">{{ rangeText() }}</span>
              </div>
              @if (top.isLoading() && !top.hasValue()) {
                <div class="space-y-2 px-5 pb-5">@for (i of [1, 2, 3]; track i) {<span class="sv-shimmer block h-11 rounded-[10px]"></span>}</div>
              } @else if (!top.value()?.length) {
                <div class="overview-empty"><span class="ov-empty-icon" aria-hidden="true"><svg [lucideIcon]="icons.trending" [size]="16" [strokeWidth]="1.7" /></span><div><strong>Brak bestsellerów</strong>Ranking pojawi się po pierwszej sprzedaży.</div></div>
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
                          <span class="mt-1 block h-1 overflow-hidden rounded-full bg-canvas"><span class="block h-full rounded-full bg-[#2e59ae]" [style.width.%]="share(p.revenueMinor)"></span></span>
                        </span>
                        <span class="shrink-0 text-right">
                          <span class="block text-[13px] font-medium tabular-nums text-ink">{{ p.revenueMinor | svMoney: currency() }}</span>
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
            <section class="overview-card overflow-hidden" aria-labelledby="stock-h">
              <div class="flex items-center justify-between px-5 py-4">
                <h2 id="stock-h" class="overview-heading">Niski stan</h2>
                <a [routerLink]="['/sklep', ctx.tenantId(), 'magazyn']" class="overview-link">Magazyn</a>
              </div>
              @if (lowStock.isLoading() && !lowStock.hasValue()) {
                <div class="space-y-2 px-5 pb-5">@for (i of [1, 2, 3]; track i) {<span class="sv-shimmer block h-10 rounded-[10px]"></span>}</div>
              } @else if (!lowStock.value()?.items?.length) {
                <div class="overview-empty"><span class="ov-empty-icon" aria-hidden="true"><svg [lucideIcon]="icons.inventory" [size]="16" [strokeWidth]="1.7" /></span><div><strong>Stany magazynowe w porządku</strong>Produkty poniżej progu pojawią się tutaj.</div></div>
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
                        <span class="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[12px] font-semibold tabular-nums"
                          [class]="r.available <= 0 ? 'bg-danger-soft text-danger-ink' : 'bg-warning-soft text-warning-ink'">
                          <svg [lucideIcon]="r.available <= 0 ? icons.alert : icons.arrowDown" [size]="14" [strokeWidth]="2.2" aria-hidden="true" />
                          {{ r.available <= 0 ? 'Brak' : r.available + ' szt.' }}
                        </span>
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

    @if (canOrders) {
      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section class="overview-card min-w-0 overflow-hidden" aria-labelledby="detail-h">
          <div class="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-4">
            <h2 id="detail-h" class="overview-heading">Szczegóły okresu</h2>
            <span class="text-[12px] text-ink-muted">{{ rangeText() }}</span>
          </div>
          <dl class="mt-3 grid grid-cols-2 gap-px border-y border-line bg-line sm:grid-cols-3">
            @for (d of details(); track d.label) {
              <div class="min-w-0 bg-card px-5 py-3.5">
                <dt class="truncate text-[12.5px] text-ink-muted">{{ d.label }}</dt>
                <dd class="mt-1 text-[18px] font-semibold tabular-nums tracking-[-0.02em] text-ink">{{ d.value }}</dd>
                <dd class="mt-0.5 flex min-h-[18px] items-center gap-1.5 text-[12px] text-ink-muted">
                  @if (d.change; as c) {
                    <span class="ov-delta shrink-0 whitespace-nowrap" [class]="c.tone === 'flat' ? 'flat' : (c.tone === 'up') === !d.lowerIsBetter ? 'up' : 'down'">@if (c.tone !== 'flat' && c.text !== 'nowe') {
                        <svg [lucideIcon]="c.tone === 'up' ? icons.arrowUp : icons.arrowDown" [size]="14" [strokeWidth]="2.5" aria-hidden="true" />
                        <span class="sr-only">{{ c.tone === 'up' ? 'Wzrost o ' : 'Spadek o ' }}</span>
                      }{{ c.text }}</span>
                  }
                  <span class="truncate">{{ d.note }}</span>
                </dd>
              </div>
            }
          </dl>
          @if (report(); as sm) {
            @if (sm.customers) {
              <div class="px-5 py-4">
                <p class="flex items-center justify-between text-[12.5px] text-ink-soft"><span>Klienci w okresie: <b class="font-semibold text-ink">{{ sm.customers }}</b></span>
                  <span>{{ pct(sm.returningCustomers, sm.customers) }}% wraca po kolejne zakupy</span></p>
                <div class="mt-2 flex h-2 overflow-hidden rounded-full bg-canvas" role="img"
                  [attr.aria-label]="'Nowi klienci: ' + sm.newCustomers + ', powracający: ' + sm.returningCustomers">
                  <span class="h-full bg-[#2e59ae]" [style.width.%]="pct(sm.newCustomers, sm.customers)"></span>
                  <span class="h-full bg-[#9fbbee]" [style.width.%]="pct(sm.returningCustomers, sm.customers)"></span>
                </div>
                <p class="mt-2 flex gap-4 text-[12px] text-ink-muted">
                  <span class="flex items-center gap-1.5"><span class="ov-swatch bg-[#2e59ae]"></span>Nowi: {{ sm.newCustomers }}</span>
                  <span class="flex items-center gap-1.5"><span class="ov-swatch bg-[#9fbbee]"></span>Powracający: {{ sm.returningCustomers }}</span>
                </p>
              </div>
            }
          }
        </section>

        <section class="overview-card self-start overflow-hidden" aria-labelledby="split-h">
          <div class="px-5 pt-4"><h2 id="split-h" class="overview-heading">Płatności i źródła</h2></div>
          @if (report(); as sm) {
            @if (!sm.orders) {
              <div class="overview-empty"><span class="ov-empty-icon" aria-hidden="true"><svg [lucideIcon]="icons.payments" [size]="16" [strokeWidth]="1.7" /></span><div><strong>Brak zamówień w tym okresie</strong>Metody płatności i źródła sprzedaży pojawią się tutaj.</div></div>
            } @else {
              @for (g of splits(); track g.title) {
                <div class="px-5 pt-3 last:pb-4">
                  <p class="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-muted">{{ g.title }}</p>
                  <ul class="mt-2 space-y-2.5">
                    @for (r of g.rows; track r.key) {
                      <li>
                        <p class="flex items-baseline justify-between gap-2 text-[13px]"><span class="truncate text-ink">{{ r.label }}</span>
                          <span class="shrink-0 tabular-nums text-ink-soft">{{ r.revenueMinor | svMoney: currency() }} · {{ r.share }}%</span></p>
                        <span class="mt-1 block h-1.5 overflow-hidden rounded-full bg-canvas"><span class="block h-full rounded-full bg-[#2e59ae]" [style.width.%]="r.share"></span></span>
                      </li>
                    }
                  </ul>
                </div>
              }
            }
          } @else {
            <div class="space-y-2 p-5">@for (i of [1, 2, 3]; track i) {<span class="sv-shimmer block h-8 rounded-[8px]"></span>}</div>
          }
        </section>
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
  protected readonly icons = icons;
  protected readonly statusLabels = ORDER_STATUS_LABELS;
  protected readonly orderTone = ORDER_TONE;

  protected readonly today = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  protected readonly isoToday = new Date().toISOString().slice(0, 10);
  protected readonly canOrders = this.ctx.can('ORDERS_READ');
  protected readonly zone = computed(() => this.ctx.store()?.timezone ?? 'Europe/Warsaw');
  protected readonly currency = computed(() => this.ctx.store()?.defaultCurrency ?? 'PLN');
  protected readonly canProducts = this.ctx.can('PRODUCTS_READ');
  protected readonly canCreateProduct = this.canProducts && this.ctx.can('PRODUCTS_WRITE');
  protected readonly canCreateOrder = this.canOrders && this.ctx.can('ORDERS_WRITE');
  protected readonly firstName = computed(() => this.session.user()?.firstName ?? '');
  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 5 ? 'Dobry wieczór' : h < 18 ? 'Dzień dobry' : 'Dobry wieczór';
  });

  // --------------------------------------------------------------------------------------------- data
  private readonly t = computed(() => this.ctx.tenantId());
  protected readonly stats = rxResource({ params: () => (this.canOrders ? this.t() : undefined), stream: ({ params }) => this.ordersApi.stats(params) });
  /** The chosen period (from the picker) and the one it is compared with. */
  protected readonly period = signal<PeriodValue>(this.savedPeriod());
  protected readonly compareRange = computed(() => comparePeriod(this.period()));
  /** Without "advanced analytics" the plan covers the last 60 days (the server enforces it; this avoids refused calls). */
  private readonly oldestAllowed = computed(() => (this.ctx.hasFeature('analytics.advanced') ? '' : daysBack(todayPl(new Date(), this.zone()), BASIC_HISTORY_DAYS - 1)));
  protected readonly historyLocked = computed(() => this.period().from < this.oldestAllowed());
  /** The comparison period is older than the plan reaches: the figures are shown without it. */
  protected readonly compareLocked = computed(() => !this.historyLocked() && (this.compareRange()?.from ?? '9') < this.oldestAllowed());
  private readonly cur = computed(() => (this.canOrders && !this.historyLocked() ? { t: this.t(), from: this.period().from, to: this.period().to } : undefined));
  private readonly cmp = computed(() => {
    const c = this.compareRange();
    return this.canOrders && c && !this.historyLocked() && !this.compareLocked() ? { t: this.t(), ...c } : undefined;
  });
  protected readonly daily = rxResource({ params: () => this.cur(), stream: ({ params }) => this.ordersApi.reportDaily(params.t, params.from, params.to) });
  private readonly dailyPrev = rxResource({ params: () => this.cmp(), stream: ({ params }) => this.ordersApi.reportDaily(params.t, params.from, params.to) });
  protected readonly summary = rxResource({ params: () => this.cur(), stream: ({ params }) => this.ordersApi.reportSummary(params.t, params.from, params.to) });
  private readonly summaryPrev = rxResource({ params: () => this.cmp(), stream: ({ params }) => this.ordersApi.reportSummary(params.t, params.from, params.to) });
  protected readonly top = rxResource({ params: () => this.cur(), stream: ({ params }) => this.ordersApi.reportTop(params.t, params.from, params.to, 5) });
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
  protected readonly theme = rxResource({ params: () => this.t(), stream: ({ params }) => this.themeApi.theme(params).pipe(catchError(() => of(null))) });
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
      { id: 'company', icon: 'company', title: 'Uzupełnij dane sprzedawcy', action: 'Uzupełnij dane',
        text: 'Kto sprzedaje (osoba prywatna lub firma), nazwa, NIP firmy i adres są wymagane przy sprzedaży na odległość — pokazujemy je w stopce, regulaminie i e-mailach.',
        link: [...base, 'ustawienia', 'firma'],
        done: !!s?.legalCompanyName && !!s?.addressLine1 && (s.sellerType === 'PRIVATE' || !!s.taxId) },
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
        link: [...base, 'wyglad', 'szablony'], done: !!theme && theme.state.version >= 0 },
      { id: 'mfa', icon: 'shieldCheck', title: 'Zabezpiecz konto weryfikacją dwuetapową', action: 'Włącz 2FA',
        text: 'Kod z aplikacji przy logowaniu chroni sklep, nawet gdy ktoś pozna Twoje hasło.',
        link: '/konto/bezpieczenstwo', done: !!this.session.user()?.mfaEnabled },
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
  // StoreShell waits for the tenant before mounting its outlet, after navigation ends.
  protected readonly firstVisit = (inject(Location).getState() as { openSetup?: boolean } | null)?.openSetup === true;
  protected readonly guideOpen = signal(this.firstVisit);
  protected readonly showDone = signal(false);
  protected readonly visibleSteps = computed(() => (this.showDone() ? this.steps() : this.steps().filter((s) => !s.done)));
  protected readonly openStep = signal<string | null>(null);

  // --------------------------------------------------------------------------------------------- performance
  protected readonly metric = signal<Metric>('revenue');
  protected readonly rangeText = computed(() => periodLabel(this.period().from, this.period().to));
  protected readonly vsText = computed(() => (this.period().compare === 'year' ? 'vs rok wcześniej' : 'vs poprzedni okres'));
  protected compareText(c: { from: string; to: string }): string {
    return periodLabel(c.from, c.to);
  }
  private readonly current = computed(() => this.daily.hasValue() ? this.daily.value() : []);
  private readonly previous = computed(() => (this.compareRange() && this.dailyPrev.hasValue() ? this.dailyPrev.value() : []));
  private value(d: DailySales, m: Metric): number {
    return m === 'orders' ? d.orders : m === 'revenue' ? d.revenueMinor / 100 : d.orders ? d.revenueMinor / 100 / d.orders : 0;
  }
  protected readonly peak = computed(() => {
    const days = this.current();
    if (days.length < 2) return null;
    const metric = this.metric();
    const best = days.reduce((a, b) => this.value(b, metric) > this.value(a, metric) ? b : a);
    if (!best.orders || !this.value(best, metric)) return null;
    return {
      label: { revenue: 'Najwyższa wartość zamówień', orders: 'Najwięcej zamówień', aov: 'Najwyższy średni koszyk' }[metric],
      date: DAY.format(new Date(best.day + 'T12:00:00')) + ' ' + best.day.slice(0, 4),
      result: metric === 'orders' ? this.ordersWord(best.orders) : formatMoney(Math.round(this.value(best, metric) * 100), this.currency()),
    };
  });

  protected readonly report = computed(() => this.summary.hasValue() ? this.summary.value() : undefined);
  /**
   * The period has no orders but the store has some outside it (typically a fixed range picked long ago, which does
   * not move with the calendar): the latest order's day and the shortest period that shows it.
   */
  protected readonly lastOrderOutside = computed(() => {
    if (!this.summary.hasValue() || this.summary.value().orders > 0 || !this.recent.hasValue()) return null;
    const last = this.recent.value().items.find((o) => o.status !== 'CANCELED');
    if (!last) return null;
    const zone = this.zone();
    const day = todayPl(new Date(last.createdAt), zone);
    const { from, to } = this.period();
    if (day >= from && day <= to) return null;
    const today = todayPl(new Date(), zone);
    const preset = PERIOD_PRESETS.filter((p) => ['7d', '30d', '90d'].includes(p.id)).find((p) => p.range(today).from <= day);
    const period: PeriodValue = preset
      ? { ...preset.range(today), compare: this.period().compare, preset: preset.id }
      : { from: day, to: today, compare: this.period().compare };
    if (period.from < this.oldestAllowed()) return null;
    return {
      label: periodLabel(day, day),
      period,
      periodLabel: preset ? preset.label.toLowerCase() : 'okres od tego dnia',
    };
  });

  protected readonly paymentRows = computed(() => {
    const totals = this.report()?.paymentTotals;
    if (!totals) return null;
    return [
      { label: 'Opłacone', amount: totals.paidMinor, count: totals.paidOrders, color: '#2e59ae' },
      { label: 'Nieopłacone', amount: totals.unpaidMinor, count: totals.unpaidOrders, color: '#efb34e' },
      { label: 'Pełny zwrot', amount: totals.refundedMinor, count: totals.refundedOrders, color: '#aeb8c7' },
    ];
  });
  protected readonly kpis = computed(() => {
    const a = this.report();
    const b = this.compareRange() && this.summaryPrev.hasValue() ? this.summaryPrev.value() : undefined;
    const known = !!b;
    const aov = (x?: ReportSummary) => (x && x.orders ? Math.round(x.revenueMinor / x.orders) : 0);
    return [
      { id: 'revenue' as Metric, icon: icons.wallet, label: 'Wartość zamówień', value: a ? formatMoney(a.revenueMinor, this.currency()) : '—', change: a ? change(a.revenueMinor, b?.revenueMinor ?? 0, known) : null },
      { id: 'orders' as Metric, icon: icons.bag, label: 'Zamówienia', value: a ? a.orders.toLocaleString('pl-PL') : '—', change: a ? change(a.orders, b?.orders ?? 0, known) : null },
      { id: 'aov' as Metric, icon: icons.cart, label: 'Średni koszyk', value: a ? formatMoney(aov(a), this.currency()) : '—', change: a ? change(aov(a), aov(b), known) : null },
    ];
  });
  /** More figures of the period, each with its comparison. */
  protected readonly details = computed(() => {
    const a = this.report();
    const b = this.compareRange() && this.summaryPrev.hasValue() ? this.summaryPrev.value() : undefined;
    const known = !!b;
    const rate = (x?: ReportSummary) => (x && x.cartsConverted + x.cartsAbandoned ? Math.round((x.cartsConverted / (x.cartsConverted + x.cartsAbandoned)) * 100) : 0);
    const row = (icon: IconName, label: string, now: number, before: number, text: string, note: string, lowerIsBetter = false) =>
      ({ icon, label, value: a ? text : '—', change: a ? change(now, before, known) : null, note, lowerIsBetter });
    return [
      row('box', 'Sprzedane sztuki', a?.units ?? 0, b?.units ?? 0, (a?.units ?? 0).toLocaleString('pl-PL'), ''),
      row('discount', 'Udzielone rabaty', a?.discountsMinor ?? 0, b?.discountsMinor ?? 0, formatMoney(a?.discountsMinor ?? 0, this.currency()), 'kody i rabaty automatyczne', true),
      row('users', 'Nowi klienci', a?.newCustomers ?? 0, b?.newCustomers ?? 0, String(a?.newCustomers ?? 0), 'pierwsze zamówienie w okresie'),
      row('cart', 'Koszyki z zamówieniem', rate(a), rate(b), a && a.cartsConverted + a.cartsAbandoned ? rate(a) + '%' : '—',
        a ? `${a.cartsAbandoned} porzuconych` : ''),
      row('undo', 'Zwroty i reklamacje', a?.returns ?? 0, b?.returns ?? 0, String(a?.returns ?? 0), '', true),
      row('close', 'Anulowane zamówienia', a?.canceled ?? 0, b?.canceled ?? 0, String(a?.canceled ?? 0), '', true),
    ];
  });
  protected readonly splits = computed(() => {
    const a = this.report();
    if (!a) return [];
    const rows = (list: ReportSplit[], label: (k: string) => string) => {
      const total = Math.max(1, list.reduce((n, x) => n + x.revenueMinor, 0));
      return list.map((x) => ({ ...x, label: label(x.key), share: Math.round((x.revenueMinor / total) * 100) }));
    };
    return [
      { title: 'Metody płatności', rows: rows(a.byPayment, (k) => PAYMENT_METHOD_LABELS[k as OrderPaymentMethod] ?? k) },
      { title: 'Źródło zamówień', rows: rows(a.bySource, (k) => (k === 'STOREFRONT' ? 'Sklep internetowy' : k === 'PANEL' ? 'Dodane w panelu' : k)) },
    ];
  });
  protected pct(part: number, total: number): number {
    return total ? Math.round((part / total) * 100) : 0;
  }
  protected readonly metricLabel = computed(() => ({ revenue: 'Wartość zamówień', orders: 'Zamówienia', aov: 'Średnia wartość zamówienia' })[this.metric()]);
  /** Points of the chart: days, or weeks for 90 days (daily points would be mostly empty spikes). */
  private bucket(d: DailySales[]): DailySales[] {
    if (!this.weekly()) return d;
    const out: DailySales[] = [];
    for (let i = 0; i < d.length; i += 7) {
      const w = d.slice(i, i + 7);
      out.push({ day: w[0].day, orders: w.reduce((n, x) => n + x.orders, 0), revenueMinor: w.reduce((n, x) => n + x.revenueMinor, 0) });
    }
    return out;
  }
  protected readonly weekly = computed(() => daysBetween(this.period().from, this.period().to) > 62);
  protected readonly labels = computed(() => this.bucket(this.current()).map((d) => (this.weekly() ? 'tydz. od ' : '') + DAY.format(new Date(d.day + 'T12:00:00'))));
  protected readonly series = computed<ChartSeries[]>(() => {
    const cur = this.current();
    const prev = this.previous();
    if (!cur.some((x) => x.orders > 0) && !prev.some((x) => x.orders > 0)) return [];
    const m = this.metric();
    return [
      { name: 'Ten okres', color: '#2e59ae', values: this.bucket(cur).map((x) => this.value(x, m)) },
      ...(prev.length ? [{ name: this.period().compare === 'year' ? 'Rok wcześniej' : 'Poprzedni okres', color: '#98b6e4', dashed: true, values: this.bucket(prev).map((x) => this.value(x, m)) }] : []),
    ];
  });
  protected readonly axis = computed(() => (this.metric() === 'orders'
    ? (v: number) => String(Math.round(v))
    : (v: number) => `${Math.round(v).toLocaleString('pl-PL')} ${this.currency() === 'PLN' ? 'zł' : this.currency()}`));
  /** Share of the best seller's revenue (the bars of the list). */
  protected share(revenue: number): number {
    const max = Math.max(1, ...(this.top.value() ?? []).map((p) => p.revenueMinor));
    return Math.max(4, Math.round((revenue / max) * 100));
  }

  /** The last period chosen (presets move with the calendar), or the last 30 days. */
  private savedPeriod(): PeriodValue {
    const fallback = refreshPeriod({ from: '', to: '', compare: 'previous', preset: '30d' }, todayPl(new Date(), this.zone()));
    try {
      const v = JSON.parse(localStorage.getItem('sv-overview-period') ?? 'null') as PeriodValue | null;
      if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v.from) || !/^\d{4}-\d{2}-\d{2}$/.test(v.to) || !['previous', 'year', 'none'].includes(v.compare)) return fallback;
      return refreshPeriod(v, todayPl(new Date(), this.zone()));
    } catch {
      return fallback;
    }
  }

  protected setPeriod(v: PeriodValue): void {
    this.period.set(v);
    try { localStorage.setItem('sv-overview-period', JSON.stringify(v)); } catch { /* private mode */ }
  }

  protected readonly showAllTasks = signal(false);
  protected readonly todos = computed<Todo[]>(() => {
    const base = ['/sklep', this.t()];
    const s = this.stats.value();
    const list: Todo[] = [
      { icon: 'wallet', label: 'Anulowane do rozliczenia', count: s?.refundDue ?? 0, link: [...base, 'zamowienia'], query: { kolejka: 'REFUND_DUE' }, tone: 'warn' },
      { icon: 'bag', label: 'Nowe zamówienia do przyjęcia', count: s?.newOrders ?? 0, link: [...base, 'zamowienia'], query: { status: 'NEW' }, tone: 'plain' },
      { icon: 'undo', label: 'Zwroty i reklamacje', count: this.openReturns.value()?.count ?? 0, link: [...base, 'zwroty'], tone: 'warn' },
      { icon: 'products', label: 'Zamówienia w realizacji', count: s?.processing ?? 0, link: [...base, 'zamowienia'], query: { status: 'PROCESSING' }, tone: 'plain' },
      { icon: 'payments', label: 'Czekają na przedpłatę', count: s?.unpaid ?? 0, link: [...base, 'zamowienia'], query: { kolejka: 'PREPAYMENT' }, tone: 'plain' },
      { icon: 'mail', label: 'Nowe wiadomości od klientów', count: this.ctx.inbox()?.unread ?? 0, link: [...base, 'wiadomosci'], query: { widok: 'UNREAD' }, tone: 'warn' },
      { icon: 'reply', label: 'Wiadomości bez odpowiedzi', count: this.ctx.inbox()?.unanswered ?? 0, link: [...base, 'wiadomosci'], query: { widok: 'UNANSWERED' }, tone: 'plain' },
      { icon: 'star', label: 'Opinie do sprawdzenia', count: this.pendingReviews.value()?.count ?? 0, link: [...base, 'opinie'], tone: 'plain' },
      { icon: 'alert', label: 'Brak lub niski stan', count: (this.catalog.value()?.lowStockVariants ?? 0) + (this.catalog.value()?.outOfStockVariants ?? 0),
        link: [...base, 'magazyn'], query: { niski: '1' }, tone: 'warn' },
    ];
    return list.filter((t) => t.count > 0);
  });
  /** A source of the numbers failed: say so instead of showing zeros or "all done". */
  protected readonly loadFailed = computed(() => this.ctx.inboxFailed() || [this.stats, this.summary, this.summaryPrev, this.daily, this.dailyPrev, this.catalog, this.openReturns, this.pendingReviews].some((r) => !!r.error()));
  protected reloadAll(): void {
    void this.ctx.refreshInbox();
    for (const r of [this.stats, this.summary, this.summaryPrev, this.daily, this.dailyPrev, this.top, this.recent, this.catalog, this.lowStock, this.openReturns, this.pendingReviews]) r.reload();
  }
  protected readonly todosLoading = computed(() =>
    (this.canOrders && (this.stats.isLoading() || this.openReturns.isLoading())) ||
    (this.canProducts && (this.catalog.isLoading() || this.pendingReviews.isLoading())) ||
    (this.ctx.can('CUSTOMERS_READ') && !this.ctx.inbox() && !this.ctx.inboxFailed()));

  constructor() {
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

/** Days of sales history in a plan without advanced analytics (matches the server). */
const BASIC_HISTORY_DAYS = 62;

/** `YYYY-MM-DD` minus `n` days. */
function daysBack(day: string, n: number): string {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}
