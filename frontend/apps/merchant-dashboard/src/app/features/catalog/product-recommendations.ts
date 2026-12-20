import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { ApiError, CatalogApi } from '@shopivo/api-client';
import { ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { PickedProduct, ProductPickerComponent } from '../promotions/product-picker';
import { StoreContext } from '../store/store-context';

const MAX_RELATED = 8;

/**
 * The merchant's say in recommendations for one product: hand-picked related products (shown first under
 * "Może Ci się spodobać" on the product page and in cart suggestions) and "never recommend this product".
 * Saved on its own, right after each change — like the Allegro card.
 */
@Component({
  selector: 'sv-product-recommendations',
  imports: [ProductPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (settings.error()) {
      <p class="text-[13px] text-danger-ink">Nie udało się wczytać ustawień poleceń.</p>
    } @else if (settings.value(); as s) {
      <p class="text-[13px] leading-relaxed text-ink-muted">
        Wybrane produkty pokażemy jako pierwsze w „Może Ci się spodobać” na stronie produktu i w podpowiedziach w koszyku.
        Pozostałe miejsca uzupełniamy automatycznie.
      </p>
      <div class="mt-3">
        <sv-product-picker label="Szukaj produktów do polecenia" [value]="related()" (valueChange)="setRelated($event)"
          [exclude]="productId()" [max]="max" [disabled]="!canWrite || saving()" />
        @if (related().length >= max) {<p class="mt-2 text-[12px] text-ink-muted">Możesz wybrać najwyżej {{ max }} produktów.</p>}
        @if (inactive().length) {
          <p class="mt-2 text-[12px] text-ink-muted">Nie pokazujemy w sklepie, dopóki nie są aktywne: {{ inactive().join(', ') }}.</p>
        }
      </div>
      <label class="mt-4 flex items-start justify-between gap-4 border-t border-line pt-4">
        <span>
          <span class="block text-[13.5px] font-medium text-ink">Nie polecaj tego produktu</span>
          <span class="block text-[12.5px] leading-snug text-ink-muted">Nie pojawi się w bestsellerach, promocjach, podobnych ani w koszyku. Strona produktu działa normalnie.</span>
        </span>
        <input type="checkbox" role="switch" class="sv-switch mt-0.5 shrink-0" [checked]="excluded()" [disabled]="!canWrite || saving()"
          (change)="setExcluded($any($event.target).checked)" />
      </label>
    } @else {
      <p class="text-[13px] text-ink-muted">Wczytywanie…</p>
    }
  `,
})
export class ProductRecommendationsComponent {
  readonly productId = input.required<string>();
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');
  protected readonly max = MAX_RELATED;

  protected readonly settings = rxResource({
    params: () => ({ t: this.ctx.tenantId(), id: this.productId() }),
    stream: ({ params }) => this.api.productRecommendations(params.t, params.id),
  });
  protected readonly related = signal<PickedProduct[]>([]);
  protected readonly excluded = signal(false);
  protected readonly inactive = signal<string[]>([]);
  protected readonly saving = signal(false);

  constructor() {
    effect(() => {
      const s = this.settings.value();
      if (!s) return;
      this.related.set(s.related.map((r) => ({ id: r.id, name: r.name })));
      this.excluded.set(s.excluded);
      this.inactive.set(s.related.filter((r) => r.status !== 'ACTIVE').map((r) => r.name));
    });
  }

  protected setRelated(list: PickedProduct[]): void {
    this.related.set(list);
    void this.save('Zapisano polecane produkty.');
  }

  protected setExcluded(on: boolean): void {
    this.excluded.set(on);
    void this.save(on ? 'Produkt nie będzie polecany.' : 'Produkt znów może być polecany.');
  }

  private async save(message: string): Promise<void> {
    this.saving.set(true);
    try {
      const s = await firstValueFrom(this.api.saveProductRecommendations(this.ctx.tenantId(), this.productId(), this.excluded(),
        this.related().map((p) => p.id)));
      this.settings.set(s);
      this.toast.success(message);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.settings.reload();
    } finally {
      this.saving.set(false);
    }
  }
}
