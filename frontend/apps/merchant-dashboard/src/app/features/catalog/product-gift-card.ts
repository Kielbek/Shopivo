import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiError, CatalogApi } from '@shopivo/api-client';
import { ToastService } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

/**
 * A digital product sold as a gift card: each piece paid for becomes a card worth the variant's price, e-mailed to the
 * buyer. Variants are the denominations (e.g. 50 / 100 / 200 zł). Saved on its own, once the product exists.
 */
@Component({
  selector: 'sv-product-gift-card',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sv-card p-5" aria-labelledby="gc-product-heading">
      <div class="flex items-start justify-between gap-4">
        <div>
          <h2 id="gc-product-heading" class="text-[14.5px] font-semibold text-ink">Karta podarunkowa</h2>
          <p class="mt-0.5 text-[13px] text-ink-soft">Po opłaceniu zamówienia każda sztuka staje się kartą o wartości ceny wariantu.
            Kod wysyłamy kupującemu e-mailem. Warianty to nominały, np. 50, 100 i 200 zł.</p>
        </div>
        @if (productId()) {
          <input type="checkbox" role="switch" class="sv-switch mt-0.5 shrink-0" aria-labelledby="gc-product-heading" data-product-gift-card
            [checked]="on()" [disabled]="!canWrite() || busy()" (change)="toggle($any($event.target).checked)" />
        }
      </div>
      @if (!productId()) {
        <p class="mt-4 rounded-[8px] bg-canvas px-3 py-2.5 text-[13px] text-ink-soft">Ustawisz to po zapisaniu produktu.</p>
      } @else if (on()) {
        <p class="mt-3 text-[12.5px] text-ink-muted">Kody rabatowe nie obniżają ceny karty i nie można jej kupić inną kartą.
          Wydane karty znajdziesz w <a class="text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'promocje', 'karty']">Promocje → Karty podarunkowe</a>.
          Anulowanie zamówienia wyłącza kupione w nim karty.</p>
      }
    </section>
  `,
})
export class ProductGiftCardComponent {
  readonly productId = input<string | null>(null);
  readonly canWrite = input(false);
  readonly changed = output<boolean>();

  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  protected readonly on = signal(false);
  protected readonly busy = signal(false);

  constructor() {
    effect(() => {
      const id = this.productId();
      if (!id) return;
      firstValueFrom(this.api.giftCard(this.ctx.tenantId(), id)).then((r) => this.apply(r.giftCard), () => this.apply(false));
    });
  }

  private apply(v: boolean): void {
    this.on.set(v);
    this.changed.emit(v);
  }

  protected async toggle(v: boolean): Promise<void> {
    const id = this.productId();
    if (!id) return;
    this.busy.set(true);
    try {
      this.apply((await firstValueFrom(this.api.setGiftCard(this.ctx.tenantId(), id, v))).giftCard);
      this.toast.success(v ? 'Produkt jest teraz kartą podarunkową.' : 'Produkt nie jest już kartą podarunkową.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.apply(!v);
    } finally {
      this.busy.set(false);
    }
  }
}
