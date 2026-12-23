import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogApi } from '@shopivo/api-client';
import { BadgeComponent, CardComponent, DatePipe, plural, rxResource } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';

/**
 * Magazyn: sold-out variants customers asked about („Powiadom mnie, gdy wróci”), most requests first, and what the
 * e-mails brought in the last 30 days. Hidden while there is nothing to show.
 */
@Component({
  selector: 'sv-stock-alerts-card',
  imports: [RouterLink, CardComponent, BadgeComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data.value(); as d) {
      @if (d.open || d.sent30d) {
        <sv-card class="mt-6" [flush]="true">
          <div class="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
            <div>
              <h2 class="text-[14.5px] font-semibold text-ink">Klienci czekają na powrót</h2>
              <p class="mt-0.5 text-[13px] text-ink-soft">{{ summary() }}</p>
            </div>
            <a class="text-[13px] font-medium text-primary-strong hover:underline"
              [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'sklep-i-zakupy', 'katalog']" fragment="c-notify">Ustawienia</a>
          </div>
          @if (d.items.length) {
            <div class="overflow-x-auto px-5 py-3">
              <table class="sv-table sv-table--cards min-w-[640px]">
                <thead><tr><th scope="col">Produkt</th><th scope="col">SKU</th><th scope="col" class="text-right">Czeka</th>
                  <th scope="col">Od</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Akcje</span></th></tr></thead>
                <tbody>
                  @for (w of d.items; track w.variantId) {
                    <tr>
                      <td data-card="full">
                        <a class="font-medium text-ink hover:text-primary-strong" [routerLink]="['/sklep', ctx.tenantId(), 'produkty', w.productId]">{{ w.productName }}</a>
                        @if (w.variantTitle) {<p class="text-[12px] text-ink-muted">{{ w.variantTitle }}</p>}
                      </td>
                      <td class="text-ink-soft" data-label="SKU">{{ w.sku || '—' }}</td>
                      <td class="text-right font-medium tabular-nums" data-label="Czeka">{{ people(w.waiting) }}</td>
                      <td class="text-ink-soft" data-label="Od">{{ w.since | svDate: 'date' }}</td>
                      <td data-label="Status">
                        @if (w.onSale) {<sv-badge tone="success" title="Wiadomości wyjdą w ciągu kilku minut">Wysyłamy</sv-badge>}
                        @else {<sv-badge tone="danger">Brak</sv-badge>}
                      </td>
                      <td class="w-px whitespace-nowrap text-right" data-card="full">
                        @if (!w.onSale) {
                          <button type="button" class="text-[13px] font-medium text-primary-strong hover:underline" (click)="find.emit(w.sku || w.productName)">Uzupełnij stan</button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="px-5 pb-5 pt-3 text-[13px] text-ink-muted">Nikt teraz nie czeka. Wszystkie prośby zostały obsłużone.</p>
          }
        </sv-card>
      }
    }
  `,
})
export class StockAlertsCardComponent {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CatalogApi);
  /** The variant to look up in the stock list below (its SKU, or the product's name). */
  readonly find = output<string>();

  protected readonly data = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.stockAlerts(params) });

  protected readonly summary = computed(() => {
    const d = this.data.value();
    if (!d) return '';
    const parts: string[] = [];
    if (d.open) parts.push(`${this.people(d.open)} na ${plural(d.variants, 'wariant', 'warianty', 'wariantów')}`);
    if (d.sent30d) {
      parts.push(`w 30 dni: ${plural(d.sent30d, 'wysłana wiadomość', 'wysłane wiadomości', 'wysłanych wiadomości')}, `
        + `po nich ${plural(d.orders30d, 'zamówienie', 'zamówienia', 'zamówień')}`);
    }
    const text = parts.join(' · ');
    return text.charAt(0).toUpperCase() + text.slice(1);
  });

  protected people(n: number): string {
    return plural(n, 'osoba', 'osoby', 'osób');
  }

  reload(): void {
    this.data.reload();
  }
}
