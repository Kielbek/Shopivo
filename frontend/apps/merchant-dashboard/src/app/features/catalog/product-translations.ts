import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiError, LanguagesApi, type ProductTranslation } from '@shopivo/api-client';
import { ButtonComponent, TabsComponent, ToastService, rxResource, type TabOption } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { LANGUAGE_LABELS, languageTitle } from '../store/languages';
import { StoreContext } from '../store/store-context';

const EMPTY: ProductTranslation = { name: null, description: null, seoTitle: null, seoDescription: null };

/** A translation with blank fields as null (all null: the product is shown in Polish in that language). */
export function normalizeTranslation(t: Partial<ProductTranslation>): ProductTranslation {
  const v = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);
  return { name: v(t.name), description: v(t.description), seoTitle: v(t.seoTitle), seoDescription: v(t.seoDescription) };
}

/**
 * The product's name, description and search texts in the store's other languages (Ustawienia → Języki). Shown
 * only when the store sells in another language; an empty field shows the Polish text.
 */
@Component({
  selector: 'sv-product-translations',
  imports: [FormsModule, RouterLink, ButtonComponent, TabsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (languages().length) {
      <section id="tlumaczenia" class="sv-card scroll-mt-20 p-5" aria-labelledby="translations-heading">
        <h2 id="translations-heading" class="text-[14.5px] font-semibold text-ink">Tłumaczenia</h2>
        <p class="mt-0.5 text-[13px] text-ink-soft">Nazwa i opis w innych językach sklepu. Puste pole: klient zobaczy tekst po polsku.
          Języki wybierzesz w <a class="font-medium text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'jezyki']">Ustawieniach → Języki</a>.</p>
        @if (languages().length > 1) {
          <sv-tabs class="mt-4" label="Język tłumaczenia" [panels]="false" [tabs]="tabs()" [active]="lang() ?? ''" (activeChange)="picked.set($event)" />
        }
        @if (lang(); as l) {
          <div class="mt-4 grid gap-3">
            <label class="grid gap-1 text-[13px] text-ink-soft">Nazwa ({{ labels[l] || l }})
              <input class="sv-input h-9" maxlength="200" [disabled]="!canWrite()" [placeholder]="polishName() || 'Nazwa produktu'"
                [ngModel]="field(l, 'name')" [ngModelOptions]="{ standalone: true }" (ngModelChange)="edit(l, 'name', $event)" />
            </label>
            <label class="grid gap-1 text-[13px] text-ink-soft">Opis ({{ labels[l] || l }})
              <textarea class="sv-input min-h-32 py-2" maxlength="50000" [disabled]="!canWrite()" placeholder="Opis produktu"
                [ngModel]="field(l, 'description')" [ngModelOptions]="{ standalone: true }" (ngModelChange)="edit(l, 'description', $event)"></textarea>
              <span class="text-[12px] text-ink-muted">Formatowanie jak w opisie po polsku: ## nagłówek, - lista, **pogrubienie**.</span>
            </label>
            <label class="grid gap-1 text-[13px] text-ink-soft">Tytuł dla wyszukiwarek ({{ labels[l] || l }})
              <input class="sv-input h-9" maxlength="200" [disabled]="!canWrite()" placeholder="Jak nazwa, jeśli puste"
                [ngModel]="field(l, 'seoTitle')" [ngModelOptions]="{ standalone: true }" (ngModelChange)="edit(l, 'seoTitle', $event)" />
            </label>
            <label class="grid gap-1 text-[13px] text-ink-soft">Opis dla wyszukiwarek ({{ labels[l] || l }})
              <textarea class="sv-input min-h-20 py-2" maxlength="500" [disabled]="!canWrite()" placeholder="Jak początek opisu, jeśli puste"
                [ngModel]="field(l, 'seoDescription')" [ngModelOptions]="{ standalone: true }" (ngModelChange)="edit(l, 'seoDescription', $event)"></textarea>
            </label>
          </div>
        }
        @if (error()) { <p class="mt-3 text-[13px] text-danger-ink" role="alert">{{ error() }}</p> }
        @if (canWrite()) {
          <div class="mt-4 flex justify-end">
            <button sv-button size="sm" type="button" [disabled]="!dirty() || busy()" (click)="save()">Zapisz tłumaczenia</button>
          </div>
        }
      </section>
    }
  `,
})
export class ProductTranslationsComponent {
  readonly productId = input.required<string>();
  readonly polishName = input('');
  readonly canWrite = input(false);

  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(LanguagesApi);
  private readonly toast = inject(ToastService);
  protected readonly labels = LANGUAGE_LABELS;

  private readonly settings = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.settings(params) });
  protected readonly languages = computed(() => this.settings.value()?.extra ?? []);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly route = inject(ActivatedRoute);
  /** From Ustawienia → Języki → (language): ?jezyk=de#tlumaczenia opens that language. */
  protected readonly picked = signal<string | null>(this.route.snapshot.queryParamMap.get('jezyk'));
  protected readonly tabs = computed<TabOption[]>(() => this.languages().map((l) => ({ id: l, label: languageTitle(l) })));
  protected readonly lang = computed(() => {
    const p = this.picked();
    return p && this.languages().includes(p) ? p : (this.languages()[0] ?? null);
  });

  private readonly saved = rxResource({
    params: () => (this.languages().length ? { t: this.ctx.tenantId(), id: this.productId() } : undefined),
    stream: ({ params }) => this.api.product(params.t, params.id),
  });
  /** What is in the fields: language → translation. */
  private readonly texts = signal<Record<string, ProductTranslation>>({});
  protected readonly dirty = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    // Arriving with #tlumaczenia: scroll to the card once the translations are loaded (it renders only then)
    let scrolled = false;
    effect(() => {
      if (scrolled || !this.saved.hasValue() || this.route.snapshot.fragment !== 'tlumaczenia') return;
      scrolled = true;
      setTimeout(() => this.host.nativeElement.querySelector('#tlumaczenia')?.scrollIntoView({ block: 'start' }));
    });
    effect(() => {
      const s = this.saved.value();
      if (s) {
        this.texts.set({ ...s });
        this.dirty.set(false);
      }
    });
  }

  protected field(l: string, key: keyof ProductTranslation): string {
    return this.texts()[l]?.[key] ?? '';
  }

  protected edit(l: string, key: keyof ProductTranslation, value: string): void {
    this.texts.update((t) => ({ ...t, [l]: { ...(t[l] ?? EMPTY), [key]: value } }));
    this.dirty.set(true);
  }

  protected async save(): Promise<void> {
    const body: Record<string, ProductTranslation> = {};
    for (const l of this.languages()) body[l] = normalizeTranslation(this.texts()[l] ?? EMPTY);
    this.busy.set(true);
    this.error.set(null);
    try {
      const saved = await firstValueFrom(this.api.saveProduct(this.ctx.tenantId(), this.productId(), body));
      this.texts.set({ ...saved });
      this.dirty.set(false);
      this.toast.success('Zapisano tłumaczenia produktu.');
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
