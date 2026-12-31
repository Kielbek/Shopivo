import { ProductPhoto } from '../../shared/product-photo';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AnalyticsApi, ProductStat, ProductStatsReport, ProductStatsTotals } from '@shopivo/api-client';
import {
  AlertComponent, ButtonComponent, InfoTipComponent, PeriodPickerComponent, PeriodValue,
  comparePeriod, downloadBlob, formatMoney, icons, periodLabel, plural, rxResource, todayPl,
} from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { PlanLock } from '../store/plan-lock';
import { BASIC_HISTORY_DAYS, STATS_STYLES, StatsTabs, addDays, change, num, rate, saveStatsPeriod, savedStatsPeriod } from './stats-shared';

type Sort = 'revenue' | 'profit' | 'margin' | 'units' | 'returns' | 'days';

/**
 * Statystyki → Produkty: profit and margin from the purchase costs, returns per product, how long the stock lasts at the
 * current pace, products that run out soon and products with stock that did not sell in the period.
 */
@Component({
  selector: 'sv-product-stats-page',
  imports: [ProductPhoto, StatsTabs, PlanLock, RouterLink, LucideDynamicIcon, PeriodPickerComponent, ButtonComponent, AlertComponent, InfoTipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [STATS_STYLES, `
    .st-sort { display: inline-flex; align-items: center; gap: 2px; font: inherit; color: inherit; white-space: nowrap; }
    .st-sort:hover, .st-sort[aria-pressed="true"] { color: var(--color-ink); }
    .st-neg { color: var(--color-danger-ink); }
    .st-days { display: inline-flex; border-radius: 999px; padding: 1px 8px; font-size: 12px; font-weight: 600; white-space: nowrap; }
    .st-days.red { background: var(--color-danger-soft); color: var(--color-danger-ink); } .st-days.amber { background: var(--color-warning-soft); color: var(--color-warning-ink); }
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

    @if (!canProducts) {
      <p class="mt-6 text-[13px] text-ink-muted">Statystyki produktów wymagają dostępu do produktów — poproś właściciela sklepu o uprawnienie.</p>
    } @else if (historyLocked()) {
      <sv-plan-lock class="mt-4 block" feature="analytics.advanced" />
    } @else {
      @if (report.error()) {
        <sv-alert tone="error" class="mt-4 block">Nie udało się wczytać statystyk produktów.
          <button type="button" class="ml-1 font-medium underline underline-offset-2" (click)="report.reload(); prev.reload()">Spróbuj ponownie</button></sv-alert>
      }
      @if (compareLocked()) {
        <p class="mt-3 text-[12.5px] text-ink-muted">Porównanie z okresem sprzed ponad 60 dni jest w planie z zaawansowanymi statystykami — wyniki pokazujemy bez porównania.</p>
      }
      @if (report.value()?.totals?.unitsWithoutCost; as missing) {
        <sv-alert tone="warning" class="mt-4 block">Dla {{ unitsText(missing) }} brakuje kosztu zakupu, więc nie liczymy dla nich zysku.
          Uzupełnij „Koszt zakupu” w wariantach produktów, aby zysk i marża były pełne.</sv-alert>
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
                    <span class="st-delta" [class]="k.lowerIsBetter ? (c.tone === 'up' ? 'down' : c.tone === 'down' ? 'up' : c.tone) : c.tone">@if (c.tone !== 'flat' && c.text !== 'nowe') {
                      <svg [lucideIcon]="c.tone === 'up' ? icons.arrowUp : icons.arrowDown" [size]="14" [strokeWidth]="2.5" aria-hidden="true" />
                      <span class="sr-only">{{ c.tone === 'up' ? 'Wzrost o ' : 'Spadek o ' }}</span>
                    }{{ c.text }}</span><span class="sr-only">{{ vsText() }}</span>
                  } @else if (k.note) {<span>{{ k.note }}</span>}
                </span>
              }
            </div>
          }
        </div>
        <!-- Stock right now -->
        <div class="grid gap-x-6 gap-y-3 px-5 py-4 text-[13px] sm:grid-cols-4">
          @for (s of stock(); track s.label) {
            <div class="min-w-0">
              <p class="flex items-center gap-1 text-[12px] text-ink-muted">{{ s.label }}<sv-info-tip [text]="s.help" [label]="'Co to jest: ' + s.label" /></p>
              <p class="mt-0.5 font-semibold tabular-nums text-ink">{{ s.value }}</p>
            </div>
          }
        </div>
      </section>

      <!-- Sales from recommendations -->
      <section class="st-card mt-5" aria-labelledby="pr-rec">
        <div class="flex flex-wrap items-start justify-between gap-2 px-5 pt-4">
          <div class="min-w-0">
            <h2 id="pr-rec" class="st-h">Sprzedaż z poleceń
              <sv-info-tip text="Produkty, które klienci dodali do koszyka z poleceń w sklepie: „Podobne produkty”, „Często kupowane razem”, „Pasuje do Twojego koszyka” oraz sekcje „Dla Ciebie” i „Ostatnio oglądane” — od razu przyciskiem albo po przejściu na stronę polecanego produktu. Liczymy wartość tych pozycji po rabatach, bez dostawy, w zamówieniach złożonych w okresie (bez anulowanych). Wyświetlenie to polecenie widoczne na ekranie klienta (raz na stronę), kliknięcie to przejście do polecanego produktu albo „Dodaj”. CTR = kliknięcia / wyświetlenia." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          </div>
          @if (canStoreSettings) {
            <a class="text-[13px] font-semibold text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'sklep-i-zakupy']">Ustawienia poleceń</a>
          }
        </div>
        @if (recommended(); as r) {
          <div class="grid gap-x-6 gap-y-3 px-5 py-4 text-[13px] sm:grid-cols-2 lg:grid-cols-4">
            @for (k of r.kpis; track k.label) {
              <div class="min-w-0">
                <p class="text-[12px] text-ink-muted">{{ k.label }}</p>
                <p class="mt-0.5 text-[18px] font-semibold tabular-nums tracking-[-0.02em] text-ink">{{ k.value }}</p>
                @if (k.note) {<p class="mt-0.5 text-[12px] text-ink-muted">{{ k.note }}</p>}
              </div>
            }
          </div>
          @if (r.rows.length) {
            <div class="st-scroll border-t border-line"><table class="st-table">
              <thead><tr><th scope="col">Polecenie</th><th scope="col">Wyświetlenia</th><th scope="col">Kliknięcia</th><th scope="col">CTR</th><th scope="col">Zamówienia</th><th scope="col">Sztuki</th><th scope="col">Przychód</th><th scope="col">Udział</th></tr></thead>
              <tbody>
                @for (x of r.rows; track x.source) {
                  <tr><td class="whitespace-nowrap font-medium text-ink">{{ x.label }}</td><td>{{ x.views }}</td><td>{{ x.clicks }}</td><td>{{ x.ctr }}</td><td>{{ x.orders }}</td><td>{{ x.units }}</td><td>{{ x.revenue }}</td>
                    <td><span class="flex min-w-[120px] items-center gap-2"><span class="h-1.5 flex-1 overflow-hidden rounded-full bg-[#efefec]"><span class="block h-full rounded-full bg-primary" [style.width.%]="x.share"></span></span>
                      <span class="w-10 text-right tabular-nums">{{ x.shareText }}</span></span></td></tr>
                }
              </tbody>
            </table></div>
          } @else {
            <p class="st-empty border-t border-line pt-4">W tym okresie klienci nie widzieli poleceń i nie dodali z nich produktów. Liczymy od chwili włączenia tej statystyki.</p>
          }
        } @else {
          <div class="px-5 py-4"><span class="sv-shimmer block h-7 w-48 rounded-[6px]"></span></div>
        }
      </section>

      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <!-- Running out -->
        <section class="st-card" aria-labelledby="pr-out">
          <div class="px-5 pt-4">
            <h2 id="pr-out" class="st-h">Kończą się
              <sv-info-tip text="Produkty, których zapas (bez rezerwacji) skończy się w ciągu 14 dni przy tempie sprzedaży z wybranego okresu. Dotyczy wariantów ze śledzeniem stanu." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">Przy tempie sprzedaży z okresu {{ rangeText() }}</p>
          </div>
          @if (runningOut().length) {
            <div class="st-scroll mt-2"><table class="st-table">
              <thead><tr><th scope="col">Produkt</th><th scope="col">Zapas</th><th scope="col">Sprzedaż dziennie</th><th scope="col">Wystarczy na</th></tr></thead>
              <tbody>
                @for (p of runningOut(); track p.productId) {
                  <tr>
                    <td><a class="flex max-w-[240px] items-center gap-3 font-medium text-ink hover:underline" [routerLink]="link(p)"><sv-product-photo [size]="36" [src]="p.thumbnailUrl" /><span class="truncate">{{ p.name }}</span></a></td>
                    <td class="whitespace-nowrap">{{ p.stockText }}</td><td class="whitespace-nowrap">{{ p.pace }}</td>
                    <td><span class="st-days" [class]="p.daysTone">{{ p.daysText }}</span></td>
                  </tr>
                }
              </tbody>
            </table></div>
            <p class="px-5 pb-4 pt-2"><a class="text-[13px] font-semibold text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'magazyn']">Przejdź do magazynu</a></p>
          } @else {
            <p class="st-empty mt-3">Żaden sprzedawany produkt nie skończy się w ciągu 14 dni przy obecnym tempie.</p>
          }
        </section>

        <!-- Not selling -->
        <section class="st-card" aria-labelledby="pr-idle">
          <div class="px-5 pt-4">
            <h2 id="pr-idle" class="st-h">Nie sprzedają się
              <sv-info-tip text="Aktywne produkty z zapasem, które nie sprzedały się ani razu w wybranym okresie — od największej wartości zapasu po koszcie zakupu. Warto sprawdzić cenę, zdjęcia, opis albo dać je do promocji." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">Brak sprzedaży w okresie {{ rangeText() }}</p>
          </div>
          @if (notSelling().length) {
            <div class="st-scroll mt-2"><table class="st-table">
              <thead><tr><th scope="col">Produkt</th><th scope="col">Zapas</th><th scope="col">Wartość zapasu</th><th scope="col">Wyświetlenia</th></tr></thead>
              <tbody>
                @for (p of notSelling(); track p.productId) {
                  <tr>
                    <td><a class="flex max-w-[240px] items-center gap-3 font-medium text-ink hover:underline" [routerLink]="link(p)"><sv-product-photo [size]="36" [src]="p.thumbnailUrl" /><span class="truncate">{{ p.name }}</span></a></td>
                    <td class="whitespace-nowrap">{{ p.stockText }}</td><td class="whitespace-nowrap">{{ p.stockMoney }}</td><td>{{ p.viewsText }}</td>
                  </tr>
                }
              </tbody>
            </table></div>
            @if ((report.value()?.totals?.productsNotSelling ?? 0) > notSelling().length) {
              <p class="px-5 pb-4 pt-2 text-[12px] text-ink-muted">Pokazujemy 30 z {{ report.value()!.totals.productsNotSelling }} produktów — te z największą wartością zapasu.</p>
            }
          } @else {
            <p class="st-empty mt-3">Każdy aktywny produkt z zapasem sprzedał się w tym okresie.</p>
          }
        </section>
      </div>

      <!-- All sold products -->
      <section class="st-card mt-5" aria-labelledby="pr-all">
        <div class="px-5 pt-4">
          <h2 id="pr-all" class="st-h">Sprzedane produkty
            <sv-info-tip text="Przychód po rabatach na pozycji (brutto, bez dostawy). Zysk = przychód − koszt zakupu × sztuki, liczony dla wariantów z wpisanym kosztem — tak jak w edytorze produktu. Kliknij nagłówek kolumny, aby posortować." /></h2>
          <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}@if ((report.value()?.totals?.productsSold ?? 0) > 100) { · 100 z największym przychodem}</p>
        </div>
        @if (rows().length) {
          <div class="st-scroll mt-2"><table class="st-table">
            <thead><tr>
              <th scope="col">Produkt</th>
              @for (c of columns; track c.id) {
                <th scope="col" [attr.aria-sort]="sort() === c.id ? 'descending' : null">
                  <button type="button" class="st-sort" [attr.aria-pressed]="sort() === c.id" (click)="sort.set(c.id)">{{ c.label }}
                    @if (sort() === c.id) {<svg [lucideIcon]="icons.arrowDown" [size]="12" [strokeWidth]="2.5" aria-hidden="true" />}</button>
                </th>
              }
            </tr></thead>
            <tbody>
              @for (p of rows(); track p.productId) {
                <tr>
                  <td>
                    <a class="flex min-w-[220px] items-center gap-3 hover:underline" [routerLink]="link(p)">
                      <span class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-line bg-canvas text-ink-muted">
                        @if (p.thumbnailUrl) {<img [src]="p.thumbnailUrl" alt="" class="size-full object-cover" loading="lazy" />} @else {<svg [lucideIcon]="icons.image" [size]="15" />}
                      </span>
                      <span class="block min-w-0 truncate font-medium text-ink">{{ p.name }}</span>
                    </a>
                  </td>
                  <td>{{ p.unitsText }}</td><td>{{ p.revenue }}</td>
                  <td [class.st-neg]="p.profitMinor !== null && p.profitMinor < 0">{{ p.profit }}</td>
                  <td [class.st-neg]="p.profitMinor !== null && p.profitMinor < 0">{{ p.margin }}</td>
                  <td>{{ p.returnsText }}</td>
                  <td>@if (p.daysTone) {<span class="st-days" [class]="p.daysTone">{{ p.daysText }}</span>} @else {{{ p.daysText }}}</td>
                </tr>
              }
            </tbody>
          </table></div>
        } @else {
          <p class="st-empty mt-3">Brak sprzedaży w tym okresie.</p>
        }
      </section>

      <!-- Returns per product -->
      <section class="st-card mt-5" aria-labelledby="pr-ret">
        <div class="px-5 pt-4">
          <h2 id="pr-ret" class="st-h">Zwroty według produktu
            <sv-info-tip text="Sztuki ze zgłoszeń zwrotu i reklamacji złożonych w okresie (bez odrzuconych). Odsetek liczymy od sztuk sprzedanych w tym samym okresie, więc przy krótkich okresach może być przybliżony." /></h2>
          <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
        </div>
        @if (returns().length) {
          <div class="st-scroll mt-2"><table class="st-table">
            <thead><tr><th scope="col">Produkt</th><th scope="col">Sprzedane szt.</th><th scope="col">Zwrócone szt.</th><th scope="col">Odsetek zwrotów</th></tr></thead>
            <tbody>
              @for (p of returns(); track p.productId) {
                <tr><td><a class="flex max-w-[260px] items-center gap-3 font-medium text-ink hover:underline" [routerLink]="link(p)"><sv-product-photo [size]="36" [src]="p.thumbnailUrl" /><span class="truncate">{{ p.name }}</span></a></td>
                  <td>{{ p.unitsText }}</td><td>{{ p.returnedText }}</td><td>{{ p.returnRate }}</td></tr>
              }
            </tbody>
          </table></div>
        } @else {
          <p class="st-empty mt-3">Brak zwrotów i reklamacji w tym okresie.</p>
        }
      </section>

      <details class="st-card mt-5 px-5 py-4 text-[12.5px] leading-relaxed text-ink-soft">
        <summary class="cursor-pointer font-medium text-ink">Jak liczymy?</summary>
        <ul class="mt-2 list-disc space-y-1 pl-5">
          <li>Sprzedaż to zamówienia złożone w okresie (bez anulowanych). Przychód produktu jest po rabatach na pozycji, brutto, bez dostawy.</li>
          <li>Zysk i marżę liczymy z „Kosztu zakupu” wariantu z dnia sprzedaży — późniejsza zmiana kosztu nie zmienia zysku ze sprzedanych już sztuk. Wartość magazynu liczymy z obecnego kosztu. Sztuki bez kosztu pomijamy w zysku i marży.</li>
          <li>„Wystarczy na” = obecny zapas bez rezerwacji ÷ średnia dzienna sprzedaż w okresie (liczymy tylko dni, które już minęły).</li>
          <li>Wartość zapasu: sztuki na stanie × koszt zakupu (oraz × cena sprzedaży). Tylko warianty ze śledzeniem stanu.</li>
          <li>Wyświetlenia pochodzą z liczenia odwiedzin sklepu (zakładka „Ruch i konwersja”).</li>
        </ul>
      </details>
    }
  `,
})
export class ProductStatsPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(AnalyticsApi);
  protected readonly icons = icons;
  protected readonly canProducts = this.ctx.can('PRODUCTS_READ');
  protected readonly canStoreSettings = this.ctx.can('STORE_READ');

  protected readonly zone = computed(() => this.ctx.store()?.timezone ?? 'Europe/Warsaw');
  private readonly currency = computed(() => this.ctx.store()?.defaultCurrency ?? 'PLN');
  protected readonly period = signal<PeriodValue>(savedStatsPeriod(this.ctx.store()?.timezone ?? 'Europe/Warsaw'));
  private readonly compareRange = computed(() => comparePeriod(this.period()));
  private readonly oldestAllowed = computed(() => (this.ctx.hasFeature('analytics.advanced') ? '' : addDays(todayPl(new Date(), this.zone()), -(BASIC_HISTORY_DAYS - 1))));
  protected readonly historyLocked = computed(() => this.period().from < this.oldestAllowed());
  protected readonly compareLocked = computed(() => !this.historyLocked() && (this.compareRange()?.from ?? '9') < this.oldestAllowed());
  private readonly t = computed(() => this.ctx.tenantId());

  protected readonly report = rxResource({
    params: () => (this.canProducts && !this.historyLocked() ? { t: this.t(), from: this.period().from, to: this.period().to } : undefined),
    stream: ({ params }) => this.api.products(params.t, params.from, params.to),
  });
  protected readonly prev = rxResource({
    params: () => {
      const c = this.compareRange();
      return this.canProducts && c && !this.historyLocked() && !this.compareLocked() ? { t: this.t(), ...c } : undefined;
    },
    stream: ({ params }) => this.api.products(params.t, params.from, params.to),
  });
  private readonly before = computed<ProductStatsReport | undefined>(() => (this.compareRange() && !this.compareLocked() && this.prev.hasValue() ? this.prev.value() : undefined));

  protected readonly rangeText = computed(() => periodLabel(this.period().from, this.period().to));
  protected readonly vsText = computed(() => (this.period().compare === 'year' ? 'vs rok wcześniej' : 'vs poprzedni okres'));

  private money(minor: number): string {
    return formatMoney(minor, this.currency());
  }
  protected unitsText(n: number): string {
    return plural(n, 'sprzedanej sztuki', 'sprzedanych sztuk', 'sprzedanych sztuk');
  }
  protected link(p: { productId: string }): unknown[] {
    return ['/sklep', this.ctx.tenantId(), 'produkty', p.productId];
  }

  protected readonly kpis = computed(() => {
    const a = this.report.value()?.totals;
    const b = this.before()?.totals;
    const known = !!b;
    const profit = (x?: ProductStatsTotals) => (x ? x.revenueWithCostMinor - x.costMinor : 0);
    const margin = (x?: ProductStatsTotals) => (x && x.revenueWithCostMinor ? Math.round((profit(x) / x.revenueWithCostMinor) * 1000) : 0);
    const hasCost = !!a && a.revenueWithCostMinor > 0;
    return [
      { id: 'rev', label: 'Przychód z produktów', help: 'Wartość sprzedanych produktów po rabatach na pozycji, bez dostawy i opłat.',
        value: a ? this.money(a.revenueMinor) : '—', change: a ? change(a.revenueMinor, b?.revenueMinor ?? 0, known) : null, note: '', lowerIsBetter: false },
      { id: 'profit', label: 'Zysk', help: 'Przychód − koszt zakupu × sztuki, dla sprzedanych wariantów z wpisanym kosztem.',
        value: hasCost ? this.money(profit(a)) : '—', change: hasCost ? change(profit(a), profit(b), known && (b?.revenueWithCostMinor ?? 0) > 0) : null,
        note: a && !hasCost ? 'brak kosztów zakupu' : '', lowerIsBetter: false },
      { id: 'margin', label: 'Marża', help: 'Zysk jako procent przychodu produktów z wpisanym kosztem.',
        value: hasCost ? (margin(a) / 10).toLocaleString('pl-PL', { maximumFractionDigits: 1 }) + '%' : '—',
        change: null, note: hasCost && b && b.revenueWithCostMinor ? `${(margin(b) / 10).toLocaleString('pl-PL', { maximumFractionDigits: 1 })}% w poprzednim` : '', lowerIsBetter: false },
      { id: 'units', label: 'Sprzedane sztuki', help: '', value: a ? num(a.units) : '—', change: a ? change(a.units, b?.units ?? 0, known) : null,
        note: '', lowerIsBetter: false },
      { id: 'ret', label: 'Zwrócone sztuki', help: 'Sztuki ze zgłoszeń zwrotu i reklamacji złożonych w okresie (bez odrzuconych).',
        value: a ? num(a.returnedUnits) : '—', change: null, note: a && a.units ? rate(a.returnedUnits, a.units) + ' sprzedanych' : '', lowerIsBetter: true },
    ];
  });

  private static readonly REC_LABELS: Record<string, string> = {
    SIMILAR: 'Podobne produkty', TOGETHER: 'Często kupowane razem', CART: 'Pasuje do Twojego koszyka',
    FOR_YOU: 'Dla Ciebie', RECENT: 'Ostatnio oglądane',
  };
  protected readonly recommended = computed(() => {
    const report = this.report.value();
    if (!report) return null;
    const r = report.recommended ?? { orders: 0, units: 0, revenueMinor: 0, views: 0, clicks: 0, bySource: [] };
    const b = this.before()?.recommended;
    const all = report.totals.revenueMinor;
    const c = b ? change(r.revenueMinor, b.revenueMinor, true) : null;
    return {
      kpis: [
        { label: 'Przychód z poleceń', value: this.money(r.revenueMinor),
          note: !c ? '' : c.text === 'nowe' ? 'pierwsza sprzedaż z poleceń' : `${c.tone === 'up' ? '+' : c.tone === 'down' ? '−' : ''}${c.text} ${this.vsText()}` },
        { label: 'Zamówienia z poleceń', value: num(r.orders), note: r.units ? plural(r.units, 'sztuka', 'sztuki', 'sztuk') + ' z poleceń' : '' },
        { label: 'Udział w przychodzie z produktów', value: all ? rate(r.revenueMinor, all) : '—', note: '' },
        { label: 'CTR poleceń', value: r.views ? rate(r.clicks, r.views) : '—',
          note: r.views ? `${plural(r.clicks, 'kliknięcie', 'kliknięcia', 'kliknięć')} z ${plural(r.views, 'wyświetlenia', 'wyświetleń', 'wyświetleń')}` : '' },
      ],
      rows: r.bySource.map((x) => ({
        source: x.source, label: ProductStatsPage.REC_LABELS[x.source] ?? x.source, orders: num(x.orders), units: num(x.units),
        views: num(x.views ?? 0), clicks: num(x.clicks ?? 0), ctr: x.views ? rate(x.clicks ?? 0, x.views) : '—',
        revenue: this.money(x.revenueMinor), share: r.revenueMinor ? Math.round((x.revenueMinor / r.revenueMinor) * 100) : 0,
        shareText: r.revenueMinor ? Math.round((x.revenueMinor / r.revenueMinor) * 100) + '%' : '—',
      })),
    };
  });

  protected readonly stock = computed(() => {
    const a = this.report.value()?.totals;
    return [
      { label: 'Sztuki na stanie', value: a ? num(a.stockUnits) : '—', help: 'Dostępne sztuki (bez rezerwacji) wariantów ze śledzeniem stanu — stan na teraz.' },
      { label: 'Wartość zapasu po koszcie', value: a ? this.money(a.stockCostMinor) : '—', help: 'Sztuki na stanie × koszt zakupu. Warianty bez kosztu liczą się jako 0.' },
      { label: 'Wartość zapasu po cenie', value: a ? this.money(a.stockValueMinor) : '—', help: 'Sztuki na stanie × obecna cena sprzedaży.' },
      { label: 'Produkty bez sprzedaży', value: a ? `${num(a.productsNotSelling)} z ${num(a.productsActive)}` : '—', help: 'Aktywne produkty z zapasem, które nie sprzedały się w okresie (z wszystkich aktywnych).' },
    ];
  });

  private days(p: ProductStat): { text: string; tone: string } {
    if (p.daysOfStock === null) return { text: p.available === null ? 'nie śledzony' : '—', tone: '' };
    if (p.available === 0) return { text: 'brak na stanie', tone: 'red' };
    const d = p.daysOfStock;
    return { text: d < 1 ? 'mniej niż dzień' : plural(d, 'dzień', 'dni', 'dni'), tone: d <= 7 ? 'red' : d <= 14 ? 'amber' : '' };
  }

  private view(p: ProductStat) {
    const days = this.report.value()?.days ?? 1;
    const profitMinor = p.revenueWithCostMinor ? p.revenueWithCostMinor - p.costMinor : null;
    const d = this.days(p);
    return {
      ...p, unitsText: num(p.units), revenue: this.money(p.revenueMinor), profitMinor,
      profit: profitMinor === null ? '—' : this.money(profitMinor),
      margin: profitMinor === null ? '—' : rate(profitMinor, p.revenueWithCostMinor),
      returnsText: p.returnedUnits ? num(p.returnedUnits) : '—', returnedText: num(p.returnedUnits), returnRate: rate(p.returnedUnits, p.units),
      stockText: p.available === null ? 'nie śledzony' : num(p.available) + ' szt.',
      stockMoney: this.money(p.stockCostMinor || p.stockValueMinor) + (p.stockCostMinor ? '' : ' (po cenie)'),
      viewsText: p.views ? num(p.views) : '—',
      pace: (p.units / Math.max(1, days)).toLocaleString('pl-PL', { maximumFractionDigits: 1 }) + ' szt.',
      daysText: d.text, daysTone: d.tone,
    };
  }

  protected readonly columns: { id: Sort; label: string }[] = [
    { id: 'units', label: 'Sztuki' }, { id: 'revenue', label: 'Przychód' }, { id: 'profit', label: 'Zysk' }, { id: 'margin', label: 'Marża' },
    { id: 'returns', label: 'Zwroty' }, { id: 'days', label: 'Wystarczy na' },
  ];
  protected readonly sort = signal<Sort>('revenue');
  protected readonly rows = computed(() => {
    const list = (this.report.value()?.products ?? []).map((p) => this.view(p));
    const key = (p: ReturnType<ProductStatsPage['view']>): number => {
      switch (this.sort()) {
        case 'units': return p.units;
        case 'profit': return p.profitMinor ?? Number.NEGATIVE_INFINITY;
        case 'margin': return p.profitMinor === null ? Number.NEGATIVE_INFINITY : p.profitMinor / p.revenueWithCostMinor;
        case 'returns': return p.returnedUnits;
        // fewest days first: the most urgent on top
        case 'days': return p.daysOfStock === null ? Number.NEGATIVE_INFINITY : -p.daysOfStock;
        default: return p.revenueMinor;
      }
    };
    return [...list].sort((x, y) => key(y) - key(x));
  });
  protected readonly runningOut = computed(() => (this.report.value()?.runningOut ?? []).map((p) => this.view(p)));
  protected readonly notSelling = computed(() => (this.report.value()?.notSelling ?? []).map((p) => this.view(p)));
  protected readonly returns = computed(() => (this.report.value()?.returns ?? []).map((p) => this.view(p)));

  protected exportCsv(): void {
    const r = this.report.value();
    if (!r) return;
    const q = (v: string | number) => {
      const s = String(v);
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const zl = (minor: number) => (minor / 100).toFixed(2).replace('.', ',');
    const row = (p: ProductStat) => [p.name, p.orders, p.units, zl(p.revenueMinor), p.revenueWithCostMinor ? zl(p.revenueWithCostMinor - p.costMinor) : '',
      p.returnedUnits, p.views, p.available ?? '', p.daysOfStock ?? '', zl(p.stockCostMinor), zl(p.stockValueMinor)];
    const head = ['Produkt', 'Zamówienia', 'Sprzedane szt.', 'Przychód', 'Zysk', 'Zwrócone szt.', 'Wyświetlenia', 'Zapas', 'Wystarczy na (dni)', 'Wartość zapasu (koszt)', 'Wartość zapasu (cena)'];
    const lines: (string | number)[][] = [
      ['Statystyki — produkty', `${this.period().from} – ${this.period().to}`], [],
      ['Sprzedane produkty'], head, ...r.products.map(row), [],
      ['Kończą się'], head, ...r.runningOut.map(row), [],
      ['Nie sprzedają się (pierwsze 30)'], head, ...r.notSelling.map(row),
    ];
    const csv = '\uFEFF' + lines.map((l) => l.map(q).join(';')).join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `statystyki-produkty-${this.period().from}-${this.period().to}.csv`);
  }

  protected setPeriod(v: PeriodValue): void {
    this.period.set(v);
    saveStatsPeriod(v);
  }
}
