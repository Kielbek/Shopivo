import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, LanguagesApi, StorefrontAdminApi, type StoreLanguage, type TranslationProgress } from '@shopivo/api-client';
import {
  AlertComponent, ButtonComponent, DialogComponent, EditHeaderComponent, LoadingComponent, MenuComponent, MenuItemComponent, ToastService, icons, rxResource,
} from '@shopivo/shared-ui';
import { firstValueFrom, forkJoin, of } from 'rxjs';
import { LANGUAGE_LABELS, NATIVE_NAMES, languagePreviewUrl, languageTitle, languageUrl, progressPercent, progressText } from './languages';
import { StoreContext } from './store-context';

/**
 * Ustawienia → Języki: the languages the store sells in besides Polish. A language is added hidden; the merchant
 * translates it (products, categories, own texts) and checks it in the preview, then publishes it at /de/….
 */
@Component({
  selector: 'sv-languages-page',
  imports: [RouterLink, LucideDynamicIcon, EditHeaderComponent, ButtonComponent, AlertComponent, LoadingComponent, DialogComponent,
    MenuComponent, MenuItemComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'ustawienia', 'sklep-i-zakupy']" parent="Sklep i zakupy" icon="domains" title="Języki">
      @if (canWrite && available().length) {
        <button edit-actions sv-button size="sm" type="button" (click)="openAdd()"><svg [lucideIcon]="icons.plus" />Dodaj język</button>
      }
    </sv-edit-header>
    <p class="mt-2 max-w-2xl text-[13.5px] text-ink-soft">Pokaż sklep klientom z zagranicy w ich języku. Przyciski, koszyk, kasa i konto klienta
      są już przetłumaczone w szablonie. Nazwy i opisy produktów, kategorie i własne teksty tłumaczysz sam; bez tłumaczenia pokazujemy tekst po polsku.</p>

    @if (settings.isLoading() && !settings.hasValue()) {
      <div class="mt-6"><sv-loading variant="list" /></div>
    } @else if (settings.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać języków sklepu.</sv-alert>
    } @else if (settings.value(); as s) {
      <div class="mt-6 grid max-w-3xl gap-5">
        <section class="sv-card overflow-hidden" aria-labelledby="h-languages">
          <div class="px-5 pb-3 pt-5">
            <h2 id="h-languages" class="text-[15px] font-semibold text-ink">Języki sklepu</h2>
            <p class="mt-0.5 text-[13px] text-ink-muted">Klient zmienia język w stopce sklepu. Każdy język ma własny adres, więc wyszukiwarki pokazują go osobno.</p>
          </div>
          <ul class="divide-y divide-line border-t border-line" aria-label="Lista języków">
            <li class="flex items-center gap-4 px-5 py-3.5">
              <div class="min-w-0 flex-1">
                <p class="text-[13.5px] font-medium text-ink">Polski</p>
                <p class="text-[12.5px] text-ink-muted">Język główny sklepu</p>
              </div>
              <span class="text-[12.5px] text-ink-muted">Domyślny</span>
            </li>
            @for (l of s.languages; track l.code) {
              <li class="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                <div class="min-w-0 flex-1">
                  <p class="text-[13.5px] font-medium text-ink">
                    <a class="hover:text-primary-strong" [routerLink]="[l.code]">{{ title(l.code) }}</a>
                    <span class="font-normal text-ink-muted"> · {{ l.name }}</span>
                  </p>
                  <p class="text-[12.5px] text-ink-muted">/{{ l.code }}/ · {{ progressLine(l.code) }}</p>
                </div>
                <span class="inline-flex items-center gap-1.5 text-[12.5px]" [class.text-ink]="l.published" [class.text-ink-muted]="!l.published">
                  <span class="size-1.5 rounded-full" [class.bg-success]="l.published" [class.bg-line-strong]="!l.published" aria-hidden="true"></span>
                  {{ l.published ? 'Opublikowany' : 'Ukryty' }}
                </span>
                <a sv-button variant="secondary" size="sm" [routerLink]="[l.code]">Tłumacz</a>
                <sv-menu floating [label]="'Akcje: ' + title(l.code)" triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-hover hover:text-ink">
                  <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
                  @if (canWrite) {
                    @if (l.published) {
                      <button sv-menu-item type="button" (click)="publish(l, false)"><svg [lucideIcon]="icons.eyeOff" />Ukryj przed klientami</button>
                    } @else {
                      <button sv-menu-item type="button" (click)="publish(l, true)"><svg [lucideIcon]="icons.eye" />Opublikuj</button>
                    }
                  }
                  <button sv-menu-item type="button" (click)="preview(l.code)"><svg [lucideIcon]="icons.monitor" />Podgląd</button>
                  @if (l.published && url(l.code); as u) {
                    <a sv-menu-item [href]="u" target="_blank" rel="noopener"><svg [lucideIcon]="icons.external" />Otwórz w sklepie</a>
                  }
                  @if (canWrite) {
                    <button sv-menu-item type="button" class="!text-danger-ink" (click)="removing.set(l)"><svg [lucideIcon]="icons.trash" />Usuń język</button>
                  }
                </sv-menu>
              </li>
            }
          </ul>
          @if (!s.languages.length) {
            <div class="border-t border-line px-5 py-6 text-center">
              <p class="text-[13.5px] text-ink">Sklep jest tylko po polsku.</p>
              <p class="mt-1 text-[13px] text-ink-muted">Nowy język jest najpierw ukryty, żebyś mógł go spokojnie przetłumaczyć i sprawdzić w podglądzie.</p>
              @if (canWrite) {
                <button sv-button variant="secondary" size="sm" type="button" class="mt-3" (click)="openAdd()">Dodaj język</button>
              }
            </div>
          }
        </section>

        @if (error()) { <sv-alert tone="error">{{ error() }}</sv-alert> }

        <section class="sv-card p-5" aria-labelledby="h-how">
          <h2 id="h-how" class="text-[15px] font-semibold text-ink">Co jest tłumaczone</h2>
          <dl class="mt-3 grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
            <div><dt class="font-medium text-ink">Szablon sklepu</dt>
              <dd class="text-ink-muted">Przyciski, koszyk, kasa, konto klienta i komunikaty. Gotowe od razu.</dd></div>
            <div><dt class="font-medium text-ink">Produkty i kategorie</dt>
              <dd class="text-ink-muted">Nazwy, opisy i opisy dla wyszukiwarek. Tłumaczysz je na stronie języka albo w edytorze produktu.</dd></div>
            <div><dt class="font-medium text-ink">Własne teksty</dt>
              <dd class="text-ink-muted">Nagłówki, banery, menu i stopka, które wpisałeś w szablonie po polsku.</dd></div>
            <div><dt class="font-medium text-ink">Zostaje po polsku</dt>
              <dd class="text-ink-muted">Strony, blog, dokumenty prawne i e-maile do klientów. Zamówienia i faktury mają polskie nazwy produktów.</dd></div>
          </dl>
        </section>
      </div>
    }

    <sv-dialog heading="Dodaj język" [open]="adding()" (closed)="adding.set(false)">
      <fieldset>
        <legend class="mb-3 text-[13px] text-ink-soft">Język dodamy jako ukryty: klienci zobaczą go dopiero, gdy go opublikujesz.</legend>
        <div class="grid gap-2">
          @for (code of available(); track code) {
            <label class="flex cursor-pointer items-center gap-3 rounded-[10px] border px-3 py-2.5 text-[13.5px] transition-colors"
              [class.border-primary]="addCode() === code" [class.border-line]="addCode() !== code">
              <input type="radio" name="add-language" [value]="code" [checked]="addCode() === code" (change)="addCode.set(code)" />
              <span class="flex-1 font-medium text-ink">{{ title(code) }}</span>
              <span class="text-ink-muted">{{ nativeNames[code] }} · /{{ code }}/</span>
            </label>
          }
        </div>
      </fieldset>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="adding.set(false)">Anuluj</button>
        <button sv-button type="button" [disabled]="!addCode() || busy()" (click)="add()">Dodaj</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog [heading]="'Usunąć język: ' + (removing() ? label(removing()!.code) : '') + '?'" [open]="!!removing()" (closed)="removing.set(null)">
      @if (removing(); as l) {
        <p>Sklep przestanie być dostępny pod adresem /{{ l.code }}/, a klienci z tym językiem zobaczą go po polsku. Tłumaczenia zachowamy: wrócą,
          gdy dodasz ten język ponownie.</p>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="removing.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [disabled]="busy()" (click)="remove()">Usuń język</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class LanguagesPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(LanguagesApi);
  private readonly storefront = inject(StorefrontAdminApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly nativeNames = NATIVE_NAMES;

  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');

  private readonly reload = signal(0);
  protected readonly settings = rxResource({
    params: () => ({ t: this.ctx.tenantId(), n: this.reload() }),
    stream: ({ params }) => this.api.settings(params.t),
  });
  private readonly progressResource = rxResource({
    params: () => {
      const codes = this.settings.value()?.extra;
      return codes ? { t: this.ctx.tenantId(), codes } : undefined;
    },
    stream: ({ params }) => (params.codes.length
      ? forkJoin(Object.fromEntries(params.codes.map((c) => [c, this.api.progress(params.t, c)])))
      : of({} as Record<string, TranslationProgress>)),
  });

  /** Languages the store may still add. */
  protected readonly available = computed(() => {
    const s = this.settings.value();
    return s ? s.supported.filter((c) => !s.extra.includes(c)) : [];
  });

  protected readonly adding = signal(false);
  protected readonly addCode = signal<string | null>(null);
  protected readonly removing = signal<StoreLanguage | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected title(code: string): string {
    return languageTitle(code);
  }

  protected label(code: string): string {
    return LANGUAGE_LABELS[code] ?? code;
  }

  protected url(code: string): string | null {
    return languageUrl(this.ctx.store()?.primaryHostname, code);
  }

  protected progressLine(code: string): string {
    const p = this.progressResource.value()?.[code];
    if (!p) return this.progressResource.error() ? 'postęp niedostępny' : '…';
    const percent = progressPercent(p);
    return percent === null ? progressText(p) : `przetłumaczono ${percent}% (${progressText(p)})`;
  }

  protected openAdd(): void {
    this.addCode.set(this.available()[0] ?? null);
    this.adding.set(true);
  }

  protected async add(): Promise<void> {
    const code = this.addCode();
    if (!code) return;
    await this.run(async () => {
      await firstValueFrom(this.api.add(this.ctx.tenantId(), code));
      this.adding.set(false);
      this.reload.update((n) => n + 1);
      this.toast.success(`Dodano język: ${this.label(code)}. Jest ukryty, dopóki go nie opublikujesz.`);
    });
  }

  protected async publish(l: StoreLanguage, published: boolean): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.publish(this.ctx.tenantId(), l.code, published));
      this.reload.update((n) => n + 1);
      this.toast.success(published ? `Opublikowano język: ${this.label(l.code)}.` : `Ukryto język przed klientami: ${this.label(l.code)}.`);
    });
  }

  protected async remove(): Promise<void> {
    const l = this.removing();
    if (!l) return;
    await this.run(async () => {
      await firstValueFrom(this.api.remove(this.ctx.tenantId(), l.code));
      this.removing.set(null);
      this.reload.update((n) => n + 1);
      this.toast.success(`Usunięto język: ${this.label(l.code)}.`);
    });
  }

  protected async preview(code: string): Promise<void> {
    await openLanguagePreview(this.storefront, this.ctx.tenantId(), code, (m) => this.error.set(m));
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

/** Opens the store in a language in a new tab, through the preview link (hidden languages are seen there too). */
export async function openLanguagePreview(api: StorefrontAdminApi, tenantId: string, code: string, onError: (message: string) => void): Promise<void> {
  // The tab is opened before the request, so that the browser does not block it as a pop-up
  const tab = window.open('about:blank', '_blank');
  try {
    const link = await firstValueFrom(api.previewLink(tenantId));
    const url = languagePreviewUrl(link.url, code);
    if (tab && url) tab.location.href = url;
  } catch (e) {
    tab?.close();
    onError(ApiError.from(e).message);
  }
}
