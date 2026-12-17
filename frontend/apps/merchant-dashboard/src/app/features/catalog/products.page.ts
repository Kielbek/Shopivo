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
  LoadingComponent, PageHeaderComponent, SelectComponent, SelectOption, StatCardComponent, TabOption, TabsComponent,
  ToastService, formatMoney, icons, MenuComponent, MenuItemComponent, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

const STATUS_TONE: Record<ProductStatus, BadgeTone> = { ACTIVE: 'success', DRAFT: 'neutral', ARCHIVED: 'warning' };
type BulkAction = 'ACTIVATE' | 'DRAFT' | 'ARCHIVE' | 'DELETE';

@Component({
  selector: 'sv-products-page',
  imports: [MenuComponent, MenuItemComponent, PagerComponent, ListKeysDirective, ListKeysHintComponent, SectionTabsComponent, FormsModule, RouterLink, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent,
    AlertComponent, LoadingComponent, EmptyStateComponent, TabsComponent, SelectComponent, DialogComponent, StatCardComponent,
    DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Produkty" description="Katalog sklepu: produkty, warianty, ceny i stany magazynowe.">
      <button sv-button variant="secondary" [loading]="exporting()" (click)="exportCsv()"><svg [lucideIcon]="icons.download" />Eksportuj CSV</button>
      @if (canWrite) {
        <a sv-button variant="secondary" routerLink="import"><svg [lucideIcon]="icons.upload" />Importuj CSV</a>
        <a sv-button routerLink="nowy"><svg [lucideIcon]="icons.plus" />Dodaj produkt</a>
      }
    </sv-page-header>
    <sv-section-tabs section="produkty" />

    @if (showStats()) {
    <div class="mt-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <sv-stat-card [loading]="stats.isLoading()" label="Produkty" icon="products" tone="blue" [value]="stat('products')" caption="Bez zarchiwizowanych" />
      <sv-stat-card [loading]="stats.isLoading()" label="Aktywne" icon="success" tone="green" [value]="stat('activeProducts')" caption="Widoczne w sklepie" />
      <sv-stat-card [loading]="stats.isLoading()" label="Niski stan" icon="inventory" tone="orange" [value]="stat('lowStockVariants')" caption="Aktywne produkty do uzupełnienia" />
      <sv-stat-card [loading]="stats.isLoading()" label="Brak w magazynie" icon="alert" tone="coral" [value]="stat('outOfStockVariants')" caption="Aktywne produkty niedostępne" />
    </div>
    }

    <sv-card class="mt-4" [flush]="true">
      <div class="flex flex-col gap-3 px-5 pt-5">
        <sv-tabs label="Status produktów" [panels]="false" [tabs]="statusTabs" [active]="statusTab()" (activeChange)="setStatus($event)" />
        <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div class="relative lg:w-80">
            <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input class="sv-input pl-9" type="search" placeholder="Nazwa, SKU lub EAN…" aria-label="Szukaj produktów"
              [ngModel]="query()" (ngModelChange)="query.set($event); page.set(0); clearSelection()" />
          </div>
          <sv-select class="lg:w-60" [options]="categoryOptions()" [value]="categoryId()" (valueChange)="categoryId.set($event || ''); page.set(0); clearSelection()"
            ariaLabel="Kategoria" leadingIcon="categories" />
          <sv-select class="lg:w-52" [options]="sortOptions" [value]="sort()" (valueChange)="sort.set($event || 'UPDATED'); page.set(0); clearSelection()" ariaLabel="Sortowanie" />
          <label class="flex items-center gap-2.5 text-[13px] text-ink lg:ml-auto">
            <input type="checkbox" role="switch" class="sv-switch" [ngModel]="lowStock()" (ngModelChange)="lowStock.set($event); page.set(0); clearSelection()" />
            Tylko niski stan
          </label>
        </div>
      </div>

      @if (filtersActive()) {
        <div class="px-5 pt-3"><button type="button" class="sv-link text-[13px]" (click)="clearFilters()">Wyczyść filtry</button></div>
      }
      @if (selected().size > 0 && canWrite) {
        <div class="mx-5 mt-4 flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] bg-primary-soft px-4 py-2.5 text-[13px]">
          <span class="font-medium text-primary-strong">Zaznaczono: {{ selected().size }}</span>
          <button type="button" class="sv-link" (click)="clearSelection()">Odznacz</button>
          <span class="flex-1"></span>
          <button sv-button size="sm" variant="secondary" (click)="bulk('ACTIVATE')">Aktywuj</button>
          <button sv-button size="sm" variant="secondary" (click)="bulk('DRAFT')">Przenieś do szkiców</button>
          <button sv-button size="sm" variant="secondary" (click)="bulk('ARCHIVE')">Archiwizuj</button>
          <button sv-button size="sm" variant="danger" (click)="confirmDelete.set(true)">Usuń</button>
        </div>
      }

      @if (rows.isLoading() && !rows.value()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (rows.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać produktów.</sv-alert><button sv-button variant="secondary" class="mt-3" (click)="rows.reload()">Spróbuj ponownie</button></div>
      } @else if (!rows.value()?.items?.length) {
        @if (filtersActive()) {
          <sv-empty-state icon="search" [illustration]="filteredEmpty().ill" [title]="filteredEmpty().title" [description]="filteredEmpty().text">@if (filtersActive()) {<button sv-button variant="secondary" (click)="clearFilters()">Wyczyść filtry</button>}</sv-empty-state>
        } @else {
          <sv-empty-state icon="products" illustration="products" title="Nie masz jeszcze produktów" description="Dodaj pierwszy produkt — z wariantami, cenami i stanem magazynu.">
            @if (canWrite) {<a sv-button routerLink="nowy" class="mt-4"><svg [lucideIcon]="icons.plus" />Dodaj produkt</a>}
          </sv-empty-state>
        }
      } @else {
        <div class="sv-table-scroll mx-5 my-3" svListKeys>
          <table class="sv-table sv-table--cards min-w-[860px]">
            <thead>
              <tr>
                @if (canWrite) {
                  <th scope="col" class="w-10"><input type="checkbox" class="sv-checkbox" aria-label="Zaznacz wszystkie na stronie"
                    [checked]="allSelected()" [indeterminate]="selected().size > 0 && !allSelected()" (change)="toggleAll($any($event.target).checked)" /></th>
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
                    <td data-card="select" (click)="$event.stopPropagation()"><input type="checkbox" class="sv-checkbox" [attr.aria-label]="'Zaznacz ' + p.name"
                      [checked]="selected().has(p.id)" (change)="toggle(p.id, $any($event.target).checked)" /></td>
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
                    @if (p.stock === null) {<span class="text-ink-muted">nie śledzony</span>}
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
        <sv-pager [page]="page()" (pageChange)="page.set($event); clearSelection()" [totalPages]="rows.value()?.totalPages ?? 1">{{ rangeLabel() }}<sv-list-keys-hint [select]="canWrite" /></sv-pager>
      }
    </sv-card>

    <sv-dialog heading="Usunąć zaznaczone produkty?" [open]="confirmDelete()" (closed)="confirmDelete.set(false)">
      Usuniętych produktów ({{ selected().size }}) nie da się przywrócić, razem z ich wariantami i historią stanów.
      Jeśli chcesz tylko ukryć produkty, użyj archiwizacji.
      <ng-container dialog-actions>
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
  protected readonly sort = signal('UPDATED');
  protected readonly lowStock = signal(false);
  protected readonly page = signal(0);
  protected readonly selected = signal(new Set<string>());
  protected readonly confirmDelete = signal(false);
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
    this.page.set(0);
    this.selected.set(new Set());
  }

  protected open(p: ProductRow): void {
    void this.router.navigate(['/sklep', this.ctx.tenantId(), 'produkty', p.id]);
  }

  protected clearSelection(): void { this.selected.set(new Set()); }

  protected clearFilters(): void {
    this.query.set(''); this.categoryId.set(''); this.lowStock.set(false); this.statusTab.set('ALL');
    this.page.set(0);
    this.selected.set(new Set());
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

  protected async bulk(action: BulkAction): Promise<void> {
    this.busy.set(true);
    try {
      const r = await firstValueFrom(this.api.bulk(this.ctx.tenantId(), [...this.selected()], action));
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
