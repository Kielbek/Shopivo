import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError, OssApi, type OssCountryRate, type OssReport, type OssSettings } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, EditHeaderComponent, LoadingComponent, ToastService, formatMoney, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from './store-context';

/** 1900 → "19"; 2550 → "25,5". */
export function percentText(bps: number | null | undefined): string {
  if (bps == null) return '';
  return (bps / 100).toLocaleString('pl-PL', { maximumFractionDigits: 2 });
}

/** "19" / "25,5" → bps; empty → null; anything else → NaN. */
export function parsePercent(text: string): number | null {
  const t = text.replace('%', '').trim().replace(',', '.');
  if (!t) return null;
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return NaN;
  const bps = Math.round(Number(t) * 100);
  return bps > 3000 ? NaN : bps;
}

/** The report as CSV (semicolons, decimal commas — opens as columns in a Polish spreadsheet). */
export function reportCsv(r: OssReport): string {
  const amount = (minor: number | null) => (minor == null ? '' : (minor / 100).toFixed(2).replace('.', ','));
  const eur = (v: number | null) => (v == null ? '' : v.toFixed(2).replace('.', ','));
  const head = 'Kraj;Stawka VAT;Waluta;Brutto;Netto;VAT;Netto PLN;VAT PLN;Netto EUR;VAT EUR';
  const rows = r.rows.map((x) => [x.country, percentText(x.rateBps) + '%', x.currency, amount(x.grossMinor), amount(x.netMinor), amount(x.vatMinor),
    amount(x.netPlnMinor), amount(x.vatPlnMinor), eur(x.netEur), eur(x.vatEur)].join(';'));
  return [head, ...rows].join('\r\n') + '\r\n';
}

const thisYear = new Date().getFullYear();

/**
 * Ustawienia → VAT OSS: the switch, the 42 000 zł threshold counter, the EU rates (built-in standard ones can be
 * changed; reduced ones are the merchant's) and the quarterly report for the OSS return.
 */
