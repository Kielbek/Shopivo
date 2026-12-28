import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContentApi, SeoSettings, StoresApi } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, CardComponent, FieldComponent, LoadingComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

const GOOGLE_FILE = /^google[a-f0-9]{8,32}\.html$/;

/**
 * Search engines: the sitemap and robots.txt addresses to copy, and site ownership for Google Search Console (an HTML tag
 * or the HTML file Google gives) and Bing Webmaster Tools. The store serves the tags and the file itself.
 */
@Component({
  selector: 'sv-seo-google',
  imports: [FormsModule, RouterLink, LucideDynamicIcon, CardComponent, ButtonComponent, AlertComponent, FieldComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!published()) {
      <sv-alert tone="info" class="mt-6">Sklep nie jest jeszcze opublikowany. Wyszukiwarki zobaczą go — i potwierdzą własność — dopiero po publikacji.
        Kody możesz zapisać już teraz.</sv-alert>
    }

    <sv-card class="mt-6" heading="Mapa strony i robots.txt" subheading="Sklep tworzy je sam i aktualizuje przy każdej zmianie produktów, kategorii, stron, wpisów i FAQ.">
      <ul class="grid grid-cols-[minmax(0,1fr)] gap-2">
        @for (f of files(); track f.label) {
          <li class="flex flex-col gap-2 rounded-[10px] border border-line px-4 py-3 sm:flex-row sm:items-center">
            <div class="min-w-0 flex-1">
              <p class="text-[13px] font-medium text-ink">{{ f.label }}</p>
              <code class="block truncate text-[12.5px] text-ink-soft" [title]="f.url">{{ f.url }}</code>
            </div>
            <div class="flex shrink-0 gap-2">
              <button sv-button variant="secondary" size="sm" type="button" (click)="copy(f.url)">@if (copied() === f.url) {<svg [lucideIcon]="icons.check" />Skopiowano} @else {<svg [lucideIcon]="icons.copy" />Kopiuj}</button>
              @if (published()) {<a sv-button variant="ghost" size="sm" [href]="f.url" target="_blank" rel="noopener"><svg [lucideIcon]="icons.external" />Otwórz</a>}
            </div>
          </li>
        }
      </ul>
    </sv-card>

    @if (data.isLoading() && !data.value()) {
      <sv-loading />
    } @else if (data.error()) {
      <sv-alert tone="error" class="mt-4">Nie udało się wczytać ustawień. Odśwież stronę.</sv-alert>
    } @else {
      <form (ngSubmit)="save()">
        <sv-card class="mt-4" heading="Google Search Console" subheading="Pokazuje, jak sklep wypada w wyszukiwarce Google: na jakie frazy się wyświetla, ile osób klika i czy Google widzi wszystkie strony.">
          <ol class="grid gap-3 text-[13px] text-ink">
            <li class="flex gap-3"><span class="step">1</span>
              <span>Otwórz <a class="sv-link" href="https://search.google.com/search-console" target="_blank" rel="noopener">Google Search Console</a>,
                kliknij „Dodaj usługę” i wybierz <strong class="font-medium">Prefiks URL</strong>. Wpisz adres sklepu:
                <code class="break-all rounded bg-canvas px-1.5 py-0.5 text-[12.5px]">{{ storeUrl() }}</code>
                <button type="button" class="sv-link ml-1 text-[12.5px]" (click)="copy(storeUrl())">kopiuj</button></span></li>
            <li class="flex gap-3"><span class="step">2</span>
              <span>Google zaproponuje sposoby weryfikacji. Wybierz jeden: <strong class="font-medium">Tag HTML</strong> (skopiuj cały tag) albo
                <strong class="font-medium">Plik HTML</strong> (pobierz plik). Wklej tag lub wybierz plik poniżej i zapisz.</span></li>
            <li class="flex gap-3"><span class="step">3</span>
              <span>Wróć do Search Console i kliknij „Zweryfikuj”. Potem w zakładce „Mapy witryn” dodaj adres mapy strony z karty powyżej.</span></li>
          </ol>

          <div class="mt-5 grid gap-4 border-t border-line pt-5 lg:grid-cols-2">
            <sv-field label="Tag HTML z Google" for="seo-google" [optional]="true" [error]="errors()['google'] ?? null"
              hint="Możesz wkleić cały tag <meta …> — zapiszemy z niego sam kod.">
              <input id="seo-google" name="google" class="sv-input font-mono text-[12.5px]" maxlength="300" autocomplete="off" spellcheck="false"
                placeholder='<meta name="google-site-verification" content="…" />' [disabled]="!canSeo" [(ngModel)]="google" />
            </sv-field>
            <div>
              <p class="text-[13px] font-medium text-ink">albo plik HTML z Google <span class="font-normal text-ink-muted">(opcjonalnie)</span></p>
              <div class="mt-1.5 flex flex-wrap items-center gap-2">
                @if (file) {
                  <span class="inline-flex min-w-0 items-center gap-2 rounded-[8px] bg-canvas px-3 py-2 text-[12.5px] text-ink ring-1 ring-line">
                    <svg [lucideIcon]="icons.check" [size]="14" class="shrink-0 text-success-ink" /><code class="truncate">{{ file }}</code></span>
                  @if (canSeo) {<button sv-button variant="ghost" size="sm" type="button" (click)="file = ''; touched.set(touched() + 1)">Usuń</button>}
                }
                @if (canSeo) {
                  <input #picker type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept=".html,text/html" (change)="pickFile($event)" />
                  <button sv-button variant="secondary" size="sm" type="button" (click)="picker.click()"><svg [lucideIcon]="icons.upload" />{{ file ? 'Wybierz inny' : 'Wybierz plik' }}</button>
                }
              </div>
              <p class="mt-1.5 text-[12.5px]" [class]="errors()['file'] ? 'text-danger-ink' : 'text-ink-muted'">
                {{ errors()['file'] ?? 'Plik w rodzaju google1a2b3c….html. Sklep udostępni go pod adresem, którego szuka Google.' }}</p>
              @if (file && published()) {
                <a class="sv-link mt-1 inline-flex items-center gap-1 text-[12.5px]" [href]="storeUrl() + '/' + file" target="_blank" rel="noopener">Sprawdź plik w sklepie</a>
              }
            </div>
          </div>
          @if (domainNote()) {
            <p class="mt-4 text-[12.5px] text-ink-muted">Masz własną domenę? Dodaj w Search Console prefiks URL z tą domeną — weryfikacja tagiem lub plikiem działa tak samo.
              Usługa typu „Domena” wymaga rekordu DNS u rejestratora domeny.</p>
          }
        </sv-card>

        <sv-card class="mt-4" heading="Bing Webmaster Tools" subheading="Bing zasila też wyniki m.in. DuckDuckGo i Ecosii. Jeśli sklep jest już zweryfikowany w Google, Bing pozwala zaimportować go z Search Console bez kodu.">
          <sv-field label="Kod z Bing (msvalidate.01)" for="seo-bing" [optional]="true" [error]="errors()['bing'] ?? null"
            hint="W Bing Webmaster Tools wybierz weryfikację „HTML Meta Tag” i wklej cały tag.">
            <input id="seo-bing" name="bing" class="sv-input font-mono text-[12.5px] lg:max-w-[560px]" maxlength="300" autocomplete="off" spellcheck="false"
              placeholder='<meta name="msvalidate.01" content="…" />' [disabled]="!canSeo" [(ngModel)]="bing" />
          </sv-field>
          <a class="sv-link mt-3 inline-flex items-center gap-1.5 text-[13px]" href="https://www.bing.com/webmasters" target="_blank" rel="noopener">
            <svg [lucideIcon]="icons.external" [size]="14" />Otwórz Bing Webmaster Tools</a>
        </sv-card>

        @if (canSeo) {
          <div class="mt-4 flex items-center justify-end gap-3">
            @if (changed()) {<span class="text-[12.5px] text-ink-muted">Niezapisane zmiany</span>}
            <button sv-button type="submit" [disabled]="!changed()" [loading]="saving()">Zapisz</button>
          </div>
        } @else {
          <p class="mt-4 text-[12.5px] text-ink-muted">Zmiany może zapisać osoba z uprawnieniem do SEO.</p>
        }
      </form>
    }

    <p class="mt-6 text-[12.5px] text-ink-muted">
      Tytuły i opisy dla wyszukiwarek ustawisz przy każdym <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'produkty']">produkcie</a>,
      kategorii, stronie i wpisie. Stare adresy przekierujesz w zakładce <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'przekierowania']">Przekierowania</a>.
    </p>
  `,
  styles: [`
    .step { display: flex; flex: none; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 999px;
      background: var(--color-primary-soft, #EDF3FC); color: var(--color-primary-strong, #24478C); font-size: 12px; font-weight: 600; }
  `],
})
export class SeoGoogleComponent {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  private readonly stores = inject(StoresApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly canSeo = this.ctx.can('SEO_WRITE');

  protected readonly data = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.seoSettings(params) });
  private readonly config = rxResource({ stream: () => this.stores.config() });

  protected google = '';
  protected file = '';
  protected bing = '';
  /** Bumped on every edit, so `changed` (read by the template) is recomputed for ngModel edits too. */
  protected readonly touched = signal(0);
  protected readonly saving = signal(false);
  protected readonly errors = signal<Record<string, string>>({});

  protected readonly published = computed(() => this.ctx.store()?.status === 'PUBLISHED');
  protected readonly storeUrl = computed(() =>
    (this.config.value()?.storefrontUrlTemplate ?? 'https://{host}').replace('{host}', this.ctx.store()?.primaryHostname ?? '').replace(/\/+$/, ''));
  protected readonly files = computed(() => [
    { label: 'Mapa strony (sitemap.xml) — tę dodaj w Search Console i Bing', url: `${this.storeUrl()}/sitemap.xml` },
    { label: 'robots.txt — wskazuje wyszukiwarkom mapę strony', url: `${this.storeUrl()}/robots.txt` },
  ]);
  protected readonly domainNote = computed(() => {
    const d = this.config.value()?.platformDomain;
    return !!d && !!this.ctx.store()?.primaryHostname && !this.ctx.store()!.primaryHostname!.endsWith('.' + d);
  });

  constructor() {
    effect(() => {
      const v = this.data.value();
      untracked(() => {
        if (!v) return;
        this.google = v.googleVerification ?? '';
        this.file = v.googleHtmlFile ?? '';
        this.bing = v.bingVerification ?? '';
        this.touched.set(this.touched() + 1);
      });
    });
  }

  protected changed(): boolean {
    this.touched();
    const v = this.data.value();
    return !!v && (this.google.trim() !== (v.googleVerification ?? '') || this.file !== (v.googleHtmlFile ?? '') || this.bing.trim() !== (v.bingVerification ?? ''));
  }

  /** Only the file's name is needed (the store answers with the line Google expects); its content is checked to match. */
  protected async pickFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    const errors = { ...this.errors() };
    delete errors['file'];
    if (!GOOGLE_FILE.test(f.name)) {
      this.errors.set({ ...errors, file: 'To nie jest plik weryfikacyjny Google — jego nazwa zaczyna się od „google” i kończy na „.html”. Nie zmieniaj nazwy pobranego pliku.' });
      return;
    }
    const text = f.size < 2000 ? await f.text() : '';
    if (!text.includes(`google-site-verification: ${f.name}`)) {
      this.errors.set({ ...errors, file: 'Zawartość pliku nie pasuje do jego nazwy. Pobierz plik jeszcze raz z Search Console.' });
      return;
    }
    this.errors.set(errors);
    this.file = f.name;
    this.touched.set(this.touched() + 1);
  }

  protected async save(): Promise<void> {
    const input: SeoSettings = { googleVerification: this.google.trim() || null, googleHtmlFile: this.file || null, bingVerification: this.bing.trim() || null };
    this.saving.set(true);
    this.errors.set({});
    try {
      this.data.set(await firstValueFrom(this.api.saveSeoSettings(this.ctx.tenantId(), input)));
      this.toast.success(input.googleVerification || input.googleHtmlFile || input.bingVerification
        ? 'Zapisano. Teraz kliknij „Zweryfikuj” w Search Console lub Bing.' : 'Zapisano.');
    } catch (e) {
      const err = ApiError.from(e);
      const field = err.code === 'GOOGLE_TOKEN_INVALID' ? 'google' : err.code === 'GOOGLE_FILE_INVALID' ? 'file' : err.code === 'BING_TOKEN_INVALID' ? 'bing' : null;
      if (field) this.errors.set({ [field]: err.message });
      else this.toast.error(err.message);
    } finally {
      this.saving.set(false);
    }
  }

  /** What was just copied: its button shows a tick and "Skopiowano" for a moment. */
  protected readonly copied = signal<string | null>(null);
  private copiedTimer?: ReturnType<typeof setTimeout>;

  private flashCopied(key: string): void {
    clearTimeout(this.copiedTimer);
    this.copied.set(key);
    this.copiedTimer = setTimeout(() => this.copied.set(null), 2000);
  }

  protected copy(text: string): void {
    void navigator.clipboard?.writeText(text).then(() => this.flashCopied(text), () => this.toast.error('Nie udało się skopiować.'));
  }
}
