import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AnalyticsApi, FulfillmentDay, FulfillmentReport, FulfillmentTotals } from '@shopivo/api-client';
import { ORDER_STATUS_LABELS, OrderStatus } from '@shopivo/shared-models';
import {
  AlertComponent, ButtonComponent, ChartSeries, InfoTipComponent, LineChartComponent, PeriodPickerComponent, PeriodValue,
  comparePeriod, daysBetween, downloadBlob, formatMoney, icons, periodLabel, plural, rxResource, todayPl,
} from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { PlanLock } from '../store/plan-lock';
import { BASIC_HISTORY_DAYS, STATS_STYLES, StatsTabs, addDays, change, num, rate, saveStatsPeriod, savedStatsPeriod } from './stats-shared';

const DAY = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
const PLACED_COLOR = '#98b6e4';
const SHIPPED_COLOR = '#2e59ae';
const TIME_LABELS: Record<string, string> = { H24: 'Do 24 godzin', H48: '1–2 dni', H72: '2–3 dni', D5: '3–5 dni', MORE: 'Ponad 5 dni' };
const RETURN_LABELS: Record<string, string> = { REQUESTED: 'Nowe zgłoszenia', ACCEPTED: 'Przyjęte', COMPLETED: 'Zakończone', REJECTED: 'Odrzucone' };
const RETURN_COLORS: Record<string, string> = { REQUESTED: '#e0892b', ACCEPTED: '#2e59ae', COMPLETED: '#15803d', REJECTED: '#9aa1ab' };

/** "5 godz.", "1,5 dnia", "3 dni" — time to ship. */
function duration(hours: number | null | undefined): string {
  if (hours === null || hours === undefined) return '—';
  if (hours < 1) return 'poniżej godziny';
  if (hours < 48) return `${Math.round(hours)} godz.`;
  const d = Math.round((hours / 24) * 10) / 10;
  return Number.isInteger(d) ? plural(d, 'dzień', 'dni', 'dni') : `${d.toLocaleString('pl-PL')} dnia`;
}

/**
 * Statystyki → Realizacja: time to ship and shipping on the promised day, the orders waiting now, cancellations, returns
 * and complaints, and product reviews.
 */
