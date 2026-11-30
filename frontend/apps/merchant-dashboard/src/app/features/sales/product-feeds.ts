import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { LucideDynamicIcon } from '@lucide/angular';
import { StoresApi } from '@shopivo/api-client';
import { ToastService, icons } from '@shopivo/shared-ui';
import { BrandLogoComponent } from './brand-logo';
import { StoreContext } from '../store/store-context';

interface Channel { id: string; brand: string; name: string; file: 'google' | 'ceneo'; what: string; steps: string[]; link: string; }

const CHANNELS: Channel[] = [
  { id: 'google', brand: 'google-merchant', name: 'Google Zakupy (Merchant Center)', file: 'google', link: 'https://merchants.google.com/',
    what: 'Bezpłatne wyniki w zakładce Zakupy i reklamy produktowe Google.',
    steps: ['W Merchant Center: Produkty → Źródła danych → Dodaj źródło → „Dodaj produkty z pliku”.', 'Wybierz „Pobieraj plik z adresu URL”, wklej link powyżej i ustaw pobieranie codziennie.',
      'Kraj: Polska, język: polski, waluta: PLN. Koszty dostawy ustawisz w Merchant Center (Dostawa i zwroty).'] },
  { id: 'meta', brand: 'meta', name: 'Facebook i Instagram (katalog Meta)', file: 'google', link: 'https://business.facebook.com/commerce/',
    what: 'Katalog do sklepu na Facebooku i Instagramie, oznaczania produktów i reklam dynamicznych.',
    steps: ['W Commerce Managerze: Katalog → Źródła danych → Dodaj produkty → Lista danych (plik).', 'Wybierz „Zaplanowane pobieranie z adresu URL”, wklej link powyżej i ustaw codzienną aktualizację.',
      'Meta przyjmuje ten sam plik co Google — nie trzeba niczego zmieniać.'] },
  { id: 'ceneo', brand: 'ceneo', name: 'Ceneo', file: 'ceneo', link: 'https://shops.ceneo.pl/',
    what: 'Porównywarka cen: oferty Twojego sklepu na Ceneo (wymaga konta sklepu na Ceneo).',
    steps: ['W panelu sklepu Ceneo: Integracja → Plik XML z ofertami.', 'Wklej link powyżej. Ceneo pobiera go samo kilka razy dziennie.',
      'W pliku są tylko produkty dostępne teraz; kategorie sklepu przypiszesz do kategorii Ceneo w ich panelu.'] },
];

/**
 * Comparison sites and ads: links to the store's product feeds (Google Merchant Center, the Meta catalogue, Ceneo).
 * Nothing to switch on — the files are built from what customers can buy now and the services fetch them themselves.
 */
@Component({
  selector: 'sv-product-feeds',
  imports: [BrandLogoComponent, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [class.mt-7]="heading()" [attr.aria-labelledby]="heading() ? 'feeds-h' : null">
      @if (heading()) {
      <h2 id="feeds-h" class="text-[14.5px] font-semibold text-ink">Porównywarki i reklamy</h2>
      <p class="mt-0.5 max-w-2xl text-[13px] text-ink-soft">Pliki z produktami Twojego sklepu dla Google, Facebooka i Instagrama oraz Ceneo.
        Tworzą się same z aktualnych produktów, cen (z promocjami) i stanów — serwisy pobierają je kilka razy dziennie, więc nic nie musisz aktualizować ręcznie.</p>
      }
      @if (!published()) {
        <p class="mt-3 rounded-[10px] bg-warning-soft px-4 py-3 text-[13px] text-warning-ink">Pliki działają po opublikowaniu sklepu — wcześniej serwisy nie mogą ich pobrać.</p>
      }
      <ul class="grid gap-3" [class.mt-3]="heading()" [class.lg:grid-cols-3]="!only()">
        @for (c of shown(); track c.id) {
          <li class="sv-card flex flex-col" [class]="only() ? 'p-5' : 'p-4'">
            @if (!only()) {<div class="flex items-center gap-3"><sv-brand-logo [brand]="c.brand" [name]="c.name" class="h-10 w-20" /><p class="text-[14px] font-semibold leading-snug text-ink">{{ c.name }}</p></div>}
            @if (!only()) {<p class="mt-0.5 text-[12.5px] text-ink-soft">{{ c.what }}</p>}
            @if (urlOf(c); as u) {
              <div class="mt-3 flex items-center gap-1.5">
                <input class="sv-input !h-9 flex-1 !text-[12px]" [value]="u" readonly [attr.aria-label]="'Link do pliku: ' + c.name" (focus)="$any($event.target).select()" />
                <button type="button" class="grid size-9 shrink-0 place-items-center rounded-[8px] border border-line text-ink-soft hover:bg-hover hover:text-ink"
                  [attr.aria-label]="'Kopiuj link: ' + c.name" title="Kopiuj" (click)="copy(u)"><svg [lucideIcon]="icons.copy" [size]="15" /></button>
              </div>
            }
            <ol class="mt-3 list-decimal space-y-1 pl-4 text-[12px] leading-snug text-ink-soft">
              @for (s of c.steps; track s) {<li>{{ s }}</li>}
            </ol>
            @if (!only()) {<a class="mt-auto pt-3 text-[12.5px] font-medium text-primary-strong hover:underline" [href]="c.link" target="_blank" rel="noopener">Otwórz {{ c.name.split(' (')[0] }} ↗</a>}
          </li>
        }
      </ul>
    </section>
  `,
})
export class ProductFeedsComponent {
  /** Section title and intro (off on the integration\'s own page, which has its own header). */
  readonly heading = input(true);
  private readonly ctx = inject(StoreContext);
  private readonly storesApi = inject(StoresApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  /** One channel only (its own integration page). */
  readonly only = input<string | null>(null);
  protected readonly shown = computed(() => CHANNELS.filter((c) => !this.only() || c.id === this.only()));
  private readonly config = rxResource({ stream: () => this.storesApi.config() });
  protected readonly published = computed(() => this.ctx.store()?.status === 'PUBLISHED');
  private readonly base = computed(() => {
    const host = this.ctx.store()?.primaryHostname;
    const tpl = this.config.value()?.storefrontUrlTemplate;
    return host && tpl ? tpl.replace('{host}', host) : null;
  });

  protected urlOf(c: Channel): string | null {
    const b = this.base();
    return b ? `${b}/feeds/${c.file}.xml` : null;
  }

  protected async copy(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      this.toast.success('Skopiowano link.');
    } catch {
      this.toast.error('Nie udało się skopiować — zaznacz link i skopiuj go ręcznie.');
    }
  }
}
