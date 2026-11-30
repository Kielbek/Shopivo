import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ApiError, AllegroApi } from '@shopivo/api-client';
import { ButtonComponent, ToastService } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

/** The product on Allegro: offers of its variants (links, Allegro's reasons for refusals) and "Wystaw na Allegro". */
@Component({
  selector: 'sv-product-allegro',
  imports: [RouterLink, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (account.value(); as a) {
      @if (!a.available || !a.connected) {
        <p class="text-[12.5px] text-ink-soft">{{ a.available ? 'Połącz konto Allegro, aby wystawiać produkty jednym przyciskiem.' : 'Do czasu włączenia Allegro na platformie sprzedasz tam przez BaseLinkera.' }}
          <a class="font-medium text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'integracje', a.available ? 'allegro' : 'baselinker']">{{ a.available ? 'Połącz Allegro' : 'Ustaw BaseLinkera' }}</a></p>
      } @else if (offers.value(); as rows) {
        <ul class="space-y-2">
          @for (o of rows; track o.variantId) {
            <li class="text-[12.5px]">
              <p class="font-medium text-ink">{{ o.variantTitle }}</p>
              @if (o.status === 'LISTED') {<a class="text-primary-strong hover:underline" [href]="o.url" target="_blank" rel="noopener">Oferta {{ o.offerId }} ↗</a>}
              @else if (o.status === 'FAILED') {<p class="text-danger-ink">{{ o.error }}</p>}
              @else if (!o.ean) {<p class="text-ink-muted">Brak EAN — Allegro wymaga kodu, aby połączyć ofertę z produktem.</p>}
              @else {<p class="text-ink-muted">Jeszcze nie wystawiony.</p>}
            </li>
          }
        </ul>
        @if (canWrite && pending(rows)) {<button sv-button size="sm" variant="secondary" class="mt-3" [loading]="busy()" (click)="publish()">Wystaw na Allegro</button>}
        <p class="mt-2 text-[11.5px] text-ink-muted">Cena i stan ze sklepu; cennik dostawy, zwroty i reklamacje — domyślne z Twojego konta Allegro.</p>
      }
    }
  `,
})
export class ProductAllegroComponent {
  readonly productId = input.required<string>();
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(AllegroApi);
  private readonly toast = inject(ToastService);
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');
  protected readonly account = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.get(params) });
  protected readonly offers = rxResource({
    params: () => (this.account.value()?.connected ? { t: this.ctx.tenantId(), id: this.productId() } : undefined),
    stream: ({ params }) => this.api.offers(params!.t, params!.id),
  });
  protected readonly busy = signal(false);

  protected pending(list: { status: string | null; ean: string | null }[]): boolean {
    return list.some((o) => o.ean && o.status !== 'LISTED');
  }

  protected async publish(): Promise<void> {
    this.busy.set(true);
    try {
      const r = await firstValueFrom(this.api.list(this.ctx.tenantId(), this.productId()));
      this.offers.set(r);
      const ok = r.filter((o) => o.status === 'LISTED').length;
      const failed = r.filter((o) => o.status === 'FAILED').length;
      if (failed) this.toast.error(`Wystawiono ${ok}, Allegro odrzuciło ${failed} — powód przy wariancie.`);
      else this.toast.success('Wystawiono na Allegro.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
