import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError, CurrenciesApi, OrdersApi, type CurrencyRounding, type CurrencySettings } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, EditHeaderComponent, LoadingComponent, ToastService, formatDate, formatMoney, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { minorText, parseMinor } from '../catalog/product-currency-prices';
import { StoreContext } from './store-context';

/** Names shown next to the codes (NBP table A currencies the store can add). */
export const CURRENCY_NAMES: Record<string, string> = {
  EUR: 'euro', USD: 'dolar amerykański', GBP: 'funt szterling', CZK: 'korona czeska', CHF: 'frank szwajcarski',
  SEK: 'korona szwedzka', DKK: 'korona duńska', NOK: 'korona norweska', HUF: 'forint', RON: 'lej rumuński', PLN: 'złoty',
};

export const ROUNDING_LABELS: Record<CurrencyRounding, string> = {
  NINETY_NINE: 'Do ,99 (np. 24,99)',
  WHOLE: 'Do pełnych (np. 25,00)',
  NONE: 'Bez zaokrąglania (np. 24,63)',
};

/** "4,2735 zł za 1 EUR". */
export function rateText(mid: number, currency: string): string {
  return `${new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 4, minimumFractionDigits: 4 }).format(mid)} zł za 1 ${currency}`;
}

/**
 * Ustawienia → Waluty: the extra currencies the store sells in, the NBP rate of each, how many products still have
 * no price in them (filled from the rate on request) and the price of each delivery method in them.
 */
