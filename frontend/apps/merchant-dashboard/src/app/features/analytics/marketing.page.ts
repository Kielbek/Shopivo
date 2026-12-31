import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AnalyticsApi, MarketingDay, MarketingTotals } from '@shopivo/api-client';
import {
  AlertComponent, ButtonComponent, ChartSeries, InfoTipComponent, LineChartComponent, PeriodPickerComponent, PeriodValue,
  comparePeriod, daysBetween, downloadBlob, formatMoney, icons, periodLabel, plural, rxResource, todayPl,
} from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { PlanLock } from '../store/plan-lock';
import { BASIC_HISTORY_DAYS, STATS_STYLES, StatsTabs, addDays, change, num, rate, saveStatsPeriod, savedStatsPeriod } from './stats-shared';

const DAY = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });
const IN_COLOR = '#2e59ae';
const OUT_COLOR = '#c2410c';

/**
 * Statystyki → Marketing: discount codes, timed promotions, newsletter campaigns and sign-ups, and abandoned cart
 * reminders — what each brought in the period.
 */
@Component({
  selector: 'sv-marketing-stats-page',
  imports: [StatsTabs, PlanLock, RouterLink, LucideDynamicIcon, LineChartComponent, PeriodPickerComponent, ButtonComponent, AlertComponent, InfoTipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [STATS_STYLES, `
    .st-pill { display: inline-flex; align-items: center; border-radius: 999px; padding: 1px 8px; font-size: 11.5px; font-weight: 600; white-space: nowrap; }
    .st-pill.on { background: var(--color-success-soft); color: var(--color-success-ink); } .st-pill.off { background: var(--color-chip); color: var(--color-ink-muted); }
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

    @if (!canMarketing) {
      <p class="mt-6 text-[13px] text-ink-muted">Statystyki marketingu wymagają dostępu do marketingu — poproś właściciela sklepu o uprawnienie.</p>
    } @else if (historyLocked()) {
      <sv-plan-lock class="mt-4 block" feature="analytics.advanced" />
    } @else {
      @if (report.error()) {
        <sv-alert tone="error" class="mt-4 block">Nie udało się wczytać statystyk marketingu.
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
              <span class="flex items-center gap-1 text-[12.5px] font-medium text-ink-muted">{{ k.label }}<sv-info-tip [text]="k.help" [label]="'Co to jest: ' + k.label" /></span>
              @if (!report.hasValue()) {
                <span class="sv-shimmer mt-2 block h-7 w-24 rounded-[6px]"></span>
              } @else {
                <span class="mt-1.5 block break-words text-[clamp(18px,1.7vw,25px)] font-semibold tabular-nums tracking-[-0.03em] text-ink">{{ k.value }}</span>
                <span class="mt-1 flex min-h-[18px] flex-wrap items-center gap-1.5 text-[12px] text-ink-muted">
                  @if (k.change; as c) {
                    <span class="st-delta" [class]="c.tone">@if (c.tone !== 'flat' && c.text !== 'nowe') {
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
      </section>

      <!-- Discount codes -->
      <section class="st-card mt-5" aria-labelledby="mk-codes">
        <div class="flex flex-wrap items-start justify-between gap-2 px-5 pt-4">
          <div>
            <h2 id="mk-codes" class="st-h">Kody rabatowe
              <sv-info-tip text="Zamówienia złożone w okresie z kodem (bez anulowanych): ich wartość, udzielony rabat i ile z nich było pierwszym zakupem klienta w sklepie." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          </div>
          <a class="text-[13px] font-semibold text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'promocje', 'kody']">Kody rabatowe</a>
        </div>
        @if (codes().length) {
          <div class="st-scroll mt-2"><table class="st-table">
            <thead><tr><th scope="col">Kod</th><th scope="col">Zamówienia</th><th scope="col">Wartość zamówień</th><th scope="col">Udzielony rabat</th>
              <th scope="col">Nowi klienci</th></tr></thead>
            <tbody>
              @for (c of codes(); track c.code) {
                <tr>
                  <td>
                    <span class="flex min-w-[160px] items-center gap-2">
                      @if (c.id) {<a class="font-mono text-[12.5px] font-semibold text-ink hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'promocje', 'kody', c.id]">{{ c.code }}</a>}
                      @else {<span class="font-mono text-[12.5px] font-semibold text-ink">{{ c.code }}</span><span class="st-pill off">usunięty</span>}
                      @if (c.id && !c.active) {<span class="st-pill off">wyłączony</span>}
                    </span>
                  </td>
                  <td>{{ c.ordersText }}</td><td class="whitespace-nowrap">{{ c.revenue }}</td><td class="whitespace-nowrap">{{ c.discount }}</td><td>{{ c.newText }}</td>
                </tr>
              }
            </tbody>
          </table></div>
        } @else {
          <p class="st-empty mt-3">W tym okresie nikt nie użył kodu rabatowego.</p>
        }
      </section>

      <!-- Promotions -->
      <section class="st-card mt-5" aria-labelledby="mk-promo">
        <div class="flex flex-wrap items-start justify-between gap-2 px-5 pt-4">
          <div>
            <h2 id="mk-promo" class="st-h">Promocje czasowe
              <sv-info-tip text="Promocje, które trwały choć część okresu, i sprzedaż objętych nimi produktów w czasie ich trwania. Zamówienie nie zapisuje promocji, więc to sprzedaż w czasie promocji, a nie dowód, że to ona ją wywołała." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          </div>
          <a class="text-[13px] font-semibold text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'promocje']">Promocje</a>
        </div>
        @if (promotions().length) {
          <div class="st-scroll mt-2"><table class="st-table">
            <thead><tr><th scope="col">Promocja</th><th scope="col">Rabat</th><th scope="col">Trwa / trwała</th><th scope="col">Zamówienia</th>
              <th scope="col">Sztuki</th><th scope="col">Sprzedaż produktów</th></tr></thead>
            <tbody>
              @for (p of promotions(); track p.id) {
                <tr>
                  <td><a class="block min-w-[160px] max-w-[260px] truncate font-medium text-ink hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'promocje', p.id]">{{ p.name }}</a></td>
                  <td class="whitespace-nowrap">{{ p.discount }}</td><td class="whitespace-nowrap">{{ p.window }}</td>
                  <td>{{ p.ordersText }}</td><td>{{ p.unitsText }}</td><td class="whitespace-nowrap">{{ p.revenue }}</td>
                </tr>
              }
            </tbody>
          </table></div>
        } @else {
          <p class="st-empty mt-3">W tym okresie nie trwała żadna promocja czasowa.</p>
        }
      </section>

      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <!-- Newsletter sign-ups -->
        <section class="st-card" aria-labelledby="mk-news">
          <div class="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
            <h2 id="mk-news" class="st-h">Newsletter — zapisy i wypisy
              <sv-info-tip text="Zapis = potwierdzony adres (podwójna zgoda). Wypis = adres, który zrezygnował w tym okresie." /></h2>
            <div class="flex items-center gap-4 text-[12px] text-ink-soft" aria-hidden="true">
              <span class="flex items-center gap-1.5"><span class="st-swatch" [style.background]="inColor"></span>Zapisy</span>
              <span class="flex items-center gap-1.5"><span class="st-swatch" [style.background]="outColor"></span>Wypisy</span>
            </div>
          </div>
          <div class="px-5 pb-5 pt-3">
            @if (!report.hasValue()) {
              <div class="sv-shimmer h-48"></div>
            } @else {
              <sv-line-chart [kind]="labels().length > 1 ? 'line' : 'bar'" [labels]="labels()" [series]="series()" [height]="190" [format]="axis"
                [ariaLabel]="'Wykres: zapisy i wypisy z newslettera, ' + rangeText()">
                <div class="flex flex-col items-center text-center">
                  <span class="mb-2.5 flex size-10 items-center justify-center rounded-full border border-line bg-canvas text-ink-muted" aria-hidden="true"><svg [lucideIcon]="icons.mail" [size]="18" [strokeWidth]="1.6" /></span>
                  <p class="text-[13px] font-medium text-ink">Brak zapisów i wypisów w tym okresie</p>
                  <p class="mt-0.5 text-[12px] text-ink-muted">Formularz zapisu jest w stopce sklepu.</p>
                </div>
              </sv-line-chart>
            }
          </div>
        </section>

        <!-- Abandoned carts -->
        <section class="st-card" aria-labelledby="mk-carts">
          <div class="flex flex-wrap items-start justify-between gap-2 px-5 pt-4">
            <div>
              <h2 id="mk-carts" class="st-h">Porzucone koszyki
                <sv-info-tip text="Przypomnienia wysłane w okresie i zamówienia złożone w okresie z koszyka odtworzonego linkiem z przypomnienia." /></h2>
              <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
            </div>
            @if (report.value(); as r) {<span class="st-pill" [class]="r.totals.cartRecoveryOn ? 'on' : 'off'">{{ r.totals.cartRecoveryOn ? 'Przypomnienia włączone' : 'Przypomnienia wyłączone' }}</span>}
          </div>
          <dl class="mt-3 grid grid-cols-2 gap-x-6 gap-y-4 px-5 pb-4 text-[13px]">
            @for (s of carts(); track s.label) {
              <div class="min-w-0"><dt class="text-[12px] text-ink-muted">{{ s.label }}</dt><dd class="mt-0.5 text-[18px] font-semibold tabular-nums text-ink">{{ s.value }}</dd></div>
            }
          </dl>
          <p class="border-t border-line px-5 py-3 text-[13px]">
            <a class="font-semibold text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'porzucone-koszyki']">
              {{ report.value()?.totals?.cartRecoveryOn ? 'Ustawienia przypomnień' : 'Włącz przypomnienia o koszyku' }}</a>
          </p>
        </section>
      </div>

      <!-- Campaigns -->
      <section class="st-card mt-5" aria-labelledby="mk-camp">
        <div class="flex flex-wrap items-start justify-between gap-2 px-5 pt-4">
          <div>
            <h2 id="mk-camp" class="st-h">Kampanie e-mail
              <sv-info-tip text="Kampanie wysłane w okresie. Zamówienia i przychód: zamówienia osób, które kliknęły link w kampanii, złożone do 7 dni od pierwszego kliknięcia — tak samo jak w wynikach kampanii." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          </div>
          <a class="text-[13px] font-semibold text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'newsletter', 'kampanie']">Kampanie</a>
        </div>
        @if (campaigns().length) {
          <div class="st-scroll mt-2"><table class="st-table">
            <thead><tr><th scope="col">Kampania</th><th scope="col">Wysłana</th><th scope="col">Odbiorcy</th><th scope="col">Kliknęli</th>
              <th scope="col">Zamówienia</th><th scope="col">Przychód</th></tr></thead>
            <tbody>
              @for (c of campaigns(); track c.id) {
                <tr>
                  <td><a class="block min-w-[180px] max-w-[300px] truncate font-medium text-ink hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'newsletter', 'kampanie', c.id]">{{ c.subject }}</a></td>
                  <td class="whitespace-nowrap">{{ c.date }}</td><td>{{ c.sentText }}</td><td class="whitespace-nowrap">{{ c.clicks }}</td>
                  <td>{{ c.ordersText }}</td><td class="whitespace-nowrap">{{ c.revenue }}</td>
                </tr>
              }
            </tbody>
          </table></div>
        } @else {
          <p class="st-empty mt-3">W tym okresie nie wysłano żadnej kampanii.</p>
        }
      </section>

      <details class="st-card mt-5 px-5 py-4 text-[12.5px] leading-relaxed text-ink-soft">
        <summary class="cursor-pointer font-medium text-ink">Jak liczymy?</summary>
        <ul class="mt-2 list-disc space-y-1 pl-5">
          <li>Liczymy zamówienia złożone w okresie, bez anulowanych. Wartość zamówienia to kwota, którą płaci klient (z dostawą).</li>
          <li>Udzielone rabaty to rabaty z kodów i koszyka; ceny promocyjne są już w cenie produktu, więc nie wchodzą do tej kwoty.</li>
          <li>„Nowi klienci” przy kodzie: zamówienia, które były pierwszym zakupem danego adresu e-mail w sklepie.</li>
          <li>Promocje: sprzedaż produktów objętych promocją w czasie jej trwania (w granicach okresu).</li>
          <li>Kampanie: zamówienia osób, które kliknęły link, do 7 dni od pierwszego kliknięcia. Jedno zamówienie może się liczyć dla kilku kampanii.</li>
          <li>Odzyskane koszyki: zamówienia z koszyka otwartego linkiem z przypomnienia e-mail.</li>
        </ul>
      </details>
    }
  `,
})
export class MarketingStatsPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(AnalyticsApi);
  protected readonly icons = icons;
  protected readonly canMarketing = this.ctx.can('MARKETING_WRITE');
  protected readonly inColor = IN_COLOR;
  protected readonly outColor = OUT_COLOR;

  protected readonly zone = computed(() => this.ctx.store()?.timezone ?? 'Europe/Warsaw');
  private readonly currency = computed(() => this.ctx.store()?.defaultCurrency ?? 'PLN');
  protected readonly period = signal<PeriodValue>(savedStatsPeriod(this.ctx.store()?.timezone ?? 'Europe/Warsaw'));
  private readonly compareRange = computed(() => comparePeriod(this.period()));
  private readonly oldestAllowed = computed(() => (this.ctx.hasFeature('analytics.advanced') ? '' : addDays(todayPl(new Date(), this.zone()), -(BASIC_HISTORY_DAYS - 1))));
  protected readonly historyLocked = computed(() => this.period().from < this.oldestAllowed());
  protected readonly compareLocked = computed(() => !this.historyLocked() && (this.compareRange()?.from ?? '9') < this.oldestAllowed());
  private readonly t = computed(() => this.ctx.tenantId());

  protected readonly report = rxResource({
    params: () => (this.canMarketing && !this.historyLocked() ? { t: this.t(), from: this.period().from, to: this.period().to } : undefined),
    stream: ({ params }) => this.api.marketing(params.t, params.from, params.to),
  });
  protected readonly prev = rxResource({
    params: () => {
      const c = this.compareRange();
      return this.canMarketing && c && !this.historyLocked() && !this.compareLocked() ? { t: this.t(), ...c } : undefined;
    },
    stream: ({ params }) => this.api.marketingTotals(params.t, params.from, params.to),
  });
  private readonly before = computed<MarketingTotals | undefined>(() => (this.compareRange() && !this.compareLocked() && this.prev.hasValue() ? this.prev.value() : undefined));

  protected readonly rangeText = computed(() => periodLabel(this.period().from, this.period().to));
  protected readonly vsText = computed(() => (this.period().compare === 'year' ? 'vs rok wcześniej' : 'vs poprzedni okres'));

  private money(minor: number): string {
    return formatMoney(minor, this.currency());
  }
  private date(iso: string): string {
    return DATE.format(new Date(iso));
  }

  protected readonly kpis = computed(() => {
    const a = this.report.value()?.totals;
    const b = this.before();
    const known = !!b;
    return [
      { id: 'codes', label: 'Zamówienia z kodem', help: 'Zamówienia złożone w okresie z kodem rabatowym (bez anulowanych).',
        value: a ? num(a.codeOrders) : '—', change: a ? change(a.codeOrders, b?.codeOrders ?? 0, known) : null,
        note: a?.orders ? rate(a.codeOrders, a.orders) + ' zamówień' : '' },
      { id: 'disc', label: 'Udzielone rabaty', help: 'Suma rabatów z kodów i koszyka w zamówieniach okresu. Ceny promocyjne są już w cenie produktu.',
        value: a ? this.money(a.discountsMinor) : '—', change: a ? change(a.discountsMinor, b?.discountsMinor ?? 0, known) : null,
        note: a?.revenueMinor ? rate(a.discountsMinor, a.revenueMinor + a.discountsMinor) + ' wartości przed rabatem' : '' },
      { id: 'camp', label: 'Przychód z kampanii', help: 'Zamówienia osób, które kliknęły link w kampanii wysłanej w okresie, do 7 dni od kliknięcia.',
        value: a ? this.money(a.campaignRevenueMinor) : '—', change: a ? change(a.campaignRevenueMinor, b?.campaignRevenueMinor ?? 0, known) : null,
        note: a ? plural(a.campaignOrders, 'zamówienie', 'zamówienia', 'zamówień') : '' },
      { id: 'carts', label: 'Odzyskane koszyki', help: 'Zamówienia z koszyków odtworzonych linkiem z przypomnienia o porzuconym koszyku.',
        value: a ? this.money(a.recoveredRevenueMinor) : '—', change: a ? change(a.recoveredRevenueMinor, b?.recoveredRevenueMinor ?? 0, known) : null,
        note: a ? plural(a.recoveredOrders, 'zamówienie', 'zamówienia', 'zamówień') : '' },
      { id: 'subs', label: 'Subskrybenci newslettera', help: 'Potwierdzone adresy na liście teraz. Pod spodem: zapisy i wypisy w wybranym okresie.',
        value: a ? num(a.subscribers) : '—', change: null, note: a ? `+${num(a.subscribed)} / −${num(a.unsubscribed)} w okresie` : '' },
    ];
  });

  protected readonly codes = computed(() => (this.report.value()?.codes ?? []).map((c) => ({
    ...c, ordersText: num(c.orders), revenue: this.money(c.revenueMinor), discount: this.money(c.discountMinor),
    newText: c.orders ? `${num(c.newCustomers)} (${rate(c.newCustomers, c.orders)})` : '—',
  })));

  protected readonly promotions = computed(() => (this.report.value()?.promotions ?? []).map((p) => ({
    ...p, discount: p.discountType === 'PERCENT' ? `−${p.discountValue}%` : '−' + this.money(p.discountValue),
    window: `${this.date(p.startsAt)} – ${this.date(p.endsAt)}`, ordersText: num(p.orders), unitsText: num(p.units), revenue: this.money(p.revenueMinor),
  })));

  protected readonly campaigns = computed(() => (this.report.value()?.campaigns ?? []).map((c) => ({
    ...c, date: this.date(c.sentAt), sentText: num(c.sent), clicks: c.sent ? `${num(c.clickers)} (${rate(c.clickers, c.sent)})` : num(c.clickers),
    ordersText: num(c.orders), revenue: this.money(c.revenueMinor),
  })));

  protected readonly carts = computed(() => {
    const a = this.report.value()?.totals;
    return [
      { label: 'Wysłane przypomnienia', value: a ? num(a.remindersSent) : '—' },
      { label: 'Odzyskane zamówienia', value: a ? num(a.recoveredOrders) : '—' },
      { label: 'Skuteczność', value: a?.remindersSent ? rate(a.recoveredOrders, a.remindersSent) : '—' },
      { label: 'Odzyskany przychód', value: a ? this.money(a.recoveredRevenueMinor) : '—' },
    ];
  });

  // ------------------------------------------------------------------------------------------- newsletter chart
  private readonly weekly = computed(() => daysBetween(this.period().from, this.period().to) > 62);
  private readonly buckets = computed(() => {
    const d = this.report.value()?.newsletter ?? [];
    if (!this.weekly()) return d;
    const out: MarketingDay[] = [];
    for (let i = 0; i < d.length; i += 7) {
      const w = d.slice(i, i + 7);
      out.push({ day: w[0].day, subscribed: w.reduce((n, x) => n + x.subscribed, 0), unsubscribed: w.reduce((n, x) => n + x.unsubscribed, 0) });
    }
    return out;
  });
  protected readonly labels = computed(() => this.buckets().map((d) => (this.weekly() ? 'tydz. od ' : '') + DAY.format(new Date(d.day + 'T12:00:00'))));
  protected readonly series = computed<ChartSeries[]>(() => {
    const d = this.buckets();
    if (!d.some((x) => x.subscribed + x.unsubscribed > 0)) return [];
    return [
      { name: 'Zapisy', color: IN_COLOR, values: d.map((x) => x.subscribed) },
      { name: 'Wypisy', color: OUT_COLOR, values: d.map((x) => x.unsubscribed) },
    ];
  });
  protected readonly axis = (v: number) => String(Math.round(v));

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
      ['Statystyki — marketing', `${this.period().from} – ${this.period().to}`], [],
      ['Wskaźnik', 'Wartość'],
      ['Zamówienia', t.orders], ['Zamówienia z kodem', t.codeOrders], ['Wartość zamówień z kodem', zl(t.codeRevenueMinor)], ['Udzielone rabaty', zl(t.discountsMinor)],
      ['Kampanie wysłane', t.campaigns], ['E-maile wysłane', t.emailsSent], ['Kliknęli', t.clickers], ['Zamówienia z kampanii', t.campaignOrders],
      ['Przychód z kampanii', zl(t.campaignRevenueMinor)], ['Przypomnienia o koszyku', t.remindersSent], ['Odzyskane zamówienia', t.recoveredOrders],
      ['Odzyskany przychód', zl(t.recoveredRevenueMinor)], ['Subskrybenci (teraz)', t.subscribers], ['Zapisy', t.subscribed], ['Wypisy', t.unsubscribed], [],
      ['Kod', 'Zamówienia', 'Wartość zamówień', 'Rabat', 'Nowi klienci'], ...r.codes.map((c) => [c.code, c.orders, zl(c.revenueMinor), zl(c.discountMinor), c.newCustomers]), [],
      ['Promocja', 'Początek', 'Koniec', 'Zamówienia', 'Sztuki', 'Sprzedaż'], ...r.promotions.map((p) => [p.name, p.startsAt, p.endsAt, p.orders, p.units, zl(p.revenueMinor)]), [],
      ['Kampania', 'Wysłana', 'Odbiorcy', 'Kliknęli', 'Zamówienia', 'Przychód'], ...r.campaigns.map((c) => [c.subject, c.sentAt, c.sent, c.clickers, c.orders, zl(c.revenueMinor)]),
    ];
    const csv = '\uFEFF' + lines.map((l) => l.map(q).join(';')).join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `statystyki-marketing-${this.period().from}-${this.period().to}.csv`);
  }

  protected setPeriod(v: PeriodValue): void {
    this.period.set(v);
    saveStatsPeriod(v);
  }
}