@Component({
  selector: 'sv-fulfillment-stats-page',
  imports: [StatsTabs, PlanLock, RouterLink, LucideDynamicIcon, LineChartComponent, PeriodPickerComponent, ButtonComponent, AlertComponent, InfoTipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [STATS_STYLES, `
    .st-days { display: inline-flex; border-radius: 999px; padding: 1px 8px; font-size: 12px; font-weight: 600; white-space: nowrap; background: var(--color-danger-soft); color: var(--color-danger-ink); }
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

    @if (historyLocked()) {
      <sv-plan-lock class="mt-4 block" feature="analytics.advanced" />
    } @else {
      @if (report.error()) {
        <sv-alert tone="error" class="mt-4 block">Nie udało się wczytać statystyk realizacji.
          <button type="button" class="ml-1 font-medium underline underline-offset-2" (click)="report.reload(); prev.reload()">Spróbuj ponownie</button></sv-alert>
      }
      @if (compareLocked()) {
        <p class="mt-3 text-[12.5px] text-ink-muted">Porównanie z okresem sprzed ponad 60 dni jest w planie z zaawansowanymi statystykami — wyniki pokazujemy bez porównania.</p>
      }
      @if (report.hasValue() && report.value()!.totals.dispatchDays === null) {
        <sv-alert tone="warning" class="mt-4 block">Sklep nie ma ustawionego czasu wysyłki, więc nie sprawdzamy, czy zamówienia wychodzą na czas.
          <a class="ml-1 font-medium underline underline-offset-2" [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'sklep-i-zakupy', 'koszyk-i-zamowienie']">Ustaw czas wysyłki</a></sv-alert>
      }

      <!-- Key figures -->
      <section class="st-card mt-4 overflow-hidden" aria-label="Najważniejsze wskaźniki">
        <div class="st-kpis">
          @for (k of kpis(); track k.id) {
            <div class="st-kpi">
              <span class="flex items-center gap-1 text-[12.5px] font-medium text-ink-muted">{{ k.label }}<sv-info-tip [text]="k.help" [label]="'Co to jest: ' + k.label" /></span>
              @if (!report.hasValue()) {
                <span class="sv-shimmer mt-2 block h-7 w-24 rounded-[6px]"></span>
              } @else {
                <span class="mt-1.5 block break-words text-[clamp(18px,1.7vw,25px)] font-semibold tabular-nums tracking-[-0.03em]" [class]="k.alert ? 'text-[#b42318]' : 'text-ink'">{{ k.value }}</span>
                <span class="mt-1 flex min-h-[18px] flex-wrap items-center gap-1.5 text-[12px] text-ink-muted">
                  @if (k.change; as c) {
                    <span class="st-delta" [class]="k.lowerIsBetter ? (c.tone === 'up' ? 'down' : c.tone === 'down' ? 'up' : c.tone) : c.tone">@if (c.tone !== 'flat' && c.text !== 'nowe') {
                      <svg [lucideIcon]="c.tone === 'up' ? icons.arrowUp : icons.arrowDown" [size]="14" [strokeWidth]="2.5" aria-hidden="true" />
                      <span class="sr-only">{{ c.tone === 'up' ? 'Wzrost o ' : 'Spadek o ' }}</span>
                    }{{ c.text }}</span><span class="sr-only">{{ vsText() }}</span>
                  }
                  @if (k.note) {<span>{{ k.note }}</span>}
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

      <!-- Late right now -->
      @if ((report.value()?.late?.length ?? 0) > 0) {
        <section class="st-card mt-5" aria-labelledby="fu-late">
          <div class="px-5 pt-4">
            <h2 id="fu-late" class="st-h">Po terminie — do wysłania
              <sv-info-tip text="Zamówienia czekające na wysyłkę teraz, których obiecany dzień wysyłki już minął (dni robocze, bez świąt). Nieopłacone przelewy nie są tu liczone." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">Stan na dziś · najstarsze na górze</p>
          </div>
          <div class="st-scroll mt-2"><table class="st-table">
            <thead><tr><th scope="col">Zamówienie</th><th scope="col">Złożone</th><th scope="col">Termin wysyłki</th><th scope="col">Opóźnienie</th>
              <th scope="col">Status</th><th scope="col">Wartość</th></tr></thead>
            <tbody>
              @for (o of late(); track o.orderId) {
                <tr>
                  <td class="whitespace-nowrap"><a class="font-medium text-ink hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', o.orderId]">#{{ o.number }}</a></td>
                  <td class="whitespace-nowrap">{{ o.placed }}</td><td class="whitespace-nowrap">{{ o.promisedText }}</td>
                  <td><span class="st-days">{{ o.lateText }}</span></td><td class="whitespace-nowrap">{{ o.statusText }}</td><td class="whitespace-nowrap">{{ o.total }}</td>
                </tr>
              }
            </tbody>
          </table></div>
          @if ((report.value()?.totals?.waitingLate ?? 0) > late().length) {
            <p class="px-5 pb-4 pt-2 text-[12px] text-ink-muted">Pokazujemy 20 najstarszych z {{ report.value()!.totals.waitingLate }}.</p>
          }
        </section>
      }

      <!-- Placed vs shipped -->
      <section class="st-card mt-5" aria-labelledby="fu-chart">
        <div class="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
          <h2 id="fu-chart" class="st-h">Złożone i wysłane zamówienia
            <sv-info-tip text="Złożone: zamówienia z okresu (bez anulowanych) według dnia złożenia. Wysłane: te same zamówienia według dnia wysyłki." /></h2>
          <div class="flex items-center gap-4 text-[12px] text-ink-soft" aria-hidden="true">
            <span class="flex items-center gap-1.5"><span class="st-swatch" [style.background]="placedColor"></span>Złożone</span>
            <span class="flex items-center gap-1.5"><span class="st-swatch" [style.background]="shippedColor"></span>Wysłane</span>
          </div>
        </div>
        <div class="px-5 pb-5 pt-3">
          @if (!report.hasValue()) {
            <div class="sv-shimmer h-56"></div>
          } @else {
            <sv-line-chart [kind]="labels().length > 1 ? 'line' : 'bar'" [labels]="labels()" [series]="series()" [height]="220" [format]="axis"
              [ariaLabel]="'Wykres: złożone i wysłane zamówienia, ' + rangeText()">
              <div class="flex flex-col items-center text-center">
                <span class="mb-2.5 flex size-10 items-center justify-center rounded-full border border-line bg-canvas text-ink-muted" aria-hidden="true"><svg [lucideIcon]="icons.shipping" [size]="18" [strokeWidth]="1.6" /></span>
                <p class="text-[13px] font-medium text-ink">Brak zamówień w tym okresie</p>
              </div>
            </sv-line-chart>
          }
        </div>
      </section>

      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <!-- Time to ship -->
        <section class="st-card" aria-labelledby="fu-times">
          <div class="px-5 pt-4">
            <h2 id="fu-times" class="st-h">Czas do wysyłki
              <sv-info-tip text="Od złożenia zamówienia (przy przelewie i płatności online — od opłacenia) do oznaczenia jako wysłane. Liczymy godziny kalendarzowe." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">Wysłane zamówienia z okresu {{ rangeText() }}</p>
          </div>
          @if ((report.value()?.totals?.shipped ?? 0) > 0) {
            <ul class="mt-3 space-y-3 px-5 pb-5">
              @for (b of times(); track b.label) {
                <li class="text-[13px]">
                  <div class="flex items-baseline justify-between gap-3"><span class="text-ink">{{ b.label }}</span>
                    <span class="tabular-nums text-ink-soft"><span class="font-semibold text-ink">{{ b.orders }}</span> · {{ b.share }}</span></div>
                  <div class="st-bar mt-1.5"><span class="bg-[#2e59ae]" [style.width.%]="b.width"></span></div>
                </li>
              }
            </ul>
          } @else {
            <p class="st-empty mt-3">Żadne zamówienie z tego okresu nie zostało jeszcze wysłane.</p>
          }
        </section>

        <!-- Delivery methods -->
        <section class="st-card" aria-labelledby="fu-methods">
          <div class="px-5 pt-4">
            <h2 id="fu-methods" class="st-h">Według sposobu dostawy</h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          </div>
          @if (methods().length) {
            <div class="st-scroll mt-2"><table class="st-table">
              <thead><tr><th scope="col">Dostawa</th><th scope="col">Wysłane</th><th scope="col">Mediana czasu</th><th scope="col">Na czas</th></tr></thead>
              <tbody>
                @for (m of methods(); track m.name) {
                  <tr><td><span class="block max-w-[220px] truncate font-medium text-ink">{{ m.name }}</span></td>
                    <td>{{ m.shippedText }}</td><td class="whitespace-nowrap">{{ m.median }}</td><td>{{ m.onTimeText }}</td></tr>
                }
              </tbody>
            </table></div>
          } @else {
            <p class="st-empty mt-3">Brak wysłanych zamówień w tym okresie.</p>
          }
        </section>
      </div>

      <div class="mt-5 grid items-start gap-5 xl:grid-cols-3">
        <!-- Cancellations -->
        <section class="st-card" aria-labelledby="fu-cancel">
          <div class="px-5 pt-4">
            <h2 id="fu-cancel" class="st-h">Powody anulowania
              <sv-info-tip text="Powód wpisany przy anulowaniu zamówień złożonych w okresie (10 najczęstszych)." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          </div>
          @if (reasons().length) {
            <ul class="mt-3 space-y-3 px-5 pb-5">
              @for (r of reasons(); track r.reason) {
                <li class="text-[13px]">
                  <div class="flex items-baseline justify-between gap-3"><span class="min-w-0 truncate text-ink" [attr.title]="r.reason">{{ r.label }}</span>
                    <span class="font-semibold tabular-nums text-ink">{{ r.orders }}</span></div>
                  <div class="st-bar mt-1.5"><span class="bg-[#9aa1ab]" [style.width.%]="r.width"></span></div>
                </li>
              }
            </ul>
          } @else {
            <p class="st-empty mt-3">Brak anulowanych zamówień w tym okresie.</p>
          }
        </section>

        <!-- Returns -->
        <section class="st-card" aria-labelledby="fu-ret">
          <div class="flex items-start justify-between gap-2 px-5 pt-4">
            <div>
              <h2 id="fu-ret" class="st-h">Zwroty i reklamacje
                <sv-info-tip text="Zgłoszenia odstąpienia od umowy i reklamacje złożone w okresie, według obecnego stanu." /></h2>
              <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
            </div>
            <a class="whitespace-nowrap text-[13px] font-semibold text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'zwroty']">Zwroty</a>
          </div>
          @if (returnCount() > 0) {
            <ul class="mt-3 space-y-3 px-5 pb-5">
              @for (r of returnStatuses(); track r.label) {
                <li class="text-[13px]">
                  <div class="flex items-baseline justify-between gap-3"><span class="flex items-center gap-2 text-ink"><span class="st-swatch" [style.background]="r.color"></span>{{ r.label }}</span>
                    <span class="font-semibold tabular-nums text-ink">{{ r.orders }}</span></div>
                  <div class="st-bar mt-1.5"><span [style.background]="r.color" [style.width.%]="r.width"></span></div>
                </li>
              }
            </ul>
          } @else {
            <p class="st-empty mt-3">Brak zwrotów i reklamacji w tym okresie.</p>
          }
        </section>

        <!-- Reviews -->
        <section class="st-card" aria-labelledby="fu-rev">
          <div class="flex items-start justify-between gap-2 px-5 pt-4">
            <div>
              <h2 id="fu-rev" class="st-h">Opinie o produktach
                <sv-info-tip text="Opinie napisane w okresie (bez odrzuconych), według liczby gwiazdek." /></h2>
              <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
            </div>
            <a class="whitespace-nowrap text-[13px] font-semibold text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'opinie']">Opinie</a>
          </div>
          @if ((report.value()?.totals?.reviews ?? 0) > 0) {
            <ul class="mt-3 space-y-2.5 px-5 pb-5">
              @for (r of ratings(); track r.stars) {
                <li class="flex items-center gap-3 text-[13px]">
                  <span class="w-10 shrink-0 tabular-nums text-ink">{{ r.stars }} ★</span>
                  <div class="st-bar flex-1"><span class="bg-[#e0a92b]" [style.width.%]="r.width"></span></div>
                  <span class="w-8 shrink-0 text-right font-semibold tabular-nums text-ink">{{ r.count }}</span>
                </li>
              }
            </ul>
          } @else {
            <p class="st-empty mt-3">Brak nowych opinii w tym okresie.</p>
          }
        </section>
      </div>

      <details class="st-card mt-5 px-5 py-4 text-[12.5px] leading-relaxed text-ink-soft">
        <summary class="cursor-pointer font-medium text-ink">Jak liczymy?</summary>
        <ul class="mt-2 list-disc space-y-1 pl-5">
          <li>Bierzemy zamówienia złożone w okresie, bez anulowanych. Czas do wysyłki liczymy od złożenia zamówienia, a przy przelewie i płatności online — od opłacenia, do oznaczenia zamówienia jako wysłane.</li>
          <li>„Na czas”: zamówienie wyszło najpóźniej w dniu, który sklep obiecuje w „Czasie wysyłki” (Ustawienia → Sklep i zakupy). Liczymy dni robocze w Polsce, bez świąt; zamówienia po godzinie granicznej liczą się od następnego dnia roboczego — tak samo jak na karcie produktu. Używamy obecnego ustawienia.</li>
          <li>„Czekają na wysyłkę” to stan na dziś: zamówienia nowe i w realizacji, bez nieopłaconych przelewów.</li>
          <li>Anulowane: zamówienia złożone w okresie, które potem anulowano. Odsetek liczymy od wszystkich zamówień okresu.</li>
          <li>Czas decyzji o zwrocie: średnio od zgłoszenia do przyjęcia albo odrzucenia.</li>
        </ul>
      </details>
    }
  `,
})
export class FulfillmentStatsPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(AnalyticsApi);
  protected readonly icons = icons;
  protected readonly placedColor = PLACED_COLOR;
  protected readonly shippedColor = SHIPPED_COLOR;

  protected readonly zone = computed(() => this.ctx.store()?.timezone ?? 'Europe/Warsaw');
  private readonly currency = computed(() => this.ctx.store()?.defaultCurrency ?? 'PLN');
  protected readonly period = signal<PeriodValue>(savedStatsPeriod(this.ctx.store()?.timezone ?? 'Europe/Warsaw'));
  private readonly compareRange = computed(() => comparePeriod(this.period()));
  private readonly oldestAllowed = computed(() => (this.ctx.hasFeature('analytics.advanced') ? '' : addDays(todayPl(new Date(), this.zone()), -(BASIC_HISTORY_DAYS - 1))));
  protected readonly historyLocked = computed(() => this.period().from < this.oldestAllowed());
  protected readonly compareLocked = computed(() => !this.historyLocked() && (this.compareRange()?.from ?? '9') < this.oldestAllowed());
  private readonly t = computed(() => this.ctx.tenantId());

  protected readonly report = rxResource({
    params: () => (!this.historyLocked() ? { t: this.t(), from: this.period().from, to: this.period().to } : undefined),
    stream: ({ params }) => this.api.fulfillment(params.t, params.from, params.to),
  });
  protected readonly prev = rxResource({
    params: () => {
      const c = this.compareRange();
      return c && !this.historyLocked() && !this.compareLocked() ? { t: this.t(), ...c } : undefined;
    },
    stream: ({ params }) => this.api.fulfillment(params.t, params.from, params.to),
  });
  private readonly before = computed<FulfillmentReport | undefined>(() => (this.compareRange() && !this.compareLocked() && this.prev.hasValue() ? this.prev.value() : undefined));

  protected readonly rangeText = computed(() => periodLabel(this.period().from, this.period().to));
  protected readonly vsText = computed(() => (this.period().compare === 'year' ? 'vs rok wcześniej' : 'vs poprzedni okres'));

  private money(minor: number): string {
    return formatMoney(minor, this.currency());
  }

  protected readonly kpis = computed(() => {
    const a = this.report.value()?.totals;
    const b = this.before()?.totals;
    const known = !!b;
    const onTime = (x?: FulfillmentTotals) => (x?.judged ? Math.round((x.onTime / x.judged) * 100) : 0);
    const promise = a?.dispatchDays === null || a?.dispatchDays === undefined ? ''
      : a.dispatchDays === 0 ? `obietnica: tego samego dnia (do ${a.dispatchCutoff})` : `obietnica: ${plural(a.dispatchDays, 'dzień roboczy', 'dni robocze', 'dni roboczych')}`;
    return [
      { id: 'time', label: 'Czas do wysyłki', help: 'Mediana czasu od złożenia (lub opłacenia przelewu) do wysyłki zamówień z okresu. Połowa zamówień wyszła szybciej.',
        value: duration(a?.medianHours), change: a?.medianHours != null && b?.medianHours != null ? change(a.medianHours, b.medianHours, known) : null,
        note: a?.avgHours != null ? 'średnio ' + duration(a.avgHours) : '', lowerIsBetter: true, alert: false },
      { id: 'ontime', label: 'Wysłane na czas', help: 'Odsetek wysłanych zamówień, które wyszły najpóźniej w obiecanym dniu (Czas wysyłki w ustawieniach sklepu).',
        value: a?.judged ? `${onTime(a)}%` : '—', change: a?.judged && b?.judged ? change(onTime(a), onTime(b), known) : null,
        note: a?.judged ? `${num(a.onTime)} z ${num(a.judged)} · ${promise}` : a && a.dispatchDays === null ? 'czas wysyłki nie jest ustawiony' : a ? 'brak wysłanych zamówień · ' + promise : '', lowerIsBetter: false,
        alert: !!a?.judged && onTime(a) < 90 },
      { id: 'wait', label: 'Czekają na wysyłkę', help: 'Stan na dziś: zamówienia nowe i w realizacji (bez nieopłaconych przelewów). Pod spodem — ile jest już po terminie.',
        value: a ? num(a.waiting) : '—', change: null, note: a ? [a.waitingLate ? `${num(a.waitingLate)} po terminie` : a.dispatchDays === null || !a.waiting ? '' : 'wszystkie w terminie',
          a.awaitingPayment ? `${plural(a.awaitingPayment, 'przelew', 'przelewy', 'przelewów')} bez wpłaty` : ''].filter(Boolean).join(' · ') : '',
        lowerIsBetter: true, alert: !!a?.waitingLate },
      { id: 'cancel', label: 'Anulowane', help: 'Zamówienia złożone w okresie, które anulowano, i ich odsetek wśród wszystkich zamówień okresu.',
        value: a ? num(a.canceled) : '—', change: a ? change(a.canceled, b?.canceled ?? 0, known) : null,
        note: a?.ordersAll ? `${rate(a.canceled, a.ordersAll)} zamówień · ${this.money(a.canceledMinor)}` : '', lowerIsBetter: true, alert: false },
      { id: 'rating', label: 'Ocena produktów', help: 'Średnia ocena opinii napisanych w okresie (bez odrzuconych).',
        value: a?.avgRating != null ? a.avgRating.toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' ★' : '—', change: null,
        note: a ? plural(a.reviews, 'opinia', 'opinie', 'opinii') : '', lowerIsBetter: false, alert: false },
    ];
  });

  protected readonly details = computed(() => {
    const a = this.report.value()?.totals;
    return [
      { label: 'Zwroty (odstąpienia)', value: a ? num(a.withdrawals) : '—', note: a?.orders ? rate(a.withdrawals, a.orders) + ' zamówień' : '',
        help: 'Zgłoszenia odstąpienia od umowy złożone w okresie.' },
      { label: 'Reklamacje', value: a ? num(a.complaints) : '—', note: a?.orders ? rate(a.complaints, a.orders) + ' zamówień' : '', help: 'Reklamacje złożone w okresie.' },
      { label: 'Czas decyzji o zwrocie', value: a?.resolveDays != null ? duration(a.resolveDays * 24) : '—', note: a?.resolveDays != null ? 'średnio' : '',
        help: 'Średni czas od zgłoszenia zwrotu lub reklamacji do jej przyjęcia albo odrzucenia.' },
      { label: 'Opinie do moderacji', value: a ? num(a.pendingReviews) : '—', note: '',
        help: 'Opinie czekające na Twoją akceptację — stan na dziś.' },
    ];
  });

  protected readonly late = computed(() => (this.report.value()?.late ?? []).map((o) => ({
    ...o, placed: DATE.format(new Date(o.placedAt)), promisedText: DATE.format(new Date(o.promised + 'T12:00:00')),
    lateText: plural(Math.max(1, o.workingDaysLate), 'dzień roboczy', 'dni robocze', 'dni roboczych'),
    statusText: ORDER_STATUS_LABELS[o.status as OrderStatus] ?? o.status, total: this.money(o.totalMinor),
  })));

  // ------------------------------------------------------------------------------------------- chart
  private readonly weekly = computed(() => daysBetween(this.period().from, this.period().to) > 62);
  private readonly buckets = computed(() => {
    const d = this.report.value()?.daily ?? [];
    if (!this.weekly()) return d;
    const out: FulfillmentDay[] = [];
    for (let i = 0; i < d.length; i += 7) {
      const w = d.slice(i, i + 7);
      out.push({ day: w[0].day, placed: w.reduce((n, x) => n + x.placed, 0), shipped: w.reduce((n, x) => n + x.shipped, 0) });
    }
    return out;
  });
  protected readonly labels = computed(() => this.buckets().map((d) => (this.weekly() ? 'tydz. od ' : '') + DAY.format(new Date(d.day + 'T12:00:00'))));
  protected readonly series = computed<ChartSeries[]>(() => {
    const d = this.buckets();
    if (!d.some((x) => x.placed + x.shipped > 0)) return [];
    return [
      { name: 'Złożone', color: PLACED_COLOR, values: d.map((x) => x.placed) },
      { name: 'Wysłane', color: SHIPPED_COLOR, values: d.map((x) => x.shipped) },
    ];
  });
  protected readonly axis = (v: number) => String(Math.round(v));

  // ------------------------------------------------------------------------------------------- breakdowns
  protected readonly times = computed(() => {
    const list = this.report.value()?.times ?? [];
    const total = list.reduce((n, b) => n + b.orders, 0);
    const max = Math.max(...list.map((b) => b.orders), 1);
    return list.map((b) => ({ label: TIME_LABELS[b.key] ?? b.key, orders: num(b.orders), share: rate(b.orders, total), width: (b.orders / max) * 100 }));
  });

  protected readonly methods = computed(() => (this.report.value()?.methods ?? []).map((m) => ({
    ...m, shippedText: num(m.shipped), median: duration(m.medianHours), onTimeText: m.judged ? rate(m.onTime, m.judged) : '—',
  })));

  protected readonly reasons = computed(() => {
    const list = this.report.value()?.cancelReasons ?? [];
    const max = Math.max(...list.map((r) => r.orders), 1);
    return list.map((r) => ({ reason: r.reason, label: r.reason === '—' ? 'Bez podanego powodu' : r.reason, orders: num(r.orders), width: (r.orders / max) * 100 }));
  });

  protected readonly returnCount = computed(() => (this.report.value()?.returnStatuses ?? []).reduce((n, r) => n + r.orders, 0));
  protected readonly returnStatuses = computed(() => {
    const list = this.report.value()?.returnStatuses ?? [];
    const max = Math.max(...list.map((r) => r.orders), 1);
    return list.map((r) => ({ label: RETURN_LABELS[r.key] ?? r.key, color: RETURN_COLORS[r.key] ?? '#9aa1ab', orders: num(r.orders), width: (r.orders / max) * 100 }));
  });

  protected readonly ratings = computed(() => {
    const list = this.report.value()?.ratings ?? [0, 0, 0, 0, 0];
    const max = Math.max(...list, 1);
    return [5, 4, 3, 2, 1].map((stars) => ({ stars, count: num(list[stars - 1] ?? 0), width: ((list[stars - 1] ?? 0) / max) * 100 }));
  });

  protected exportCsv(): void {
    const r = this.report.value();
    if (!r) return;
    const q = (v: string | number) => {
      const s = String(v);
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const t = r.totals;
    const dec = (v: number | null) => (v === null ? '' : v.toString().replace('.', ','));
    const lines: (string | number)[][] = [
      ['Statystyki — realizacja', `${this.period().from} – ${this.period().to}`], [],
      ['Wskaźnik', 'Wartość'],
      ['Zamówienia (bez anulowanych)', t.orders], ['Wysłane', t.shipped], ['Mediana godzin do wysyłki', dec(t.medianHours)], ['Średnio godzin do wysyłki', dec(t.avgHours)],
      ['Czas wysyłki w ustawieniach (dni robocze)', t.dispatchDays ?? ''], ['Sprawdzone z obietnicą', t.judged], ['Wysłane na czas', t.onTime],
      ['Anulowane', t.canceled], ['Odstąpienia', t.withdrawals], ['Reklamacje', t.complaints], ['Średnio dni do decyzji o zwrocie', dec(t.resolveDays)],
      ['Opinie', t.reviews], ['Średnia ocena', dec(t.avgRating)], ['Czekają na wysyłkę (dziś)', t.waiting], ['Po terminie (dziś)', t.waitingLate], [],
      ['Dzień', 'Złożone', 'Wysłane'], ...r.daily.map((d) => [d.day, d.placed, d.shipped]), [],
      ['Dostawa', 'Wysłane', 'Mediana godzin', 'Sprawdzone', 'Na czas'], ...r.methods.map((m) => [m.name, m.shipped, dec(m.medianHours), m.judged, m.onTime]), [],
      ['Powód anulowania', 'Zamówienia'], ...r.cancelReasons.map((c) => [c.reason, c.orders]), [],
      ['Po terminie: zamówienie', 'Złożone', 'Termin', 'Dni robocze opóźnienia'], ...r.late.map((o) => [o.number, o.placedAt, o.promised, o.workingDaysLate]),
    ];
    const csv = '\uFEFF' + lines.map((l) => l.map(q).join(';')).join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `statystyki-realizacja-${this.period().from}-${this.period().to}.csv`);
  }

  protected setPeriod(v: PeriodValue): void {
    this.period.set(v);
    saveStatsPeriod(v);
  }
}
