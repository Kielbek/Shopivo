import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, BundleComponent, BundleView, CatalogApi } from '@shopivo/api-client';
import { Product, ProductRow } from '@shopivo/shared-models';
import { ButtonComponent, ToastService, formatMoney, icons, rxResource } from '@shopivo/shared-ui';
import { Subject, debounceTime, firstValueFrom, switchMap } from 'rxjs';
import { StoreContext } from '../store/store-context';

export const MAX_COMPONENTS = 20;
export const MAX_QUANTITY = 100;

/** A part as edited in the card (saved or just added). */
export interface BundleRow {
  variantId: string; productId: string; productName: string; variantTitle: string; quantity: number; priceMinor: number;
  available: number | null; inactive: boolean;
}

export function rowOf(c: BundleComponent): BundleRow {
  return { variantId: c.variantId, productId: c.productId, productName: c.productName, variantTitle: c.variantTitle, quantity: c.quantity,
    priceMinor: c.priceMinor, available: c.available, inactive: c.status !== 'ACTIVE' };
}

/** What the parts cost bought one by one. */
export function partsPrice(rows: BundleRow[]): number {
  return rows.reduce((sum, r) => sum + r.priceMinor * r.quantity, 0);
}

/** Full sets the parts' stock makes; null when no part is tracked (no limit). */
export function setsAvailable(rows: BundleRow[]): number | null {
  let sets: number | null = null;
  for (const r of rows) {
    if (r.available === null) continue;
    const n = Math.floor(Math.max(r.available, 0) / r.quantity);
    sets = sets === null ? n : Math.min(sets, n);
  }
  return sets;
}

/** Same parts in the same order and quantities. */
export function sameParts(a: BundleRow[], b: BundleRow[]): boolean {
  return a.length === b.length && a.every((r, i) => r.variantId === b[i].variantId && r.quantity === b[i].quantity);
}

/**
 * „Zestaw”: the product sold as a set of other products' variants (3 × kubek + 1 × dzbanek). Its stock is how many full sets
 * the parts make; an order takes the parts from stock. Saved on its own with „Zapisz skład”, like files and recommendations.
 */