@Component({
  selector: 'sv-currencies-page',
  imports: [FormsModule, EditHeaderComponent, ButtonComponent, AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'ustawienia', 'sklep-i-zakupy']" parent="Sklep i zakupy" icon="domains" title="Waluty" />
    <p class="mt-2 max-w-2xl text-[13.5px] text-ink-soft">Sprzedawaj klientom z zagranicy w ich walucie. Ceny w każdej walucie ustalasz sam
      (albo uzupełniasz z kursu NBP); klient wybiera walutę w stopce sklepu i płaci w niej. Do rozliczenia VAT przy zamówieniu zapisujemy
      średni kurs NBP z ostatniego dnia roboczego przed sprzedażą.</p>

    @if (settings.isLoading() && !settings.hasValue()) {
      <div class="mt-6"><sv-loading variant="form" /></div>
    } @else if (settings.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać walut sklepu.</sv-alert>
    } @else if (settings.value(); as s) {
      <div class="mt-6 grid max-w-3xl gap-5">
        <section class="sv-card p-5" aria-labelledby="h-currencies">
          <h2 id="h-currencies" class="text-[15px] font-semibold text-ink">Waluty sklepu</h2>
          <p class="mt-0.5 text-[13px] text-ink-muted">Waluta główna: {{ s.main }} ({{ names[s.main] || s.main }}). W niej są ceny produktów,
            progi i raporty.</p>
          <ul class="mt-4 grid gap-2 sm:grid-cols-2">
            @for (c of s.supported; track c) {
              <li>
                <label class="flex items-center gap-3 rounded-[8px] border border-line px-3 py-2.5 text-[13.5px]">
                  <input type="checkbox" [checked]="chosen().includes(c)" [disabled]="!canWrite" (change)="toggle(c)" />
                  <span class="min-w-0 flex-1"><span class="font-medium text-ink">{{ c }}</span>
                    <span class="text-ink-soft"> · {{ names[c] || c }}</span>
                    @if (rate(s, c); as r) { <span class="block text-[12.5px] text-ink-muted">{{ r }}</span> }
                    @else { <span class="block text-[12.5px] text-ink-muted">Kurs NBP jeszcze niepobrany</span> }</span>
                </label>
              </li>
            }
          </ul>
          @if (canWrite) {
            <div class="mt-4 flex justify-end">
              <button sv-button size="sm" type="button" [disabled]="!changed() || busy()" (click)="saveCurrencies()">Zapisz waluty</button>
            </div>
          }
        </section>

        @if (s.extra.length) {
          <section class="sv-card p-5" aria-labelledby="h-prices">
            <h2 id="h-prices" class="text-[15px] font-semibold text-ink">Ceny produktów</h2>
            <p class="mt-0.5 text-[13px] text-ink-muted">Wariant bez ceny w danej walucie nie jest w niej sprzedawany. Pojedyncze ceny zmienisz w edytorze produktu.</p>
            <ul class="mt-4 divide-y divide-line rounded-[10px] border border-line">
              @for (c of coverage.value() ?? []; track c.currency) {
                <li class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13.5px]">
                  <span class="text-ink"><span class="font-medium">{{ c.currency }}</span>
                    <span class="text-ink-soft"> · {{ c.missing ? 'bez ceny: ' + c.missing + ' z ' + c.total + ' wariantów' : 'wszystkie warianty mają cenę' }}</span></span>
                  @if (canWrite) {
                    <button sv-button variant="secondary" size="sm" type="button" (click)="openFill(c.currency)">Uzupełnij z kursu</button>
                  }
                </li>
              }
            </ul>
            @if (filling(); as f) {
              <div class="mt-4 rounded-[10px] border border-line p-4" role="group" aria-label="Uzupełnianie cen z kursu">
                <p class="text-[13.5px] text-ink">Ceny w {{ f }} z ceny w {{ s.main }} po najnowszym kursie NBP.</p>
                <label class="mt-3 block text-[13px] text-ink-soft" for="rounding">Zaokrąglenie</label>
                <select id="rounding" class="sv-input mt-1 h-9 max-w-xs" [ngModel]="rounding()" (ngModelChange)="rounding.set($event)">
                  @for (r of roundings; track r) { <option [value]="r">{{ roundingLabels[r] }}</option> }
                </select>
                <label class="mt-3 flex items-center gap-2 text-[13.5px] text-ink">
                  <input type="checkbox" [checked]="overwrite()" (change)="overwrite.set(!overwrite())" />Przelicz też ceny już ustawione
                </label>
                <div class="mt-4 flex justify-end gap-2">
                  <button sv-button variant="secondary" size="sm" type="button" (click)="filling.set(null)">Anuluj</button>
                  <button sv-button size="sm" type="button" [disabled]="busy()" (click)="fill(f)">Uzupełnij ceny</button>
                </div>
              </div>
            }
          </section>

          <section class="sv-card p-5" aria-labelledby="h-shipping">
            <h2 id="h-shipping" class="text-[15px] font-semibold text-ink">Dostawa</h2>
            <p class="mt-0.5 text-[13px] text-ink-muted">Cena każdej metody w walutach. Bez ceny metoda nie jest pokazywana klientowi płacącemu w tej walucie.
              Próg darmowej dostawy przeliczamy po kursie NBP.</p>
            <div class="mt-4 overflow-x-auto">
              <table class="w-full text-[13.5px]">
                <thead><tr class="text-left text-[12.5px] text-ink-muted">
                  <th class="py-2 pr-3 font-medium">Metoda</th><th class="py-2 pr-3 font-medium">{{ s.main }}</th>
                  @for (c of s.extra; track c) { <th class="py-2 pr-3 font-medium">{{ c }}</th> }
                </tr></thead>
                <tbody class="divide-y divide-line">
                  @for (m of methods(); track m.id) {
                    <tr>
                      <td class="py-2 pr-3 text-ink">{{ m.name }}</td>
                      <td class="py-2 pr-3 tabular-nums text-ink-soft">{{ money(m.priceMinor, s.main) }}</td>
                      @for (c of s.extra; track c) {
                        <td class="py-2 pr-3"><input class="sv-input h-9 w-28 tabular-nums" inputmode="decimal" placeholder="—" [disabled]="!canWrite"
                          [attr.aria-label]="'Cena dostawy ' + m.name + ' w ' + c" [ngModel]="shipText(m.id, c)" (ngModelChange)="shipEdit(m.id, c, $event)" /></td>
                      }
                    </tr>
                  } @empty {
                    <tr><td class="py-3 text-ink-muted" [attr.colspan]="2 + s.extra.length">Sklep nie ma jeszcze metod dostawy.</td></tr>
                  }
                </tbody>
              </table>
            </div>
            @if (canWrite) {
              <div class="mt-4 flex justify-end">
                <button sv-button size="sm" type="button" [disabled]="!shipDirty() || busy()" (click)="saveShipping(s.extra)">Zapisz ceny dostawy</button>
              </div>
            }
          </section>
        }
        @if (error()) { <sv-alert tone="error">{{ error() }}</sv-alert> }
        <p class="text-[12.5px] text-ink-muted">Za pobraniem i kody rabatowe kwotowe działają tylko w walucie głównej. Płatność online w innej walucie
          jest dostępna u operatorów, którzy ją obsługują (Stripe).@if (lastRate(); as d) { Ostatni kurs NBP: {{ d }}.}</p>
      </div>
    }
  `,
})
export class CurrenciesPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CurrenciesApi);
  private readonly orders = inject(OrdersApi);
  private readonly toast = inject(ToastService);

  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly names = CURRENCY_NAMES;
  protected readonly roundingLabels = ROUNDING_LABELS;
  protected readonly roundings: CurrencyRounding[] = ['NINETY_NINE', 'WHOLE', 'NONE'];

  private readonly reload = signal(0);
  protected readonly settings = rxResource({
    params: () => ({ t: this.ctx.tenantId(), n: this.reload() }),
    stream: ({ params }) => this.api.settings(params.t),
  });
  protected readonly coverage = rxResource({
    params: () => ((this.settings.value()?.extra.length ?? 0) > 0 ? { t: this.ctx.tenantId(), n: this.reload() } : undefined),
    stream: ({ params }) => this.api.coverage(params.t),
  });
  private readonly shippingList = rxResource({
    params: () => ((this.settings.value()?.extra.length ?? 0) > 0 ? { t: this.ctx.tenantId() } : undefined),
    stream: ({ params }) => this.orders.shippingMethods(params.t),
  });
  protected readonly methods = computed(() => (this.shippingList.value() ?? []).filter((m) => m.type !== 'DIGITAL'));
  /** Saved delivery prices: method id → currency → minor. */
  private readonly shipSaved = signal<Record<string, Record<string, number>>>({});
  private readonly shipEdits = signal<Record<string, Record<string, string>>>({});
  protected readonly shipDirty = computed(() => Object.keys(this.shipEdits()).length > 0);

  protected readonly picked = signal<string[] | null>(null);
  protected readonly chosen = computed(() => this.picked() ?? this.settings.value()?.extra ?? []);
  protected readonly changed = computed(() => {
    const saved = this.settings.value()?.extra ?? [];
    const now = this.chosen();
    return now.length !== saved.length || now.some((c) => !saved.includes(c));
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly filling = signal<string | null>(null);
  protected readonly rounding = signal<CurrencyRounding>('NINETY_NINE');
  protected readonly overwrite = signal(false);
  protected readonly lastRate = computed(() => {
    const dates = (this.settings.value()?.rates ?? []).map((r) => r.effectiveDate).sort();
    return dates.length ? formatDate(dates[dates.length - 1]) : null;
  });

  constructor() {
    // the delivery prices of every method, once the list is known
    effect(() => {
      const ms = this.methods();
      if (!ms.length) return;
      const t = this.ctx.tenantId();
      void Promise.all(ms.map(async (m) => [m.id, await firstValueFrom(this.api.shippingPrices(t, m.id))] as const))
        .then((entries) => this.shipSaved.set(Object.fromEntries(entries)))
        .catch((e) => this.error.set(ApiError.from(e).message));
    });
  }

  protected rate(s: CurrencySettings, c: string): string | null {
    const r = s.rates.find((x) => x.currency === c);
    return r ? rateText(r.mid, c) : null;
  }

  protected money(minor: number, currency: string): string {
    return formatMoney(minor, currency);
  }

  protected toggle(c: string): void {
    const now = this.chosen();
    this.picked.set(now.includes(c) ? now.filter((x) => x !== c) : [...now, c]);
  }

  protected async saveCurrencies(): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.update(this.ctx.tenantId(), this.chosen()));
      this.picked.set(null);
      this.reload.update((n) => n + 1);
      this.toast.success('Zapisano waluty sklepu.');
    });
  }

  protected openFill(currency: string): void {
    this.filling.set(currency);
    this.overwrite.set(false);
  }

  protected async fill(currency: string): Promise<void> {
    await this.run(async () => {
      const r = await firstValueFrom(this.api.fill(this.ctx.tenantId(), currency, this.rounding(), this.overwrite()));
      this.filling.set(null);
      this.reload.update((n) => n + 1);
      this.toast.success(r.variants ? `Uzupełniono ceny w ${currency}: ${r.variants} wariantów.` : `Wszystkie warianty mają już cenę w ${currency}.`);
    });
  }

  protected shipText(id: string, c: string): string {
    const e = this.shipEdits()[id]?.[c];
    return e !== undefined ? e : minorText(this.shipSaved()[id]?.[c]);
  }

  protected shipEdit(id: string, c: string, value: string): void {
    this.shipEdits.update((e) => ({ ...e, [id]: { ...(e[id] ?? {}), [c]: value } }));
  }

  protected async saveShipping(extra: string[]): Promise<void> {
    const t = this.ctx.tenantId();
    const ids = Object.keys(this.shipEdits());
    const bodies: [string, Record<string, number>][] = [];
    for (const id of ids) {
      const prices: Record<string, number> = {};
      for (const c of extra) {
        const minor = parseMinor(this.shipText(id, c));
        if (Number.isNaN(minor)) {
          this.error.set(`Nieprawidłowa cena dostawy w ${c}: wpisz kwotę, np. 9,90.`);
          return;
        }
        if (minor != null) prices[c] = minor;
      }
      bodies.push([id, prices]);
    }
    await this.run(async () => {
      for (const [id, prices] of bodies) {
        const saved = await firstValueFrom(this.api.saveShippingPrices(t, id, prices));
        this.shipSaved.update((s) => ({ ...s, [id]: saved }));
      }
      this.shipEdits.set({});
      this.toast.success('Zapisano ceny dostawy.');
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
