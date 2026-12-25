import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, LanguagesApi, StorefrontAdminApi, type CategoryTranslation, type StorePhrase } from '@shopivo/api-client';
import {
  AlertComponent, ButtonComponent, EditHeaderComponent, LoadingComponent, PagerComponent, TabsComponent, ToastService, icons, plural, rxResource,
  type TabOption,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { openLanguagePreview } from './languages.page';
import { LANGUAGE_LABELS, NATIVE_NAMES, cleanPhrases, languageTitle, progressPercent } from './languages';
import { StoreContext } from './store-context';

type View = 'produkty' | 'kategorie' | 'teksty';

/**
 * Ustawienia → Języki → (language): everything the merchant translates into one language. Products are listed with
 * their translation status and open in the product editor; categories and the store's own texts are edited here.
 */
@Component({
  selector: 'sv-language-detail-page',
  imports: [FormsModule, RouterLink, LucideDynamicIcon, EditHeaderComponent, ButtonComponent, AlertComponent, LoadingComponent, PagerComponent, TabsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'ustawienia', 'jezyki']" parent="Języki" icon="domains" [title]="title()">
      @if (entry()) {
        <ng-container ngProjectAs="[edit-actions]">
          <button sv-button variant="secondary" size="sm" type="button" (click)="preview()"><svg [lucideIcon]="icons.monitor" />Podgląd</button>
          @if (canWrite) {
            @if (entry()!.published) {
              <button sv-button variant="secondary" size="sm" type="button" [disabled]="busy()" (click)="publish(false)">Ukryj przed klientami</button>
            } @else {
              <button sv-button size="sm" type="button" [disabled]="busy()" (click)="publish(true)">Opublikuj</button>
            }
          }
        </ng-container>
      }
    </sv-edit-header>

    @if (settings.isLoading() && !settings.hasValue()) {
      <div class="mt-6"><sv-loading variant="form" /></div>
    } @else if (settings.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać języków sklepu.</sv-alert>
    } @else if (!entry()) {
      <sv-alert tone="info" class="mt-6">Sklep nie ma tego języka. <a class="font-medium underline" [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'jezyki']">Wróć do języków</a>, żeby go dodać.</sv-alert>
    } @else {
      <p class="mt-2 max-w-2xl text-[13.5px] text-ink-soft">
        @if (entry()!.published) {
          Klienci widzą sklep w tym języku pod adresem /{{ language() }}/ ({{ nativeName() }}). Zmiany w tłumaczeniach są widoczne od razu.
        } @else {
          Ten język jest ukryty: klienci go nie widzą. Przetłumacz produkty, kategorie i własne teksty, sprawdź sklep w podglądzie i opublikuj.
        }
      </p>

      <div class="mt-6 grid max-w-4xl gap-5">
        @if (progress.value(); as p) {
          <dl class="sv-card grid grid-cols-3 divide-x divide-line">
            <div class="px-5 py-4"><dt class="text-[12.5px] text-ink-muted">Produkty</dt>
              <dd class="mt-0.5 text-[18px] font-semibold tabular-nums text-ink">{{ p.productsTranslated }}<span class="text-[13px] font-normal text-ink-muted"> z {{ p.products }}</span></dd></div>
            <div class="px-5 py-4"><dt class="text-[12.5px] text-ink-muted">Kategorie</dt>
              <dd class="mt-0.5 text-[18px] font-semibold tabular-nums text-ink">{{ p.categoriesTranslated }}<span class="text-[13px] font-normal text-ink-muted"> z {{ p.categories }}</span></dd></div>
            <div class="px-5 py-4"><dt class="text-[12.5px] text-ink-muted">Własne teksty</dt>
              <dd class="mt-0.5 text-[18px] font-semibold tabular-nums text-ink">{{ p.phrases }}</dd></div>
          </dl>
        }

        <sv-tabs label="Co tłumaczysz" [tabs]="tabs()" [(active)]="view" />

        @switch (view()) {
          @case ('produkty') {
            <section id="panel-produkty" role="tabpanel" aria-labelledby="tab-produkty" class="sv-card overflow-hidden">
              <div class="flex flex-wrap items-center gap-2 px-5 py-3">
                <label class="relative min-w-[200px] flex-1">
                  <span class="sr-only">Szukaj produktu</span>
                  <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
                  <input class="sv-input h-9 w-full pl-9" type="search" placeholder="Szukaj po nazwie" [ngModel]="query()" (ngModelChange)="search($event)" />
                </label>
                <label class="inline-flex items-center gap-2 text-[13px] text-ink-soft">
                  <input type="checkbox" [checked]="missingOnly()" (change)="toggleMissing()" />Tylko bez tłumaczenia
                </label>
              </div>
              @if (products.isLoading() && !products.hasValue()) {
                <div class="border-t border-line p-5"><sv-loading variant="list" /></div>
              } @else if (products.error()) {
                <div class="border-t border-line p-5"><sv-alert tone="error">Nie udało się wczytać produktów.</sv-alert></div>
              } @else if (products.value(); as page) {
                <div class="sv-table-scroll border-t border-line">
                  <table class="sv-table min-w-[620px]">
                    <thead><tr><th>Po polsku</th><th>{{ titleCase() }}</th><th>Opis</th><th><span class="sr-only">Akcje</span></th></tr></thead>
                    <tbody>
                      @for (r of page.items; track r.id) {
                        <tr>
                          <td class="font-medium text-ink">{{ r.name }}</td>
                          <td>@if (r.translatedName) { <span class="text-ink">{{ r.translatedName }}</span> } @else { <span class="text-ink-muted">Bez tłumaczenia</span> }</td>
                          <td class="text-ink-soft">{{ r.translatedDescription ? 'Przetłumaczony' : '—' }}</td>
                          <td class="w-px whitespace-nowrap text-right">
                            <a sv-button variant="ghost" size="sm" [routerLink]="['/sklep', ctx.tenantId(), 'produkty', r.id]" [queryParams]="{ jezyk: language() }"
                              fragment="tlumaczenia" [attr.aria-label]="'Tłumacz: ' + r.name">Tłumacz</a>
                          </td>
                        </tr>
                      } @empty {
                        <tr><td colspan="4" class="py-8 text-center text-ink-muted">
                          {{ missingOnly() ? 'Wszystkie produkty mają tłumaczenie nazwy.' : query() ? 'Nie znaleziono produktów.' : 'Sklep nie ma jeszcze produktów.' }}
                        </td></tr>
                      }
                    </tbody>
                  </table>
                </div>
                @if (page.total) {
                  <sv-pager [page]="page.page" (pageChange)="pageNo.set($event)" [totalPages]="page.totalPages">{{ count(page.total) }}</sv-pager>
                }
              }
            </section>
          }
          @case ('kategorie') {
            <section id="panel-kategorie" role="tabpanel" aria-labelledby="tab-kategorie" class="sv-card p-5">
              <p class="text-[13px] text-ink-muted">Nazwy kategorii w menu, filtrach i na stronach kategorii. Puste pole: nazwa po polsku.</p>
              @if (categories.isLoading() && !categories.hasValue()) {
                <div class="mt-4"><sv-loading variant="list" /></div>
              } @else {
                <ul class="mt-4 divide-y divide-line rounded-[10px] border border-line">
                  @for (c of categories.value() ?? []; track c.id) {
                    <li class="grid items-center gap-2 px-4 py-2.5 text-[13.5px] sm:grid-cols-[1fr_1fr]">
                      <span class="text-ink" [style.padding-left.px]="c.depth * 16">{{ c.polishName }}</span>
                      <input class="sv-input h-9" [disabled]="!canWriteCatalog" placeholder="Bez tłumaczenia" maxlength="200"
                        [attr.aria-label]="'Nazwa kategorii ' + c.polishName + ' (' + label() + ')'"
                        [ngModel]="categoryName(c)" (ngModelChange)="editCategory(c.id, $event)" />
                    </li>
                  } @empty {
                    <li class="px-4 py-3 text-[13.5px] text-ink-muted">Sklep nie ma jeszcze kategorii.</li>
                  }
                </ul>
                @if (canWriteCatalog && (categories.value()?.length ?? 0) > 0) {
                  <div class="mt-4 flex justify-end">
                    <button sv-button size="sm" type="button" [disabled]="!categoriesDirty() || busy()" (click)="saveCategories()">Zapisz kategorie</button>
                  </div>
                }
              }
            </section>
          }
          @case ('teksty') {
            <section id="panel-teksty" role="tabpanel" aria-labelledby="tab-teksty" class="sv-card p-5">
              <p class="text-[13px] text-ink-muted">Teksty, które wpisałeś w szablonie po polsku (nagłówki, banery, menu, stopka), i ich tłumaczenie.
                Wpisz tekst dokładnie tak, jak jest w sklepie. Możesz tu też zmienić tłumaczenie tekstu szablonu.</p>
              @if (phrasesResource.isLoading() && !phrasesResource.hasValue()) {
                <div class="mt-4"><sv-loading variant="list" /></div>
              } @else {
                @if (rows().length) {
                  <div class="mt-4 hidden grid-cols-[1fr_1fr_auto] gap-2 text-[12.5px] font-medium text-ink-muted sm:grid">
                    <span>Po polsku</span><span>{{ titleCase() }}</span><span class="w-[52px]"></span>
                  </div>
                }
                <div class="mt-2 grid gap-2">
                  @for (r of rows(); track $index; let i = $index) {
                    <div class="grid items-center gap-2 sm:grid-cols-[1fr_1fr_auto]">
                      <input class="sv-input h-9" [disabled]="!canWriteContent" placeholder="Tekst po polsku" maxlength="500"
                        [attr.aria-label]="'Tekst po polsku, wiersz ' + (i + 1)" [ngModel]="r.source" (ngModelChange)="editRow(i, 'source', $event)" />
                      <input class="sv-input h-9" [disabled]="!canWriteContent" [placeholder]="'Tłumaczenie (' + label() + ')'" maxlength="500"
                        [attr.aria-label]="'Tłumaczenie, wiersz ' + (i + 1)" [ngModel]="r.target" (ngModelChange)="editRow(i, 'target', $event)" />
                      @if (canWriteContent) {
                        <button sv-button variant="ghost" size="sm" type="button" [attr.aria-label]="'Usuń wiersz ' + (i + 1)" (click)="removeRow(i)">Usuń</button>
                      }
                    </div>
                  } @empty {
                    <p class="text-[13.5px] text-ink-muted">Brak własnych tekstów.</p>
                  }
                </div>
                @if (canWriteContent) {
                  <div class="mt-4 flex flex-wrap justify-between gap-2">
                    <button sv-button variant="secondary" size="sm" type="button" (click)="addRow()"><svg [lucideIcon]="icons.plus" />Dodaj tekst</button>
                    <button sv-button size="sm" type="button" [disabled]="!phrasesDirty() || busy()" (click)="savePhrases()">Zapisz teksty</button>
                  </div>
                }
              }
            </section>
          }
        }
        @if (error()) { <sv-alert tone="error">{{ error() }}</sv-alert> }
      </div>
    }
  `,
})
export class LanguageDetailPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(LanguagesApi);
  private readonly storefront = inject(StorefrontAdminApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;

  /** Route parameter (ustawienia/jezyki/:language). */
  readonly language = input.required<string>();

  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly canWriteCatalog = this.ctx.can('PRODUCTS_WRITE');
  protected readonly canWriteContent = this.ctx.can('CONTENT_WRITE');

  protected readonly title = computed(() => languageTitle(this.language()));
  protected readonly titleCase = this.title;
  protected readonly label = computed(() => LANGUAGE_LABELS[this.language()] ?? this.language());
  protected readonly nativeName = computed(() => NATIVE_NAMES[this.language()] ?? this.language());

  private readonly reload = signal(0);
  protected readonly settings = rxResource({
    params: () => ({ t: this.ctx.tenantId(), n: this.reload() }),
    stream: ({ params }) => this.api.settings(params.t),
  });
  protected readonly entry = computed(() => this.settings.value()?.languages.find((l) => l.code === this.language()) ?? null);

  protected readonly progress = rxResource({
    params: () => (this.entry() ? { t: this.ctx.tenantId(), l: this.language(), n: this.reload() } : undefined),
    stream: ({ params }) => this.api.progress(params.t, params.l),
  });

  protected readonly view = signal<View>('produkty');
  protected readonly tabs = computed<TabOption[]>(() => {
    const p = this.progress.value();
    return [
      { id: 'produkty', label: 'Produkty', count: p ? p.products - p.productsTranslated || undefined : undefined },
      { id: 'kategorie', label: 'Kategorie', count: p ? p.categories - p.categoriesTranslated || undefined : undefined },
      { id: 'teksty', label: 'Własne teksty' },
    ];
  });

  protected readonly query = signal('');
  private readonly debouncedQuery = signal('');
  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  protected readonly missingOnly = signal(false);
  protected readonly pageNo = signal(1);
  protected readonly products = rxResource({
    params: () => (this.entry() ? { t: this.ctx.tenantId(), l: this.language(), q: this.debouncedQuery(), m: this.missingOnly(), p: this.pageNo(), n: this.reload() } : undefined),
    stream: ({ params }) => this.api.products(params.t, params.l, params.q, params.m, params.p),
  });

  protected readonly categories = rxResource({
    params: () => (this.entry() && this.view() === 'kategorie' ? { t: this.ctx.tenantId(), l: this.language(), n: this.reload() } : undefined),
    stream: ({ params }) => this.api.categories(params.t, params.l),
  });
  private readonly categoryEdits = signal<Record<string, string>>({});
  protected readonly categoriesDirty = computed(() => Object.keys(this.categoryEdits()).length > 0);

  protected readonly phrasesResource = rxResource({
    params: () => (this.entry() && this.view() === 'teksty' ? { t: this.ctx.tenantId(), l: this.language(), n: this.reload() } : undefined),
    stream: ({ params }) => this.api.phrases(params.t, params.l),
  });
  protected readonly rows = signal<StorePhrase[]>([]);
  protected readonly phrasesDirty = signal(false);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const saved = this.phrasesResource.value();
      if (saved) {
        this.rows.set(saved.map((p) => ({ ...p })));
        this.phrasesDirty.set(false);
      }
    });
    effect(() => {
      this.language();
      this.categoryEdits.set({});
    });
  }

  protected count(n: number): string {
    return plural(n, 'produkt', 'produkty', 'produktów');
  }

  protected percent(): number | null {
    return progressPercent(this.progress.value());
  }

  protected search(q: string): void {
    this.query.set(q);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.debouncedQuery.set(q);
      this.pageNo.set(1);
    }, 250);
  }

  protected toggleMissing(): void {
    this.missingOnly.update((m) => !m);
    this.pageNo.set(1);
  }

  protected async preview(): Promise<void> {
    await openLanguagePreview(this.storefront, this.ctx.tenantId(), this.language(), (m) => this.error.set(m));
  }

  protected async publish(published: boolean): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.publish(this.ctx.tenantId(), this.language(), published));
      this.reload.update((n) => n + 1);
      this.toast.success(published ? `Opublikowano język: ${this.label()}.` : `Ukryto język przed klientami: ${this.label()}.`);
    });
  }

  protected categoryName(c: CategoryTranslation): string {
    const e = this.categoryEdits()[c.id];
    return e !== undefined ? e : (c.name ?? '');
  }

  protected editCategory(id: string, value: string): void {
    this.categoryEdits.update((e) => ({ ...e, [id]: value }));
  }

  protected async saveCategories(): Promise<void> {
    const all = this.categories.value() ?? [];
    const edits = this.categoryEdits();
    const body = all.filter((c) => edits[c.id] !== undefined)
      .map((c) => ({ id: c.id, name: edits[c.id].trim() || null, description: c.description }));
    await this.run(async () => {
      await firstValueFrom(this.api.saveCategories(this.ctx.tenantId(), this.language(), body));
      this.categoryEdits.set({});
      this.reload.update((n) => n + 1);
      this.toast.success('Zapisano tłumaczenia kategorii.');
    });
  }

  protected addRow(): void {
    this.rows.update((r) => [...r, { source: '', target: '' }]);
  }

  protected removeRow(i: number): void {
    this.rows.update((r) => r.filter((_, j) => j !== i));
    this.phrasesDirty.set(true);
  }

  protected editRow(i: number, field: 'source' | 'target', value: string): void {
    this.rows.update((r) => r.map((row, j) => (j === i ? { ...row, [field]: value } : row)));
    this.phrasesDirty.set(true);
  }

  protected async savePhrases(): Promise<void> {
    const half = this.rows().find((r) => !!r.source.trim() !== !!r.target.trim());
    if (half) {
      this.error.set('Każdy tekst potrzebuje tłumaczenia (albo usuń wiersz).');
      return;
    }
    await this.run(async () => {
      const saved = await firstValueFrom(this.api.savePhrases(this.ctx.tenantId(), this.language(), cleanPhrases(this.rows())));
      this.rows.set(saved.map((p) => ({ ...p })));
      this.phrasesDirty.set(false);
      this.reload.update((n) => n + 1);
      this.toast.success('Zapisano własne teksty.');
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
