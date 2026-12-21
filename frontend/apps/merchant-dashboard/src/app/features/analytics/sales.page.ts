import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AnalyticsApi, SalesDay, SalesReport, SalesRow, SalesTotals } from '@shopivo/api-client';
import { ORDER_STATUS_LABELS, OrderPaymentMethod, OrderStatus, PAYMENT_METHOD_LABELS } from '@shopivo/shared-models';
import {
  AlertComponent, ButtonComponent, ChartSeries, InfoTipComponent, LineChartComponent, PeriodPickerComponent, PeriodValue,
  comparePeriod, daysBetween, downloadBlob, formatMoney, icons, periodLabel, rxResource, todayPl,
} from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { PlanLock } from '../store/plan-lock';
import { BASIC_HISTORY_DAYS, STATS_STYLES, StatsTabs, addDays, change, num, rate, saveStatsPeriod, savedStatsPeriod } from './stats-shared';

type Metric = 'revenue' | 'orders' | 'aov' | 'units';

const DAY = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
const WEEKDAYS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
const WEEKDAYS_SHORT = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
/** Matches Sales.HOURLY_DAYS on the server. */
const HOURLY_DAYS = 31;
const DAY_SHORT = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric' });
const DAY_LONG = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short' });
const SOURCE_LABELS: Record<string, string> = { STOREFRONT: 'Sklep internetowy', PANEL: 'Dodane w panelu' };
const STATUS_COLORS: Record<string, string> = { NEW: '#c27c0e', PROCESSING: '#2e59ae', SHIPPED: '#6b4fc4', COMPLETED: '#1a7f5a', CANCELED: '#9aa1ab' };

/**
 * Statystyki → Sprzedaż: what the orders of a period are made of, how they changed against the period before, when
 * customers buy and what sells (categories, brands, products), how they pay, which delivery they pick and where orders come from.
 */
