import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AnalyticsApi, CustomerPlace, CustomerStatsDay, CustomerStatsTotals, TopCustomer } from '@shopivo/api-client';
import {
  AlertComponent, ButtonComponent, ChartSeries, InfoTipComponent, LineChartComponent, PeriodPickerComponent, PeriodValue,
  comparePeriod, daysBetween, downloadBlob, formatMoney, icons, periodLabel, plural, rxResource, todayPl,
} from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { PlanLock } from '../store/plan-lock';
import { BASIC_HISTORY_DAYS, STATS_STYLES, StatsTabs, addDays, change, num, rate, saveStatsPeriod, savedStatsPeriod } from './stats-shared';

const DAY = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
const MONTH = new Intl.DateTimeFormat('pl-PL', { month: 'short', year: 'numeric' });
const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });
const NEW_COLOR = '#2e59ae';
const REPEAT_COLOR = '#e0892b';

/**
 * Statystyki → Klienci: new and returning customers, how many buy again and after how long, what a customer is worth,
 * monthly cohorts, countries and cities, and the best customers of the period.
 */
@Component({
  selector: 'sv-customer-stats-page',
  imports: [StatsTabs, PlanLock, RouterLink, LucideDynamicIcon, LineChartComponent, PeriodPickerComponent, ButtonComponent, AlertComponent, InfoTipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [STATS_STYLES, `
    .st-cohort { width: 100%; min-width: 760px; border-collapse: separate; border-spacing: 3px; font-size: 12px; font-variant-numeric: tabular-nums; }
    .st-cohort th { font-weight: 500; color: var(--color-ink-muted); padding: 4px 6px; white-space: nowrap; text-align: center; }
    .st-cohort th:first-child, .st-cohort td:first-child { text-align: left; }
    .st-cohort td { padding: 0; text-align: center; white-space: nowrap; }
    .st-cohort td > span { display: block; min-width: 44px; padding: 6px 4px; border-radius: 4px; }
    .st-cohort .m { width: 6.4%; }
    .st-cohort td.lbl { padding: 0 8px 0 0; color: var(--color-ink); font-weight: 500; }
    .st-cohort td.num { padding: 0 8px; color: var(--color-ink-soft); text-align: right; }
  `],
  template: `
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        <h1 class="text-[22px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[28px]">Statystyki</h1>
      </div>
      <div class="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:flex-nowrap">
        <sv-period-picker class="max-sm:min-w-0 max-sm:flex-1" [timeZone]="zone()" [value]="period()" (valueChange)="setPeriod($event)" />
        <button sv-button variant="secondary" type="button" class="max-sm:shrink-0" [disabled]="!report.hasValue()" (click)="exportCsv()">
          <svg [lucideIcon]="icons.download" /><span><span class="max-sm:hidden">Eksportuj </span>CSV</span>
        </button>
      </div>
    </header>
    <sv-stats-tabs class="mt-4" />

    @if (!canCustomers) {
      <p class="mt-6 text-[13px] text-ink-muted">Statystyki klientów wymagają dostępu do klientów — poproś właściciela sklepu o uprawnienie.</p>
    } @else if (historyLocked()) {
      <sv-plan-lock class="mt-4 block" feature="analytics.advanced" />
    } @else {
      @if (report.error()) {
        <sv-alert tone="error" class="mt-4 block">Nie udało się wczytać statystyk klientów.
          <button type="button" class="ml-1 font-medium underline underline-offset-2" (click)="report.reload(); prev.reload()">Spróbuj ponownie</button></sv-alert>
      }
      @if (compareLocked()) {
        <p class="mt-3 text-[12.5px] text-ink-muted">Porównanie z okresem sprzed ponad 60 dni jest w planie z zaawansowanymi statystykami — wyniki pokazujemy bez porównania.</p>
      }

      <!-- Key figures -->
      <section class="st-card mt-4 overflow-hidden" aria-label="Najważniejsze wskaźniki">
        <div class="st-kpis">
          @for (k of kpis(); track k.id) {
            <div class="st-kpi">
              <span class="flex items-center gap-1 text-[12.5px] font-medium text-ink-muted">{{ k.label }}@if (k.help) {<sv-info-tip [text]="k.help" [label]="'Co to jest: ' + k.label" />}</span>
              @if (!report.hasValue()) {
                <span class="sv-shimmer mt-2 block h-7 w-24 rounded-[6px]"></span>
              } @else {
                <span class="mt-1.5 block break-words text-[clamp(18px,1.7vw,25px)] font-semibold tabular-nums tracking-[-0.03em] text-ink">{{ k.value }}</span>
                <span class="mt-1 flex min-h-[18px] items-center gap-1.5 text-[12px] text-ink-muted">
                  @if (k.change; as c) {
                    <span class="st-delta" [class]="c.tone">@if (c.tone !== 'flat' && c.text !== 'nowe') {
                      <svg [lucideIcon]="c.tone === 'up' ? icons.arrowUp : icons.arrowDown" [size]="14" [strokeWidth]="2.5" aria-hidden="true" />
                      <span class="sr-only">{{ c.tone === 'up' ? 'Wzrost o ' : 'Spadek o ' }}</span>
                    }{{ c.text }}</span><span class="sr-only">{{ vsText() }}</span>
                  } @else if (k.note) {<span>{{ k.note }}</span>}
                </span>
              }
            </div>
          }
        </div>
        <div class="grid gap-x-6 gap-y-3 px-5 py-4 text-[13px] sm:grid-cols-4">
          @for (s of details(); track s.label) {
            <div class="min-w-0">
              <p class="flex items-center gap-1 text-[12px] text-ink-muted">{{ s.label }}<sv-info-tip [text]="s.help" [label]="'Co to jest: ' + s.label" /></p>
              <p class="mt-0.5 font-semibold tabular-nums text-ink">{{ s.value }}</p>
              @if (s.note) {<p class="text-[12px] text-ink-muted">{{ s.note }}</p>}
            </div>
          }
        </div>
      </section>

      <!-- First vs repeat orders over time -->
      <section class="st-card mt-5" aria-labelledby="cu-chart">
        <div class="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
          <h2 id="cu-chart" class="st-h">Pierwsze i kolejne zamówienia
            <sv-info-tip text="Pierwsze zamówienie = klient kupił w sklepie po raz pierwszy. Kolejne = klient kupował już wcześniej (w tym okresie albo przed nim)." /></h2>
          <div class="flex items-center gap-4 text-[12px] text-ink-soft" aria-hidden="true">
            <span class="flex items-center gap-1.5"><span class="st-swatch" [style.background]="newColor"></span>Pierwsze</span>
            <span class="flex items-center gap-1.5"><span class="st-swatch" [style.background]="repeatColor"></span>Kolejne</span>
          </div>
        </div>
        <div class="px-5 pb-5 pt-3">
          @if (!report.hasValue()) {
            <div class="sv-shimmer h-56"></div>
          } @else {
            <sv-line-chart [kind]="labels().length > 1 ? 'line' : 'bar'" [labels]="labels()" [series]="series()" [height]="220" [format]="axis"
              [ariaLabel]="'Wykres: pierwsze i kolejne zamówienia, ' + rangeText()">
              <div class="flex flex-col items-center text-center">
                <span class="mb-2.5 flex size-10 items-center justify-center rounded-full border border-line bg-canvas text-ink-muted" aria-hidden="true"><svg [lucideIcon]="icons.users" [size]="18" [strokeWidth]="1.6" /></span>
                <p class="text-[13px] font-medium text-ink">Brak zamówień w tym okresie</p>
                <p class="mt-0.5 text-[12px] text-ink-muted">Wykres pojawi się po pierwszych zamówieniach.</p>
              </div>
            </sv-line-chart>
          }
        </div>
      </section>

      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <!-- New vs returning -->
        <section class="st-card" aria-labelledby="cu-split">
          <div class="px-5 pt-4">
            <h2 id="cu-split" class="st-h">Nowi i powracający
              <sv-info-tip text="Nowy klient złożył pierwsze zamówienie w sklepie w wybranym okresie. Powracający kupował już przed tym okresem." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          </div>
          @if ((report.value()?.totals?.customers ?? 0) > 0) {
            <div class="st-scroll mt-2"><table class="st-table">
              <thead><tr><th scope="col"></th><th scope="col">Klienci</th><th scope="col">Zamówienia</th><th scope="col">Przychód</th><th scope="col">Śr. zamówienie</th></tr></thead>
              <tbody>
                @for (r of split(); track r.label) {
                  <tr>
                    <td><span class="flex items-center gap-2 whitespace-nowrap font-medium text-ink"><span class="st-swatch" [style.background]="r.color"></span>{{ r.label }}</span>
                      <div class="st-bar mt-1.5 max-w-[180px]"><span [style.background]="r.color" [style.width.%]="r.width"></span></div></td>
                    <td>{{ r.customers }}</td><td>{{ r.orders }}</td><td class="whitespace-nowrap">{{ r.revenue }}</td><td class="whitespace-nowrap">{{ r.aov }}</td>
                  </tr>
                }
              </tbody>
            </table></div>
          } @else {
            <p class="st-empty mt-3">Brak zamówień w tym okresie.</p>
          }
        </section>

        <!-- How many times they buy -->
        <section class="st-card" aria-labelledby="cu-freq">
          <div class="px-5 pt-4">
            <h2 id="cu-freq" class="st-h">Ile razy kupują
              <sv-info-tip text="Wszyscy klienci sklepu według liczby zamówień złożonych od początku do końca wybranego okresu (bez anulowanych)." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">Wszyscy klienci do {{ endText() }}</p>
          </div>
          @if ((report.value()?.totals?.allCustomers ?? 0) > 0) {
            <ul class="mt-3 space-y-3 px-5 pb-5">
              @for (b of frequency(); track b.label) {
                <li class="text-[13px]">
                  <div class="flex items-baseline justify-between gap-3"><span class="text-ink">{{ b.label }}</span>
                    <span class="tabular-nums text-ink-soft"><span class="font-semibold text-ink">{{ b.customers }}</span> · {{ b.share }}</span></div>
                  <div class="st-bar mt-1.5"><span class="bg-[#2e59ae]" [style.width.%]="b.width"></span></div>
                </li>
              }
            </ul>
          } @else {
            <p class="st-empty mt-3">Sklep nie ma jeszcze klientów.</p>
          }
        </section>
      </div>

      <!-- Cohorts -->
      <section class="st-card mt-5" aria-labelledby="cu-coh">
        <div class="px-5 pt-4">
          <h2 id="cu-coh" class="st-h">Kohorty — czy klienci wracają
            <sv-info-tip text="Każdy wiersz to klienci, którzy pierwszy raz kupili w danym miesiącu. Kolumny pokazują, jaki ich odsetek złożył zamówienie w kolejnych miesiącach. „Wartość klienta” = wszystko, co kohorta wydała do tej pory, na klienta." /></h2>
          <p class="mt-1 text-[12px] text-ink-muted">12 miesięcy do {{ endText() }}</p>
        </div>
        @if (report.hasValue() && !report.value()!.cohorts) {
          <div class="px-5 pb-5 pt-3"><sv-plan-lock feature="analytics.advanced" /></div>
        } @else if (cohorts().length) {
          <div class="st-scroll mt-3 px-4 pb-4"><table class="st-cohort">
            <thead><tr>
              <th scope="col">Pierwszy zakup</th><th scope="col" class="!text-right">Klienci</th><th scope="col" class="!text-right">Wartość klienta</th>
              @for (m of cohortMonths; track m) {<th scope="col" class="m">{{ m === 1 ? '1 mies.' : m }}</th>}
            </tr></thead>
            <tbody>
              @for (c of cohorts(); track c.month) {
                <tr>
                  <td class="lbl">{{ c.label }}</td><td class="num">{{ c.size }}</td><td class="num">{{ c.value }}</td>
                  @for (cell of c.cells; track $index) {
                    <td class="m">@if (cell) {<span [style.background]="cell.bg" [style.color]="cell.fg" [attr.title]="cell.title">{{ cell.text }}</span>}</td>
                  }
                </tr>
              }
            </tbody>
          </table></div>
        } @else if (report.hasValue()) {
          <p class="st-empty mt-3">Brak nowych klientów w ostatnich 12 miesiącach.</p>
        }
      </section>

      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <!-- Countries -->
        <section class="st-card" aria-labelledby="cu-countries">
          <div class="px-5 pt-4"><h2 id="cu-countries" class="st-h">Kraje</h2><p class="mt-1 text-[12px] text-ink-muted">Według adresu dostawy · {{ rangeText() }}</p></div>
          @if (countries().length) {
            <ul class="mt-3 space-y-3 px-5 pb-5">
              @for (c of countries(); track c.key) {
                <li class="text-[13px]">
                  <div class="flex items-baseline justify-between gap-3"><span class="truncate text-ink">{{ c.label }}</span>
                    <span class="whitespace-nowrap tabular-nums text-ink-soft">{{ c.orders }} · <span class="font-semibold text-ink">{{ c.revenue }}</span></span></div>
                  <div class="st-bar mt-1.5"><span class="bg-[#2e59ae]" [style.width.%]="c.width"></span></div>
                </li>
              }
            </ul>
          } @else {
            <p class="st-empty mt-3">Brak zamówień z adresem dostawy w tym okresie.</p>
          }
        </section>

        <!-- Cities -->
        <section class="st-card" aria-labelledby="cu-cities">
          <div class="px-5 pt-4"><h2 id="cu-cities" class="st-h">Miasta
            <sv-info-tip text="Miasto z adresu dostawy zamówienia (15 z największym przychodem). Zamówienia bez adresu, np. produkty cyfrowe, pomijamy." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p></div>
          @if (cities().length) {
            <div class="st-scroll mt-2"><table class="st-table">
              <thead><tr><th scope="col">Miasto</th><th scope="col">Klienci</th><th scope="col">Zamówienia</th><th scope="col">Przychód</th></tr></thead>
              <tbody>
                @for (c of cities(); track c.key) {
                  <tr><td><span class="block max-w-[220px] truncate font-medium text-ink">{{ c.label }}</span>
                    <div class="st-bar mt-1.5 max-w-[220px]"><span class="bg-[#2e59ae]" [style.width.%]="c.width"></span></div></td>
                    <td>{{ c.customers }}</td><td>{{ c.orders }}</td><td class="whitespace-nowrap">{{ c.revenue }}</td></tr>
                }
              </tbody>
            </table></div>
          } @else {
            <p class="st-empty mt-3">Brak zamówień z adresem dostawy w tym okresie.</p>
          }
        </section>
      </div>

      <!-- Best customers -->
      <section class="st-card mt-5" aria-labelledby="cu-top">
        <div class="px-5 pt-4">
          <h2 id="cu-top" class="st-h">Najlepsi klienci
            <sv-info-tip text="20 klientów z największym przychodem w wybranym okresie. „Łącznie” to wszystkie ich zamówienia do końca okresu." /></h2>
          <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
        </div>
        @if (top().length) {
          <div class="st-scroll mt-2"><table class="st-table">
            <thead><tr><th scope="col">Klient</th><th scope="col">Zamówienia</th><th scope="col">Przychód</th><th scope="col">Łącznie zamówień</th>
              <th scope="col">Łącznie wydał</th><th scope="col">Klient od</th><th scope="col">Ostatnie zamówienie</th></tr></thead>
            <tbody>
              @for (c of top(); track c.email) {
                <tr>
                  <td>
                    @if (c.customerId) {
                      <a class="block min-w-[200px] max-w-[280px] hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'klienci', c.customerId]">
                        <span class="block truncate font-medium text-ink">{{ c.name || c.email }}</span><span class="block truncate text-[12px] text-ink-muted">{{ c.email }}</span></a>
                    } @else {
                      <span class="block min-w-[200px] max-w-[280px]"><span class="block truncate font-medium text-ink">{{ c.name || c.email }}</span>
                        <span class="block truncate text-[12px] text-ink-muted">{{ c.email }}</span></span>
                    }
                  </td>
                  <td>{{ c.ordersText }}</td><td class="whitespace-nowrap">{{ c.revenue }}</td><td>{{ c.allOrdersText }}</td>
                  <td class="whitespace-nowrap">{{ c.allRevenue }}</td><td class="whitespace-nowrap">{{ c.since }}</td><td class="whitespace-nowrap">{{ c.last }}</td>
                </tr>
              }
            </tbody>
          </table></div>
        } @else {
          <p class="st-empty mt-3">Brak zamówień w tym okresie.</p>
        }
      </section>

      <details class="st-card mt-5 px-5 py-4 text-[12.5px] leading-relaxed text-ink-soft">
        <summary class="cursor-pointer font-medium text-ink">Jak liczymy?</summary>
        <ul class="mt-2 list-disc space-y-1 pl-5">
          <li>Klient to adres e-mail z zamówienia — ten sam, niezależnie od tego, czy kupił jako gość, czy z kontem. Anulowane zamówienia pomijamy.</li>
          <li>Nowy klient złożył pierwsze zamówienie w sklepie w wybranym okresie; powracający kupował już wcześniej.</li>
          <li>„Kupują ponownie”, „Wartość klienta” i „Ile razy kupują” liczymy ze wszystkich zamówień od otwarcia sklepu do końca wybranego okresu.</li>
          <li>Wartość klienta = suma zamówień (brutto, z dostawą) ÷ liczba klientów. Zwrotów pieniędzy nie odejmujemy.</li>
          <li>Czas do drugiego zakupu to mediana dni między pierwszym a drugim zamówieniem klientów, którzy kupili co najmniej dwa razy.</li>
          <li>Kraje i miasta pochodzą z adresu dostawy zamówień.</li>
        </ul>
      </details>
    }
  `,
})
export class CustomerStatsPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(AnalyticsApi);
  protected readonly icons = icons;
  protected readonly canCustomers = this.ctx.can('CUSTOMERS_READ');
  protected readonly newColor = NEW_COLOR;
  protected readonly repeatColor = REPEAT_COLOR;
  protected readonly cohortMonths = Array.from({ length: 11 }, (_, i) => i + 1);

  protected readonly zone = computed(() => this.ctx.store()?.timezone ?? 'Europe/Warsaw');
  private readonly currency = computed(() => this.ctx.store()?.defaultCurrency ?? 'PLN');
  protected readonly period = signal<PeriodValue>(savedStatsPeriod(this.ctx.store()?.timezone ?? 'Europe/Warsaw'));
  private readonly compareRange = computed(() => comparePeriod(this.period()));
  private readonly oldestAllowed = computed(() => (this.ctx.hasFeature('analytics.advanced') ? '' : addDays(todayPl(new Date(), this.zone()), -(BASIC_HISTORY_DAYS - 1))));
  protected readonly historyLocked = computed(() => this.period().from < this.oldestAllowed());
  protected readonly compareLocked = computed(() => !this.historyLocked() && (this.compareRange()?.from ?? '9') < this.oldestAllowed());
  private readonly t = computed(() => this.ctx.tenantId());

  protected readonly report = rxResource({
    params: () => (this.canCustomers && !this.historyLocked() ? { t: this.t(), from: this.period().from, to: this.period().to } : undefined),
    stream: ({ params }) => this.api.customers(params.t, params.from, params.to),
  });
  protected readonly prev = rxResource({
    params: () => {
      const c = this.compareRange();
      return this.canCustomers && c && !this.historyLocked() && !this.compareLocked() ? { t: this.t(), ...c } : undefined;
    },
    stream: ({ params }) => this.api.customerTotals(params.t, params.from, params.to),
  });
  private readonly before = computed<CustomerStatsTotals | undefined>(() => (this.compareRange() && !this.compareLocked() && this.prev.hasValue() ? this.prev.value() : undefined));

  protected readonly rangeText = computed(() => periodLabel(this.period().from, this.period().to));
  protected readonly endText = computed(() => DATE.format(new Date(this.period().to + 'T12:00:00')));
  protected readonly vsText = computed(() => (this.period().compare === 'year' ? 'vs rok wcześniej' : 'vs poprzedni okres'));

  private money(minor: number): string {
    return formatMoney(minor, this.currency());
  }

  protected readonly kpis = computed(() => {
    const a = this.report.value()?.totals;
    const b = this.before();
    const known = !!b;
    const avgOrders = a?.allCustomers ? Math.round((a.allOrders / a.allCustomers) * 10) / 10 : 0;
    return [
      { id: 'c', label: 'Kupujący', help: 'Różni klienci (adresy e-mail), którzy złożyli zamówienie w okresie.',
        value: a ? num(a.customers) : '—', change: a ? change(a.customers, b?.customers ?? 0, known) : null, note: '' },
      { id: 'n', label: 'Nowi klienci', help: 'Klienci, którzy pierwszy raz kupili w sklepie w tym okresie.',
        value: a ? num(a.newCustomers) : '—', change: a ? change(a.newCustomers, b?.newCustomers ?? 0, known) : null, note: '' },
      { id: 'r', label: 'Powracający klienci', help: 'Klienci, którzy kupowali już przed tym okresem i wrócili.',
        value: a ? num(a.returningCustomers) : '—', change: a ? change(a.returningCustomers, b?.returningCustomers ?? 0, known) : null, note: '' },
      { id: 'p', label: 'Kupują ponownie', help: 'Odsetek wszystkich klientów sklepu, którzy złożyli co najmniej dwa zamówienia (od otwarcia sklepu do końca okresu).',
        value: a?.allCustomers ? rate(a.repeatCustomers, a.allCustomers) : '—', change: null,
        note: a?.allCustomers ? `${num(a.repeatCustomers)} z ${num(a.allCustomers)} klientów` : '' },
      { id: 'v', label: 'Wartość klienta', help: 'Ile średnio wydał klient sklepu przez cały czas (do końca okresu): suma zamówień ÷ liczba klientów.',
        value: a?.allCustomers ? this.money(Math.round(a.allRevenueMinor / a.allCustomers)) : '—', change: null,
        note: a?.allCustomers ? `śr. ${avgOrders.toLocaleString('pl-PL')} ${avgOrders === 1 ? 'zamówienie' : 'zamówienia'} na klienta` : '' },
    ];
  });

  protected readonly details = computed(() => {
    const a = this.report.value()?.totals;
    const aov = (orders: number, minor: number) => (orders ? this.money(Math.round(minor / orders)) : '—');
    const days = a?.medianDaysToSecond;
    return [
      { label: 'Przychód od nowych', value: a ? this.money(a.revenueNewMinor) : '—', note: a?.revenueMinor ? rate(a.revenueNewMinor, a.revenueMinor) + ' przychodu' : '',
        help: 'Wartość wszystkich zamówień nowych klientów w okresie.' },
      { label: 'Przychód od powracających', value: a ? this.money(a.revenueReturningMinor) : '—', note: a?.revenueMinor ? rate(a.revenueReturningMinor, a.revenueMinor) + ' przychodu' : '',
        help: 'Wartość zamówień klientów, którzy kupowali już przed tym okresem.' },
      { label: 'Czas do drugiego zakupu', value: days === null || days === undefined ? '—' : days < 1 ? 'mniej niż dzień' : plural(Math.round(days), 'dzień', 'dni', 'dni'),
        note: days === null || days === undefined ? 'nikt nie kupił jeszcze drugi raz' : 'mediana',
        help: 'Po ilu dniach od pierwszego zamówienia klienci składają drugie (mediana, wszyscy klienci z co najmniej dwoma zamówieniami).' },
      { label: 'Kupujący z kontem', value: a ? num(a.withAccount) : '—', note: a?.customers ? rate(a.withAccount, a.customers) + ' kupujących' : '',
        help: 'Kupujący w tym okresie, którzy mają konto klienta w sklepie (pozostali kupili jako goście). ' + (a ? `Śr. zamówienie: nowi ${aov(a.ordersNew, a.revenueNewMinor)}, powracający ${aov(a.ordersReturning, a.revenueReturningMinor)}.` : '') },
    ];
  });

  // ------------------------------------------------------------------------------------------- chart
  private readonly weekly = computed(() => daysBetween(this.period().from, this.period().to) > 62);
  private readonly buckets = computed(() => {
    const d = this.report.value()?.daily ?? [];
    if (!this.weekly()) return d;
    const out: CustomerStatsDay[] = [];
    for (let i = 0; i < d.length; i += 7) {
      const w = d.slice(i, i + 7);
      out.push({ day: w[0].day, firstOrders: w.reduce((n, x) => n + x.firstOrders, 0), repeatOrders: w.reduce((n, x) => n + x.repeatOrders, 0) });
    }
    return out;
  });
  protected readonly labels = computed(() => this.buckets().map((d) => (this.weekly() ? 'tydz. od ' : '') + DAY.format(new Date(d.day + 'T12:00:00'))));
  protected readonly series = computed<ChartSeries[]>(() => {
    const d = this.buckets();
    if (!d.some((x) => x.firstOrders + x.repeatOrders > 0)) return [];
    return [
      { name: 'Pierwsze zamówienia', color: NEW_COLOR, values: d.map((x) => x.firstOrders) },
      { name: 'Kolejne zamówienia', color: REPEAT_COLOR, values: d.map((x) => x.repeatOrders) },
    ];
  });
  protected readonly axis = (v: number) => String(Math.round(v));

  // ------------------------------------------------------------------------------------------- tables
  protected readonly split = computed(() => {
    const a = this.report.value()?.totals;
    if (!a) return [];
    const max = Math.max(a.revenueNewMinor, a.revenueReturningMinor, 1);
    const row = (label: string, color: string, customers: number, orders: number, minor: number) => ({
      label, color, customers: num(customers), orders: num(orders), revenue: this.money(minor),
      aov: orders ? this.money(Math.round(minor / orders)) : '—', width: (minor / max) * 100,
    });
    return [
      row('Nowi', NEW_COLOR, a.newCustomers, a.ordersNew, a.revenueNewMinor),
      row('Powracający', REPEAT_COLOR, a.returningCustomers, a.ordersReturning, a.revenueReturningMinor),
    ];
  });

  protected readonly frequency = computed(() => {
    const list = this.report.value()?.frequency ?? [];
    const total = list.reduce((n, b) => n + b.customers, 0);
    const max = Math.max(...list.map((b) => b.customers), 1);
    const label = (n: number) => (n === 1 ? '1 zamówienie' : n === 4 ? '4 i więcej zamówień' : `${n} zamówienia`);
    return list.map((b) => ({ label: label(b.orders), customers: plural(b.customers, 'klient', 'klientów', 'klientów'),
      share: rate(b.customers, total), width: (b.customers / max) * 100 }));
  });

  protected readonly cohorts = computed(() => {
    const list = (this.report.value()?.cohorts ?? []).filter((c) => c.size > 0);
    return [...list].reverse().map((c) => ({
      month: c.month,
      label: MONTH.format(new Date(c.month + 'T12:00:00')),
      size: num(c.size),
      value: this.money(Math.round(c.revenueMinor.reduce((n, x) => n + x, 0) / c.size)),
      cells: this.cohortMonths.map((k) => {
        if (k >= c.active.length) return null;
        const p = c.active[k] / c.size;
        const text = c.active[k] ? rate(c.active[k], c.size) : '0%';
        return { text, bg: p ? `rgba(46, 89, 174, ${0.1 + Math.min(p, 1) * 0.85})` : '#f4f5f7', fg: p > 0.45 ? '#fff' : '#1f2937',
          title: `${plural(c.active[k], 'klient', 'klientów', 'klientów')} z ${num(c.size)} kupiło w ${k}. miesiącu po pierwszym zakupie` };
      }),
    }));
  });

  private readonly regions = (() => {
    try { return new Intl.DisplayNames(['pl'], { type: 'region' }); } catch { return null; }
  })();
  private places(list: CustomerPlace[], country: boolean) {
    const max = Math.max(...list.map((p) => p.revenueMinor), 1);
    return list.map((p) => ({
      key: p.key, label: country ? (this.regions?.of(p.key) ?? p.key) : p.name,
      customers: num(p.customers), orders: plural(p.orders, 'zamówienie', 'zamówienia', 'zamówień'), revenue: this.money(p.revenueMinor),
      width: (p.revenueMinor / max) * 100,
    }));
  }
  protected readonly countries = computed(() => this.places(this.report.value()?.countries ?? [], true));
  protected readonly cities = computed(() => this.places(this.report.value()?.cities ?? [], false).map((c, i) => ({
    ...c, orders: num((this.report.value()?.cities ?? [])[i]?.orders ?? 0),
  })));

  protected readonly top = computed(() => (this.report.value()?.top ?? []).map((c: TopCustomer) => ({
    ...c, ordersText: num(c.orders), revenue: this.money(c.revenueMinor), allOrdersText: num(c.allOrders), allRevenue: this.money(c.allRevenueMinor),
    since: DATE.format(new Date(c.firstOrder + 'T12:00:00')), last: DATE.format(new Date(c.lastOrder + 'T12:00:00')),
  })));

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
      ['Statystyki — klienci', `${this.period().from} – ${this.period().to}`], [],
      ['Wskaźnik', 'Wartość'],
      ['Kupujący', t.customers], ['Nowi klienci', t.newCustomers], ['Powracający klienci', t.returningCustomers],
      ['Zamówienia nowych', t.ordersNew], ['Zamówienia powracających', t.ordersReturning],
      ['Przychód od nowych', zl(t.revenueNewMinor)], ['Przychód od powracających', zl(t.revenueReturningMinor)],
      ['Kupujący z kontem', t.withAccount], ['Wszyscy klienci (do końca okresu)', t.allCustomers], ['Kupili co najmniej 2 razy', t.repeatCustomers],
      ['Wartość klienta', t.allCustomers ? zl(Math.round(t.allRevenueMinor / t.allCustomers)) : ''],
      ['Mediana dni do drugiego zakupu', t.medianDaysToSecond ?? ''], [],
      ['Dzień', 'Pierwsze zamówienia', 'Kolejne zamówienia'], ...r.daily.map((d) => [d.day, d.firstOrders, d.repeatOrders]), [],
      ['Kraj', 'Klienci', 'Zamówienia', 'Przychód'], ...r.countries.map((c) => [c.key, c.customers, c.orders, zl(c.revenueMinor)]), [],
      ['Miasto', 'Klienci', 'Zamówienia', 'Przychód'], ...r.cities.map((c) => [c.name, c.customers, c.orders, zl(c.revenueMinor)]),
    ];
    if (r.cohorts) {
      lines.push([], ['Kohorta (pierwszy zakup)', 'Klienci', ...this.cohortMonths.map((m) => `Miesiąc ${m}`)],
        ...r.cohorts.filter((c) => c.size).map((c) => [c.month.slice(0, 7), c.size, ...this.cohortMonths.map((k) => (k < c.active.length ? c.active[k] : ''))]));
    }
    const csv = '\uFEFF' + lines.map((l) => l.map(q).join(';')).join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `statystyki-klienci-${this.period().from}-${this.period().to}.csv`);
  }

  protected setPeriod(v: PeriodValue): void {
    this.period.set(v);
    saveStatsPeriod(v);
  }
}