@Component({
  selector: 'sv-product-bundle',
  imports: [LucideDynamicIcon, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sv-card p-5" aria-labelledby="bundle-heading">
      <h2 id="bundle-heading" class="text-[14.5px] font-semibold text-ink">Zestaw</h2>
      <p class="mt-0.5 text-[13px] text-ink-soft">Sprzedawaj kilka produktów razem w jednej cenie. Stan zestawu wynika ze stanów składników,
        a zamówienie zdejmuje z magazynu składniki.</p>

      @if (!productId()) {
        <p class="mt-4 rounded-[8px] bg-canvas px-3 py-2.5 text-[13px] text-ink-soft">Skład zestawu ustawisz po zapisaniu produktu.</p>
      } @else if (hasOptions()) {
        <p class="mt-4 rounded-[8px] bg-canvas px-3 py-2.5 text-[13px] text-ink-soft">Zestaw może mieć tylko jeden wariant. Usuń warianty, aby ustawić skład.</p>
      } @else if (view.error()) {
        <p class="mt-4 text-[13px] text-danger-ink">Nie udało się wczytać składu zestawu.</p>
      } @else if (view.value()) {
        @if (rows().length) {
          <ul class="mt-4 divide-y divide-line rounded-[10px] border border-line" aria-label="Składniki zestawu">
            @for (r of rows(); track r.variantId; let i = $index) {
              <li class="flex flex-wrap items-center gap-3 px-3.5 py-2.5" [attr.data-part]="r.variantId">
                <div class="min-w-0 flex-1">
                  <p class="truncate text-[13.5px] font-medium text-ink">{{ r.productName }}@if (r.variantTitle) {<span class="font-normal text-ink-muted"> · {{ r.variantTitle }}</span>}</p>
                  <p class="text-[12px] tabular-nums text-ink-muted">{{ money(r.priceMinor) }} / szt. ·
                    {{ r.available === null ? 'stan nieśledzony' : 'dostępne ' + r.available + ' szt.' }}</p>
                </div>
                <label class="flex items-center gap-2 text-[12.5px] text-ink-soft">Ilość
                  <input type="number" class="sv-input !h-8 w-[72px] tabular-nums" min="1" [max]="maxQty" step="1" [value]="r.quantity"
                    [disabled]="!canWrite() || saving()" [attr.aria-label]="'Ilość: ' + r.productName"
                    (change)="setQuantity(i, $any($event.target).value)" /></label>
                @if (canWrite()) {
                  <button sv-button variant="ghost" size="icon" class="!size-8" type="button" [disabled]="saving()" [attr.aria-label]="'Usuń składnik ' + r.productName" (click)="remove(i)">
                    <svg [lucideIcon]="icons.trash" [size]="16" /></button>
                }
              </li>
            }
          </ul>
          @let sets = available();
          <dl class="mt-3 grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-3">
            <div><dt class="text-ink-muted">Składniki osobno</dt><dd class="font-semibold tabular-nums text-ink" data-parts-price>{{ money(componentsPrice()) }}</dd></div>
            <div><dt class="text-ink-muted">Cena zestawu</dt><dd class="font-semibold tabular-nums text-ink">{{ priceMinor() === null ? '—' : money(priceMinor()!) }}
              @if (saving_() > 0) {<span class="ml-1 font-normal text-success-ink">(taniej o {{ money(saving_()) }})</span>}</dd></div>
            <div><dt class="text-ink-muted">Dostępne zestawy</dt><dd class="font-semibold tabular-nums text-ink" data-sets>{{ sets === null ? 'bez limitu' : sets }}</dd></div>
          </dl>
          @if (inactive().length) {
            <p class="mt-3 text-[12.5px] text-ink-muted">Nie są w sprzedaży osobno: {{ inactive().join(', ') }}. Zestaw nadal można kupić.</p>
          }
        } @else {
          <p class="mt-4 text-[13px] text-ink-muted">To zwykły produkt. Dodaj składniki, aby sprzedawać go jako zestaw.</p>
        }

        @if (canWrite()) {
          @if (rows().length < max) {
            <div class="relative mt-4">
              <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input class="sv-input pl-9" type="search" placeholder="Dodaj składnik: szukaj po nazwie lub SKU…" aria-label="Szukaj składnika zestawu" autocomplete="off"
                [value]="query()" [disabled]="saving()" (input)="search($any($event.target).value)" />
            </div>
            @if (choosing(); as p) {
              <div class="mt-2 rounded-[10px] border border-line p-3" role="group" [attr.aria-label]="'Wariant: ' + p.name">
                <p class="text-[13px] font-medium text-ink">{{ p.name }}: wybierz wariant</p>
                <div class="mt-2 flex flex-wrap gap-1.5">
                  @for (v of p.variants; track v.id) {
                    <button sv-button variant="secondary" size="sm" type="button" [disabled]="has(v.id)" (click)="addVariant(p, v.id)">{{ v.title }}</button>
                  }
                  <button sv-button variant="ghost" size="sm" type="button" (click)="choosing.set(null)">Anuluj</button>
                </div>
              </div>
            } @else if (results().length) {
              <ul class="mt-2 max-h-72 overflow-y-auto rounded-[10px] border border-line" aria-label="Wyniki wyszukiwania">
                @for (r of results(); track r.id) {
                  <li class="border-b border-line last:border-0">
                    <button type="button" class="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-hover disabled:opacity-60" (click)="pick(r)">
                      <span class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-canvas text-ink-muted">
                        @if (r.thumbnailUrl) {<img [src]="r.thumbnailUrl" alt="" class="size-full object-cover" />} @else {<svg [lucideIcon]="icons.image" [size]="14" />}
                      </span>
                      <span class="min-w-0 flex-1"><span class="block truncate text-[13px] font-medium text-ink">{{ r.name }}</span>
                        <span class="block text-[12px] tabular-nums text-ink-muted">{{ money(r.minPriceMinor) }}{{ r.variantCount > 1 ? ' · ' + r.variantCount + ' warianty' : '' }}</span></span>
                      <span class="text-[12px] font-medium text-primary-strong">Dodaj</span>
                    </button>
                  </li>
                }
              </ul>
            } @else if (query().trim() && !searching()) {
              <p class="mt-2 text-[13px] text-ink-muted">Nie znaleziono produktów pasujących do „{{ query() }}”.</p>
            }
          } @else {
            <p class="mt-3 text-[12px] text-ink-muted">Zestaw może mieć najwyżej {{ max }} składników.</p>
          }
          @if (error(); as e) {<p class="mt-3 text-[13px] text-danger-ink" role="alert">{{ e }}</p>}
          @if (dirty()) {
            <div class="mt-4 flex flex-wrap items-center gap-2">
              <button sv-button size="sm" type="button" [disabled]="saving()" (click)="save()">{{ saving() ? 'Zapisywanie…' : 'Zapisz skład' }}</button>
              <button sv-button variant="ghost" size="sm" type="button" [disabled]="saving()" (click)="reset()">Cofnij</button>
              @if (!rows().length) {<span class="text-[12.5px] text-ink-muted">Produkt stanie się zwykłym produktem ze stanem 0.</span>}
            </div>
          }
        }
      } @else {
        <p class="mt-4 text-[13px] text-ink-muted">Wczytywanie…</p>
      }
    </section>
  `,
})
export class ProductBundleComponent {
  readonly productId = input<string | null>(null);
  readonly canWrite = input(false);
  /** The bundle's own price (from the editor), to compare with the parts. */
  readonly priceMinor = input<number | null>(null);
  readonly hasOptions = input(false);
  /** The saved bundle (null while loading or for a new product); the editor hides stock fields for a bundle. */
  readonly changed = output<BundleView | null>();

  private readonly ctx = inject(StoreContext);
  private readonly api = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly max = MAX_COMPONENTS;
  protected readonly maxQty = MAX_QUANTITY;

  protected readonly view = rxResource({
    params: () => { const id = this.productId(); return id ? { t: this.ctx.tenantId(), id } : undefined; },
    stream: ({ params }) => this.api.bundle(params.t, params.id),
  });
  protected readonly rows = signal<BundleRow[]>([]);
  private readonly savedRows = signal<BundleRow[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly query = signal('');
  protected readonly searching = signal(false);
  protected readonly results = signal<ProductRow[]>([]);
  protected readonly choosing = signal<Product | null>(null);
  private readonly searches = new Subject<string>();

  protected readonly dirty = computed(() => !sameParts(this.rows(), this.savedRows()));
  protected readonly componentsPrice = computed(() => partsPrice(this.rows()));
  protected readonly available = computed(() => setsAvailable(this.rows()));
  protected readonly inactive = computed(() => this.rows().filter((r) => r.inactive).map((r) => r.productName));
  /** How much cheaper the set is than its parts (0 when not). */
  protected readonly saving_ = computed(() => Math.max(0, this.componentsPrice() - (this.priceMinor() ?? this.componentsPrice())));

  constructor() {
    effect(() => {
      const v = this.view.value();
      if (!v) return;
      const rows = v.components.map(rowOf);
      this.rows.set(rows);
      this.savedRows.set(rows);
      this.changed.emit(v);
    });
    const sub = this.searches.pipe(debounceTime(250), switchMap((q) => {
      this.searching.set(true);
      return this.api.products(this.ctx.tenantId(), { q, page: 0, size: 12, sort: 'NAME' });
    })).subscribe({
      next: (page) => {
        this.searching.set(false);
        // not itself, not digital (nothing to take from stock)
        this.results.set(page.items.filter((r) => r.id !== this.productId() && r.type !== 'DIGITAL'));
      },
      error: () => this.searching.set(false),
    });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }

  protected search(q: string): void {
    this.query.set(q);
    this.choosing.set(null);
    if (!q.trim()) this.results.set([]);
    else this.searches.next(q);
  }

  protected has(variantId: string): boolean {
    return this.rows().some((r) => r.variantId === variantId);
  }

  protected async pick(r: ProductRow): Promise<void> {
    try {
      const p = await firstValueFrom(this.api.product(this.ctx.tenantId(), r.id));
      if (p.variants.length === 1) this.addVariant(p, p.variants[0].id);
      else this.choosing.set(p);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }

  protected addVariant(p: Product, variantId: string): void {
    const v = p.variants.find((x) => x.id === variantId);
    if (!v) return;
    this.error.set(null);
    if (this.has(variantId)) {
      this.rows.update((rows) => rows.map((r) => r.variantId === variantId ? { ...r, quantity: Math.min(r.quantity + 1, MAX_QUANTITY) } : r));
    } else if (this.rows().length < MAX_COMPONENTS) {
      const title = p.variants.length > 1 ? v.title : '';
      this.rows.update((rows) => [...rows, { variantId, productId: p.id, productName: p.name, variantTitle: title, quantity: 1,
        priceMinor: v.priceMinor, available: v.trackInventory ? Math.max((v.onHand ?? 0) - (v.reserved ?? 0), 0) : null, inactive: p.status !== 'ACTIVE' }]);
    }
    this.choosing.set(null);
    this.query.set('');
    this.results.set([]);
  }

  protected setQuantity(index: number, raw: string): void {
    const n = Math.min(Math.max(Math.round(Number(raw) || 1), 1), MAX_QUANTITY);
    this.rows.update((rows) => rows.map((r, i) => i === index ? { ...r, quantity: n } : r));
  }

  protected remove(index: number): void {
    this.rows.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected reset(): void {
    this.rows.set(this.savedRows());
    this.error.set(null);
  }

  protected async save(): Promise<void> {
    const id = this.productId();
    if (!id || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const v = await firstValueFrom(this.api.saveBundle(this.ctx.tenantId(), id, this.rows().map((r) => ({ variantId: r.variantId, quantity: r.quantity }))));
      this.view.set(v);
      this.toast.success(v.components.length ? 'Zapisano skład zestawu.' : 'Produkt nie jest już zestawem.');
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }

  protected money(minor: number): string {
    return formatMoney(minor);
  }
}
