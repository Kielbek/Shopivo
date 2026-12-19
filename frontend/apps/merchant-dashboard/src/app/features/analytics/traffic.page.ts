import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AnalyticsApi, TrafficRow, TrafficTotals } from '@shopivo/api-client';
import {
  AlertComponent, ButtonComponent, ChartSeries, InfoTipComponent, LineChartComponent, PeriodPickerComponent, PeriodValue,
  comparePeriod, daysBetween, downloadBlob, formatMoney, icons, periodLabel, refreshPeriod, rxResource, todayPl,
} from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { PlanLock } from '../store/plan-lock';

type Metric = 'visitors' | 'pageViews' | 'orders';

const SOURCE_LABELS: Record<string, string> = {
  DIRECT: 'Bezpośrednio', SEARCH: 'Wyszukiwarki', SOCIAL: 'Media społecznościowe', EMAIL: 'E-mail i newsletter',
  ADS: 'Reklamy płatne', REFERRAL: 'Inne strony',
};
const SOURCE_HELP: Record<string, string> = {
  DIRECT: 'Wpisany adres, zakładka w przeglądarce albo link bez informacji, skąd ktoś przyszedł.',
  SEARCH: 'Wyniki wyszukiwania Google, Bing i innych wyszukiwarek (bez reklam).',
  SOCIAL: 'Facebook, Instagram, TikTok, Pinterest, YouTube i inne serwisy społecznościowe.',
  EMAIL: 'Linki z e-maili, w tym z Twoich kampanii newslettera.',
  ADS: 'Kliknięcia reklam: Google Ads lub linki oznaczone jako płatne (utm_medium=cpc, paid…).',
  REFERRAL: 'Linki z innych stron internetowych, np. blogów, porównywarek, forów.',
};
const SOURCE_COLORS: Record<string, string> = {
  DIRECT: '#2e59ae', SEARCH: '#1a7f5a', SOCIAL: '#b04a8f', EMAIL: '#c27c0e', ADS: '#6b4fc4', REFERRAL: '#5b6b7f',
};
const DEVICE_LABELS: Record<string, string> = { DESKTOP: 'Komputer', MOBILE: 'Telefon', TABLET: 'Tablet' };
const DEVICE_ICONS: Record<string, keyof typeof icons> = { DESKTOP: 'monitor', MOBILE: 'smartphone', TABLET: 'tablet' };
const DAY = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
const LONG_DAY = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
/** Days of history in a plan without advanced analytics (matches the server). */
const BASIC_HISTORY_DAYS = 62;

/** "+12%", "−5%", "nowe" — compared with the period before. */
function change(now: number, before: number, known: boolean): { tone: 'up' | 'down' | 'flat'; text: string } | null {
  if (!known) return null;
  if (before === 0) return now === 0 ? null : { tone: 'up', text: 'nowe' };
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? { tone: 'flat', text: '0%' } : { tone: pct > 0 ? 'up' : 'down', text: `${Math.abs(pct)}%` };
}

const num = (n: number) => n.toLocaleString('pl-PL');
/** Percent with one decimal below 10% (conversion rates are small numbers). */
function rate(part: number, total: number): string {
  if (!total) return '—';
  const p = (part / total) * 100;
  return (p < 10 && p > 0 ? p.toLocaleString('pl-PL', { maximumFractionDigits: 1 }) : Math.round(p).toString()) + '%';
}

/**
 * Statystyki → Ruch i konwersja: visitors counted by the store itself (without cookies), the way from the first page to an
 * order, where the visitors come from, what they look at and what they search for.
 */
