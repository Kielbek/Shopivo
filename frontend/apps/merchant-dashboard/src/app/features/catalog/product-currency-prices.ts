import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiError, CurrenciesApi, type CurrencyPrice, type ProductCurrencyPrices } from '@shopivo/api-client';
import { ButtonComponent, ToastService, formatMoney, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

/** "29,99" → 2999; empty → null; anything else → NaN. */
export function parseMinor(text: string): number | null {
  const t = text.trim().replace(/\s/g, '').replace(',', '.');
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN;
  return Math.round(Number(t) * 100);
}

export function minorText(minor: number | null | undefined): string {
  return minor == null ? '' : (minor / 100).toFixed(2).replace('.', ',');
}

/**
 * Prices of a product's variants in the store's extra currencies (Ustawienia → Waluty). A variant without a price
 * in a currency is not sold when the customer pays in it. Shown only when the store has extra currencies.
 */
@Component({
  selector: 'sv-product-currency-prices',
  imports: [FormsModule, RouterLink, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data(); as d) {
      @if (d.currencies.length) {
        <section class="sv-card p-5" aria-labelledby="currency-prices-heading">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="currency-prices-heading" class="text-[14.5px] font-semibold text-ink">Ceny w innych walutach</h2>
              <p class="mt-0.5 text-[13px] text-ink-soft">Klient płacący w danej walucie widzi tę cenę. Bez ceny wariant nie jest wtedy dostępny.
                Ceny z kursu NBP uzupełnisz dla wszystkich produktów w <a class="font-medium text-primary hover:underline"
                [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'waluty']">Ustawieniach → Waluty</a>.</p>
            </div>
          </div>
          <div class="mt-4 overflow-x-auto">
            <table class="w-full text-[13.5px]">
              <thead><tr class="text-left text-[12.5px] text-ink-muted">
                <th class="py-2 pr-3 font-medium">Wariant</th>
                <th class="py-2 pr-3 font-medium">{{ d.mainCurrency }}</th>
                @for (c of d.currencies; track c) { <th class="py-2 pr-3 font-medium">{{ c }}</th> }
              </tr></thead>
              <tbody class="divide-y divide-line">
                @for (v of d.variants; track v.variantId) {
                  <tr>
                    <td class="py-2 pr-3 text-ink">{{ v.title || 'Produkt' }}</td>
                    <td class="py-2 pr-3 tabular-nums text-ink-soft">{{ money(v.priceMinor, d.mainCurrency) }}</td>
                    @for (c of d.currencies; track c) {
                      <td class="py-2 pr-3">
                        <input class="sv-input h-9 w-28 tabular-nums" inputmode="decimal" [disabled]="!canWrite()"
                          [attr.aria-label]="'Cena w ' + c + ': ' + (v.title || 'produkt')" placeholder="—"
                          [ngModel]="text(v.variantId, c)" [ngModelOptions]="{ standalone: true }" (ngModelChange)="edit(v.variantId, c, $event)" />
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (error()) { <p class="mt-3 text-[13px] text-danger-ink" role="alert">{{ error() }}</p> }
          @if (canWrite()) {
            <div class="mt-4 flex justify-end">
              <button sv-button size="sm" type="button" [disabled]="!dirty() || busy()" (click)="save(d)">Zapisz ceny w walutach</button>
            </div>
          }
        </section>
      }
    }
  `,
})
export class ProductCurrencyPricesComponent {
  readonly productId = input.required<string>();
  readonly canWrite = input(false);

  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CurrenciesApi);
  private readonly toast = inject(ToastService);

  private readonly reload = signal(0);
  private readonly resource = rxResource({
    params: () => ({ t: this.ctx.tenantId(), id: this.productId(), n: this.reload() }),
    stream: ({ params }) => this.api.productPrices(params.t, params.id),
  });
  protected readonly data = computed(() => this.resource.value());
  /** Edited cells: variantId → currency → typed text. */
  private readonly edits = signal<Record<string, Record<string, string>>>({});
  protected readonly dirty = computed(() => Object.keys(this.edits()).length > 0);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected money(minor: number, currency: string): string {
    return formatMoney(minor, currency);
  }

  protected text(variantId: string, currency: string): string {
    const edited = this.edits()[variantId]?.[currency];
    if (edited !== undefined) return edited;
    return minorText(this.data()?.variants.find((v) => v.variantId === variantId)?.prices[currency]?.priceMinor);
  }

  protected edit(variantId: string, currency: string, value: string): void {
    this.edits.update((e) => ({ ...e, [variantId]: { ...(e[variantId] ?? {}), [currency]: value } }));
  }

  protected async save(d: ProductCurrencyPrices): Promise<void> {
    const body: Record<string, Record<string, CurrencyPrice>> = {};
    for (const v of d.variants) {
      const prices: Record<string, CurrencyPrice> = {};
      for (const c of d.currencies) {
        const minor = parseMinor(this.text(v.variantId, c));
        if (Number.isNaN(minor)) {
          this.error.set(`Nieprawidłowa cena w ${c}: wpisz kwotę, np. 29,99.`);
          return;
        }
        if (minor != null) prices[c] = { priceMinor: minor, compareAtMinor: v.prices[c]?.compareAtMinor ?? null };
      }
      body[v.variantId] = prices;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.saveProductPrices(this.ctx.tenantId(), this.productId(), body));
      this.edits.set({});
      this.reload.update((n) => n + 1);
      this.toast.success('Zapisano ceny w walutach.');
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
