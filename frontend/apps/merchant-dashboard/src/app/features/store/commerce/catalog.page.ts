import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, PreferencesApi, type CatalogPreferences, type ListSort, type SaleBadge } from '@shopivo/api-client';
import { AlertComponent, HasUnsavedChanges, LoadingComponent, ToastService, UnsavedBarComponent, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store-context';
import { SoldOutSettingComponent } from '../../catalog/sold-out-setting';
import { COMMERCE_STYLES, CommerceHeaderComponent, SORT_LABELS, SegmentedComponent, SwitchRowComponent } from './commerce-ui';

const SORTS: { id: ListSort; hint: string }[] = [
  { id: 'NEWEST', hint: 'Ostatnio dodane i opublikowane na początku.' },
  { id: 'BESTSELLERS', hint: 'Najwięcej sprzedanych sztuk w ostatnich 90 dniach.' },
  { id: 'PRICE_ASC', hint: 'Od najtańszych.' },
  { id: 'PRICE_DESC', hint: 'Od najdroższych.' },
  { id: 'NAME', hint: 'Alfabetycznie.' },
];

/** Ustawienia → Sklep i zakupy → Katalog: how product lists look and which labels cards carry. */
@Component({
  selector: 'sv-commerce-catalog-page',
  imports: [LucideDynamicIcon, CommerceHeaderComponent, SegmentedComponent, SwitchRowComponent, SoldOutSettingComponent, UnsavedBarComponent,
    AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-commerce-header title="Katalog i listy produktów"
      description="Kolejność produktów w kategoriach i wyszukiwarce, długość strony listy oraz etykiety na kartach produktów." />
    @if (!canEdit) {<sv-alert class="mt-4">Twoja rola pozwala tylko na podgląd tych ustawień.</sv-alert>}

    @if (prefs.isLoading() && !draft()) {
      <div class="mt-6"><sv-loading variant="form" /></div>
    } @else if (prefs.error() && !draft()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać ustawień katalogu.</sv-alert>
    } @else if (draft(); as d) {
      <section class="settings-row" aria-labelledby="c-order">
        <div>
          <h2 id="c-order" class="settings-h">Kolejność na listach</h2>
          <p class="settings-p">Tak sklep układa produkty w kategoriach i wynikach wyszukiwania, dopóki klient sam nie wybierze sortowania.</p>
        </div>
        <div class="sv-card overflow-hidden">
          <div role="radiogroup" aria-label="Domyślne sortowanie" class="divide-y divide-line">
            @for (o of sorts; track o.id) {
              @let on = d.defaultSort === o.id;
              <label class="flex cursor-pointer items-center gap-3 px-5 py-3 transition-colors hover:bg-hover has-[:focus-visible]:bg-hover"
                [class.bg-primary-soft]="on" [class.pointer-events-none]="!canEdit">
                <input type="radio" name="defaultSort" class="sv-radio !mt-0" [checked]="on" [disabled]="!canEdit" (change)="patch({ defaultSort: o.id })" />
                <span class="min-w-0 flex-1">
                  <span class="block text-[13.5px] font-medium text-ink">{{ sortLabels[o.id] }}</span>
                  <span class="block text-[12.5px] text-ink-muted">{{ o.hint }}</span>
                </span>
                @if (o.id === 'NEWEST') {<span class="settings-pill">Domyślne Sklepo</span>}
              </label>
            }
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/60 px-5 py-4">
            <div>
              <p class="text-[13.5px] font-medium text-ink">Produktów na stronie</p>
              <p class="text-[12.5px] text-ink-muted">Dalsze produkty klient zobaczy na kolejnych stronach listy.</p>
            </div>
            <sv-segmented name="pageSize" ariaLabel="Produktów na stronie" [options]="pageSizes" [disabled]="!canEdit"
              [value]="d.pageSize" (valueChange)="patch({ pageSize: $event })" />
          </div>
        </div>
      </section>

      <section class="settings-row" aria-labelledby="c-soldout">
        <div>
          <h2 id="c-soldout" class="settings-h">Wyprzedane produkty</h2>
          <p class="settings-p">Produkt jest wyprzedany, gdy żaden wariant nie ma stanu i nie przyjmujesz zamówień na brak.
            Jego strona zawsze się otwiera — zmienia się tylko miejsce na listach.</p>
        </div>
        <sv-sold-out-setting [value]="d.soldOut" (valueChange)="patch({ soldOut: $event })" [disabled]="!canEdit" />
      </section>

      <section class="settings-row" aria-labelledby="c-badges">
        <div>
          <h2 id="c-badges" class="settings-h">Etykiety na kartach</h2>
          <p class="settings-p">Krótkie oznaczenia w rogu zdjęcia, które pomagają klientom zauważyć nowości, promocje i kończące się produkty.</p>
        </div>
        <div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_15rem]">
          <div class="sv-card overflow-hidden">
            <sv-switch-row label="Nowość" hint="Oznacza produkty opublikowane w ostatnich dniach." [disabled]="!canEdit"
              [checked]="d.newBadgeDays > 0" (checkedChange)="patch({ newBadgeDays: $event ? 30 : 0 })">
              <sv-segmented name="newDays" ariaLabel="Jak długo produkt jest nowością" [options]="newDays" [disabled]="!canEdit"
                [value]="d.newBadgeDays" (valueChange)="patch({ newBadgeDays: $event })" />
            </sv-switch-row>
            <sv-switch-row label="Ostatnie sztuki" hint="Gdy zostało niewiele sztuk — zachęca do zakupu, zanim produkt zniknie." [disabled]="!canEdit"
              [checked]="d.lowStockBadge > 0" (checkedChange)="patch({ lowStockBadge: $event ? 3 : 0, showStockCount: $event && d.showStockCount })">
              <div class="flex flex-wrap items-center gap-3">
                <label for="lowStock" class="text-[13px] text-ink-soft">Pokazuj przy</label>
                <span class="inline-flex items-center gap-2">
                  <input id="lowStock" type="number" min="1" max="20" class="sv-input !w-20" [disabled]="!canEdit"
                    [value]="d.lowStockBadge" (input)="patch({ lowStockBadge: clamp($any($event.target).valueAsNumber, 1, 20) })" />
                  <span class="text-[13px] text-ink-soft">szt. lub mniej</span>
                </span>
              </div>
              <label class="mt-3 flex cursor-pointer items-center gap-2.5 text-[13px] text-ink">
                <input type="checkbox" class="sv-checkbox" [disabled]="!canEdit" [checked]="d.showStockCount"
                  (change)="patch({ showStockCount: $any($event.target).checked })" />
                Na stronie produktu podawaj dokładną liczbę („w magazynie: 2 szt.”)
              </label>
            </sv-switch-row>
            <div class="px-5 py-4">
              <p class="text-[13.5px] font-medium text-ink">Promocja</p>
              <p class="mt-0.5 text-[12.5px] text-ink-muted">Jak oznaczać produkty w obniżonej cenie.</p>
              <div class="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Etykieta promocji">
                @for (b of saleBadges; track b.id) {
                  @let on = d.saleBadge === b.id;
                  <label class="relative flex cursor-pointer flex-col items-center gap-2 rounded-[10px] border px-2 py-3 text-center transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-ring"
                    [class]="on ? 'border-primary bg-primary-soft' : 'border-line hover:border-line-strong'" [class.pointer-events-none]="!canEdit">
                    <input type="radio" name="saleBadge" class="sr-only" [checked]="on" [disabled]="!canEdit" (change)="patch({ saleBadge: b.id })" />
                    <span class="grid h-6 place-items-center">
                      @if (b.chip) {<span class="rounded-[4px] bg-[#C8372D] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white">{{ b.chip }}</span>}
                      @else {<span class="text-[12px] text-ink-muted">—</span>}
                    </span>
                    <span class="text-[12px] font-medium text-ink">{{ b.label }}</span>
                  </label>
                }
              </div>
            </div>
          </div>

          <figure class="sv-card h-max p-4" aria-label="Podgląd karty produktu">
            <figcaption class="flex items-center justify-between text-[12px] font-medium text-ink-muted">Podgląd karty
              <svg [lucideIcon]="icons.eye" [size]="14" /></figcaption>
            <div class="mt-3 overflow-hidden rounded-[10px] border border-line bg-white">
              <div class="relative aspect-[4/5] bg-[linear-gradient(135deg,#EEF0EA,#E2E5DD)]">
                <div class="absolute left-2 top-2 flex flex-col items-start gap-1">
                  @if (d.newBadgeDays > 0) {<span class="rounded-[4px] bg-ink px-1.5 py-0.5 text-[10.5px] font-semibold text-white">Nowość</span>}
                  @if (saleChip(); as chip) {<span class="rounded-[4px] bg-[#C8372D] px-1.5 py-0.5 text-[10.5px] font-semibold text-white">{{ chip }}</span>}
                </div>
                @if (d.lowStockBadge > 0) {
                  <span class="absolute bottom-2 left-2 rounded-full bg-white/95 px-2 py-0.5 text-[10.5px] font-medium text-[#9A5B00] shadow-sm">Ostatnie sztuki</span>
                }
                <svg [lucideIcon]="icons.image" [size]="28" class="absolute inset-0 m-auto text-[#C5CABF]" />
              </div>
              <div class="space-y-1.5 p-3">
                <span class="block h-2 w-3/4 rounded-full bg-line-strong/70"></span>
                <span class="flex items-baseline gap-2 text-[12.5px]">
                  <b [class]="d.saleBadge !== 'OFF' ? 'font-semibold text-[#C8372D]' : 'font-semibold text-ink'">120,00 zł</b>
                  <s class="text-[11px] text-ink-muted">150,00 zł</s>
                </span>
              </div>
            </div>
            <p class="mt-3 text-[11.5px] leading-snug text-ink-muted">Schemat — kolory i kształt etykiet dopasowuje szablon sklepu.</p>
          </figure>
        </div>
      </section>

      <sv-unsaved-bar [dirty]="dirty()" [saving]="saving()" (save)="save()" (discard)="reset()" />
    }
  `,
  styles: COMMERCE_STYLES,
})
export class CommerceCatalogPage implements HasUnsavedChanges {
  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected readonly ctx = inject(StoreContext);
  protected readonly icons = icons;
  private readonly api = inject(PreferencesApi);
  private readonly toast = inject(ToastService);
  protected readonly canEdit = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly sorts = SORTS;
  protected readonly sortLabels = SORT_LABELS;
  protected readonly pageSizes = [12, 24, 36, 48].map((n) => ({ value: n, label: String(n) }));
  protected readonly newDays = [7, 14, 30, 60].map((n) => ({ value: n, label: `${n} dni` }));
  protected readonly saleBadges: { id: SaleBadge; label: string; chip: string | null }[] = [
    { id: 'PERCENT', label: 'Procent', chip: '−20%' },
    { id: 'AMOUNT', label: 'Kwota', chip: '−30 zł' },
    { id: 'TEXT', label: 'Napis', chip: 'Promocja' },
    { id: 'OFF', label: 'Bez etykiety', chip: null },
  ];

  protected readonly prefs = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.preferences(params) });
  private readonly saved = signal<CatalogPreferences | null>(null);
  protected readonly draft = signal<CatalogPreferences | null>(null);
  protected readonly saving = signal(false);
  private readonly sync = effect(() => {
    const v = this.prefs.value();
    if (v) {
      this.saved.set(v.catalog);
      this.draft.set({ ...v.catalog });
    }
  });
  protected readonly dirty = computed(() => this.canEdit && JSON.stringify(this.draft()) !== JSON.stringify(this.saved()));
  protected readonly saleChip = computed(() => this.saleBadges.find((b) => b.id === this.draft()?.saleBadge)?.chip ?? null);

  protected patch(change: Partial<CatalogPreferences>): void {
    this.draft.update((d) => (d ? { ...d, ...change } : d));
  }

  protected clamp(n: number, min: number, max: number): number {
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : min;
  }

  protected reset(): void {
    const s = this.saved();
    if (s) this.draft.set({ ...s });
  }

  protected async save(): Promise<void> {
    const d = this.draft();
    if (!d) return;
    this.saving.set(true);
    try {
      const v = await firstValueFrom(this.api.saveCatalog(this.ctx.tenantId(), d));
      this.saved.set(v.catalog);
      this.draft.set({ ...v.catalog });
      this.toast.success('Zapisano ustawienia katalogu.');
    } catch (e) {
      this.toast.error(e instanceof ApiError ? e.message : 'Nie udało się zapisać ustawień.');
    } finally {
      this.saving.set(false);
    }
  }
}