@Component({
  selector: 'sv-sales-page',
  imports: [StatsTabs, PlanLock, RouterLink, NgTemplateOutlet, LucideDynamicIcon, LineChartComponent, PeriodPickerComponent, ButtonComponent,
    AlertComponent, InfoTipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [STATS_STYLES, `
    .st-kpis.four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    @media (max-width: 899px) { .st-kpis.four { grid-template-columns: 1fr 1fr; } .st-kpis.four .st-kpi:first-child { grid-column: auto; } }
    .st-money td { padding-top: 8px; padding-bottom: 8px; }
    .st-money td:not(:first-child) { white-space: nowrap; }
    .st-money .is-total td { font-weight: 600; color: #111; border-top: 1px solid var(--color-line); }
    .st-money .is-minor td { color: #707070; font-size: 12.5px; }
    .st-heat { display: grid; grid-template-columns: 34px repeat(24, minmax(14px, 1fr)); gap: 3px; min-width: 520px; font-size: 11px; color: #707070; }
    .st-heat.st-heat-days { grid-template-columns: 84px repeat(24, minmax(14px, 1fr)); min-width: 580px; }
    .st-heat-days > span { white-space: nowrap; }
    .st-heat-days .st-cell { height: 16px; }
    .st-heat > span { display: flex; align-items: center; }
    .st-cell { height: 20px; border-radius: 3px; background: #f0f2f5; }
    .st-legend { display: inline-block; width: 12px; height: 12px; border-radius: 3px; }
  `],
  template: `
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        <h1 class="text-[22px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[28px]">Statystyki</h1>
      </div>
      <div class="flex flex-wrap items-center gap-2 max-sm:w-full">
        <sv-period-picker class="max-sm:w-full" [timeZone]="zone()" [value]="period()" (valueChange)="setPeriod($event)" />
        <button sv-button variant="secondary" type="button" class="max-sm:flex-1" [disabled]="!report.hasValue()" (click)="exportCsv()">
          <svg [lucideIcon]="icons.download" /><span>Eksportuj CSV</span>
        </button>
      </div>
    </header>
    <sv-stats-tabs class="mt-4" />

    @if (historyLocked()) {
      <sv-plan-lock class="mt-4 block" feature="analytics.advanced" />
    } @else {
      @if (report.error() || prev.error()) {
        <sv-alert tone="error" class="mt-4 block">Nie udało się wczytać statystyk sprzedaży.
          <button type="button" class="ml-1 font-medium underline underline-offset-2" (click)="report.reload(); prev.reload()">Spróbuj ponownie</button></sv-alert>
      }
      @if (compareLocked()) {
        <p class="mt-3 text-[12.5px] text-ink-muted">Porównanie z okresem sprzed ponad 60 dni jest w planie z zaawansowanymi statystykami — wyniki pokazujemy bez porównania.</p>
      }

      <!-- Key figures with the chart of the chosen one -->
      <section class="st-card mt-4 overflow-hidden" aria-labelledby="sa-perf">
        <h2 id="sa-perf" class="sr-only">Najważniejsze wskaźniki</h2>
        <div class="st-kpis" role="group" aria-label="Wskaźniki sprzedaży">
          @for (k of kpis(); track k.id) {
            @if (k.metric) {
              <button type="button" class="st-kpi" [attr.aria-pressed]="metric() === k.metric" (click)="metric.set(k.metric)">
                <ng-container [ngTemplateOutlet]="kpi" [ngTemplateOutletContext]="{ $implicit: k }" />
              </button>
            } @else {
              <div class="st-kpi"><ng-container [ngTemplateOutlet]="kpi" [ngTemplateOutletContext]="{ $implicit: k }" /></div>
            }
          }
        </div>
        <ng-template #kpi let-k>
          <span class="flex items-center gap-1 text-[12.5px] font-medium text-[#666]">{{ k.label }}</span>
          @if (!report.hasValue()) {
            <span class="sv-shimmer mt-2 block h-7 w-24 rounded-[6px]"></span>
          } @else {
            <span class="mt-1.5 block break-words text-[clamp(18px,1.7vw,25px)] font-semibold tabular-nums tracking-[-0.03em] text-[#111]">{{ k.value }}</span>
            <span class="mt-1 flex min-h-[18px] items-center gap-1.5 text-[12px] text-[#707070]">
              @if (k.change; as c) {
                <span class="st-delta" [class]="c.tone">@if (c.tone !== 'flat' && c.text !== 'nowe') {
                  <svg [lucideIcon]="c.tone === 'up' ? icons.arrowUp : icons.arrowDown" [size]="14" [strokeWidth]="2.5" aria-hidden="true" />
                  <span class="sr-only">{{ c.tone === 'up' ? 'Wzrost o ' : 'Spadek o ' }}</span>
                }{{ c.text }}</span><span class="sr-only">{{ vsText() }}</span>
              }
            </span>
          }
        </ng-template>
        <div class="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
          <span class="text-[12px] font-medium text-ink">{{ metricLabel() }} · {{ rangeText() }}</span>
          <div class="flex items-center gap-4 text-[12px] text-ink-soft" aria-hidden="true">
            <span class="flex items-center gap-1.5"><span class="st-swatch bg-[#2e59ae]"></span>Ten okres</span>
            @if (series().length > 1) {<span class="flex items-center gap-1.5"><span class="st-swatch bg-[#98b6e4]"></span>{{ prevName() }}</span>}
          </div>
        </div>
        <div class="px-5 pb-5 pt-3">
          @if (!report.hasValue()) {
            <div class="sv-shimmer h-56"></div>
          } @else {
            <sv-line-chart [kind]="labels().length > 1 ? 'line' : 'bar'" [labels]="labels()" [series]="series()" [height]="240" [format]="axis()"
              [ariaLabel]="'Wykres: ' + metricLabel() + ', ' + rangeText()">
              <div class="flex flex-col items-center text-center">
                <span class="mb-2.5 flex size-10 items-center justify-center rounded-full border border-line bg-[#F7F7F5] text-[#8A8F88]" aria-hidden="true"><svg [lucideIcon]="icons.chartLine" [size]="18" [strokeWidth]="1.6" /></span>
                <p class="text-[13px] font-medium text-ink">Brak sprzedaży w tym okresie</p>
                <p class="mt-0.5 text-[12px] text-ink-muted">Wykres pojawi się po pierwszych zamówieniach.</p>
              </div>
            </sv-line-chart>
          }
        </div>
      </section>

      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <!-- What the sales are made of -->
        <section class="st-card" aria-labelledby="sa-money">
          <div class="px-5 pt-4">
            <h2 id="sa-money" class="st-h">Z czego składa się sprzedaż
              <sv-info-tip text="Zamówienia złożone w okresie, bez anulowanych. Kwoty brutto, tak jak zapłacił klient. Zwroty pieniędzy to kwoty oddane klientom w tym okresie — także za zamówienia z wcześniejszych okresów." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          </div>
          <div class="st-scroll mt-2">
            <table class="st-table st-money">
              <thead><tr><th scope="col"><span class="sr-only">Pozycja</span></th><th scope="col">Ten okres</th>@if (hasPrev()) {<th scope="col">{{ prevName() }}</th>}</tr></thead>
              <tbody>
                @for (m of money(); track m.label) {
                  <tr [class.is-total]="m.total" [class.is-minor]="m.minor">
                    <td>{{ m.label }}@if (m.help) {<sv-info-tip class="ml-1" [text]="m.help" [label]="'Co to jest: ' + m.label" />}</td>
                    <td>{{ m.now }}</td>
                    @if (hasPrev()) {<td class="text-ink-muted">{{ m.before }}</td>}
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <!-- Order statuses -->
        <section class="st-card p-5" aria-labelledby="sa-status">
          <h2 id="sa-status" class="st-h">Zamówienia według statusu
            <sv-info-tip text="Obecny status zamówień złożonych w okresie, także anulowanych." /></h2>
          <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          @if (statuses().length) {
            <div class="my-4 flex h-2 overflow-hidden rounded-full bg-[#eee]" aria-hidden="true">
              @for (s of statuses(); track s.key) {<span [style.width.%]="s.width" [style.background]="s.color"></span>}
            </div>
            <ul class="space-y-2.5 text-[13px]">
              @for (s of statuses(); track s.key) {
                <li class="flex items-center justify-between gap-3">
                  <span class="flex items-center gap-2"><span class="st-swatch" [style.background]="s.color"></span>{{ s.label }}</span>
                  <span class="tabular-nums"><strong class="font-semibold">{{ s.orders }}</strong><span class="ml-1.5 text-ink-muted">{{ s.revenue }}</span></span>
                </li>
              }
            </ul>
            @if (report.value()!.totals.canceled) {
              <p class="mt-4 rounded-lg bg-[#f7f7f5] px-3 py-2.5 text-[12.5px] text-ink-soft">Anulowano {{ canceledShare() }} zamówień okresu ({{ fmt(report.value()!.totals.canceled) }}) — nie wliczamy ich do sprzedaży.</p>
            }
          } @else {
            <p class="mt-4 text-[13px] text-ink-muted">Brak zamówień w tym okresie.</p>
          }
        </section>
      </div>

      <!-- When customers buy -->
      <section class="st-card mt-5 p-5" aria-labelledby="sa-heat">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="sa-heat" class="st-h">Kiedy klienci kupują
              <sv-info-tip text="Liczba zamówień według dnia tygodnia i godziny złożenia (czas sklepu). Pomaga wybrać porę wysyłki newslettera, startu promocji czy publikacji postów." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}{{ heat().byDate ? '' : ' · łącznie według dnia tygodnia' }}</p>
          </div>
          @if (peak(); as p) {
            <p class="text-[12.5px] text-ink-soft">Najwięcej zamówień: <strong class="font-semibold text-ink">{{ p.day }}</strong> · <strong class="font-semibold text-ink">{{ p.hour }}</strong></p>
          }
        </div>
        @if (heat().max) {
          <div class="st-scroll mt-4 pb-1">
            <div class="st-heat" [class.st-heat-days]="heat().byDate" role="img"
              [attr.aria-label]="(heat().byDate ? 'Zamówienia według dnia i godziny. ' : 'Zamówienia według dnia tygodnia i godziny. ') + (peak() ? 'Najwięcej: ' + peak()!.day + ', ' + peak()!.hour : '')">
              <span></span>
              @for (h of hours; track h) {<span class="justify-center">{{ h % 3 === 0 ? h : '' }}</span>}
              @for (row of heat().rows; track row.key) {
                <span>{{ row.day }}</span>
                @for (c of row.cells; track $index) {
                  <span class="st-cell" [style.background]="c.color" [attr.title]="c.title"></span>
                }
              }
            </div>
          </div>
          <div class="mt-3 flex items-center gap-1.5 text-[11.5px] text-ink-muted" aria-hidden="true">
            mniej @for (c of heatLevels; track c) {<span class="st-legend" [style.background]="c"></span>} więcej
          </div>
        } @else {
          <p class="mt-4 text-[13px] text-ink-muted">Brak zamówień w tym okresie.</p>
        }
      </section>

      <!-- Categories and brands -->
      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        @for (g of groups(); track g.id) {
          <section class="st-card" [attr.aria-labelledby]="'sa-' + g.id">
            <div class="px-5 pt-4">
              <h2 [id]="'sa-' + g.id" class="st-h">{{ g.title }}<sv-info-tip [text]="g.help" /></h2>
              <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
            </div>
            @if (g.rows.length) {
              <div class="st-scroll mt-2"><table class="st-table">
                <thead><tr><th scope="col">{{ g.column }}</th><th scope="col">Sztuki</th><th scope="col">Przychód</th></tr></thead>
                <tbody>
                  @for (r of g.rows; track r.key) {
                    <tr><td><span class="block max-w-[260px] truncate font-medium text-ink">{{ r.name }}</span>
                      <div class="st-bar mt-1.5 max-w-[220px]"><span class="bg-[#2e59ae]" [style.width.%]="r.width"></span></div></td>
                      <td>{{ r.units }}</td><td>{{ r.revenue }}</td></tr>
                  }
                </tbody>
              </table></div>
            } @else {
              <p class="st-empty mt-3">{{ g.empty }}</p>
            }
          </section>
        }
      </div>

      <!-- Payment, delivery, source -->
      <div class="mt-5 grid items-start gap-5 lg:grid-cols-3">
        @for (g of splits(); track g.id) {
          <section class="st-card p-5" [attr.aria-labelledby]="'sa-' + g.id">
            <h2 [id]="'sa-' + g.id" class="st-h">{{ g.title }}</h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
            @if (g.rows.length) {
              <ul class="mt-4 space-y-3.5">
                @for (r of g.rows; track r.key) {
                  <li>
                    <div class="flex items-center justify-between gap-3 text-[13px]">
                      <span class="min-w-0 truncate font-medium text-ink">{{ r.label }}</span>
                      <span class="shrink-0 tabular-nums"><strong class="font-semibold">{{ r.share }}</strong></span>
                    </div>
                    <div class="st-bar mt-1.5"><span class="bg-[#2e59ae]" [style.width.%]="r.width"></span></div>
                    <p class="mt-1 text-[12px] text-ink-muted">{{ r.orders }} zam. · {{ r.revenue }}</p>
                  </li>
                }
              </ul>
            } @else {
              <p class="mt-4 text-[13px] text-ink-muted">Brak zamówień w tym okresie.</p>
            }
          </section>
        }
      </div>

      <!-- Products -->
      <section class="st-card mt-5" aria-labelledby="sa-prod">
        <div class="px-5 pt-4">
          <h2 id="sa-prod" class="st-h">Najlepiej sprzedające się produkty
            <sv-info-tip text="Przychód z produktu po rabatach na pozycji (bez dostawy i opłat). Udział — część wartości wszystkich sprzedanych produktów." /></h2>
          <p class="mt-1 text-[12px] text-ink-muted">Według przychodu · {{ rangeText() }}</p>
        </div>
        @if (products().length) {
          <div class="st-scroll mt-2"><table class="st-table">
            <thead><tr><th scope="col">Produkt</th><th scope="col">Zamówienia</th><th scope="col">Sztuki</th><th scope="col">Przychód</th><th scope="col">Udział</th></tr></thead>
            <tbody>
              @for (p of products(); track $index) {
                <tr>
                  <td>
                    @if (p.productId) {
                      <a class="flex min-w-[220px] items-center gap-3 hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'produkty', p.productId]">
                        <ng-container [ngTemplateOutlet]="thumb" [ngTemplateOutletContext]="{ $implicit: p }" />
                      </a>
                    } @else {
                      <span class="flex min-w-[220px] items-center gap-3"><ng-container [ngTemplateOutlet]="thumb" [ngTemplateOutletContext]="{ $implicit: p }" /></span>
                    }
                  </td>
                  <td>{{ p.orders }}</td><td>{{ p.units }}</td><td>{{ p.revenue }}</td><td>{{ p.share }}</td>
                </tr>
              }
            </tbody>
          </table></div>
          <ng-template #thumb let-p>
            <span class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-line bg-[#f7f7f5] text-ink-muted">
              @if (p.thumbnailUrl) {<img [src]="p.thumbnailUrl" alt="" class="size-full object-cover" loading="lazy" />} @else {<svg [lucideIcon]="icons.image" [size]="15" />}
            </span>
            <span class="min-w-0"><span class="block truncate font-medium text-ink">{{ p.name }}</span>
              @if (!p.productId) {<span class="block text-[11.5px] text-ink-muted">produkt usunięty</span>}</span>
          </ng-template>
        } @else {
          <p class="st-empty mt-3">Brak sprzedaży w tym okresie.</p>
        }
      </section>

      <details class="st-card mt-5 px-5 py-4 text-[12.5px] leading-relaxed text-ink-soft">
        <summary class="cursor-pointer font-medium text-ink">Jak liczymy sprzedaż?</summary>
        <ul class="mt-2 list-disc space-y-1 pl-5">
          <li>Liczymy zamówienia złożone w wybranym okresie — ze sklepu i dodane w panelu — według dnia złożenia w strefie czasowej sklepu ({{ zone() }}). Również nieopłacone.</li>
          <li>Anulowanych zamówień nie wliczamy do sprzedaży; pokazujemy je osobno w statusach.</li>
          <li>Wartość zamówień = wartość produktów − rabaty + dostawa + opłaty dodatkowe (za płatność, prezent, pakowanie). Kwoty brutto, w tym VAT.</li>
          <li>Zwroty pieniędzy to kwoty zwrócone w tym okresie (potwierdzone przez operatora płatności albo rozliczone poza nim przy zwrocie). Nie zmieniają sprzedaży z dnia zamówienia.</li>
          <li>Produkt w kilku kategoriach liczy się w każdej z nich, więc suma kategorii może być większa niż sprzedaż.</li>
        </ul>
      </details>
    }
  `,
})
export class SalesPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(AnalyticsApi);
  protected readonly icons = icons;
  protected readonly hours = Array.from({ length: 24 }, (_, i) => i);
  protected fmt = num;

  protected readonly zone = computed(() => this.ctx.store()?.timezone ?? 'Europe/Warsaw');
  private readonly currency = computed(() => this.ctx.store()?.defaultCurrency ?? 'PLN');
  protected readonly period = signal<PeriodValue>(savedStatsPeriod(this.ctx.store()?.timezone ?? 'Europe/Warsaw'));
  private readonly compareRange = computed(() => comparePeriod(this.period()));
  private readonly oldestAllowed = computed(() => (this.ctx.hasFeature('analytics.advanced') ? '' : addDays(todayPl(new Date(), this.zone()), -(BASIC_HISTORY_DAYS - 1))));
  protected readonly historyLocked = computed(() => this.period().from < this.oldestAllowed());
  protected readonly compareLocked = computed(() => !this.historyLocked() && (this.compareRange()?.from ?? '9') < this.oldestAllowed());
  private readonly t = computed(() => this.ctx.tenantId());

  protected readonly report = rxResource({
    params: () => (this.historyLocked() ? undefined : { t: this.t(), from: this.period().from, to: this.period().to }),
    stream: ({ params }) => this.api.sales(params.t, params.from, params.to),
  });
  protected readonly prev = rxResource({
    params: () => {
      const c = this.compareRange();
      return c && !this.historyLocked() && !this.compareLocked() ? { t: this.t(), ...c } : undefined;
    },
    stream: ({ params }) => this.api.sales(params.t, params.from, params.to),
  });
  private readonly before = computed<SalesReport | undefined>(() => (this.compareRange() && !this.compareLocked() && this.prev.hasValue() ? this.prev.value() : undefined));
  protected readonly hasPrev = computed(() => !!this.before());

  protected readonly metric = signal<Metric>('revenue');
  protected readonly rangeText = computed(() => periodLabel(this.period().from, this.period().to));
  protected readonly vsText = computed(() => (this.period().compare === 'year' ? 'vs rok wcześniej' : 'vs poprzedni okres'));
  protected readonly prevName = computed(() => (this.period().compare === 'year' ? 'Rok wcześniej' : 'Poprzedni okres'));
  protected readonly metricLabel = computed(() => ({ revenue: 'Wartość zamówień', orders: 'Zamówienia', aov: 'Średnia wartość zamówienia', units: 'Sprzedane sztuki' })[this.metric()]);

  private money$(minor: number): string {
    return formatMoney(minor, this.currency());
  }

  protected readonly kpis = computed(() => {
    const a = this.report.value()?.totals;
    const b = this.before()?.totals;
    const known = !!b;
    const aov = (x?: SalesTotals) => (x && x.orders ? Math.round(x.totalMinor / x.orders) : 0);
    return [
      { id: 'r', metric: 'revenue' as Metric, label: 'Wartość zamówień', value: a ? this.money$(a.totalMinor) : '—', change: a ? change(a.totalMinor, b?.totalMinor ?? 0, known) : null },
      { id: 'o', metric: 'orders' as Metric, label: 'Zamówienia', value: a ? num(a.orders) : '—', change: a ? change(a.orders, b?.orders ?? 0, known) : null },
      { id: 'a', metric: 'aov' as Metric, label: 'Średnia wartość zamówienia', value: a?.orders ? this.money$(aov(a)) : '—', change: a?.orders ? change(aov(a), aov(b), known) : null },
      { id: 'u', metric: 'units' as Metric, label: 'Sprzedane sztuki', value: a ? num(a.units) : '—', change: a ? change(a.units, b?.units ?? 0, known) : null },
      { id: 'c', metric: null, label: 'Kupujący', value: a ? num(a.customers) : '—', change: a ? change(a.customers, b?.customers ?? 0, known) : null },
    ];
  });

  // ------------------------------------------------------------------------------------------- chart
  private readonly weekly = computed(() => daysBetween(this.period().from, this.period().to) > 62);
  private bucket(d: SalesDay[]): SalesDay[] {
    if (!this.weekly()) return d;
    const out: SalesDay[] = [];
    for (let i = 0; i < d.length; i += 7) {
      const w = d.slice(i, i + 7);
      out.push({ day: w[0].day, orders: w.reduce((n, x) => n + x.orders, 0), units: w.reduce((n, x) => n + x.units, 0), revenueMinor: w.reduce((n, x) => n + x.revenueMinor, 0) });
    }
    return out;
  }
  private value(d: SalesDay, m: Metric): number {
    return m === 'orders' ? d.orders : m === 'units' ? d.units : m === 'revenue' ? d.revenueMinor / 100 : d.orders ? d.revenueMinor / 100 / d.orders : 0;
  }
  protected readonly labels = computed(() => this.bucket(this.report.value()?.daily ?? []).map((d) => (this.weekly() ? 'tydz. od ' : '') + DAY.format(new Date(d.day + 'T12:00:00'))));
  protected readonly series = computed<ChartSeries[]>(() => {
    const cur = this.report.value()?.daily ?? [];
    const prev = this.before()?.daily ?? [];
    if (!cur.some((x) => x.orders > 0) && !prev.some((x) => x.orders > 0)) return [];
    const m = this.metric();
    return [
      { name: 'Ten okres', color: '#2e59ae', values: this.bucket(cur).map((x) => this.value(x, m)) },
      ...(prev.length ? [{ name: this.prevName(), color: '#98b6e4', dashed: true, values: this.bucket(prev).map((x) => this.value(x, m)) }] : []),
    ];
  });
  protected readonly axis = computed(() => (this.metric() === 'orders' || this.metric() === 'units'
    ? (v: number) => String(Math.round(v))
    : (v: number) => `${Math.round(v).toLocaleString('pl-PL')} ${this.currency() === 'PLN' ? 'zł' : this.currency()}`));

  // ------------------------------------------------------------------------------------------- money
  protected readonly money = computed(() => {
    const a = this.report.value()?.totals;
    const b = this.before()?.totals;
    const m = (v: number | undefined, sign = '') => (v === undefined ? '—' : (sign && v ? sign : '') + this.money$(v));
    type Line = { label: string; now: string; before: string; total?: boolean; minor?: boolean; help?: string };
    const line = (label: string, f: (x: SalesTotals) => number, sign = '', extra: Partial<Line> = {}): Line =>
      ({ label, now: m(a ? f(a) : undefined, sign), before: m(b ? f(b) : undefined, sign), ...extra });
    return [
      line('Wartość produktów', (x) => x.productsMinor, '', { help: 'Cena sprzedanych produktów przed rabatami.' }),
      line('Rabaty', (x) => x.discountsMinor, '− ', { help: 'Kody rabatowe i rabaty naliczone w koszyku (ceny promocyjne są już w wartości produktów).' }),
      line('Dostawa', (x) => x.shippingMinor, '+ '),
      line('Opłaty dodatkowe', (x) => x.feesMinor, '+ ', { help: 'Opłata za sposób płatności (np. pobranie), wiadomość prezentowa i pakowanie na prezent.' }),
      line('Wartość zamówień', (x) => x.totalMinor, '', { total: true }),
      line('w tym VAT', (x) => x.taxMinor, '', { minor: true }),
      line('Wartość netto (bez VAT)', (x) => x.totalMinor - x.taxMinor, '', { minor: true }),
      line('Zwroty pieniędzy', (x) => x.refundsMinor, '− ', { help: 'Kwoty zwrócone klientom w tym okresie.' }),
      line('Po zwrotach', (x) => x.totalMinor - x.refundsMinor, '', { total: true }),
    ];
  });

  protected readonly statuses = computed(() => {
    const rows = this.report.value()?.statuses ?? [];
    const total = rows.reduce((n, r) => n + r.orders, 0);
    return rows.map((r) => ({
      key: r.key, label: ORDER_STATUS_LABELS[r.key as OrderStatus] ?? r.key, color: STATUS_COLORS[r.key] ?? '#9aa1ab',
      orders: num(r.orders), revenue: this.money$(r.revenueMinor), width: total ? (r.orders / total) * 100 : 0,
    }));
  });
  protected readonly canceledShare = computed(() => {
    const t = this.report.value()?.totals;
    return t ? rate(t.canceled, t.canceled + t.orders) : '';
  });

  // ------------------------------------------------------------------------------------------- heatmap
  /** Empty, then three shades: each cell takes the shade of its third of the busiest cell (legend uses the same). */
  protected readonly heatLevels = ['#f0f2f5', 'rgba(46, 89, 174, 0.3)', 'rgba(46, 89, 174, 0.65)', '#2e59ae'];
  /**
   * Orders by hour for each day of the period (up to 31 days), or added up by weekday for longer periods — a grid of
   * 90 rows would not fit.
   */
  protected readonly heat = computed(() => {
    const r = this.report.value();
    const { from, to } = this.period();
    const byDate = !!r?.hourly && daysBetween(from, to) <= HOURLY_DAYS;
    const level = (orders: number, max: number) => this.heatLevels[orders ? Math.min(3, Math.ceil((orders / max) * 3)) : 0];
    const cell = (label: string, h: number, c: { orders: number; revenueMinor: number } | undefined, max: number) => ({
      color: level(c?.orders ?? 0, max),
      title: `${label}, ${h}:00–${h + 1}:00 — ${c?.orders ?? 0} zam.${c?.orders ? ', ' + this.money$(c.revenueMinor) : ''}`,
    });
    if (byDate) {
      const cells = new Map(r!.hourly!.map((c) => [`${c.day} ${c.hour}`, c]));
      const max = Math.max(0, ...r!.hourly!.map((c) => c.orders));
      const rows = [];
      for (let d = from; d <= to; d = addDays(d, 1)) {
        const long = DAY_LONG.format(new Date(d + 'T00:00:00Z'));
        rows.push({ key: d, day: DAY_SHORT.format(new Date(d + 'T00:00:00Z')), cells: this.hours.map((h) => cell(long, h, cells.get(`${d} ${h}`), max)) });
      }
      return { byDate, max, rows };
    }
    const cells = r?.heatmap ?? [];
    const max = Math.max(0, ...cells.map((c) => c.orders));
    const at = new Map(cells.map((c) => [`${c.weekday} ${c.hour}`, c]));
    return {
      byDate,
      max,
      rows: WEEKDAYS_SHORT.map((day, d) => ({ key: day, day, cells: this.hours.map((h) => cell(WEEKDAYS[d], h, at.get(`${d + 1} ${h}`), max)) })),
    };
  });
  /** The busiest cell: a date (a weekday for long periods) and an hour; the earliest one on a tie. */
  protected readonly peak = computed(() => {
    const r = this.report.value();
    const byDate = this.heat().byDate;
    const cells: { key: string; hour: number; orders: number }[] = byDate
      ? (r?.hourly ?? []).map((c) => ({ key: c.day, hour: c.hour, orders: c.orders }))
      : (r?.heatmap ?? []).map((c) => ({ key: String(c.weekday), hour: c.hour, orders: c.orders }));
    const top = cells.reduce<(typeof cells)[number] | null>((best, c) => (c.orders > (best?.orders ?? 0) ? c : best), null);
    if (!top) return null;
    return { day: byDate ? DAY_LONG.format(new Date(top.key + 'T00:00:00Z')) : WEEKDAYS[Number(top.key) - 1].toLowerCase(), hour: `${top.hour}:00–${top.hour + 1}:00` };
  });

  // ------------------------------------------------------------------------------------------- breakdowns
  protected readonly groups = computed(() => {
    const r = this.report.value();
    const rows = (list: SalesRow[]) => {
      const max = Math.max(1, ...list.map((x) => x.revenueMinor));
      return list.map((x) => ({ key: x.key, name: x.name ?? x.key, units: num(x.units), revenue: this.money$(x.revenueMinor), width: (x.revenueMinor / max) * 100 }));
    };
    return [
      { id: 'cat', title: 'Sprzedaż według kategorii', column: 'Kategoria', rows: rows(r?.categories ?? []),
        help: 'Przychód z produktów po rabatach na pozycji. Produkt w kilku kategoriach liczy się w każdej z nich.',
        empty: 'Brak sprzedaży produktów przypisanych do kategorii.' },
      { id: 'brand', title: 'Sprzedaż według marek', column: 'Marka', rows: rows(r?.brands ?? []),
        help: 'Przychód z produktów po rabatach na pozycji, według marki ustawionej w produkcie.',
        empty: 'Brak sprzedaży produktów z przypisaną marką.' },
    ];
  });

  protected readonly splits = computed(() => {
    const r = this.report.value();
    const rows = (list: SalesRow[], label: (k: string) => string) => {
      const total = list.reduce((n, x) => n + x.revenueMinor, 0);
      return list.map((x) => ({
        key: x.key, label: label(x.key), orders: num(x.orders), revenue: this.money$(x.revenueMinor),
        share: rate(x.revenueMinor, total), width: total ? (x.revenueMinor / total) * 100 : 0,
      }));
    };
    return [
      { id: 'pay', title: 'Metody płatności', rows: rows(r?.payments ?? [], (k) => PAYMENT_METHOD_LABELS[k as OrderPaymentMethod] ?? k) },
      { id: 'ship', title: 'Sposoby dostawy', rows: rows(r?.shipping ?? [], (k) => k || 'Bez dostawy') },
      { id: 'src', title: 'Źródło zamówień', rows: rows(r?.sources ?? [], (k) => SOURCE_LABELS[k] ?? k) },
    ];
  });

  protected readonly products = computed(() => {
    const r = this.report.value();
    if (!r) return [];
    const total = Math.max(1, r.totals.productsMinor - r.totals.discountsMinor);
    return r.products.map((p) => ({ ...p, orders: num(p.orders), units: num(p.units), revenue: this.money$(p.revenueMinor), share: rate(p.revenueMinor, total) }));
  });

  protected exportCsv(): void {
    const r = this.report.value();
    if (!r) return;
    const q = (v: string | number) => {
      const s = String(v);
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const zl = (minor: number) => (minor / 100).toFixed(2).replace('.', ',');
    const t = r.totals;
    const lines: (string | number)[][] = [
      ['Statystyki — sprzedaż', `${this.period().from} – ${this.period().to}`], [],
      ['Zamówienia', 'Sprzedane sztuki', 'Kupujący', 'Wartość produktów', 'Rabaty', 'Dostawa', 'Opłaty dodatkowe', 'Wartość zamówień', 'VAT', 'Zwroty pieniędzy', 'Anulowane zamówienia', 'Wartość anulowanych'],
      [t.orders, t.units, t.customers, zl(t.productsMinor), zl(t.discountsMinor), zl(t.shippingMinor), zl(t.feesMinor), zl(t.totalMinor), zl(t.taxMinor), zl(t.refundsMinor), t.canceled, zl(t.canceledMinor)], [],
      ['Dzień', 'Zamówienia', 'Sztuki', 'Wartość'], ...r.daily.map((d) => [d.day, d.orders, d.units, zl(d.revenueMinor)]), [],
      ['Dzień tygodnia', 'Godzina', 'Zamówienia', 'Wartość'], ...r.heatmap.map((c) => [WEEKDAYS[c.weekday - 1], c.hour, c.orders, zl(c.revenueMinor)]), [],
      ['Kategoria', 'Zamówienia', 'Sztuki', 'Przychód'], ...r.categories.map((c) => [c.name ?? c.key, c.orders, c.units, zl(c.revenueMinor)]), [],
      ['Marka', 'Zamówienia', 'Sztuki', 'Przychód'], ...r.brands.map((c) => [c.name ?? c.key, c.orders, c.units, zl(c.revenueMinor)]), [],
      ['Metoda płatności', 'Zamówienia', 'Wartość'], ...r.payments.map((c) => [PAYMENT_METHOD_LABELS[c.key as OrderPaymentMethod] ?? c.key, c.orders, zl(c.revenueMinor)]), [],
      ['Sposób dostawy', 'Zamówienia', 'Wartość'], ...r.shipping.map((c) => [c.key || 'Bez dostawy', c.orders, zl(c.revenueMinor)]), [],
      ['Źródło', 'Zamówienia', 'Wartość'], ...r.sources.map((c) => [SOURCE_LABELS[c.key] ?? c.key, c.orders, zl(c.revenueMinor)]), [],
      ['Status', 'Zamówienia', 'Wartość'], ...r.statuses.map((c) => [ORDER_STATUS_LABELS[c.key as OrderStatus] ?? c.key, c.orders, zl(c.revenueMinor)]), [],
      ['Produkt', 'Zamówienia', 'Sztuki', 'Przychód'], ...r.products.map((p) => [p.name, p.orders, p.units, zl(p.revenueMinor)]),
    ];
    const csv = '\uFEFF' + lines.map((l) => l.map(q).join(';')).join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `statystyki-sprzedaz-${this.period().from}-${this.period().to}.csv`);
  }

  protected setPeriod(v: PeriodValue): void {
    this.period.set(v);
    saveStatsPeriod(v);
  }
}
