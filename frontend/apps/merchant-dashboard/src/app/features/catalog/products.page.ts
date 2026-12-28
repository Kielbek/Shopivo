import { CameraScan } from '../../shared/camera-scan';
import { ProductPhoto } from '../../shared/product-photo';
import type { IllustrationName } from '@shopivo/shared-ui';
import { ListKeysDirective, ListKeysHintComponent } from '../../shared/list-keys';
import { SectionTabsComponent } from '../store/section-tabs';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CatalogApi } from '@shopivo/api-client';
import { PRODUCT_STATUS_LABELS, ProductRow, ProductStatus } from '@shopivo/shared-models';
import { PagerComponent,
  AlertComponent, BadgeComponent, BadgeTone, ButtonComponent, CardComponent, DatePipe, DialogComponent, EmptyStateComponent,
  LoadingComponent, PageHeaderComponent, SelectComponent, SelectOption, TabOption, TabsComponent,
  ToastService, formatMoney, icons, MenuComponent, MenuItemComponent, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { BulkEditComponent, BulkEditKind } from './bulk-edit';
import { SavedViewsComponent } from '../../shared/saved-views';

const STATUS_TONE: Record<ProductStatus, BadgeTone> = { ACTIVE: 'success', DRAFT: 'neutral', ARCHIVED: 'warning' };
type BulkAction = 'ACTIVATE' | 'DRAFT' | 'ARCHIVE' | 'DELETE';

@Component({
  selector: 'sv-products-page',
  imports: [CameraScan, SavedViewsComponent, BulkEditComponent, ProductPhoto, MenuComponent, MenuItemComponent, PagerComponent, ListKeysDirective, ListKeysHintComponent, SectionTabsComponent, FormsModule, RouterLink, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent,
    AlertComponent, LoadingComponent, EmptyStateComponent, TabsComponent, SelectComponent, DialogComponent,
    DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Produkty" description="Katalog sklepu: ceny, warianty, zdjęcia i stany magazynowe.">
      <sv-menu floating label="Operacje CSV" triggerClass="h-9 gap-1.5 rounded-full border border-field-line bg-card px-4 text-[13.5px] font-medium text-ink shadow-[0_1px_0_rgba(15,18,16,0.05)] hover:border-field-hover hover:bg-hover">
        <span menu-trigger class="inline-flex items-center gap-1.5">CSV <svg [lucideIcon]="icons.chevronDown" [size]="14" /></span>
        <button sv-menu-item type="button" [disabled]="exporting()" (click)="exportCsv()"><svg [lucideIcon]="icons.download" />Eksportuj CSV</button>
        @if (canWrite) {<a sv-menu-item routerLink="import"><svg [lucideIcon]="icons.upload" />Importuj CSV</a>}
      </sv-menu>
      @if (canWrite) {
        <a sv-button routerLink="nowy" aria-label="Dodaj produkt"><svg [lucideIcon]="icons.plus" /><span>Dodaj<span class="max-sm:hidden"> produkt</span></span></a>
      }
    </sv-page-header>
    @if (exporting()) {<p role="status" class="mt-2 text-sm text-ink-muted">Przygotowuję plik CSV…</p>}
    <sv-section-tabs section="produkty" />

    @if (showStats()) {
      <dl class="catalog-overview">
        <div><dt>Produkty bez archiwum</dt><dd>{{ stat('products') ?? '—' }}</dd></div>
        <div><dt>Aktywne produkty</dt><dd>{{ stat('activeProducts') ?? '—' }}</dd></div>
        <div><dt>Warianty z niskim stanem</dt><dd>{{ stat('lowStockVariants') ?? '—' }}</dd></div>
        <div><dt>Warianty bez zapasu</dt><dd>{{ stat('outOfStockVariants') ?? '—' }}</dd></div>
      </dl>
    }

    <sv-card class="mt-4" [flush]="true">
      <div class="list-toolbar">
        <sv-tabs class="list-status-tabs" label="Status produktów" [panels]="false" [tabs]="statusTabs" [active]="statusTab()" (activeChange)="setStatus($event)" />
        <div class="list-tools">
          <label class="list-search">
            <svg [lucideIcon]="icons.search" [size]="17" />
            <input type="search" placeholder="Szukaj" title="Nazwa, SKU lub EAN" aria-label="Szukaj produktów"
              [ngModel]="query()" (ngModelChange)="query.set($event); resetList()" />
          </label>
          <sv-camera-scan  (scanned)="resetFilters(); query.set($event.value)" />
          <button type="button" sv-button variant="secondary" aria-controls="catalog-filters" [attr.aria-expanded]="filtersOpen()" (click)="filtersOpen.set(!filtersOpen())">
            <span>Filtry<span class="max-sm:hidden"> i sortowanie</span></span> @if (filterCount()) { ({{ filterCount() }}) }
            <svg [lucideIcon]="icons.chevronDown" [size]="14" [class.rotate-180]="filtersOpen()" />
          </button>
        </div>
      </div>
      <div id="catalog-filters" class="list-filters" [hidden]="!filtersOpen()">
        <div class="filter-fields">
          <div class="filter-field"><span>Kategoria</span>
            <sv-select [options]="categoryOptions()" [value]="categoryId()" (valueChange)="categoryId.set($event || ''); resetList()"
            ariaLabel="Kategoria" leadingIcon="categories" />
          </div>
          <div class="filter-field"><span>Sortowanie</span>
            <sv-select [options]="sortOptions" [value]="sort()" (valueChange)="sort.set($event || 'UPDATED'); resetList()" ariaLabel="Sortowanie" />
          </div>
          <div class="filter-field"><span>Stan magazynowy</span>
            <label>
              <input type="checkbox" role="switch" class="sv-switch" [ngModel]="lowStock()" (ngModelChange)="lowStock.set($event); resetList()" />
              Tylko niski stan
            </label>
          </div>
        </div>
      </div>
      <div class="filter-actions">
        @if (!filtersOpen()) {
          @if (categoryId()) {
            <button type="button" class="filter-tag" (click)="categoryId.set(''); resetList()"><span class="sr-only">Usuń filtr </span>
              <span class="truncate">{{ activeCategory() }}</span><svg [lucideIcon]="icons.close" [size]="14" aria-hidden="true" />
            </button>
          }
          @if (sort() !== 'UPDATED') {
            <button type="button" class="filter-tag" (click)="sort.set('UPDATED'); resetList()"><span class="sr-only">Usuń filtr </span>
              <span class="truncate">{{ activeSort() }}</span><svg [lucideIcon]="icons.close" [size]="14" aria-hidden="true" />
            </button>
          }
          @if (lowStock()) {
            <button type="button" class="filter-tag" (click)="lowStock.set(false); resetList()"><span class="sr-only">Usuń filtr </span>
              <span class="truncate">Tylko niski stan</span><svg [lucideIcon]="icons.close" [size]="14" aria-hidden="true" />
            </button>
          }
        }
        <sv-saved-views list="products" [current]="viewFilters()" (apply)="applyView($event)" />
        @if (filtersActive() || sort() !== 'UPDATED') {
          <button type="button" class="sv-link clear-list" (click)="resetFilters()">Wyczyść filtry i sortowanie</button>
        }
      </div>
      @if (selected().size > 0 && canWrite) {
        <div role="region" aria-label="Akcje na zaznaczonych" class="mx-5 mt-4 flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] bg-primary-soft px-4 py-2.5 text-[13px]">
          <span class="font-medium text-primary-strong">Na tej stronie zaznaczono: {{ selected().size }}</span>
          <button type="button" class="sv-link" [disabled]="busy()" (click)="clearSelection()">Odznacz wszystkie</button>
          <span class="flex-1"></span>
          <button sv-button size="sm" variant="secondary" [disabled]="busy()" (click)="openEdit('prices')">Zmień ceny</button>
          <button sv-button size="sm" variant="secondary" [disabled]="busy()" (click)="openEdit('stock')">Zmień stany</button>
          <button sv-button size="sm" variant="secondary" [disabled]="busy()" (click)="bulk('ACTIVATE')">Aktywuj</button>
          <button sv-button size="sm" variant="secondary" [disabled]="busy()" (click)="bulk('DRAFT')">Przenieś do szkiców</button>
          <button sv-button size="sm" variant="secondary" [disabled]="busy()" (click)="bulk('ARCHIVE')">Archiwizuj</button>
          <button sv-button size="sm" variant="danger" [disabled]="busy()" (click)="confirmDelete.set(true)">Usuń</button>
        </div>
      }

      @if (rows.isLoading() && !rows.value()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (rows.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać produktów. <button type="button" class="sv-link ml-2" (click)="rows.reload()">Spróbuj ponownie</button></sv-alert></div>
      } @else if (!rows.value()?.items?.length) {
        @if (filtersActive()) {
          <sv-empty-state icon="search" [illustration]="filteredEmpty().ill" [title]="filteredEmpty().title" [description]="filteredEmpty().text" />
        } @else {
          <sv-empty-state icon="products" illustration="products" title="Nie masz jeszcze produktów" [description]="canWrite ? 'Zacznij od nazwy produktu, ceny i zdjęcia.' : 'Tutaj zobaczysz produkty dodane do sklepu.'">
            @if (canWrite) {<a sv-button routerLink="nowy"><svg [lucideIcon]="icons.plus" />Dodaj produkt</a>}
          </sv-empty-state>
        }
      } @else {
        <div class="sv-table-scroll" svListKeys>
          <table class="sv-table sv-table--cards min-w-[860px]">
            <thead>
              <tr>
                @if (canWrite) {
                  <th scope="col" data-card="all"><label><input type="checkbox" class="sv-checkbox" [disabled]="busy()" aria-label="Zaznacz wszystkie na stronie"
                    [checked]="allSelected()" [indeterminate]="someSelected()" (change)="toggleAll($any($event.target).checked)" /><span>Zaznacz wszystkie na stronie</span></label></th>
                }
                <th scope="col">Produkt</th><th scope="col">Status</th><th scope="col" class="text-right">Stan</th>
                <th scope="col" class="text-right">Cena</th><th scope="col">Kategorie</th><th scope="col">Zmieniono</th>
                <th scope="col" class="w-12"><span class="sr-only">Akcje</span></th>
              </tr>
            </thead>
            <tbody>
              @for (p of rows.value()!.items; track p.id) {
                <tr class="cursor-pointer" data-row tabindex="0" (click)="open(p)">
                  @if (canWrite) {
                    <td data-card="select" (click)="$event.stopPropagation()"><label><input type="checkbox" class="sv-checkbox" [disabled]="busy()" [attr.aria-label]="'Zaznacz ' + p.name"
                      [checked]="selected().has(p.id)" (change)="toggle(p.id, $any($event.target).checked)" /></label></td>
                  }
                  <td data-card="full">
                    <div class="flex items-center gap-3">
                    <span class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-canvas text-ink-muted">
                      @if (p.thumbnailUrl) {<img [src]="p.thumbnailUrl" alt="" class="size-full object-cover" loading="lazy" />}
                      @else {<svg [lucideIcon]="icons.image" [size]="16" />}
                    </span>
                    <div class="min-w-0">
                    <a [routerLink]="[p.id]" class="font-medium text-ink hover:text-primary-strong" (click)="$event.stopPropagation()">{{ p.name }}</a>
                    <p class="text-[12px] text-ink-muted">
                      {{ p.variantCount > 1 ? p.variantCount + ' wariantów' : (p.sku || 'Bez SKU') }}@if (p.type === 'DIGITAL') { · cyfrowy}
                    </p>
                    </div>
                    </div>
                  </td>
                  <td><sv-badge [tone]="statusTone[p.status]">{{ statusLabels[p.status] }}</sv-badge></td>
                  <td class="whitespace-nowrap text-right tabular-nums">
                    @if (p.stock === null) {<span class="text-ink-muted">bez śledzenia</span>}
                    @else {
                      <span [class.text-danger-ink]="p.status === 'ACTIVE' && p.stock <= 0" [class.text-warning-ink]="p.status === 'ACTIVE' && p.lowStock && p.stock > 0"
                        [class.text-ink-muted]="p.status !== 'ACTIVE'">{{ p.stock }} szt.</span>
                    }
                  </td>
                  <td class="whitespace-nowrap text-right tabular-nums">{{ priceLabel(p) }}</td>
                  <td class="max-w-[220px] truncate text-ink-soft" data-card="hide">{{ p.categories.join(', ') || '—' }}</td>
                  <td class="whitespace-nowrap text-ink-muted" data-card="hide"><time [attr.datetime]="p.updatedAt" [title]="p.updatedAt | svDate">{{ p.updatedAt | svDate: 'relative' }}</time></td>
                  <td class="text-right" data-card="actions" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
                    <sv-menu floating [label]="'Akcje: ' + p.name" triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-hover hover:text-ink">
                      <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
                      <button sv-menu-item type="button" (click)="open(p)"><svg [lucideIcon]="icons.pencil" />Edytuj</button>
                      @if (canWrite) {
                        <button sv-menu-item type="button" (click)="editing.set({ kind: 'prices', ids: [p.id], name: p.name })"><svg [lucideIcon]="icons.discount" />Przeceń</button>
                        <button sv-menu-item type="button" (click)="duplicate(p)"><svg [lucideIcon]="icons.copy" />Duplikuj</button>
                        @if (p.status !== 'ACTIVE') {<button sv-menu-item type="button" (click)="rowAction(p, 'ACTIVATE')"><svg [lucideIcon]="icons.check" />Aktywuj</button>}
                        @if (p.status !== 'DRAFT') {<button sv-menu-item type="button" (click)="rowAction(p, 'DRAFT')"><svg [lucideIcon]="icons.pages" />Przenieś do szkiców</button>}
                        @if (p.status !== 'ARCHIVED') {<button sv-menu-item type="button" (click)="rowAction(p, 'ARCHIVE')"><svg [lucideIcon]="icons.archive" />Archiwizuj</button>}
                        <button sv-menu-item type="button" class="!text-danger-ink" (click)="deleting.set(p)"><svg [lucideIcon]="icons.trash" />Usuń</button>
                      }
                    </sv-menu>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <sv-pager [page]="page()" (pageChange)="clearSelection(); page.set($event)" [totalPages]="rows.value()?.totalPages ?? 1">{{ rangeLabel() }}<sv-list-keys-hint [select]="canWrite" /></sv-pager>
      }
    </sv-card>

    @if (editing(); as e) {
      <sv-bulk-edit [kind]="e.kind" [ids]="e.ids" [productName]="e.name ?? null" (closed)="editing.set(null)" (saved)="editSaved()" />
    }

    <sv-dialog heading="Usunąć zaznaczone produkty?" [open]="confirmDelete()" (closed)="confirmDelete.set(false)">
      Usuniętych produktów ({{ selected().size }}) nie da się przywrócić, razem z ich wariantami i historią stanów.
      <ul class="my-3 max-h-60 space-y-2 overflow-auto text-sm">
        @for (p of rows.value()?.items; track p.id) {
          @if (selected().has(p.id)) {<li class="flex items-center gap-3"><sv-product-photo [size]="36" [src]="p.thumbnailUrl" /><span class="min-w-0 break-words">{{ p.name }}</span></li>}
        }
      </ul>
      Jeśli chcesz tylko ukryć produkty, użyj archiwizacji.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" [disabled]="busy()" (click)="bulk('ARCHIVE')">Archiwizuj zamiast usuwać</button>
        <button sv-button variant="secondary" type="button" (click)="confirmDelete.set(false)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="bulk('DELETE')">Usuń na stałe</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Usunąć produkt?" [open]="!!deleting()" (closed)="deleting.set(null)">
      Produktu „{{ deleting()?.name }}” nie da się przywrócić, razem z jego wariantami i historią stanów.
      Jeśli chcesz go tylko ukryć, użyj archiwizacji.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="deleting.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="rowAction(deleting()!, 'DELETE')">Usuń na stałe</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class ProductsPage implements OnInit {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly statusLabels = PRODUCT_STATUS_LABELS;
  protected readonly statusTone = STATUS_TONE;
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');
  /** Optional `?kategoria=` (link from the categories page). */
  readonly kategoria = input<string>();

  protected readonly statusTabs: TabOption[] = [
    { id: 'ALL', label: 'Wszystkie' }, { id: 'ACTIVE', label: 'Aktywne' }, { id: 'DRAFT', label: 'Szkice' }, { id: 'ARCHIVED', label: 'Archiwum' },
  ];
  protected readonly sortOptions: SelectOption[] = [
    { value: 'UPDATED', label: 'Ostatnio zmienione' }, { value: 'NAME', label: 'Nazwa A–Z' },
    { value: 'PRICE', label: 'Cena rosnąco' }, { value: 'STOCK', label: 'Stan rosnąco' },
  ];

  protected readonly statusTab = signal('ALL');
  protected readonly query = signal('');
  protected readonly categoryId = signal('');
  protected readonly activeCategory = computed(() => this.categoryOptions().find(c => c.value === this.categoryId())?.label.trim());
  protected readonly activeSort = computed(() => this.sortOptions.find(o => o.value === this.sort())?.label);
  protected readonly filtersOpen = signal(false);
  protected readonly filterCount = computed(() => Number(this.statusTab() !== 'ALL') + Number(!!this.categoryId()) + Number(this.lowStock()) + Number(this.sort() !== 'UPDATED'));
  protected readonly sort = signal('UPDATED');
  protected readonly lowStock = signal(false);
  protected readonly page = signal(0);
  protected readonly selected = signal(new Set<string>());
  protected readonly confirmDelete = signal(false);
  protected readonly editing = signal<{ kind: BulkEditKind; ids: string[]; name?: string } | null>(null);
  protected readonly busy = signal(false);
  protected readonly exporting = signal(false);

  protected readonly stats = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.stats(params) });
  protected readonly categories = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.categories(params) });
  protected readonly rows = rxResource({
    params: () => ({
      tenant: this.ctx.tenantId(), q: this.query(), status: this.statusTab() === 'ALL' ? null : (this.statusTab() as ProductStatus),
      categoryId: this.categoryId() || null, lowStock: this.lowStock(), sort: this.sort(), page: this.page(),
    }),
    stream: ({ params }) => this.api.products(params.tenant, params),
  });

  protected readonly categoryOptions = computed<SelectOption[]>(() => [
    { value: '', label: 'Wszystkie kategorie' },
    ...(this.categories.value() ?? []).map((c) => ({ value: c.id, label: ' '.repeat(c.depth) + c.name })),
  ]);
  /** Empty list under a filter: the status tab (or "low stock") says what it is for; a search says "no results". */
  protected readonly filteredEmpty = computed<{ ill: IllustrationName; title: string; text: string }>(() => {
    if (this.query().trim() || this.categoryId()) return { ill: 'search', title: 'Brak wyników', text: 'Zmień wyszukiwaną frazę lub kategorię.' };
    if (this.lowStock()) return { ill: 'stock-ok', title: 'Stany w porządku', text: 'Żaden wariant nie spadł poniżej progu niskiego stanu.' };
    return ({
      ACTIVE: { ill: 'products-active', title: 'Brak aktywnych produktów', text: 'Aktywne produkty widzą klienci w sklepie. Opublikuj szkic, aby trafił do sprzedaży.' },
      DRAFT: { ill: 'products-draft', title: 'Brak szkiców', text: 'Szkic to produkt w przygotowaniu — klienci go nie widzą, dopóki go nie aktywujesz.' },
      ARCHIVED: { ill: 'products-archived', title: 'Archiwum jest puste', text: 'Tu trafiają produkty wycofane ze sprzedaży — zostają w historii zamówień i możesz je przywrócić.' },
    } as Record<string, { ill: IllustrationName; title: string; text: string }>)[this.statusTab()] ?? { ill: 'search', title: 'Brak wyników', text: 'Zmień filtry.' };
  });
  protected readonly filtersActive = computed(() => !!this.query().trim() || !!this.categoryId() || this.lowStock() || this.statusTab() !== 'ALL');
  protected readonly someSelected = computed(() =>
    !this.allSelected() && !!this.rows.value()?.items.some(row => this.selected().has(row.id)));

  protected readonly allSelected = computed(() => {
    const items = this.rows.value()?.items ?? [];
    return items.length > 0 && items.every((p) => this.selected().has(p.id));
  });
  protected readonly rangeLabel = computed(() => {
    const r = this.rows.value();
    if (!r || !r.totalItems) return '';
    const from = r.page * r.size + 1;
    return `${from}–${from + r.items.length - 1} z ${r.totalItems}`;
  });

  ngOnInit(): void {
    if (this.kategoria()) this.categoryId.set(this.kategoria()!);
  }

  /** An empty catalogue shows no row of zeros — the list's own empty state says what to do. */
  protected readonly showStats = computed(() => this.stats.isLoading() || (this.stats.value()?.products ?? 1) > 0);

  protected stat(key: 'products' | 'activeProducts' | 'lowStockVariants' | 'outOfStockVariants'): string | null {
    const s = this.stats.value();
    return s ? String(s[key]) : null;
  }

  protected priceLabel(p: ProductRow): string {
    return p.minPriceMinor === p.maxPriceMinor ? formatMoney(p.minPriceMinor, p.currency)
      : `${formatMoney(p.minPriceMinor, p.currency)} – ${formatMoney(p.maxPriceMinor, p.currency)}`;
  }

  protected setStatus(id: string): void {
    this.statusTab.set(id);
    this.resetList();
  }

  protected clearSelection(): void {
    this.confirmDelete.set(false);
    this.selected.set(new Set());
  }

  protected open(p: ProductRow): void {
    void this.router.navigate(['/sklep', this.ctx.tenantId(), 'produkty', p.id]);
  }

  protected resetList(): void {
    this.page.set(0);
    this.clearSelection();
  }

  /** The list's filters as a saved view stores them. */
  protected readonly viewFilters = computed(() => ({
    status: this.statusTab() === 'ALL' ? '' : this.statusTab(), category: this.categoryId(), lowStock: this.lowStock() ? 'true' : '',
    sort: this.sort() === 'UPDATED' ? '' : this.sort(), q: this.query(),
  }));

  protected applyView(f: Record<string, string>): void {
    this.statusTab.set(f['status'] || 'ALL');
    this.categoryId.set(f['category'] ?? '');
    this.lowStock.set(f['lowStock'] === 'true');
    this.sort.set(f['sort'] || 'UPDATED');
    this.query.set(f['q'] ?? '');
    this.resetList();
  }

  protected resetFilters(): void {
    this.query.set('');
    this.sort.set('UPDATED');
    this.categoryId.set('');
    this.statusTab.set('ALL');
    this.lowStock.set(false);
    this.resetList();
  }

  protected toggle(id: string, on: boolean): void {
    const next = new Set(this.selected());
    if (on) next.add(id); else next.delete(id);
    this.selected.set(next);
  }

  protected toggleAll(on: boolean): void {
    const next = new Set(this.selected());
    for (const p of this.rows.value()?.items ?? []) {
      if (on) next.add(p.id); else next.delete(p.id);
    }
    this.selected.set(next);
  }

  /** Prices or stock of the selected rows (only rows still on the page, like the other bulk actions). */
  protected openEdit(kind: BulkEditKind): void {
    const visible = (this.rows.value()?.items ?? []).filter(row => this.selected().has(row.id));
    if (this.rows.isLoading() || !visible.length || visible.length !== this.selected().size) {
      this.clearSelection();
      this.toast.error('Lista się zmieniła. Zaznacz produkty ponownie.');
      return;
    }
    this.editing.set({ kind, ids: visible.map(row => row.id) });
  }

  protected editSaved(): void {
    this.editing.set(null);
    this.selected.set(new Set());
    this.rows.reload();
    this.stats.reload();
  }

  protected async bulk(action: BulkAction): Promise<void> {
    if (this.busy() || !this.selected().size || (action === 'DELETE' && !this.confirmDelete())) return;
    const visible = (this.rows.value()?.items ?? []).filter(row => this.selected().has(row.id));
    if (this.rows.isLoading() || visible.length !== this.selected().size) {
      this.clearSelection();
      this.toast.error('Lista się zmieniła. Zaznacz produkty ponownie.');
      return;
    }
    this.busy.set(true);
    try {
      const r = await firstValueFrom(this.api.bulk(this.ctx.tenantId(), visible.map(row => row.id), action));
      const verb = { ACTIVATE: 'Aktywowano', DRAFT: 'Przeniesiono do szkiców', ARCHIVE: 'Zarchiwizowano', DELETE: 'Usunięto' }[action];
      this.toast.success(`${verb}: ${r.affected}.`);
      this.selected.set(new Set());
      this.confirmDelete.set(false);
      this.rows.reload();
      this.stats.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  /** One product from its row menu (the same server action as the bulk bar). */
  protected readonly deleting = signal<ProductRow | null>(null);

  protected async rowAction(p: ProductRow, action: BulkAction): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.bulk(this.ctx.tenantId(), [p.id], action));
      const verb = { ACTIVATE: 'Aktywowano', DRAFT: 'Przeniesiono do szkiców', ARCHIVE: 'Zarchiwizowano', DELETE: 'Usunięto' }[action];
      this.toast.success(`${verb}: ${p.name}.`);
      this.deleting.set(null);
      const next = new Set(this.selected());
      next.delete(p.id);
      this.selected.set(next);
      this.rows.reload();
      this.stats.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async duplicate(p: ProductRow): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const copy = await firstValueFrom(this.api.duplicateProduct(this.ctx.tenantId(), p.id));
      this.toast.success('Utworzono kopię jako szkic.');
      void this.router.navigate(['/sklep', this.ctx.tenantId(), 'produkty', copy.id]);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async exportCsv(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    try {
      const blob = await firstValueFrom(this.api.exportCsv(this.ctx.tenantId()));
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `produkty-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.exporting.set(false);
    }
  }
}
