import { ProductPhoto } from '../../shared/product-photo';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, model, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { CatalogApi } from '@shopivo/api-client';
import { formatMoney, icons } from '@shopivo/shared-ui';
import { Subject, debounceTime, switchMap } from 'rxjs';
import { StoreContext } from '../store/store-context';

export interface PickedProduct { id: string; name: string; priceMinor?: number; thumbnailUrl?: string | null; }

/** Search the catalogue and pick products (chips below, removable). */
@Component({
  selector: 'sv-product-picker',
  imports: [ProductPhoto, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-3">
      @if (!disabled()) {
        <div class="relative">
          <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input class="sv-input pl-9" type="search" placeholder="Szukaj produktu po nazwie lub SKU…" [attr.aria-label]="label()" autocomplete="off"
            [value]="query()" (input)="search($any($event.target).value)" />
        </div>
        @if (results().length) {
          <ul class="max-h-72 overflow-y-auto rounded-[10px] border border-line" aria-label="Wyniki wyszukiwania">
            @for (r of results(); track r.id) {
              <li class="border-b border-line last:border-0">
                <button type="button" class="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-hover disabled:opacity-60" [disabled]="has(r.id) || full()" (click)="add(r)">
                  <span class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-canvas text-ink-muted">
                    @if (r.thumbnailUrl) {<img [src]="r.thumbnailUrl" alt="" class="size-full object-cover" />} @else {<svg [lucideIcon]="icons.image" [size]="14" />}
                  </span>
                  <span class="min-w-0 flex-1"><span class="block truncate text-[13px] font-medium text-ink">{{ r.name }}</span>
                    <span class="block text-[12px] tabular-nums text-ink-muted">{{ money(r.priceMinor) }}</span></span>
                  <span class="text-[12px] font-medium" [class]="has(r.id) ? 'text-success-ink' : 'text-primary-strong'">{{ has(r.id) ? 'Dodany' : 'Dodaj' }}</span>
                </button>
              </li>
            }
          </ul>
        } @else if (query().trim() && !searching()) {
          <p class="text-[13px] text-ink-muted">Nie znaleziono produktów pasujących do „{{ query() }}”.</p>
        }
      }
      @if (value().length) {
        <ul class="flex flex-wrap gap-1.5" [attr.aria-label]="'Wybrane: ' + value().length">
          @for (p of value(); track p.id) {
            <li class="inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary-soft py-1 pl-1 pr-1 text-[12px] text-primary-strong">
              <sv-product-photo [size]="24" [src]="p.thumbnailUrl" /><span class="truncate">{{ p.name }}</span>
              @if (!disabled()) {
                <button type="button" class="rounded-full p-0.5 hover:bg-primary/15" [attr.aria-label]="'Usuń: ' + p.name" (click)="remove(p.id)">
                  <svg [lucideIcon]="icons.close" [size]="12" /></button>
              }
            </li>
          }
        </ul>
      } @else {
        <p class="text-[13px] text-ink-muted">Wyszukaj i dodaj produkty.</p>
      }
    </div>
  `,
})
export class ProductPickerComponent {
  private readonly catalog = inject(CatalogApi);
  private readonly ctx = inject(StoreContext);
  protected readonly icons = icons;
  readonly value = model<PickedProduct[]>([]);
  readonly disabled = input(false);
  readonly label = input('Szukaj produktów');
  /** Product left out of the results (e.g. the one being edited). */
  readonly exclude = input<string | null>(null);
  /** Most products that can be picked (no limit when null). */
  readonly max = input<number | null>(null);
  protected readonly query = signal('');
  protected readonly searching = signal(false);
  protected readonly results = signal<PickedProduct[]>([]);
  private readonly searches = new Subject<string>();

  constructor() {
    const sub = this.searches.pipe(debounceTime(250), switchMap((q) => {
      this.searching.set(true);
      return this.catalog.products(this.ctx.tenantId(), { q, page: 0, size: 12, sort: 'NAME' });
    })).subscribe({
      next: (page) => {
        this.searching.set(false);
        this.results.set(page.items.filter((r) => r.id !== this.exclude()).map((r) => ({ id: r.id, name: r.name, priceMinor: r.minPriceMinor, thumbnailUrl: r.thumbnailUrl })));
      },
      error: () => this.searching.set(false),
    });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }

  protected search(q: string): void {
    this.query.set(q);
    if (!q.trim()) this.results.set([]);
    else this.searches.next(q);
  }

  protected has(id: string): boolean {
    return this.value().some((p) => p.id === id);
  }

  protected full(): boolean {
    const max = this.max();
    return max !== null && this.value().length >= max;
  }

  protected add(p: PickedProduct): void {
    if (!this.has(p.id) && !this.full()) this.value.set([...this.value(), p]);
  }

  protected remove(id: string): void {
    this.value.set(this.value().filter((p) => p.id !== id));
  }

  protected money(minor: number | undefined): string {
    return formatMoney(minor ?? null);
  }
}
