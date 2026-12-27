import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiError, LanguagesApi, type ContentTranslation } from '@shopivo/api-client';
import { ButtonComponent, TabsComponent, ToastService, rxResource, type TabOption } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { RichTextEditorComponent, type EditorEmbeds } from '../catalog/rich-text-editor';
import { LANGUAGE_LABELS, languageTitle } from '../store/languages';
import { StoreContext } from '../store/store-context';

const EMPTY: ContentTranslation = { title: null, excerpt: null, body: null, seoTitle: null, seoDescription: null };

/** A translation with blank fields as null; without a title nothing is kept (the store shows the Polish text). */
export function normalizeContentTranslation(t: Partial<ContentTranslation>): ContentTranslation {
  const v = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);
  return { title: v(t.title), excerpt: v(t.excerpt), body: v(t.body), seoTitle: v(t.seoTitle), seoDescription: v(t.seoDescription) };
}

/** The title is what switches the page over: other fields without it would never show. */
export function missingTitle(t: ContentTranslation): boolean {
  return !t.title && !!(t.excerpt || t.body || t.seoTitle || t.seoDescription);
}

/**
 * A page's or post's title, text and search texts in the store's other languages (Ustawienia → Języki). Shown only
 * when the store sells in another language. The address stays the same; until a title is translated the customer
 * sees the Polish version.
 */
@Component({
  selector: 'sv-content-translations',
  imports: [FormsModule, RouterLink, ButtonComponent, TabsComponent, RichTextEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (languages().length) {
      <section id="tlumaczenia" class="sv-card scroll-mt-20 p-5 sm:p-7" aria-labelledby="content-translations-heading">
        <h2 id="content-translations-heading" class="text-[14.5px] font-semibold text-ink">Tłumaczenia</h2>
        <p class="mt-0.5 text-[13px] text-ink-soft">{{ post() ? 'Wpis' : 'Strona' }} w innych językach sklepu, pod tym samym adresem.
          Bez przetłumaczonego tytułu klient zobaczy wersję po polsku.
          Języki wybierzesz w <a class="font-medium text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'jezyki']">Ustawieniach → Języki</a>.</p>
        @if (languages().length > 1) {
          <sv-tabs class="mt-4" label="Język tłumaczenia" [panels]="false" [tabs]="tabs()" [active]="lang() ?? ''" (activeChange)="picked.set($event)" />
        }
        @if (lang(); as l) {
          <div class="mt-4 grid gap-3">
            <label class="grid gap-1 text-[13px] text-ink-soft">Tytuł ({{ labels[l] || l }})
              <input class="sv-input h-9" maxlength="200" [disabled]="!canWrite()" [placeholder]="polishTitle() || 'Tytuł'"
                [ngModel]="field(l, 'title')" [ngModelOptions]="{ standalone: true }" (ngModelChange)="edit(l, 'title', $event)" />
            </label>
            @if (post()) {
              <label class="grid gap-1 text-[13px] text-ink-soft">Zajawka ({{ labels[l] || l }})
                <textarea class="sv-input min-h-16 py-2" maxlength="300" [disabled]="!canWrite()" placeholder="Jak początek treści, jeśli puste"
                  [ngModel]="field(l, 'excerpt')" [ngModelOptions]="{ standalone: true }" (ngModelChange)="edit(l, 'excerpt', $event)"></textarea>
              </label>
            }
            <div class="grid gap-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-[13px] text-ink-soft">Treść ({{ labels[l] || l }})</span>
                @if (canWrite() && polishBody() && !field(l, 'body')) {
                  <button sv-button variant="ghost" size="sm" type="button" (click)="copyPolish(l)">Wstaw tekst po polsku do przetłumaczenia</button>
                }
              </div>
              <sv-rich-text-editor [long]="true" [label]="'Treść (' + (labels[l] || l) + ')'" placeholder="Pusta: klient zobaczy treść po polsku"
                [embeds]="embeds()" [disabled]="!canWrite()" [value]="field(l, 'body')" (valueChange)="edit(l, 'body', $event)" />
            </div>
            <label class="grid gap-1 text-[13px] text-ink-soft">Tytuł dla wyszukiwarek ({{ labels[l] || l }})
              <input class="sv-input h-9" maxlength="200" [disabled]="!canWrite()" placeholder="Jak tytuł, jeśli puste"
                [ngModel]="field(l, 'seoTitle')" [ngModelOptions]="{ standalone: true }" (ngModelChange)="edit(l, 'seoTitle', $event)" />
            </label>
            <label class="grid gap-1 text-[13px] text-ink-soft">Opis dla wyszukiwarek ({{ labels[l] || l }})
              <textarea class="sv-input min-h-20 py-2" maxlength="320" [disabled]="!canWrite()" placeholder="Jak początek treści, jeśli puste"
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
export class ContentTranslationsComponent {
  readonly entryId = input.required<string>();
  readonly post = input(false);
  readonly polishTitle = input('');
  readonly polishBody = input('');
  readonly embeds = input<EditorEmbeds | null>(null);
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
    params: () => (this.languages().length ? { t: this.ctx.tenantId(), id: this.entryId() } : undefined),
    stream: ({ params }) => this.api.content(params.t, params.id),
  });
  private readonly texts = signal<Record<string, ContentTranslation>>({});
  protected readonly dirty = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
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

  protected field(l: string, key: keyof ContentTranslation): string {
    return this.texts()[l]?.[key] ?? '';
  }

  protected edit(l: string, key: keyof ContentTranslation, value: string): void {
    if ((this.texts()[l]?.[key] ?? '') === value) return;
    this.texts.update((t) => ({ ...t, [l]: { ...(t[l] ?? EMPTY), [key]: value } }));
    this.dirty.set(true);
  }

  protected copyPolish(l: string): void {
    this.edit(l, 'body', this.polishBody());
  }

  protected async save(): Promise<void> {
    const body: Record<string, ContentTranslation> = {};
    for (const l of this.languages()) body[l] = normalizeContentTranslation(this.texts()[l] ?? EMPTY);
    const without = this.languages().find((l) => missingTitle(body[l]));
    if (without) {
      this.picked.set(without);
      this.error.set(`Wpisz tytuł (${LANGUAGE_LABELS[without] ?? without}) — bez niego sklep pokaże wersję po polsku.`);
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const saved = await firstValueFrom(this.api.saveContent(this.ctx.tenantId(), this.entryId(), body));
      this.texts.set({ ...saved });
      this.dirty.set(false);
      this.toast.success(this.post() ? 'Zapisano tłumaczenia wpisu.' : 'Zapisano tłumaczenia strony.');
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
