import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { ApiError, PreferencesApi, type CatalogPreferences, type ListSort, type SaleBadge, type SoldOutDisplay } from '@shopivo/api-client';
import {
  AlertComponent, HasUnsavedChanges, LoadingComponent, SelectComponent, type SelectOption, ToastService, UnsavedBarComponent, rxResource,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store-context';
import {
  CommerceHeaderComponent, FieldRowComponent, SALE_BADGE_LABELS, SOLD_OUT_LABELS, SORT_LABELS, SettingsCardComponent, SwitchRowComponent,
} from './commerce-ui';

const SORTS: { id: ListSort; hint: string }[] = [
  { id: 'NEWEST', hint: 'Ostatnio opublikowane na początku (domyślne).' },
  { id: 'BESTSELLERS', hint: 'Najwięcej sprzedanych sztuk w ostatnich 90 dniach.' },
  { id: 'PRICE_ASC', hint: 'Od najtańszych.' },
  { id: 'PRICE_DESC', hint: 'Od najdroższych.' },
  { id: 'NAME', hint: 'Alfabetycznie.' },
];

const SOLD_OUT: { id: SoldOutDisplay; hint: string }[] = [
  { id: 'SHOW', hint: 'Na listach jak pozostałe produkty.' },
  { id: 'LAST', hint: 'Na listach, ale za dostępnymi produktami.' },
  { id: 'HIDE', hint: 'Nie pojawiają się na listach ani w wyszukiwarce.' },
];

/** Ustawienia → Sklep i zakupy → Katalog: how product lists look and which labels cards carry. */
@Component({
  selector: 'sv-commerce-catalog-page',
  imports: [CommerceHeaderComponent, SettingsCardComponent, FieldRowComponent, SwitchRowComponent, SelectComponent, UnsavedBarComponent,
    AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-commerce-header title="Katalog i listy produktów"
      description="Kolejność produktów w kategoriach i wyszukiwarce, długość strony listy oraz etykiety na kartach produktów." />
    @if (!canEdit) {<sv-alert class="mt-4 block max-w-3xl">Twoja rola pozwala tylko na podgląd tych ustawień.</sv-alert>}

    @if (prefs.isLoading() && !draft()) {
      <div class="mt-6 max-w-3xl"><sv-loading variant="form" /></div>
    } @else if (prefs.error() && !draft()) {
      <sv-alert tone="error" class="mt-6 block max-w-3xl">Nie udało się wczytać ustawień katalogu.</sv-alert>
    } @else if (draft(); as d) {
      <div class="mt-6 grid max-w-3xl gap-5">
        <sv-settings-card id="c-lists" title="Listy produktów"
          description="Jak sklep układa produkty w kategoriach i wynikach wyszukiwania, dopóki klient sam nie zmieni sortowania.">
          <sv-field-row label="Domyślne sortowanie" for="defaultSort" hint="Klient może je zmienić na liście produktów.">
            <sv-select inputId="defaultSort" [options]="sortOptions" [disabled]="!canEdit"
              [value]="d.defaultSort" (valueChange)="patch({ defaultSort: $any($event) })" />
          </sv-field-row>
          <sv-field-row label="Produktów na stronie" for="pageSize" hint="Dalsze produkty są na kolejnych stronach listy.">
            <sv-select inputId="pageSize" [options]="pageSizes" [disabled]="!canEdit"
              [value]="'' + d.pageSize" (valueChange)="patch({ pageSize: +($event ?? 24) })" />
          </sv-field-row>
          <sv-field-row label="Wyprzedane produkty" for="soldOut"
            hint="Gdy żaden wariant nie ma stanu. Strona produktu zawsze się otwiera — zmienia się tylko miejsce na listach.">
            <sv-select inputId="soldOut" [options]="soldOutOptions" [disabled]="!canEdit"
              [value]="d.soldOut" (valueChange)="patch({ soldOut: $any($event) })" />
          </sv-field-row>
        </sv-settings-card>

        <sv-settings-card id="c-badges" title="Etykiety na kartach produktów"
          description="Krótkie oznaczenia na zdjęciu produktu. Kolory i kształt etykiet dopasowuje szablon sklepu.">
          <sv-switch-row label="Nowość" hint="Oznacza produkty opublikowane w ostatnich dniach." [disabled]="!canEdit"
            [checked]="d.newBadgeDays > 0" (checkedChange)="patch({ newBadgeDays: $event ? 30 : 0 })">
            <div class="flex flex-wrap items-center gap-3">
              <label for="newDays" class="text-[13px] text-ink-soft">Pokazuj przez</label>
              <sv-select class="w-40" inputId="newDays" size="sm" [options]="newDays" [disabled]="!canEdit"
                [value]="'' + d.newBadgeDays" (valueChange)="patch({ newBadgeDays: +($event ?? 30) })" />
              <span class="text-[13px] text-ink-soft">od publikacji</span>
            </div>
          </sv-switch-row>
          <sv-switch-row label="Ostatnie sztuki" hint="Gdy zostało niewiele sztuk na stanie." [disabled]="!canEdit"
            [checked]="d.lowStockBadge > 0" (checkedChange)="patch({ lowStockBadge: $event ? 3 : 0, showStockCount: $event && d.showStockCount })">
            <div class="flex flex-wrap items-center gap-3">
              <label for="lowStock" class="text-[13px] text-ink-soft">Pokazuj przy</label>
              <input id="lowStock" type="number" min="1" max="20" class="sv-input !h-8 !w-20 !text-[13px]" [disabled]="!canEdit"
                [value]="d.lowStockBadge" (input)="patch({ lowStockBadge: clamp($any($event.target).valueAsNumber, 1, 20) })" />
              <span class="text-[13px] text-ink-soft">szt. lub mniej</span>
            </div>
            <label class="mt-3 flex cursor-pointer items-center gap-2.5 text-[13px] text-ink">
              <input type="checkbox" class="sv-checkbox" [disabled]="!canEdit" [checked]="d.showStockCount"
                (change)="patch({ showStockCount: $any($event.target).checked })" />
              Na stronie produktu podawaj dokładną liczbę sztuk
            </label>
          </sv-switch-row>
          <sv-field-row label="Promocja" for="saleBadge" hint="Oznaczenie produktów w obniżonej cenie.">
            <sv-select inputId="saleBadge" [options]="saleBadges" [disabled]="!canEdit"
              [value]="d.saleBadge" (valueChange)="patch({ saleBadge: $any($event) })" />
          </sv-field-row>
          <sv-switch-row label="Gwiazdki z ocen" [disabled]="!canEdit" [checked]="d.cardRatings" (checkedChange)="patch({ cardRatings: $event })"
            hint="Średnia ocena i liczba opinii pod nazwą produktu. Tylko przy produktach, które mają opinie." />
        </sv-settings-card>

        <sv-settings-card id="c-sold" title="Popularność produktu"
          description="Prawdziwa liczba zamówień przy przycisku „Dodaj do koszyka” — pokazuje, że inni kupują.">
          <sv-switch-row label="„Zamówiono N razy w ostatnich 30 dniach”" [disabled]="!canEdit"
            hint="Liczymy zamówienia z tym produktem z ostatnich 30 dni, bez anulowanych. Pod progiem informacja się nie pokazuje."
            [checked]="d.soldCountMin > 0" (checkedChange)="patch({ soldCountMin: $event ? 5 : 0 })">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-[13px] text-ink-soft">Pokazuj od</span>
              <div class="w-44"><sv-select inputId="soldMin" [options]="soldMins" [disabled]="!canEdit"
                [value]="'' + d.soldCountMin" (valueChange)="patch({ soldCountMin: +($event ?? 5) })" /></div>
            </div>
          </sv-switch-row>
        </sv-settings-card>

        <sv-settings-card id="c-share" title="Udostępnianie produktu"
          description="Klienci polecają produkty znajomym — to darmowy ruch do sklepu.">
          <sv-switch-row label="Przyciski „Udostępnij” na stronie produktu" [disabled]="!canEdit"
            [checked]="d.shareButtons" (checkedChange)="patch({ shareButtons: $event })"
            hint="Facebook, Pinterest, WhatsApp, X, e-mail i „Kopiuj link”, pod przyciskiem „Dodaj do koszyka”. Przy udostępnieniu pokazuje się główne zdjęcie produktu." />
        </sv-settings-card>

        <sv-settings-card id="c-notify" title="Powiadom mnie, gdy wróci"
          description="Przy wyprzedanym produkcie klient zostawia e-mail. Gdy towar wróci, dostaje jedną wiadomość z linkiem do produktu.">
          <sv-switch-row label="Formularz przy wyprzedanych produktach" [disabled]="!canEdit"
            [checked]="d.backInStock" (checkedChange)="patch({ backInStock: $event })"
            hint="Wiadomość wychodzi w ciągu kilku minut od uzupełnienia stanu, niezależnie od tego, czy zmienisz go ręcznie, przez import czy integrację. Listę oczekujących znajdziesz w Magazynie." />
        </sv-settings-card>

        <sv-settings-card id="c-together" title="Często kupowane razem"
          description="Na stronie produktu klient widzi, co inni kupowali razem z nim, i dodaje to jednym kliknięciem.">
          <sv-switch-row label="Pokazuj „Często kupowane razem”" [disabled]="!canEdit"
            [checked]="d.boughtTogether" (checkedChange)="patch({ boughtTogether: $event })"
            hint="Do 3 produktów z prawdziwych zamówień Twojego sklepu z ostatnich 12 miesięcy, tylko dostępnych. Przy produkcie, którego nikt jeszcze nie kupił z innymi, sekcja się nie pokazuje." />
        </sv-settings-card>
      </div>

      <sv-unsaved-bar [dirty]="dirty()" [saving]="saving()" (save)="save()" (discard)="reset()" />
    }
  `,
})
export class CommerceCatalogPage implements HasUnsavedChanges {
  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(PreferencesApi);
  private readonly toast = inject(ToastService);
  protected readonly canEdit = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly sortOptions: SelectOption[] = SORTS.map((o) => ({ value: o.id, label: SORT_LABELS[o.id], description: o.hint }));
  protected readonly pageSizes: SelectOption[] = [12, 24, 36, 48].map((n) => ({ value: String(n), label: `${n} produktów` }));
  protected readonly soldOutOptions: SelectOption[] = SOLD_OUT.map((o) => ({ value: o.id, label: SOLD_OUT_LABELS[o.id], description: o.hint }));
  protected readonly newDays: SelectOption[] = [7, 14, 30, 60].map((n) => ({ value: String(n), label: `${n} dni` }));
  protected readonly soldMins: SelectOption[] = [3, 5, 10, 25].map((n) => ({ value: String(n), label: `${n} zamówień` }));
  protected readonly saleBadges: SelectOption[] = (['PERCENT', 'AMOUNT', 'TEXT', 'OFF'] as SaleBadge[])
    .map((v) => ({ value: v, label: SALE_BADGE_LABELS[v] }));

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