@Component({
  selector: 'sv-traffic-page',
  imports: [PlanLock, RouterLink, NgTemplateOutlet, LucideDynamicIcon, LineChartComponent, PeriodPickerComponent, ButtonComponent, AlertComponent, InfoTipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display: block; }
    .st-card { border-radius: var(--radius-card); box-shadow: var(--shadow-card); background: #fff; min-width: 0; }
    .st-h { color: #111; font-weight: 600; letter-spacing: -.01em; font-size: 14.5px; line-height: 1.35; display: flex; align-items: center; gap: 4px; }
    .st-kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); border-bottom: 1px solid var(--color-line); }
    .st-kpi { min-width: 0; padding: 16px 18px; text-align: left; border-right: 1px solid var(--color-line); }
    .st-kpi:last-child { border-right: 0; }
    button.st-kpi:hover { background: #fafafa; }
    .st-kpi[aria-pressed="true"] { box-shadow: inset 0 -3px #2e59ae; background: #f5f8fe; }
    @media (max-width: 899px) {
      .st-kpis { grid-template-columns: 1fr 1fr; }
      .st-kpi { border-right: 0; border-bottom: 1px solid var(--color-line); padding: 12px 16px; }
      .st-kpi:first-child { grid-column: span 2; }
    }
    .st-delta { display: inline-flex; align-items: center; gap: 2px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .st-delta.up { color: #15803d; } .st-delta.down { color: #b42318; } .st-delta.flat { color: #707070; }
    .st-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .st-table th { text-align: right; font-weight: 500; font-size: 12px; color: #707070; padding: 8px 12px; border-bottom: 1px solid var(--color-line); white-space: nowrap; }
    .st-table th:first-child, .st-table td:first-child { text-align: left; padding-left: 20px; }
    .st-table th:last-child, .st-table td:last-child { padding-right: 20px; }
    .st-table td { text-align: right; padding: 9px 12px; border-bottom: 1px solid #f0f0f0; font-variant-numeric: tabular-nums; }
    .st-table tr:last-child td { border-bottom: 0; }
    .st-table .st-sub td { padding-top: 6px; padding-bottom: 6px; color: #555; font-size: 12.5px; }
    .st-scroll { overflow-x: auto; }
    .st-bar { height: 6px; border-radius: 999px; background: #eef1f5; overflow: hidden; }
    .st-bar > span { display: block; height: 100%; border-radius: 999px; }
    .st-empty { padding: 18px 20px 20px; font-size: 13px; color: #707070; border-top: 1px solid var(--color-line); }
    .st-step { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; align-items: center; }
        .st-tag { display: inline-flex; align-items: center; border-radius: 999px; padding: 1px 8px; font-size: 11.5px; font-weight: 600; white-space: nowrap; }
    .st-tag.warn { background: #fff3e1; color: #a45009; }
    .st-swatch { width: 10px; height: 10px; border-radius: 2px; flex: none; }
    .st-card a:focus-visible, .st-card button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  `],
  template: `
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        <h1 class="text-[22px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[28px]">Statystyki</h1>
        <p class="mt-1 text-[13px] text-ink-soft">Ruch i konwersja w sklepie internetowym</p>
      </div>
      <div class="flex flex-wrap items-center gap-2 max-sm:w-full">
        <sv-period-picker class="max-sm:w-full" [timeZone]="zone()" [value]="period()" (valueChange)="setPeriod($event)" />
        <button sv-button variant="secondary" type="button" class="max-sm:flex-1" [disabled]="!report.hasValue()" (click)="exportCsv()">
          <svg [lucideIcon]="icons.download" /><span>Eksportuj CSV</span>
        </button>
      </div>
    </header>

    @if (historyLocked()) {
      <sv-plan-lock class="mt-4 block" feature="analytics.advanced" />
    } @else {
      @if (report.error()) {
        <sv-alert tone="error" class="mt-4 block">Nie udało się wczytać statystyk.
          <button type="button" class="ml-1 font-medium underline underline-offset-2" (click)="report.reload(); prev.reload()">Spróbuj ponownie</button></sv-alert>
      }
      @if (compareLocked()) {
        <p class="mt-3 text-[12.5px] text-ink-muted">Porównanie z okresem sprzed ponad 60 dni jest w planie z zaawansowanymi statystykami — wyniki pokazujemy bez porównania.</p>
      }
      @if (report.hasValue() && !report.value().firstDay) {
        <section class="st-card mt-4 flex gap-4 p-5" aria-label="Zliczanie odwiedzin">
          <span class="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-primary-strong" aria-hidden="true"><svg [lucideIcon]="icons.analytics" [size]="18" /></span>
          <div class="min-w-0 text-[13px] leading-relaxed text-ink-soft">
            <p class="text-[14px] font-semibold text-ink">Zliczanie odwiedzin już działa</p>
            <p class="mt-0.5">Sklep sam liczy odwiedziny — bez plików cookies i bez zewnętrznych narzędzi. Pierwsze liczby zobaczysz tutaj, gdy klienci odwiedzą opublikowany sklep. Wizyty z podglądu i edytora wyglądu nie są liczone.</p>
          </div>
        </section>
      } @else if (startsLater(); as first) {
        <p class="mt-3 text-[12.5px] text-ink-muted">Odwiedziny liczymy od {{ first }} — wcześniejsze dni wybranego okresu nie mają danych o ruchu.</p>
      }
      @if (compareMissing()) {
        <p class="mt-3 text-[12.5px] text-ink-muted">Porównanie z {{ vsText() === 'vs rok wcześniej' ? 'rokiem wcześniej' : 'poprzednim okresem' }} pojawi się, gdy będą dla niego dane o odwiedzinach.</p>
      }

      <!-- Key figures with the chart of the chosen one -->
      <section class="st-card mt-4 overflow-hidden" aria-labelledby="st-perf">
        <h2 id="st-perf" class="sr-only">Najważniejsze wskaźniki</h2>
        <div class="st-kpis" role="group" aria-label="Wskaźniki ruchu">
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
        </div>
        <div class="px-5 pb-5 pt-3">
          @if (!report.hasValue()) {
            <div class="sv-shimmer h-56"></div>
          } @else {
            <sv-line-chart [kind]="labels().length > 1 ? 'line' : 'bar'" [labels]="labels()" [series]="series()" [height]="230" [ariaLabel]="'Wykres: ' + metricLabel() + ', ' + rangeText()">
              <div class="flex flex-col items-center text-center">
                <span class="mb-2.5 flex size-10 items-center justify-center rounded-full border border-line bg-[#F7F7F5] text-[#8A8F88]" aria-hidden="true"><svg [lucideIcon]="icons.chartLine" [size]="18" [strokeWidth]="1.6" /></span>
                <p class="text-[13px] font-medium text-ink">Brak odwiedzin w tym okresie</p>
                <p class="mt-0.5 text-[12px] text-ink-muted">Wykres pojawi się po pierwszych wizytach w sklepie.</p>
              </div>
            </sv-line-chart>
          }
        </div>
      </section>

      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <!-- Funnel -->
        <section class="st-card p-5" aria-labelledby="st-funnel">
          <h2 id="st-funnel" class="st-h">Ścieżka zakupu
            <sv-info-tip text="Ilu odwiedzających doszło do każdego kroku w tym samym dniu. Procent przy kroku liczymy od wszystkich odwiedzających, a „odpadło” — od poprzedniego kroku." /></h2>
          <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          <ol class="mt-4 space-y-3.5">
            @for (s of funnel(); track s.label; let i = $index) {
              <li>
                <div class="st-step text-[13px]">
                  <span class="font-medium text-ink">{{ s.label }}</span>
                  <span class="tabular-nums text-ink"><strong class="font-semibold">{{ s.count }}</strong><span class="ml-1.5 text-ink-muted">{{ s.share }}</span></span>
                </div>
                <div class="st-bar mt-1.5 !h-2.5"><span class="bg-[#2e59ae]" [style.width.%]="s.width" [style.opacity]="1 - i * 0.12"></span></div>
                @if (s.drop) {<p class="mt-1 text-[12px] text-ink-muted">{{ s.drop }} odpadło po poprzednim kroku</p>}
              </li>
            }
          </ol>
        </section>

        <!-- Devices -->
        <section class="st-card p-5" aria-labelledby="st-dev">
          <h2 id="st-dev" class="st-h">Urządzenia
            <sv-info-tip text="Rozpoznajemy urządzenie po nazwie przeglądarki. Konwersja to odsetek odwiedzających z danego urządzenia, którzy złożyli zamówienie." /></h2>
          <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          @if (devices().length) {
            <ul class="mt-4 space-y-4">
              @for (d of devices(); track d.key) {
                <li>
                  <div class="flex items-center justify-between gap-3 text-[13px]">
                    <span class="flex items-center gap-2 font-medium text-ink"><svg [lucideIcon]="icons[d.icon]" [size]="16" class="text-ink-muted" aria-hidden="true" />{{ d.label }}</span>
                    <span class="tabular-nums"><strong class="font-semibold">{{ d.share }}</strong><span class="ml-1.5 text-ink-muted">{{ d.visitors }} odw.</span></span>
                  </div>
                  <div class="st-bar mt-1.5"><span [style.width.%]="d.width" class="bg-[#2e59ae]"></span></div>
                  <p class="mt-1 text-[12px] text-ink-muted">Konwersja {{ d.conversion }} · {{ d.orders }} zam. · {{ d.revenue }}</p>
                </li>
              }
            </ul>
          } @else {
            <p class="mt-4 text-[13px] text-ink-muted">Brak odwiedzin w tym okresie.</p>
          }
        </section>
      </div>

      <!-- Sources -->
      <section class="st-card mt-5" aria-labelledby="st-src">
        <div class="px-5 pt-4">
          <h2 id="st-src" class="st-h">Źródła ruchu
            <sv-info-tip text="Skąd przyszedł odwiedzający przy pierwszej stronie danego dnia. Zamówienia i przychód przypisujemy do źródła wizyty, w której klient złożył zamówienie (bez anulowanych)." /></h2>
          <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
        </div>
        @if (sources().length) {
          <div class="st-scroll mt-2">
            <table class="st-table">
              <thead><tr><th scope="col">Źródło</th><th scope="col">Odwiedzający</th><th scope="col">Konwersja</th><th scope="col">Zamówienia</th><th scope="col">Przychód</th></tr></thead>
              <tbody>
                @for (s of sources(); track s.key) {
                  <tr>
                    <td>
                      <span class="flex items-center gap-2 font-medium text-ink"><span class="st-swatch" [style.background]="s.color"></span>{{ s.label }}
                        <sv-info-tip [text]="s.help" [label]="'Co to jest: ' + s.label" /></span>
                      <div class="st-bar mt-1.5 max-w-[220px]"><span [style.width.%]="s.width" [style.background]="s.color"></span></div>
                    </td>
                    <td>{{ s.visitors }}</td><td>{{ s.conversion }}</td><td>{{ s.orders }}</td><td>{{ s.revenue }}</td>
                  </tr>
                  @for (n of s.names; track n.name) {
                    <tr class="st-sub"><td><span class="pl-[18px]">{{ n.name }}</span></td><td>{{ n.visitors }}</td><td>{{ n.conversion }}</td><td>{{ n.orders }}</td><td>{{ n.revenue }}</td></tr>
                  }
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="st-empty mt-3">Źródła pojawią się po pierwszych odwiedzinach.</p>
        }
      </section>

      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <!-- Campaigns -->
        <section class="st-card" aria-labelledby="st-camp">
          <div class="px-5 pt-4">
            <h2 id="st-camp" class="st-h">Kampanie
              <sv-info-tip text="Linki z parametrem utm_campaign — np. z kampanii newslettera Sklepo (dodawany automatycznie) albo z reklam i postów, w których sam go dopiszesz." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          </div>
          @if (campaigns().length) {
            <div class="st-scroll mt-2"><table class="st-table">
              <thead><tr><th scope="col">Kampania</th><th scope="col">Odw.</th><th scope="col">Zam.</th><th scope="col">Przychód</th></tr></thead>
              <tbody>@for (c of campaigns(); track c.key) {<tr><td class="max-w-[220px] truncate font-medium text-ink" [title]="c.key">{{ c.key }}</td><td>{{ c.visitors }}</td><td>{{ c.orders }}</td><td>{{ c.revenue }}</td></tr>}</tbody>
            </table></div>
          } @else {
            <p class="st-empty mt-3">Brak wizyt z linków z oznaczeniem kampanii (utm_campaign).</p>
          }
        </section>

        <!-- Landing pages -->
        <section class="st-card" aria-labelledby="st-land">
          <div class="px-5 pt-4">
            <h2 id="st-land" class="st-h">Strony wejścia
              <sv-info-tip text="Pierwsza strona, którą odwiedzający zobaczył danego dnia. Konwersja: odsetek z nich, którzy złożyli zamówienie." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          </div>
          @if (landings().length) {
            <div class="st-scroll mt-2"><table class="st-table">
              <thead><tr><th scope="col">Strona</th><th scope="col">Odw.</th><th scope="col">Konwersja</th></tr></thead>
              <tbody>@for (l of landings(); track l.key) {<tr><td class="max-w-[280px] truncate font-medium text-ink" [title]="l.key">{{ l.key }}</td><td>{{ l.visitors }}</td><td>{{ l.conversion }}</td></tr>}</tbody>
            </table></div>
          } @else {
            <p class="st-empty mt-3">Strony wejścia pojawią się po pierwszych odwiedzinach.</p>
          }
        </section>
      </div>

      <!-- Products -->
      <section class="st-card mt-5" aria-labelledby="st-prod">
        <div class="px-5 pt-4">
          <h2 id="st-prod" class="st-h">Produkty — zainteresowanie
            <sv-info-tip text="Wyświetlenia strony produktu, dodania do koszyka i sprzedane sztuki (zamówienia złożone w okresie, bez anulowanych). „Oglądany, nie kupowany” — co najmniej 20 wyświetleń bez sprzedaży: sprawdź cenę, zdjęcia, opis i dostępność." /></h2>
          <p class="mt-1 text-[12px] text-ink-muted">20 najczęściej oglądanych · {{ rangeText() }}</p>
        </div>
        @if (products().length) {
          <div class="st-scroll mt-2"><table class="st-table">
            <thead><tr><th scope="col">Produkt</th><th scope="col">Wyświetlenia</th><th scope="col">Do koszyka</th><th scope="col">% do koszyka</th><th scope="col">Sprzedane szt.</th></tr></thead>
            <tbody>
              @for (p of products(); track p.productId) {
                <tr>
                  <td>
                    <a class="flex min-w-[220px] items-center gap-3 hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'produkty', p.productId]">
                      <span class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-line bg-[#f7f7f5] text-ink-muted">
                        @if (p.thumbnailUrl) {<img [src]="p.thumbnailUrl" alt="" class="size-full object-cover" loading="lazy" />} @else {<svg [lucideIcon]="icons.image" [size]="15" />}
                      </span>
                      <span class="min-w-0"><span class="block truncate font-medium text-ink">{{ p.name }}</span>
                        @if (p.stale) {<span class="st-tag warn mt-0.5">Oglądany, nie kupowany</span>}</span>
                    </a>
                  </td>
                  <td>{{ p.views }}</td><td>{{ p.adds }}</td><td>{{ p.addRate }}</td><td>{{ p.sold }}</td>
                </tr>
              }
            </tbody>
          </table></div>
        } @else {
          <p class="st-empty mt-3">Brak wyświetleń produktów w tym okresie.</p>
        }
      </section>

      <!-- Searches -->
      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section class="st-card" aria-labelledby="st-search">
          <div class="px-5 pt-4">
            <h2 id="st-search" class="st-h">Wyszukiwania w sklepie
              <sv-info-tip text="Frazy wpisane w wyszukiwarkę Twojego sklepu (małe litery, bez zbędnych spacji)." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          </div>
          @if (report.value()?.searches?.length) {
            <div class="st-scroll mt-2"><table class="st-table">
              <thead><tr><th scope="col">Fraza</th><th scope="col">Wyszukania</th><th scope="col">Bez wyników</th></tr></thead>
              <tbody>@for (s of report.value()!.searches; track s.term) {<tr><td class="max-w-[260px] truncate font-medium text-ink">{{ s.term }}</td><td>{{ fmt(s.searches) }}</td><td>{{ s.zeroResults ? fmt(s.zeroResults) : '—' }}</td></tr>}</tbody>
            </table></div>
          } @else {
            <p class="st-empty mt-3">Nikt jeszcze nie szukał w sklepie w tym okresie.</p>
          }
        </section>
        <section class="st-card" aria-labelledby="st-missing">
          <div class="px-5 pt-4">
            <h2 id="st-missing" class="st-h">Szukane, ale nieznalezione
              <sv-info-tip text="Frazy, dla których wyszukiwarka sklepu nie pokazała żadnego produktu. To podpowiedź, czego klienci szukają: brakującego asortymentu albo innych słów w nazwach i opisach." /></h2>
            <p class="mt-1 text-[12px] text-ink-muted">{{ rangeText() }}</p>
          </div>
          @if (report.value()?.missing?.length) {
            <div class="st-scroll mt-2"><table class="st-table">
              <thead><tr><th scope="col">Fraza</th><th scope="col">Bez wyników</th></tr></thead>
              <tbody>@for (s of report.value()!.missing; track s.term) {<tr><td class="max-w-[260px] truncate font-medium text-ink">{{ s.term }}</td><td>{{ fmt(s.zeroResults) }}</td></tr>}</tbody>
            </table></div>
          } @else {
            <p class="st-empty mt-3">Brak wyszukiwań bez wyników — klienci znajdują to, czego szukają.</p>
          }
        </section>
      </div>

      <details class="st-card mt-5 px-5 py-4 text-[12.5px] leading-relaxed text-ink-soft">
        <summary class="cursor-pointer font-medium text-ink">Jak liczymy odwiedziny?</summary>
        <ul class="mt-2 list-disc space-y-1 pl-5">
          <li>Sklep liczy odwiedziny sam, bez plików cookies i bez zapisywania adresów IP. Odwiedzający to jedna osoba w danym dniu — ta sama osoba następnego dnia liczy się ponownie.</li>
          <li>Nie liczymy robotów wyszukiwarek, wizyt z podglądu sklepu ani z edytora wyglądu.</li>
          <li>Część przeglądarek i rozszerzeń blokujących reklamy może nie wysyłać informacji o wizycie — liczby z innych narzędzi (np. Google Analytics) mogą się różnić.</li>
          <li>Konwersja to odsetek odwiedzających, którzy złożyli zamówienie w tym samym dniu. Zamówienia i przychód nie obejmują anulowanych ani dodanych ręcznie w panelu.</li>
          <li>Dni liczymy w strefie czasowej sklepu ({{ zone() }}). Dane o wizytach przechowujemy 25 miesięcy.</li>
        </ul>
      </details>
    }
  `,
})
export class TrafficPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(AnalyticsApi);
  protected readonly icons = icons;

  protected readonly zone = computed(() => this.ctx.store()?.timezone ?? 'Europe/Warsaw');
  private readonly currency = computed(() => this.ctx.store()?.defaultCurrency ?? 'PLN');
  protected readonly period = signal<PeriodValue>(this.savedPeriod());
  private readonly compareRange = computed(() => comparePeriod(this.period()));
  private readonly oldestAllowed = computed(() => (this.ctx.hasFeature('analytics.advanced') ? '' : addDays(todayPl(new Date(), this.zone()), -(BASIC_HISTORY_DAYS - 1))));
  protected readonly historyLocked = computed(() => this.period().from < this.oldestAllowed());
  protected readonly compareLocked = computed(() => !this.historyLocked() && (this.compareRange()?.from ?? '9') < this.oldestAllowed());
  private readonly t = computed(() => this.ctx.tenantId());

  protected readonly report = rxResource({
    params: () => (this.historyLocked() ? undefined : { t: this.t(), from: this.period().from, to: this.period().to }),
    stream: ({ params }) => this.api.traffic(params.t, params.from, params.to),
  });
  protected readonly prev = rxResource({
    params: () => {
      const c = this.compareRange();
      return c && !this.historyLocked() && !this.compareLocked() ? { t: this.t(), ...c } : undefined;
    },
    stream: ({ params }) => this.api.trafficTotals(params.t, params.from, params.to),
  });

  protected readonly metric = signal<Metric>('visitors');
  protected readonly rangeText = computed(() => periodLabel(this.period().from, this.period().to));
  protected readonly vsText = computed(() => (this.period().compare === 'year' ? 'vs rok wcześniej' : 'vs poprzedni okres'));
  protected readonly metricLabel = computed(() => ({ visitors: 'Odwiedzający', pageViews: 'Wyświetlenia stron', orders: 'Zamówienia z wizyt' })[this.metric()]);
  protected fmt = num;
  private money(minor: number): string {
    return formatMoney(minor, this.currency());
  }

  protected readonly startsLater = computed(() => {
    const first = this.report.value()?.firstDay;
    return first && first > this.period().from && first <= this.period().to ? LONG_DAY.format(new Date(first + 'T12:00:00')) : null;
  });

  /** A comparison was asked for, but counting started after its first day. */
  protected readonly compareMissing = computed(() => {
    const first = this.report.value()?.firstDay;
    const c = this.compareRange();
    return !!first && !!c && !this.compareLocked() && first > c.from;
  });

  protected readonly kpis = computed(() => {
    const a = this.report.value()?.totals;
    const b = this.compareRange() && this.prev.hasValue() ? this.prev.value() : undefined;
    // Before counting started there is nothing to compare with ("nowe" would be misleading).
    const first = this.report.value()?.firstDay;
    const known = !!b && !!first && first <= (this.compareRange()?.from ?? '');
    const conv = (x?: TrafficTotals) => (x && x.visitors ? x.buyers / x.visitors : 0);
    return [
      { id: 'v', metric: 'visitors' as Metric, label: 'Odwiedzający', value: a ? num(a.visitors) : '—', change: a ? change(a.visitors, b?.visitors ?? 0, known) : null },
      { id: 'p', metric: 'pageViews' as Metric, label: 'Wyświetlenia stron', value: a ? num(a.pageViews) : '—', change: a ? change(a.pageViews, b?.pageViews ?? 0, known) : null },
      { id: 'c', metric: null, label: 'Konwersja', value: a ? rate(a.buyers, a.visitors) : '—',
        change: a ? change(Math.round(conv(a) * 1000), Math.round(conv(b) * 1000), known) : null },
      { id: 'o', metric: 'orders' as Metric, label: 'Zamówienia z wizyt', value: a ? num(a.orders) : '—', change: a ? change(a.orders, b?.orders ?? 0, known) : null },
      { id: 'r', metric: null, label: 'Przychód z wizyt', value: a ? this.money(a.revenueMinor) : '—', change: a ? change(a.revenueMinor, b?.revenueMinor ?? 0, known) : null },
    ];
  });

  /** Points of the chart: days, or weeks for longer periods. */
  private readonly weekly = computed(() => daysBetween(this.period().from, this.period().to) > 62);
  private readonly points = computed(() => {
    const d = this.report.value()?.daily ?? [];
    if (!this.weekly()) return d;
    const out = [];
    for (let i = 0; i < d.length; i += 7) {
      const w = d.slice(i, i + 7);
      out.push({ day: w[0].day, visitors: w.reduce((n, x) => n + x.visitors, 0), pageViews: w.reduce((n, x) => n + x.pageViews, 0), orders: w.reduce((n, x) => n + x.orders, 0) });
    }
    return out;
  });
  protected readonly labels = computed(() => this.points().map((d) => (this.weekly() ? 'tydz. od ' : '') + DAY.format(new Date(d.day + 'T12:00:00'))));
  protected readonly series = computed<ChartSeries[]>(() => {
    const p = this.points();
    if (!p.some((x) => x.visitors > 0)) return [];
    const m = this.metric();
    return [{ name: this.metricLabel(), color: '#2e59ae', values: p.map((x) => x[m]) }];
  });

  protected readonly funnel = computed(() => {
    const a = this.report.value()?.totals;
    const steps = [
      ['Odwiedzili sklep', a?.visitors ?? 0], ['Obejrzeli produkt', a?.productViewers ?? 0], ['Dodali do koszyka', a?.cartAdders ?? 0],
      ['Rozpoczęli zamówienie', a?.checkouts ?? 0], ['Złożyli zamówienie', a?.buyers ?? 0],
    ] as const;
    const top = Math.max(1, steps[0][1]);
    return steps.map(([label, count], i) => ({
      label, count: num(count), share: a?.visitors ? rate(count, a.visitors) : '—', width: (count / top) * 100,
      drop: i > 0 && steps[i - 1][1] > count ? rate(steps[i - 1][1] - count, steps[i - 1][1]) : null,
    }));
  });

  private row(r: TrafficRow) {
    return { visitors: num(r.visitors), conversion: rate(r.buyers, r.visitors), orders: num(r.orders), revenue: this.money(r.revenueMinor) };
  }

  protected readonly sources = computed(() => {
    const r = this.report.value();
    if (!r) return [];
    const max = Math.max(1, ...r.sources.map((s) => s.visitors));
    return r.sources.map((s) => ({
      key: s.key, label: SOURCE_LABELS[s.key] ?? s.key, help: SOURCE_HELP[s.key] ?? '', color: SOURCE_COLORS[s.key] ?? '#5b6b7f',
      width: (s.visitors / max) * 100, ...this.row(s),
      names: r.sourceNames.filter((n) => n.key === s.key && n.name).slice(0, 5).map((n) => ({ name: n.name!, ...this.row(n) })),
    }));
  });

  protected readonly devices = computed(() => {
    const r = this.report.value();
    if (!r) return [];
    const total = r.devices.reduce((n, d) => n + d.visitors, 0);
    return r.devices.map((d) => ({
      key: d.key, label: DEVICE_LABELS[d.key] ?? d.key, icon: DEVICE_ICONS[d.key] ?? 'monitor', share: rate(d.visitors, total),
      width: total ? (d.visitors / total) * 100 : 0, ...this.row(d),
    }));
  });

  protected readonly campaigns = computed(() => (this.report.value()?.campaigns ?? []).map((c) => ({ key: c.key, ...this.row(c) })));
  protected readonly landings = computed(() => (this.report.value()?.landings ?? []).map((l) => ({ key: l.key, ...this.row(l) })));
  protected readonly products = computed(() => (this.report.value()?.products ?? []).map((p) => ({
    ...p, views: num(p.views), adds: num(p.adds), sold: num(p.unitsSold), addRate: rate(p.adds, p.views), stale: p.views >= 20 && p.unitsSold === 0,
  })));

  protected exportCsv(): void {
    const r = this.report.value();
    if (!r) return;
    const q = (v: string | number) => {
      const s = String(v);
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const zl = (minor: number) => (minor / 100).toFixed(2).replace('.', ',');
    const lines: (string | number)[][] = [
      ['Statystyki — ruch i konwersja', `${this.period().from} – ${this.period().to}`], [],
      ['Odwiedzający', 'Wyświetlenia stron', 'Obejrzeli produkt', 'Dodali do koszyka', 'Rozpoczęli zamówienie', 'Złożyli zamówienie', 'Zamówienia', 'Przychód'],
      [r.totals.visitors, r.totals.pageViews, r.totals.productViewers, r.totals.cartAdders, r.totals.checkouts, r.totals.buyers, r.totals.orders, zl(r.totals.revenueMinor)], [],
      ['Dzień', 'Odwiedzający', 'Wyświetlenia stron', 'Zamówienia'], ...r.daily.map((d) => [d.day, d.visitors, d.pageViews, d.orders]), [],
      ['Źródło', 'Szczegół', 'Odwiedzający', 'Kupujący', 'Zamówienia', 'Przychód'],
      ...r.sources.map((s) => [SOURCE_LABELS[s.key] ?? s.key, '', s.visitors, s.buyers, s.orders, zl(s.revenueMinor)]),
      ...r.sourceNames.map((s) => [SOURCE_LABELS[s.key] ?? s.key, s.name ?? '', s.visitors, s.buyers, s.orders, zl(s.revenueMinor)]), [],
      ['Kampania', 'Odwiedzający', 'Kupujący', 'Zamówienia', 'Przychód'], ...r.campaigns.map((c) => [c.key, c.visitors, c.buyers, c.orders, zl(c.revenueMinor)]), [],
      ['Urządzenie', 'Odwiedzający', 'Kupujący', 'Zamówienia', 'Przychód'], ...r.devices.map((d) => [DEVICE_LABELS[d.key] ?? d.key, d.visitors, d.buyers, d.orders, zl(d.revenueMinor)]), [],
      ['Strona wejścia', 'Odwiedzający', 'Kupujący'], ...r.landings.map((l) => [l.key, l.visitors, l.buyers]), [],
      ['Produkt', 'Wyświetlenia', 'Do koszyka', 'Sprzedane szt.'], ...r.products.map((p) => [p.name, p.views, p.adds, p.unitsSold]), [],
      ['Fraza', 'Wyszukania', 'Bez wyników'], ...r.searches.map((s) => [s.term, s.searches, s.zeroResults]),
    ];
    const csv = '\uFEFF' + lines.map((l) => l.map(q).join(';')).join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `statystyki-ruch-${this.period().from}-${this.period().to}.csv`);
  }

  /** The last period chosen (presets move with the calendar), or the last 30 days. */
  private savedPeriod(): PeriodValue {
    const fallback = refreshPeriod({ from: '', to: '', compare: 'previous', preset: '30d' }, todayPl(new Date(), this.zone()));
    try {
      const v = JSON.parse(localStorage.getItem('sv-stats-period') ?? 'null') as PeriodValue | null;
      if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v.from) || !/^\d{4}-\d{2}-\d{2}$/.test(v.to) || !['previous', 'year', 'none'].includes(v.compare)) return fallback;
      return refreshPeriod(v, todayPl(new Date(), this.zone()));
    } catch {
      return fallback;
    }
  }

  protected setPeriod(v: PeriodValue): void {
    this.period.set(v);
    try { localStorage.setItem('sv-stats-period', JSON.stringify(v)); } catch { /* private mode */ }
  }
}

function addDays(day: string, n: number): string {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