@Component({
  selector: 'sv-oss-page',
  imports: [FormsModule, EditHeaderComponent, ButtonComponent, AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'ustawienia', 'sklep-i-zakupy']" parent="Sklep i zakupy" icon="company" title="VAT OSS" />
    <p class="mt-2 max-w-2xl text-[13.5px] text-ink-soft">Gdy sprzedaż do konsumentów z innych krajów UE przekracza 42 000 zł rocznie, VAT od niej
      płaci się według stawek kraju klienta i rozlicza w deklaracji VIU-DO (procedura unijna OSS). Cena brutto w sklepie się nie zmienia.</p>

    @if (settings.isLoading() && !settings.hasValue()) {
      <div class="mt-6"><sv-loading variant="form" /></div>
    } @else if (settings.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać ustawień VAT OSS.</sv-alert>
    } @else if (settings.value(); as s) {
      <div class="mt-6 grid max-w-3xl gap-5">
        <section class="sv-card p-5" aria-labelledby="h-oss">
          <h2 id="h-oss" class="text-[15px] font-semibold text-ink">Procedura OSS</h2>
          <label class="mt-3 flex items-start gap-3 text-[13.5px]">
            <input type="checkbox" class="mt-0.5" [checked]="enabled()" [disabled]="!canWrite" (change)="enabledEdit.set(!enabled())" />
            <span><span class="font-medium text-ink">Nalicz VAT kraju klienta</span>
              <span class="block text-ink-soft">Dla zamówień konsumentów z dostawą do innego kraju UE (produkty cyfrowe: kraj z adresu do faktury).
                Zamówienia z NIP firmy zostają z polskim VAT. Włącz po zarejestrowaniu się do OSS w urzędzie skarbowym.</span></span>
          </label>

          <div class="mt-5 border-t border-line pt-4" role="group" aria-label="Próg 42 000 zł">
            @for (y of [s.threshold.currentYear, s.threshold.previousYear]; track y.year) {
              <div class="mb-3">
                <div class="flex items-baseline justify-between gap-3 text-[13.5px]">
                  <span class="text-ink">Sprzedaż do konsumentów w innych krajach UE w {{ y.year }}</span>
                  <span class="tabular-nums text-ink">{{ pln(y.netPlnMinor) }} <span class="text-ink-muted">z {{ pln(s.threshold.limitPlnMinor) }}</span></span>
                </div>
                <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas">
                  <div class="h-full rounded-full" [class.bg-primary]="y.netPlnMinor <= s.threshold.limitPlnMinor" [class.bg-danger]="y.netPlnMinor > s.threshold.limitPlnMinor"
                    [style.width.%]="share(y.netPlnMinor, s.threshold.limitPlnMinor)"></div>
                </div>
                @if (y.unknownRate) { <p class="mt-1 text-[12.5px] text-ink-muted">Bez {{ y.unknownRate }} zamówień w walucie obcej, dla których nie ma jeszcze kursu NBP.</p> }
              </div>
            }
            <p class="text-[12.5px] text-ink-muted">Wartości netto, bez anulowanych zamówień, wg daty złożenia.</p>
          </div>
          @if (s.threshold.exceeded && !s.enabled) {
            <sv-alert tone="warning" class="mt-4">Próg 42 000 zł został przekroczony. Od kolejnej sprzedaży do konsumentów w innych krajach UE należy
              naliczać VAT kraju klienta — zarejestruj się do OSS i włącz procedurę.</sv-alert>
          }
        </section>

        <section class="sv-card p-5" aria-labelledby="h-rates">
          <h2 id="h-rates" class="text-[15px] font-semibold text-ink">Stawki VAT w krajach UE</h2>
          <p class="mt-0.5 text-[13px] text-ink-muted">Stawki podstawowe według Komisji Europejskiej (2025). Sprawdź je przed włączeniem OSS i popraw, jeśli się zmieniły.
            Stawka obniżona dotyczy produktów z polską stawką 5% lub 8%; bez niej stosujemy stawkę podstawową kraju.</p>
          <div class="mt-4 overflow-x-auto">
            <table class="w-full text-[13.5px]">
              <thead><tr class="text-left text-[12.5px] text-ink-muted">
                <th class="py-2 pr-3 font-medium">Kraj</th><th class="py-2 pr-3 font-medium">Podstawowa (%)</th><th class="py-2 pr-3 font-medium">Obniżona (%)</th>
              </tr></thead>
              <tbody class="divide-y divide-line">
                @for (r of s.rates; track r.country) {
                  <tr>
                    <td class="py-1.5 pr-3 text-ink">{{ r.name }} <span class="text-ink-muted">{{ r.country }}</span></td>
                    <td class="py-1.5 pr-3"><input class="sv-input h-9 w-20 tabular-nums" inputmode="decimal" data-decimals="2" [disabled]="!canWrite"
                      [attr.aria-label]="'Stawka podstawowa: ' + r.name" [ngModel]="cell(r, 'standard')" (ngModelChange)="edit(r.country, 'standard', $event)" /></td>
                    <td class="py-1.5 pr-3"><input class="sv-input h-9 w-20 tabular-nums" inputmode="decimal" data-decimals="2" [disabled]="!canWrite" placeholder="—"
                      [attr.aria-label]="'Stawka obniżona: ' + r.name" [ngModel]="cell(r, 'reduced')" (ngModelChange)="edit(r.country, 'reduced', $event)" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        @if (error()) { <sv-alert tone="error">{{ error() }}</sv-alert> }
        @if (canWrite) {
          <div class="flex justify-end"><button sv-button type="button" [disabled]="!dirty(s) || busy()" (click)="save(s)">Zapisz</button></div>
        }

        <section class="sv-card p-5" aria-labelledby="h-report">
          <h2 id="h-report" class="text-[15px] font-semibold text-ink">Raport kwartalny</h2>
          <p class="mt-0.5 text-[13px] text-ink-muted">Zamówienia rozliczone w OSS, według kraju i stawki — do deklaracji VIU-DO (składanej w euro do końca miesiąca po kwartale).
            Kwoty w złotych z kursu NBP zapisanego w zamówieniu. Zamówienia w euro wchodzą bez przeliczania, pozostałe przeliczamy po kursie EBC
            z ostatniego dnia kwartału, który wpisujesz. Zwroty nie są odejmowane.</p>
          <div class="mt-4 flex flex-wrap items-end gap-3">
            <label class="text-[13px] text-ink-soft">Rok<select class="sv-input mt-1 block h-9 w-28" [ngModel]="year()" (ngModelChange)="year.set(+$event)">
              @for (y of years; track y) { <option [value]="y">{{ y }}</option> }</select></label>
            <label class="text-[13px] text-ink-soft">Kwartał<select class="sv-input mt-1 block h-9 w-24" [ngModel]="quarter()" (ngModelChange)="quarter.set(+$event)">
              @for (q of [1, 2, 3, 4]; track q) { <option [value]="q">{{ q }}</option> }</select></label>
            <label class="text-[13px] text-ink-soft">Kurs EBC (zł za 1 EUR)<input class="sv-input mt-1 block h-9 w-32 tabular-nums" inputmode="decimal" data-decimals="4" placeholder="np. 4,2650"
              [ngModel]="ecbText()" (ngModelChange)="ecbText.set($event)" /></label>
            <button sv-button variant="secondary" size="sm" type="button" (click)="showReport()">Pokaż</button>
          </div>
          @if (report.isLoading()) { <div class="mt-4"><sv-loading /></div> }
          @if (report.error()) { <sv-alert tone="error" class="mt-4">{{ reportError() }}</sv-alert> }
          @if (report.value(); as r) {
            @if (!r.rows.length) {
              <p class="mt-4 text-[13.5px] text-ink-muted">Brak zamówień rozliczonych w OSS w {{ r.quarter }}. kwartale {{ r.year }}.</p>
            } @else {
              <div class="mt-4 overflow-x-auto">
                <table class="w-full text-[13px]">
                  <thead><tr class="text-left text-[12.5px] text-ink-muted">
                    <th class="py-2 pr-3 font-medium">Kraj</th><th class="py-2 pr-3 font-medium">Stawka</th><th class="py-2 pr-3 text-right font-medium">Netto</th>
                    <th class="py-2 pr-3 text-right font-medium">VAT</th><th class="py-2 pr-3 text-right font-medium">VAT zł</th><th class="py-2 text-right font-medium">VAT EUR</th>
                  </tr></thead>
                  <tbody class="divide-y divide-line">
                    @for (x of r.rows; track x.country + x.rateBps + x.currency) {
                      <tr>
                        <td class="py-2 pr-3 text-ink">{{ x.countryName }}</td>
                        <td class="py-2 pr-3 tabular-nums">{{ percent(x.rateBps) }}%</td>
                        <td class="py-2 pr-3 text-right tabular-nums">{{ money(x.netMinor, x.currency) }}</td>
                        <td class="py-2 pr-3 text-right tabular-nums">{{ money(x.vatMinor, x.currency) }}</td>
                        <td class="py-2 pr-3 text-right tabular-nums">{{ x.vatPlnMinor == null ? '—' : pln(x.vatPlnMinor) }}</td>
                        <td class="py-2 text-right tabular-nums">{{ x.vatEur == null ? '—' : eur(x.vatEur) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="mt-3 text-[13.5px] text-ink">{{ r.orders }} zamówień.
                @if (r.totalVatEur != null) { VAT do zapłaty: <span class="font-semibold tabular-nums">{{ eur(r.totalVatEur) }}</span>. }
                @else { Wpisz kurs EBC, aby zobaczyć sumę w euro. }</p>
              @if (r.unknownRate) { <p class="mt-1 text-[12.5px] text-ink-muted">{{ r.unknownRate }} zamówień nie ma jeszcze kursu NBP — kwoty w złotych pojawią się po jego pobraniu.</p> }
              <div class="mt-3"><button sv-button variant="secondary" size="sm" type="button" (click)="download(r)">Pobierz CSV</button></div>
            }
          }
        </section>
      </div>
    }
  `,
})
export class OssPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(OssApi);
  private readonly toast = inject(ToastService);

  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly years = [thisYear, thisYear - 1, thisYear - 2];

  private readonly reload = signal(0);
  protected readonly settings = rxResource({
    params: () => ({ t: this.ctx.tenantId(), n: this.reload() }),
    stream: ({ params }) => this.api.settings(params.t),
  });
  protected readonly enabledEdit = signal<boolean | null>(null);
  protected readonly enabled = computed(() => this.enabledEdit() ?? this.settings.value()?.enabled ?? false);
  /** Edited cells: country → field → typed text. */
  private readonly edits = signal<Record<string, { standard?: string; reduced?: string }>>({});
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly year = signal(thisYear);
  protected readonly quarter = signal(Math.floor(new Date().getMonth() / 3) + 1);
  protected readonly ecbText = signal('');
  private readonly asked = signal<{ year: number; quarter: number; ecb: number | null; n: number } | null>(null);
  protected readonly report = rxResource({
    params: () => {
      const a = this.asked();
      return a ? { t: this.ctx.tenantId(), ...a } : undefined;
    },
    stream: ({ params }) => this.api.report(params.t, params.year, params.quarter, params.ecb),
  });
  protected readonly reportError = computed(() => (this.report.error() ? ApiError.from(this.report.error()).message : ''));

  protected pln(minor: number): string {
    return formatMoney(minor, 'PLN');
  }

  protected money(minor: number, currency: string): string {
    return formatMoney(minor, currency);
  }

  protected eur(v: number): string {
    return formatMoney(Math.round(v * 100), 'EUR');
  }

  protected percent(bps: number): string {
    return percentText(bps);
  }

  protected share(value: number, limit: number): number {
    return Math.min(100, limit ? (value / limit) * 100 : 0);
  }

  protected cell(r: OssCountryRate, field: 'standard' | 'reduced'): string {
    const e = this.edits()[r.country]?.[field];
    if (e !== undefined) return e;
    return field === 'standard' ? percentText(r.standardBps ?? r.defaultStandardBps) : percentText(r.reducedBps);
  }

  protected edit(country: string, field: 'standard' | 'reduced', value: string): void {
    this.edits.update((e) => ({ ...e, [country]: { ...(e[country] ?? {}), [field]: value } }));
  }

  protected dirty(s: OssSettings): boolean {
    return Object.keys(this.edits()).length > 0 || this.enabled() !== s.enabled;
  }

  protected async save(s: OssSettings): Promise<void> {
    const rates = [];
    for (const country of Object.keys(this.edits())) {
      const r = s.rates.find((x) => x.country === country)!;
      const standard = parsePercent(this.cell(r, 'standard'));
      const reduced = parsePercent(this.cell(r, 'reduced'));
      if (Number.isNaN(standard) || Number.isNaN(reduced) || standard == null) {
        this.error.set(`Nieprawidłowa stawka dla kraju ${r.name}: wpisz liczbę od 0 do 30, np. 19 albo 25,5.`);
        return;
      }
      rates.push({ country, standardBps: standard, reducedBps: reduced });
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.update(this.ctx.tenantId(), this.enabled(), rates));
      this.edits.set({});
      this.enabledEdit.set(null);
      this.reload.update((n) => n + 1);
      this.toast.success('Zapisano ustawienia VAT OSS.');
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected showReport(): void {
    const t = this.ecbText().trim().replace(',', '.');
    const ecb = t ? Number(t) : null;
    if (ecb != null && !(ecb > 0)) {
      this.error.set('Kurs EBC musi być liczbą większą od zera, np. 4,2650.');
      return;
    }
    this.error.set(null);
    this.asked.set({ year: this.year(), quarter: this.quarter(), ecb, n: (this.asked()?.n ?? 0) + 1 });
  }

  protected download(r: OssReport): void {
    const blob = new Blob(['\ufeff' + reportCsv(r)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `oss-${r.year}-q${r.quarter}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
