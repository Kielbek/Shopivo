import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, LanguagesApi, StorefrontAdminApi, type StoreLanguage, type TranslationProgress } from '@shopivo/api-client';
import {
  AlertComponent, ButtonComponent, DialogComponent, EditHeaderComponent, LoadingComponent, MenuComponent, MenuItemComponent, ToastService, icons, rxResource,
} from '@shopivo/shared-ui';
import { catchError, firstValueFrom, forkJoin, of } from 'rxjs';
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
    <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'ustawienia', 'sklep-i-zakupy']" parent="Sklep i zakupy" icon="domains" title="Języki sklepu">
      @if (canWrite && available().length) {
        <button edit-actions sv-button size="sm" type="button" (click)="openAdd()"><svg [lucideIcon]="icons.plus" />Dodaj język</button>
      }
    </sv-edit-header>
    <p class="mt-2 text-[13px] text-ink-soft">Każdy język ma własny adres. Klienci wybierają język w stopce sklepu.</p>

    @if (settings.isLoading() && !settings.hasValue()) {
      <div class="mt-6"><sv-loading variant="list" /></div>
    } @else if (settings.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać języków sklepu.</sv-alert>
    } @else if (settings.value(); as s) {
      <div class="mt-5 grid gap-4">
        <section class="sv-card" aria-label="Języki sklepu">
          <ul aria-label="Lista języków">
            <li class="main">
              <span class="code">PL</span>
              <div><h2>Polski</h2><small>Język podstawowy</small></div>
              <span class="state live">Domyślny</span>
            </li>
            @for (l of s.languages; track l.code) {
              <li class="language">
                <div class="identity">
                  <span class="code">{{ l.code.toUpperCase() }}</span>
                  <div><h2><a [routerLink]="[l.code]">{{ title(l.code) }}</a></h2>
                    <small>{{ l.name }} · /{{ l.code }}/</small></div>
                </div>
                <span class="state" [class.live]="l.published">{{ l.published ? 'Opublikowany' : 'Ukryty' }}</span>
                <div class="actions">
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
                </div>
                <div class="progress">
                  @if (progressResource.value()?.[l.code]; as p) {
                    <div class="summary"><span>{{ progressText(p) }}</span>
                      @if (percent(p) !== null) {<b>{{ percent(p) }}%</b>}
                    </div>
                    @if (percent(p) !== null) {
                      <progress max="100" [value]="percent(p) ?? 0" [attr.aria-label]="'Tłumaczenie katalogu: ' + title(l.code)"></progress>
                    }
                  } @else if (progressResource.isLoading()) { Wczytywanie postępu… }
                  @else { Postęp niedostępny. <button class="underline" (click)="progressResource.reload()">Spróbuj ponownie</button> }
                </div>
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

        <section class="sv-card help">
          <svg [lucideIcon]="icons.domains" [size]="20" />
          <div>
            <h2>Jak działają tłumaczenia?</h2>
            <p>Szablon zawiera tłumaczenia przycisków, koszyka i konta. E-maile o zamówieniu korzystają z języka klienta.</p>
            <p>Uzupełnij katalog, strony, blog i FAQ. W zakładce „Własne teksty” możesz zmienić też treść szablonu. Brakujące tłumaczenia zastąpi tekst po polsku.</p>
          </div>
        </section>
      </div>
    }

    <sv-dialog [sheet]="true" heading="Dodaj język" [open]="adding()" (closed)="adding.set(false)">
      <fieldset>
        @if (error()) {<sv-alert tone="error">{{ error() }}</sv-alert>}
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
  styles: `
    :host { display:block; container: languages / inline-size; }
    .main, .identity, .actions, .summary, .help { display:flex; align-items:center; gap:12px; }
    .main, .language, .help { padding:20px; }
    .main .state { margin-left:auto; }
    h2 { font-size:15px; font-weight:600; }
    h2 a:hover { text-decoration:underline; }
    small, .progress, .help p { color:var(--color-ink-soft); font-size:12.5px; }
    .language { display:grid; grid-template-columns: minmax(155px,1fr) minmax(220px,1.35fr) 120px auto;
      grid-template-areas:"name progress status actions"; align-items:center; gap:18px; border-top:1px solid var(--color-line); }
    .identity { grid-area:name; }
    .code { display:grid; place-items:center; width:39px; height:39px; border-radius:12px; background:var(--color-primary-soft); color:var(--color-primary); font-size:13px; font-weight:600; }
    .main .code { color:var(--color-ink); background:var(--color-chip); }
    .state { grid-area:status; display:inline-flex; justify-self:start; align-items:center; gap:6px; border-radius:20px; padding:4px 9px;
      background:var(--color-chip); font-size:12px; font-weight:500; color:var(--color-ink-soft); }
    .state:before { content:''; width:6px; height:6px; border-radius:50%; background:currentColor; }
    .live { color:var(--color-success-ink); background:var(--color-success-soft); }
    .actions { grid-area:actions; gap:4px; }
    .progress { grid-area:progress; }
    .summary { justify-content:space-between; gap:6px; }
    .summary b { font-weight:550; color:var(--color-ink); }
    progress { display:block; width:100%; height:6px; margin-top:8px; border-radius:5px; overflow:hidden; accent-color:#3063c6; }
    progress::-webkit-progress-bar { background:var(--color-chip); }
    progress::-webkit-progress-value { background:var(--color-primary); border-radius:5px; }
    .help { align-items:start; }
    .help svg { flex:none; margin-top:2px; }
    .help p { margin-top:6px; font-size:13px; line-height:1.55; }
    @container languages (max-width:760px) {
      .language { grid-template-columns:1fr auto; grid-template-areas:"name status" "progress progress" "actions actions"; gap:13px; }
      .main,.language,.help { padding:15px; }
      .main,.identity { gap:8px; }
      .actions { justify-content:space-between; }
    }
    @container languages (max-width:330px) { .code { display:none; } }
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
  protected readonly progressResource = rxResource({
    params: () => {
      const codes = this.settings.hasValue() ? this.settings.value().extra : undefined;
      return codes ? { t: this.ctx.tenantId(), codes } : undefined;
    },
    stream: ({ params }) => (params.codes.length
      ? forkJoin(Object.fromEntries(params.codes.map((c) => [c, this.api.progress(params.t, c).pipe(catchError(() => of(null)))])))
      : of({} as Record<string, TranslationProgress>)),
  });

  /** Languages the store may still add. */
  protected readonly available = computed(() => {
    const s = this.settings.hasValue() ? this.settings.value() : null;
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

  protected readonly percent = progressPercent;
  protected readonly progressText = progressText;

  protected openAdd(): void {
    this.error.set(null);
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
    if (this.busy()) return;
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
