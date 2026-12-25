import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError, LanguagesApi, type CategoryTranslation, type StorePhrase } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, EditHeaderComponent, LoadingComponent, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from './store-context';

/** Names of the languages a store can sell in, as the panel shows them. */
export const LANGUAGE_LABELS: Record<string, string> = { pl: 'polski', en: 'angielski' };

/** The phrases worth saving: both sides filled, the first of each source kept. */
export function cleanPhrases(rows: StorePhrase[]): StorePhrase[] {
  const seen = new Set<string>();
  const out: StorePhrase[] = [];
  for (const r of rows) {
    const source = r.source.trim();
    const target = r.target.trim();
    if (!source || !target || seen.has(source)) continue;
    seen.add(source);
    out.push({ source, target });
  }
  return out;
}

/** "/en" on the store's address, for the link to the English store. */
export function languageUrl(host: string | null | undefined, language: string): string | null {
  return host ? `https://${host}/${language}` : null;
}

/**
 * Ustawienia → Języki: the languages the store sells in besides Polish. The template's own texts (buttons, cart,
 * checkout, account) come translated; the merchant translates the categories here, the products in the product
 * editor, and anything else they wrote in Polish (banners, menu, headings) as phrases.
 */
@Component({
  selector: 'sv-languages-page',
  imports: [FormsModule, EditHeaderComponent, ButtonComponent, AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'ustawienia', 'sklep-i-zakupy']" parent="Sklep i zakupy" icon="domains" title="Języki" />
    <p class="mt-2 max-w-2xl text-[13.5px] text-ink-soft">Pokaż sklep klientom z zagranicy w ich języku. Przyciski, koszyk, zamówienie i konto klienta
      są przetłumaczone w szablonie. Nazwy i opisy produktów oraz kategorii tłumaczysz sam; bez tłumaczenia pokazujemy tekst po polsku.</p>

    @if (settings.isLoading() && !settings.hasValue()) {
      <div class="mt-6"><sv-loading variant="form" /></div>
    } @else if (settings.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać języków sklepu.</sv-alert>
    } @else if (settings.value(); as s) {
      <div class="mt-6 grid max-w-3xl gap-5">
        <section class="sv-card p-5" aria-labelledby="h-languages">
          <h2 id="h-languages" class="text-[15px] font-semibold text-ink">Języki sklepu</h2>
          <p class="mt-0.5 text-[13px] text-ink-muted">Język główny: polski. Klient zmienia język w stopce sklepu; każdy język ma własny adres.</p>
          <ul class="mt-4 grid gap-2 sm:grid-cols-2">
            @for (l of s.supported; track l) {
              <li>
                <label class="flex items-center gap-3 rounded-[8px] border border-line px-3 py-2.5 text-[13.5px]">
                  <input type="checkbox" [checked]="chosen().includes(l)" [disabled]="!canWrite" (change)="toggle(l)" />
                  <span class="min-w-0 flex-1"><span class="font-medium text-ink">{{ labels[l] || l }}</span>
                    <span class="block text-[12.5px] text-ink-muted">Adres: /{{ l }}/…</span></span>
                </label>
              </li>
            }
          </ul>
          @if (canWrite) {
            <div class="mt-4 flex justify-end">
              <button sv-button size="sm" type="button" [disabled]="!changed() || busy()" (click)="saveLanguages()">Zapisz języki</button>
            </div>
          }
        </section>

        @if (lang(); as l) {
          @if (s.extra.length > 1) {
            <div class="flex flex-wrap gap-2" role="tablist" aria-label="Język tłumaczeń">
              @for (x of s.extra; track x) {
                <button sv-button size="sm" type="button" role="tab" [variant]="x === l ? 'primary' : 'secondary'" [attr.aria-selected]="x === l"
                  (click)="picked.set(x)">{{ labels[x] || x }}</button>
              }
            </div>
          }

          <section class="sv-card p-5" aria-labelledby="h-categories">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="h-categories" class="text-[15px] font-semibold text-ink">Kategorie</h2>
                <p class="mt-0.5 text-[13px] text-ink-muted">Nazwy kategorii w menu, filtrach i na stronach kategorii ({{ labels[l] || l }}).</p>
              </div>
              @if (url(l); as u) {
                <a class="text-[13px] font-medium text-primary hover:underline" [href]="u" target="_blank" rel="noopener">Otwórz sklep ({{ l }})</a>
              }
            </div>
            @if (categories.isLoading() && !categories.hasValue()) {
              <div class="mt-4"><sv-loading variant="list" /></div>
            } @else {
              <ul class="mt-4 divide-y divide-line rounded-[10px] border border-line">
                @for (c of categories.value() ?? []; track c.id) {
                  <li class="grid items-center gap-2 px-4 py-2.5 text-[13.5px] sm:grid-cols-[1fr_1fr]">
                    <span class="text-ink" [style.padding-left.px]="c.depth * 16">{{ c.polishName }}</span>
                    <input class="sv-input h-9" [disabled]="!canWrite" placeholder="Bez tłumaczenia" maxlength="200"
                      [attr.aria-label]="'Nazwa kategorii ' + c.polishName + ' (' + (labels[l] || l) + ')'"
                      [ngModel]="categoryName(c)" (ngModelChange)="editCategory(c.id, $event)" />
                  </li>
                } @empty {
                  <li class="px-4 py-3 text-[13.5px] text-ink-muted">Sklep nie ma jeszcze kategorii.</li>
                }
              </ul>
              @if (canWriteCatalog && (categories.value()?.length ?? 0) > 0) {
                <div class="mt-4 flex justify-end">
                  <button sv-button size="sm" type="button" [disabled]="!categoriesDirty() || busy()" (click)="saveCategories(l)">Zapisz kategorie</button>
                </div>
              }
            }
          </section>

          <section class="sv-card p-5" aria-labelledby="h-products">
            <h2 id="h-products" class="text-[15px] font-semibold text-ink">Produkty</h2>
            <p class="mt-0.5 text-[13px] text-ink-muted">Nazwę, opis i opis dla wyszukiwarek w innym języku wpiszesz w edytorze produktu, w karcie
              „Tłumaczenia”. Produkt bez tłumaczenia jest pokazywany po polsku.</p>
          </section>

          <section class="sv-card p-5" aria-labelledby="h-phrases">
            <h2 id="h-phrases" class="text-[15px] font-semibold text-ink">Własne teksty</h2>
            <p class="mt-0.5 text-[13px] text-ink-muted">Teksty, które wpisałeś w szablonie po polsku (nagłówki, banery, menu, stopka), i ich tłumaczenie.
              Wpisz tekst dokładnie tak, jak jest w sklepie. Możesz tu też zmienić tłumaczenie tekstu szablonu.</p>
            @if (phrasesResource.isLoading() && !phrasesResource.hasValue()) {
              <div class="mt-4"><sv-loading variant="list" /></div>
            } @else {
              <div class="mt-4 grid gap-2">
                @for (r of rows(); track $index; let i = $index) {
                  <div class="grid items-center gap-2 sm:grid-cols-[1fr_1fr_auto]">
                    <input class="sv-input h-9" [disabled]="!canWriteContent" placeholder="Tekst po polsku" maxlength="500"
                      [attr.aria-label]="'Tekst po polsku, wiersz ' + (i + 1)" [ngModel]="r.source" (ngModelChange)="editRow(i, 'source', $event)" />
                    <input class="sv-input h-9" [disabled]="!canWriteContent" [placeholder]="'Tłumaczenie (' + (labels[l] || l) + ')'" maxlength="500"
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
                  <button sv-button variant="secondary" size="sm" type="button" (click)="addRow()">Dodaj tekst</button>
                  <button sv-button size="sm" type="button" [disabled]="!phrasesDirty() || busy()" (click)="savePhrases(l)">Zapisz teksty</button>
                </div>
              }
            }
          </section>
        }
        @if (error()) { <sv-alert tone="error">{{ error() }}</sv-alert> }
        <p class="text-[12.5px] text-ink-muted">Strony, wpisy na blogu, dokumenty prawne i e-maile do klientów pozostają po polsku. Zamówienia i faktury
          zapisujemy z polskimi nazwami produktów.</p>
      </div>
    }
  `,
})
export class LanguagesPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(LanguagesApi);
  private readonly toast = inject(ToastService);

  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly canWriteCatalog = this.ctx.can('PRODUCTS_WRITE');
  protected readonly canWriteContent = this.ctx.can('CONTENT_WRITE');
  protected readonly labels = LANGUAGE_LABELS;

  private readonly reload = signal(0);
  protected readonly settings = rxResource({
    params: () => ({ t: this.ctx.tenantId(), n: this.reload() }),
    stream: ({ params }) => this.api.settings(params.t),
  });

  protected readonly selected = signal<string[] | null>(null);
  protected readonly chosen = computed(() => this.selected() ?? this.settings.value()?.extra ?? []);
  protected readonly changed = computed(() => {
    const saved = this.settings.value()?.extra ?? [];
    const now = this.chosen();
    return now.length !== saved.length || now.some((l) => !saved.includes(l));
  });

  /** The language whose translations are shown (the first extra one unless another is picked). */
  protected readonly picked = signal<string | null>(null);
  protected readonly lang = computed(() => {
    const extra = this.settings.value()?.extra ?? [];
    const p = this.picked();
    return p && extra.includes(p) ? p : (extra[0] ?? null);
  });

  protected readonly categories = rxResource({
    params: () => (this.lang() ? { t: this.ctx.tenantId(), l: this.lang()!, n: this.reload() } : undefined),
    stream: ({ params }) => this.api.categories(params.t, params.l),
  });
  private readonly categoryEdits = signal<Record<string, string>>({});
  protected readonly categoriesDirty = computed(() => Object.keys(this.categoryEdits()).length > 0);

  protected readonly phrasesResource = rxResource({
    params: () => (this.lang() ? { t: this.ctx.tenantId(), l: this.lang()!, n: this.reload() } : undefined),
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
      this.lang();
      this.categoryEdits.set({});
    });
  }

  protected url(language: string): string | null {
    return languageUrl(this.ctx.store()?.primaryHostname, language);
  }

  protected toggle(l: string): void {
    const now = this.chosen();
    this.selected.set(now.includes(l) ? now.filter((x) => x !== l) : [...now, l]);
  }

  protected async saveLanguages(): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.update(this.ctx.tenantId(), this.chosen()));
      this.selected.set(null);
      this.reload.update((n) => n + 1);
      this.toast.success('Zapisano języki sklepu.');
    });
  }

  protected categoryName(c: CategoryTranslation): string {
    const e = this.categoryEdits()[c.id];
    return e !== undefined ? e : (c.name ?? '');
  }

  protected editCategory(id: string, value: string): void {
    this.categoryEdits.update((e) => ({ ...e, [id]: value }));
  }

  protected async saveCategories(language: string): Promise<void> {
    const all = this.categories.value() ?? [];
    const edits = this.categoryEdits();
    const body = all.filter((c) => edits[c.id] !== undefined)
      .map((c) => ({ id: c.id, name: edits[c.id].trim() || null, description: c.description }));
    await this.run(async () => {
      await firstValueFrom(this.api.saveCategories(this.ctx.tenantId(), language, body));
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

  protected async savePhrases(language: string): Promise<void> {
    const half = this.rows().find((r) => !!r.source.trim() !== !!r.target.trim());
    if (half) {
      this.error.set('Każdy tekst potrzebuje tłumaczenia (albo usuń wiersz).');
      return;
    }
    await this.run(async () => {
      const saved = await firstValueFrom(this.api.savePhrases(this.ctx.tenantId(), language, cleanPhrases(this.rows())));
      this.rows.set(saved.map((p) => ({ ...p })));
      this.phrasesDirty.set(false);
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
