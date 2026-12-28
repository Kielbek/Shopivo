import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError, BulkPriceChange, BulkPriceRow, BulkResult, BulkStockChange, BulkStockRow, CatalogApi } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, DialogComponent, SelectComponent, SelectOption, ToastService, formatMoney, parseMoney, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom, map, switchMap, timer } from 'rxjs';
import { StoreContext } from '../store/store-context';

export type BulkEditKind = 'prices' | 'stock';
type PriceMode = 'DOWN_PERCENT' | 'UP_PERCENT' | 'DOWN_AMOUNT' | 'UP_AMOUNT' | 'SET';
type StockMode = 'ADD' | 'REMOVE' | 'SET';

/**
 * Prices or stock of the products selected on the list. Every change shows the result for each variant before it is
 * saved (the server calculates both, so the preview is exactly what will be saved).
 */
@Component({
  selector: 'sv-bulk-edit',
  imports: [FormsModule, SelectComponent, DialogComponent, ButtonComponent, AlertComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-dialog [heading]="kind() === 'prices' ? (productName() ? 'Przeceń produkt' : 'Zmień ceny') : 'Zmień stany magazynowe'" [open]="true" [width]="640" (closed)="closed.emit()">
      <p class="-mt-1 mb-4 text-[13px] text-ink-muted">
        @if (productName(); as n) {{{ n }}. Zmiana dotyczy wszystkich wariantów produktu.}
        @else {Zaznaczone produkty: {{ ids().length }}. Zmiana dotyczy wszystkich ich wariantów.}
      </p>

      @if (kind() === 'prices') {
        <div class="grid gap-3 sm:grid-cols-[1fr_9rem]">
          <div>
            <label for="bulk-price-mode" class="sv-label">Zmiana</label>
            <sv-select inputId="bulk-price-mode" class="mt-1.5 block" [options]="priceModes" [value]="priceMode()" (valueChange)="priceMode.set($any($event))" />
          </div>
          <div>
            <label for="bulk-price-value" class="sv-label">{{ priceMode().endsWith('PERCENT') ? 'Procent' : 'Kwota' }}</label>
            <div class="relative mt-1.5">
              <input id="bulk-price-value" class="sv-input pr-9 tabular-nums" inputmode="decimal" data-decimals="2" autocomplete="off"
                [placeholder]="priceMode().endsWith('PERCENT') ? '10' : '0,00'" [ngModel]="value()" (ngModelChange)="value.set($event)" />
              <span class="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-[13px] text-ink-muted">{{ priceMode().endsWith('PERCENT') ? '%' : 'zł' }}</span>
            </div>
          </div>
        </div>
        <div class="mt-3">
          <label for="bulk-price-rounding" class="sv-label">Zaokrąglenie</label>
          <sv-select inputId="bulk-price-rounding" class="mt-1.5 block" [options]="roundings" [value]="rounding()" (valueChange)="rounding.set($any($event))" />
        </div>
        @if (priceMode() !== 'UP_PERCENT' && priceMode() !== 'UP_AMOUNT') {
          <label class="mt-3 flex items-start gap-2.5 text-[13px] text-ink">
            <input type="checkbox" class="sv-checkbox mt-0.5" [ngModel]="showPrevious()" (ngModelChange)="showPrevious.set($event)" />
            <span>Pokaż dotychczasową cenę jako przekreśloną
              <span class="block text-[12px] text-ink-muted">Tylko przy obniżce. Najniższa cena z 30 dni (Omnibus) liczy się sama z historii cen.</span></span>
          </label>
        }
      } @else {
        <div class="grid gap-3 sm:grid-cols-[1fr_9rem]">
          <div>
            <label for="bulk-stock-mode" class="sv-label">Zmiana</label>
            <sv-select inputId="bulk-stock-mode" class="mt-1.5 block" [options]="stockModes" [value]="stockMode()" (valueChange)="stockMode.set($any($event))" />
          </div>
          <div>
            <label for="bulk-stock-value" class="sv-label">Sztuki</label>
            <input id="bulk-stock-value" class="sv-input mt-1.5 tabular-nums" inputmode="numeric" autocomplete="off" placeholder="0"
              [ngModel]="value()" (ngModelChange)="value.set($event)" />
          </div>
        </div>
        <p class="mt-2 text-[12px] text-ink-muted">Każda zmiana trafia do historii stanów wariantu z notatką „Zmiana zbiorcza”.</p>
      }

      @if (invalid(); as msg) {
        <p class="sv-error-text mt-3">{{ msg }}</p>
      }

      <div class="mt-5" aria-live="polite">
        @if (preview.error(); as e) {
          <sv-alert tone="error">{{ errorText(e) }}</sv-alert>
        } @else if (preview.value(); as p) {
          <div class="mb-2 flex items-baseline justify-between text-[13px]">
            <span class="font-medium text-ink">Podgląd</span>
            <span class="text-ink-muted">{{ summary(p) }}</span>
          </div>
          <div class="max-h-72 overflow-auto rounded-[12px] border border-line">
            <table class="w-full text-[13px]">
              <thead class="sticky top-0 bg-canvas text-left text-[12px] text-ink-muted">
                <tr><th scope="col" class="px-3 py-2 font-medium">Produkt</th><th scope="col" class="px-3 py-2 text-right font-medium">Teraz</th><th scope="col" class="px-3 py-2 text-right font-medium">Po zmianie</th></tr>
              </thead>
              <tbody>
                @if (kind() === 'prices') {
                  @for (r of priceRows(p); track r.variantId) {
                    <tr class="border-t border-line">
                      <td class="px-3 py-2"><span class="text-ink">{{ r.productName }}</span>@if (r.variantTitle) {<span class="text-ink-muted"> · {{ r.variantTitle }}</span>}</td>
                      <td class="px-3 py-2 text-right tabular-nums text-ink-muted">{{ money(r.priceMinor) }}</td>
                      <td class="px-3 py-2 text-right tabular-nums">
                        @if (r.newCompareAtMinor && r.newCompareAtMinor !== r.compareAtMinor) {<s class="mr-1.5 text-ink-muted">{{ money(r.newCompareAtMinor) }}</s>}
                        <span [class]="r.newPriceMinor === r.priceMinor ? 'text-ink-muted' : 'font-medium text-ink'">{{ money(r.newPriceMinor) }}</span>
                      </td>
                    </tr>
                  }
                } @else {
                  @for (r of stockRows(p); track r.variantId) {
                    <tr class="border-t border-line">
                      <td class="px-3 py-2"><span class="text-ink">{{ r.productName }}</span>@if (r.variantTitle) {<span class="text-ink-muted"> · {{ r.variantTitle }}</span>}</td>
                      @if (r.tracked) {
                        <td class="px-3 py-2 text-right tabular-nums text-ink-muted">{{ r.onHand }} szt.</td>
                        <td class="px-3 py-2 text-right tabular-nums" [class]="r.newOnHand === r.onHand ? 'text-ink-muted' : 'font-medium text-ink'">{{ r.newOnHand }} szt.</td>
                      } @else {
                        <td colspan="2" class="px-3 py-2 text-right text-ink-muted">stan nie jest śledzony</td>
                      }
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        } @else if (preview.isLoading()) {
          <p class="text-[13px] text-ink-muted">Liczę podgląd…</p>
        }
      </div>

      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="closed.emit()">Anuluj</button>
        <button sv-button type="button" [loading]="saving()" [disabled]="!canSave()" (click)="save()">
          {{ canSave() ? 'Zapisz zmiany (' + preview.value()!.changed + ')' : 'Zapisz zmiany' }}</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class BulkEditComponent {
  private readonly api = inject(CatalogApi);
  private readonly ctx = inject(StoreContext);
  private readonly toast = inject(ToastService);

  readonly kind = input.required<BulkEditKind>();
  readonly ids = input.required<string[]>();
  /** One product (its row menu or its editor): its name instead of the count. */
  readonly productName = input<string | null>(null);
  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly priceModes: SelectOption[] = [
    { value: 'DOWN_PERCENT', label: 'Obniż o procent' }, { value: 'UP_PERCENT', label: 'Podnieś o procent' },
    { value: 'DOWN_AMOUNT', label: 'Obniż o kwotę' }, { value: 'UP_AMOUNT', label: 'Podnieś o kwotę' },
    { value: 'SET', label: 'Ustaw jedną cenę' },
  ];
  protected readonly roundings: SelectOption[] = [
    { value: 'NONE', label: 'Bez zaokrąglania' }, { value: 'END_99', label: 'Do końcówki ,99 zł (np. 39,99 zł)' },
    { value: 'WHOLE', label: 'Do pełnych złotych (np. 40,00 zł)' },
  ];
  protected readonly stockModes: SelectOption[] = [
    { value: 'ADD', label: 'Dodaj sztuki (przyjęcie)' }, { value: 'REMOVE', label: 'Odejmij sztuki' }, { value: 'SET', label: 'Ustaw stan' },
  ];

  protected readonly priceMode = signal<PriceMode>('DOWN_PERCENT');
  protected readonly stockMode = signal<StockMode>('ADD');
  protected readonly rounding = signal<BulkPriceChange['rounding']>('NONE');
  protected readonly showPrevious = signal(true);
  protected readonly value = signal('');
  protected readonly saving = signal(false);

  /** The change as the server takes it; null while the input is empty or invalid. */
  private readonly change = computed<BulkPriceChange | BulkStockChange | null>(() => {
    const raw = this.value().trim();
    if (!raw) return null;
    if (this.kind() === 'stock') {
      if (!/^\d+$/.test(raw)) return null;
      const n = Number(raw);
      const mode = this.stockMode();
      if (mode !== 'SET' && n === 0) return null;
      return { mode: mode === 'SET' ? 'SET' : 'ADD', quantity: mode === 'REMOVE' ? -n : n };
    }
    const mode = this.priceMode();
    const lowering = mode === 'DOWN_PERCENT' || mode === 'DOWN_AMOUNT' || mode === 'SET';
    const base = { rounding: this.rounding(), showPrevious: lowering && this.showPrevious() };
    if (mode.endsWith('PERCENT')) {
      const pct = Number(raw.replace(',', '.'));
      if (!Number.isFinite(pct) || pct <= 0 || (mode === 'DOWN_PERCENT' && pct >= 100) || pct > 1000) return null;
      return { mode: 'PERCENT', percent: mode === 'DOWN_PERCENT' ? -pct : pct, amountMinor: null, ...base };
    }
    const minor = parseMoney(raw);
    if (!minor) return null;
    return { mode: mode === 'SET' ? 'SET' : 'AMOUNT', percent: null, amountMinor: mode === 'DOWN_AMOUNT' ? -minor : minor, ...base };
  });

  protected readonly invalid = computed(() => {
    const raw = this.value().trim();
    if (!raw || this.change()) return null;
    if (this.kind() === 'stock') return 'Podaj liczbę sztuk.';
    if (this.priceMode() === 'DOWN_PERCENT') return 'Podaj procent od 1 do 99.';
    return this.priceMode().endsWith('PERCENT') ? 'Podaj procent większy od zera.' : 'Podaj kwotę, np. 10 albo 9,99.';
  });

  protected readonly preview = rxResource({
    params: () => {
      const change = this.change();
      return change ? { kind: this.kind(), ids: this.ids(), change } : undefined;
    },
    stream: ({ params }) => timer(250).pipe(switchMap(() => params.kind === 'prices'
      ? this.api.bulkPrices(this.ctx.tenantId(), params.ids, params.change as BulkPriceChange, false)
      : this.api.bulkStock(this.ctx.tenantId(), params.ids, params.change as BulkStockChange, false)),
      map(r => r as BulkResult<BulkPriceRow | BulkStockRow>)),
  });

  protected readonly canSave = computed(() => !this.saving() && !this.preview.isLoading() && !this.preview.error()
    && !!this.preview.value()?.changed && !!this.change());

  protected priceRows(p: BulkResult<BulkPriceRow | BulkStockRow>): BulkPriceRow[] {
    return p.rows as BulkPriceRow[];
  }

  protected stockRows(p: BulkResult<BulkPriceRow | BulkStockRow>): BulkStockRow[] {
    return p.rows as BulkStockRow[];
  }

  protected money(minor: number): string {
    return formatMoney(minor);
  }

  protected summary(p: BulkResult<unknown>): string {
    const parts = [p.changed ? `zmieni się: ${p.changed} ${variants(p.changed)}` : 'nic się nie zmieni'];
    if (p.skipped) parts.push(`bez śledzenia stanu: ${p.skipped}`);
    return parts.join(' · ');
  }

  protected errorText(e: unknown): string {
    return ApiError.from(e).message;
  }

  protected async save(): Promise<void> {
    const change = this.change();
    if (!change || !this.canSave()) return;
    this.saving.set(true);
    try {
      const r = this.kind() === 'prices'
        ? await firstValueFrom(this.api.bulkPrices(this.ctx.tenantId(), this.ids(), change as BulkPriceChange, true))
        : await firstValueFrom(this.api.bulkStock(this.ctx.tenantId(), this.ids(), change as BulkStockChange, true));
      this.toast.success(`${this.kind() === 'prices' ? 'Zmieniono ceny' : 'Zmieniono stany'}: ${r.changed} ${variants(r.changed)}.`);
      this.saved.emit();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.preview.reload();
    } finally {
      this.saving.set(false);
    }
  }
}

function variants(n: number): string {
  if (n === 1) return 'wariant';
  const last = n % 10;
  const lastTwo = n % 100;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'warianty' : 'wariantów';
}
