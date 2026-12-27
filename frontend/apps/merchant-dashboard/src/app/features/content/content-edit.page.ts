import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContentApi, StorefrontAdminApi, StoresApi } from '@shopivo/api-client';
import { ContentEntry, ContentInput, ContentKind, ContentStatus } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, DatePipe, ButtonComponent, CardComponent, DialogComponent, LoadingComponent,
  TabOption, TabsComponent, ToastService, icons, slugify, rxResource } from '@shopivo/shared-ui';
import { EditHeaderComponent, HasUnsavedChanges, UnsavedBarComponent } from '@shopivo/shared-ui';
import { FormChanges } from '../../shared/form-changes';
import { firstValueFrom } from 'rxjs';
import { ContentTranslationsComponent } from './content-translations';
import { StoreContext } from '../store/store-context';
import { RichTextEditorComponent } from '../catalog/rich-text-editor';
import { SeoPanelComponent } from '../catalog/seo-panel';
import { DevicePreviewComponent } from './device-preview';
import { LegalDataFormComponent } from './legal-data-form';

interface Form {
  title: string; slug: string; excerpt: string; body: string; showInFooter: boolean; seoTitle: string; seoDescription: string;
}

const PLACEHOLDER = /\[uzupełnij[^\]]*\]/gi;

/** Editor of a page or blog post (route `tresci/nowa?rodzaj=` or `tresci/:id`). */
@Component({
  selector: 'sv-content-edit-page',
  imports: [ContentTranslationsComponent, RouterLink, EditHeaderComponent, UnsavedBarComponent, DevicePreviewComponent, LegalDataFormComponent, FormsModule, DatePipe, LucideDynamicIcon, CardComponent, BadgeComponent, ButtonComponent,
    AlertComponent, LoadingComponent, DialogComponent, TabsComponent, RichTextEditorComponent, SeoPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(input)': 'changes.touch()', '(change)': 'changes.touch()', '(click)': 'changes.touch()' },
  template: `
    @if (id() && entry.isLoading() && !entry.value()) {
      <sv-loading class="mt-2" variant="detail" />
    } @else if (id() && entry.error()) {
      <sv-alert tone="error" class="mt-6">Nie znaleziono strony.</sv-alert>
    } @else {
      <sv-unsaved-bar [dirty]="canWrite && changes.dirty()" [saving]="!!saving()" [label]="current() ? 'Niezapisane zmiany' : (kind() === 'POST' ? 'Niezapisany wpis' : 'Niezapisana strona')"
        [saveLabel]="current()?.status === 'PUBLISHED' ? 'Zapisz i opublikuj' : 'Zapisz szkic'" (save)="save(current()?.status ?? 'DRAFT')" (discard)="discard()" />
      <sv-edit-header [back]="['/sklep', ctx.tenantId(), kind() === 'POST' ? 'blog' : 'tresci']" [parent]="kind() === 'POST' ? 'Blog' : 'Strony'" [icon]="kind() === 'POST' ? 'pen' : 'pages'" [title]="heading()">
        @if (current(); as e) {
          <sv-badge edit-badge [tone]="e.status === 'PUBLISHED' ? 'success' : 'neutral'">{{ pubLabel(e.status) }}</sv-badge>
        }
      </sv-edit-header>

      @if (current()?.systemKey || placeholders()) {
        <section class="sv-card mt-5 overflow-hidden" aria-labelledby="fields-panel">
          <div class="flex flex-wrap items-start gap-4 p-5">
            <span class="flex size-10 shrink-0 items-center justify-center rounded-[10px]" [class]="placeholders() ? 'bg-warning-soft text-warning-ink' : 'bg-success/15 text-success-ink'">
              <svg [lucideIcon]="placeholders() ? (current()?.systemKey ? icons.legal : icons.pencil) : icons.check" [size]="18" /></span>
            <div class="min-w-0 flex-1">
              <h2 id="fields-panel" class="text-[15px] font-semibold text-ink">
                @if (placeholders()) {Do uzupełnienia: {{ fieldCount(placeholders()) }}} @else {Wszystkie pola ze wzoru są uzupełnione}
              </h2>
              <p class="mt-0.5 text-[13px] text-ink-soft">
                @if (placeholders()) {
                  Fragmenty na żółtym tle w treści czekają na Twoje dane. Kliknij pole poniżej, aby do niego przejść, i wpisz w jego miejsce właściwy tekst.
                  Strony z nieuzupełnionymi polami nie da się opublikować — możesz ją zapisać jako szkic.
                } @else {
                  Przeczytaj jeszcze całość i sprawdź, czy opis pasuje do Twojego sklepu.
                }
              </p>
              @if (placeholders()) {
                <ol class="mt-3 flex flex-wrap gap-1.5">
                  @for (m of missingItems(); track $index; let i = $index) {
                    <li><button type="button" class="inline-flex max-w-[340px] items-center gap-1.5 rounded-full border border-[#E8C25A] bg-[#FFF8E1] px-2.5 py-1 text-left text-[12.5px] text-warning-ink hover:bg-warning-soft"
                      [title]="m" (click)="goToField(i)"><span class="font-semibold tabular-nums">{{ i + 1 }}</span><span class="truncate">{{ m }}</span></button></li>
                  }
                </ol>
              }
            </div>
            @if (canWrite && current()?.systemKey) {
              <div class="flex flex-wrap gap-2">
                <button sv-button size="sm" [variant]="placeholders() ? 'primary' : 'secondary'" (click)="legalForm()?.openForm()"><svg [lucideIcon]="icons.pencil" />Dane w dokumentach</button>
                <button sv-button size="sm" variant="ghost" (click)="confirmTemplate.set(true)"><svg [lucideIcon]="icons.refresh" />Wstaw aktualny wzór</button>
              </div>
            }
          </div>
          @if (current()?.systemKey) {
            <div class="flex gap-3 border-t border-warning-line bg-warning-soft px-5 py-3.5 text-[13px] text-warning-ink">
              <svg class="mt-0.5 shrink-0" [lucideIcon]="icons.legal" [size]="16" />
              <p><strong class="font-semibold">Wzór dokumentu prawnego, nie porada prawna.</strong> Wypełniamy go danymi Twojej firmy, ale tylko Ty znasz zasady
                swojej sprzedaży. Przed publikacją daj dokument do sprawdzenia prawnikowi, zwłaszcza gdy sprzedajesz firmom, za granicę, produkty na zamówienie
                lub z krótkim terminem przydatności.</p>
            </div>
          } @else if (placeholders()) {
            <div class="flex gap-3 border-t border-line bg-canvas px-5 py-3 text-[12.5px] text-ink-soft">
              <svg class="mt-0.5 shrink-0" [lucideIcon]="icons.info" [size]="15" />
              <p>Wzór zawiera tylko ogólne zdania. Nie publikuj obietnic, których sklep nie spełnia (np. terminów dostawy czy darmowych zwrotów) — za treść strony
                odpowiada sprzedawca. Jeśli opisujesz zasady zwrotów lub reklamacji, muszą być zgodne z regulaminem.</p>
            </div>
          }
        </section>
      }
      @if (current()?.systemKey) {
        <sv-legal-data-form #dataForm (saved)="confirmTemplate.set(true)" />
        <sv-dialog heading="Wstawić aktualny wzór?" [open]="confirmTemplate()" (closed)="confirmTemplate.set(false)">
          <p class="text-[14px] text-ink-soft">Treść w edytorze zastąpimy wzorem wypełnionym aktualnymi danymi. Zmiana nie jest zapisana, dopóki nie klikniesz
            „Zapisz” lub „Opublikuj” — możesz ją przejrzeć w podglądzie.</p>
          <sv-alert tone="warning" class="mt-4">Twoje ręczne zmiany w treści tego dokumentu zostaną zastąpione.</sv-alert>
          <ng-container dialog-actions>
            <button sv-button variant="secondary" type="button" (click)="confirmTemplate.set(false)">Nie teraz</button>
            <button sv-button type="button" [loading]="loadingTemplate()" (click)="insertTemplate()">Wstaw wzór</button>
          </ng-container>
        </sv-dialog>
      }
      @if (error(); as e) {<sv-alert tone="error" class="mt-5">{{ e }}</sv-alert>}

      <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div class="min-w-0 space-y-6">
          <section class="sv-card p-5 sm:p-7" aria-label="Treść">
            <label class="sr-only" for="c-title">Tytuł</label>
            <input id="c-title" name="title" class="w-full bg-transparent text-[26px] font-semibold leading-tight tracking-[-0.01em] text-ink outline-none placeholder:text-ink-muted/50"
              maxlength="200" autocomplete="off" [placeholder]="kind() === 'POST' ? 'Tytuł wpisu' : 'Tytuł strony'" [disabled]="!canWrite" [(ngModel)]="f.title" />
            <p class="mt-1.5 truncate text-[12.5px] text-ink-muted">{{ host() }}{{ prefix() }}<span class="text-ink-soft">{{ f.slug || slugPreview() }}</span></p>

            @if (kind() === 'POST') {
              <div class="mt-5">
                <div class="flex items-baseline justify-between gap-3">
                  <label for="c-excerpt" class="text-[13px] font-medium text-ink">Zajawka <span class="font-normal text-ink-muted">(opcjonalnie)</span></label>
                  <span class="text-[12px] tabular-nums text-ink-muted">{{ f.excerpt.length }} / 300</span>
                </div>
                <textarea id="c-excerpt" name="excerpt" class="sv-input mt-1.5 !h-[72px] py-2" maxlength="300" placeholder="Dwa zdania zachęty — pokażemy je na liście wpisów i w Google."
                  [disabled]="!canWrite" [(ngModel)]="f.excerpt"></textarea>
              </div>
            }

            <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
              <sv-tabs label="Widok treści" [tabs]="viewTabs" [active]="view()" (activeChange)="view.set($any($event))" />
              <span class="text-[12px] tabular-nums text-ink-muted">{{ stats().words }} słów · ok. {{ stats().minutes }} min czytania</span>
            </div>
            @if (view() === 'edycja') {
              <div role="tabpanel" id="panel-edycja" aria-labelledby="tab-edycja" class="mt-3">
                <sv-rich-text-editor #editor [long]="true" [fields]="kind() === 'PAGE'" label="Treść" [placeholder]="kind() === 'POST' ? 'Zacznij pisać wpis…' : 'Treść strony…'"
                  [disabled]="!canWrite" [value]="f.body" (valueChange)="onBody($event)" />
                <p class="mt-2 text-[12px] text-ink-muted">Wklejony tekst trafia bez formatowania — użyj paska, aby dodać nagłówki, listy i linki (np. <code>/strona/regulamin</code>).</p>
              </div>
            } @else {
              <div role="tabpanel" id="panel-sklep" aria-labelledby="tab-sklep" class="mt-3">
                @if (current(); as e) {
                  <p class="mb-3 text-[12px] text-ink-muted">Tak {{ kind() === 'POST' ? 'wpis widzą' : 'stronę widzą' }} klienci — w wyglądzie Twojego sklepu. Pokazuje zapisaną wersję; po zmianach zapisz i kliknij „Odśwież”.</p>
                  <sv-device-preview [url]="previewUrl()" [title]="'Podgląd: ' + e.title" />
                } @else {
                  <p class="rounded-[10px] bg-canvas px-4 py-6 text-center text-[13px] text-ink-muted">Zapisz {{ kind() === 'POST' ? 'wpis' : 'stronę' }} jako szkic, aby zobaczyć {{ kind() === 'POST' ? 'go' : 'ją' }} w wyglądzie sklepu.</p>
                }
              </div>
            }
          </section>

          <sv-seo-panel idPrefix="c" [kind]="kind() === 'POST' ? 'post' : 'page'" [pathPrefix]="prefix()" [name]="f.title" [text]="seoText()"
            [storeName]="ctx.store()?.name ?? ''" [host]="ctx.store()?.primaryHostname ?? ''" [disabled]="!canWrite"
            [(slug)]="f.slug" [(title)]="f.seoTitle" [(description)]="f.seoDescription" />

          @if (current(); as e) {
            <sv-content-translations class="block" [entryId]="e.id" [post]="e.kind === 'POST'" [polishTitle]="e.title" [polishBody]="e.body"
              [canWrite]="canWrite" />
          }
        </div>

        <div class="space-y-6">
          <sv-card heading="Publikacja">
            @if (current(); as e) {
              <dl class="space-y-1.5 text-[13px]">
                <div class="flex justify-between gap-2"><dt class="text-ink-muted">Status</dt><dd class="font-medium text-ink">{{ pubLabel(e.status) }}</dd></div>
                @if (e.publishedAt) {<div class="flex justify-between gap-2"><dt class="text-ink-muted">Pierwsza publikacja</dt><dd class="text-ink">{{ e.publishedAt | svDate: 'date' }}</dd></div>}
                @if (e.publishedRevision) {<div class="flex justify-between gap-2"><dt class="text-ink-muted">Wersja</dt><dd class="text-ink">{{ e.publishedRevision }}</dd></div>}
              </dl>
              @if (e.systemKey && e.status === 'PUBLISHED') {
                <p class="mt-3 text-[12px] text-ink-muted">Każda opublikowana zmiana tworzy nową wersję. Przy zamówieniu zapisujemy, którą wersję regulaminu zaakceptował klient.</p>
              }
            } @else {
              <p class="text-[13px] text-ink-muted">{{ kind() === 'POST' ? 'Nowy wpis' : 'Nowa strona' }} — zapisz jako szkic lub od razu opublikuj.</p>
            }
            @if (canWrite) {
              <div class="mt-4 flex flex-col gap-2">
                @if (current()?.status === 'PUBLISHED') {
                  <button sv-button [loading]="saving() === 'PUBLISHED'" (click)="save('PUBLISHED')">Zapisz i opublikuj zmiany</button>
                  <button sv-button variant="secondary" [loading]="saving() === 'DRAFT'" (click)="save('DRAFT')">Wycofaj publikację</button>
                } @else {
                  <button sv-button variant="accent" [loading]="saving() === 'PUBLISHED'" (click)="save('PUBLISHED')">Opublikuj</button>
                  <button sv-button variant="secondary" [loading]="saving() === 'DRAFT'" (click)="save('DRAFT')">Zapisz szkic</button>
                }
              </div>
            }
            @if (current(); as e) {
              <div class="mt-4 flex flex-col gap-2 border-t border-line pt-4">
                @if (e.status === 'PUBLISHED') {
                  <a sv-button variant="ghost" [href]="storeUrl() + e.path" target="_blank" rel="noopener"><svg [lucideIcon]="icons.external" />Zobacz w sklepie</a>
                } @else if (canPreview) {
                  <button sv-button variant="ghost" (click)="preview(e.path)"><svg [lucideIcon]="icons.eye" />Podgląd w sklepie</button>
                }
                @if (canWrite) {<button sv-button variant="ghost" class="!text-danger-ink" (click)="confirmDelete.set(true)"><svg [lucideIcon]="icons.trash" />Usuń</button>}
              </div>
            }
          </sv-card>

          @if (kind() === 'PAGE') {
            <sv-card heading="Wyświetlanie">
              @if (current()?.systemKey) {
                <p class="text-[13px] text-ink-muted">Dokumenty prawne są zawsze w stopce sklepu, a regulamin i polityka prywatności także przy zamówieniu.</p>
              } @else {
                <p class="text-[13px] text-ink-muted">Opublikowana strona działa pod swoim adresem. Żeby klienci do niej trafili, dodaj link:</p>
                <ul class="mt-3 space-y-2 text-[13px]">
                  <li><a class="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'menu-sklepu']"><svg [lucideIcon]="icons.menu" [size]="14" />w menu nagłówka</a></li>
                  <li><a class="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'edytor-wygladu']"><svg [lucideIcon]="icons.appearance" [size]="14" />w kolumnie stopki (edytor wyglądu → Stopka)</a></li>
                </ul>
              }
            </sv-card>
          }

        </div>
      </div>
    }

    <sv-dialog [heading]="kind() === 'POST' ? 'Usunąć wpis?' : 'Usunąć stronę?'" [open]="confirmDelete()" (closed)="confirmDelete.set(false)">
      „{{ f.title }}” zniknie ze sklepu. Tej operacji nie można cofnąć.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="confirmDelete.set(false)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="deleting()" (click)="remove()">Usuń</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class ContentEditPage implements OnInit, HasUnsavedChanges {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  private readonly admin = inject(StorefrontAdminApi);
  private readonly storesApi = inject(StoresApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('CONTENT_WRITE');
  protected readonly canPreview = this.ctx.can('THEMES_WRITE');
  protected readonly viewTabs: TabOption[] = [{ id: 'edycja', label: 'Edycja' }, { id: 'sklep', label: 'Podgląd w sklepie' }];

  /** Route param (absent for a new entry). */
  readonly id = input<string>();
  /** Query param for a new entry. */
  readonly rodzaj = input<string>();

  protected f: Form = { title: '', slug: '', excerpt: '', body: '', showInFooter: false, seoTitle: '', seoDescription: '' };
  protected readonly view = signal<'edycja' | 'sklep'>('edycja');
  private readonly previewLink = rxResource({
    params: () => (this.view() === 'sklep' ? this.ctx.tenantId() : undefined),
    stream: ({ params }) => this.admin.previewLink(params),
  });
  protected readonly previewUrl = computed(() => {
    const e = this.current();
    const link = this.previewLink.hasValue() ? this.previewLink.value()?.url : null;
    if (!e || !link) return null;
    const url = new URL(link);
    url.pathname = e.path;
    return url.toString();
  });
  protected readonly saving = signal<ContentStatus | null>(null);
  protected readonly deleting = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly saved = signal<ContentEntry | null>(null);
  /** Bumped on every edit so `placeholders` re-evaluates (the form object is mutated by ngModel). */
  private readonly bodyVersion = signal(0);

  protected readonly entry = rxResource({
    params: () => (this.id() ? { t: this.ctx.tenantId(), id: this.id()! } : undefined),
    stream: ({ params }) => this.api.get(params.t, params.id),
  });
  private readonly config = rxResource({ stream: () => this.storesApi.config() });
  protected readonly current = computed(() => this.saved() ?? (this.entry.hasValue() ? this.entry.value() : null));
  protected readonly kind = computed<ContentKind>(() => this.current()?.kind ?? (this.rodzaj() === 'POST' ? 'POST' : 'PAGE'));
  protected readonly prefix = computed(() => (this.kind() === 'POST' ? '/blog/' : '/strona/'));
  protected readonly heading = computed(() => this.current()?.title ?? (this.kind() === 'POST' ? 'Nowy wpis' : 'Nowa strona'));
  protected readonly placeholders = computed(() => {
    this.bodyVersion();
    this.current();
    return (this.f.body.match(PLACEHOLDER) ?? []).length;
  });
  protected readonly missingItems = computed(() => {
    this.bodyVersion();
    this.current();
    return (this.f.body.match(PLACEHOLDER) ?? []).map((m) => m.replace(/^\[uzupełnij:?\s*/i, '').replace(/\]$/, '').trim() || 'uzupełnij');
  });
  private readonly editor = viewChild<RichTextEditorComponent>('editor');
  protected readonly legalForm = viewChild(LegalDataFormComponent);
  protected fieldCount(n: number): string {
    return n === 1 ? '1 pole' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? `${n} pola` : `${n} pól`;
  }
  /** Shows the n-th field in the editor (switching from the store preview if needed). */
  protected goToField(n: number): void {
    this.view.set('edycja');
    setTimeout(() => this.editor()?.focusField(n));
  }
  protected readonly confirmTemplate = signal(false);
  protected readonly loadingTemplate = signal(false);

  /** Puts the template (filled with the current data) into the editor; the merchant reviews and saves it. */
  protected async insertTemplate(): Promise<void> {
    const key = this.current()?.systemKey;
    if (!key) return;
    this.loadingTemplate.set(true);
    try {
      this.f.body = (await firstValueFrom(this.api.legalTemplate(this.ctx.tenantId(), key))).body;
      this.bodyVersion.update((v) => v + 1);
      this.confirmTemplate.set(false);
      this.view.set('edycja');
      this.toast.success('Wstawiono wzór — sprawdź treść i zapisz lub opublikuj.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.loadingTemplate.set(false);
    }
  }

  protected readonly storeUrl = computed(() =>
    (this.config.value()?.storefrontUrlTemplate ?? 'https://{host}').replace('{host}', this.ctx.store()?.primaryHostname ?? ''));

  private loadedId: string | null = null;

  constructor() {
    // Blog posts have their own editor (old links to tresci/… keep working)
    effect(() => {
      const e = this.entry.hasValue() ? this.entry.value() : null;
      if (e?.kind === 'POST') untracked(() => void this.leave(['/sklep', this.ctx.tenantId(), 'blog', e.id], { replaceUrl: true }));
    });
    // Copy the loaded entry into the editable form once per entry (later saves keep the user's edits).
    effect(() => {
      const e = this.current();
      if (e && e.id !== this.loadedId) {
        this.loadedId = e.id;
        this.f = { title: e.title, slug: e.slug, excerpt: e.excerpt ?? '', body: e.body, showInFooter: e.showInFooter,
          seoTitle: e.seoTitle ?? '', seoDescription: e.seoDescription ?? '' };
        untracked(() => {
          this.bodyVersion.update((v) => v + 1);
          this.changes.markSaved();
        });
      }
    });
  }

  /** What the form holds, to tell whether anything changed since loading or saving. */
  protected readonly changes = new FormChanges(() => JSON.stringify(this.f));
  /** Set right before leaving on purpose (saved, deleted, discarded). */
  private leaving = false;

  ngOnInit(): void {
    if (!this.id() && this.rodzaj() === 'POST') void this.leave(['/sklep', this.ctx.tenantId(), 'blog', 'nowy'], { replaceUrl: true });
    if (!this.id()) this.changes.markSaved();
  }

  hasUnsavedChanges(): boolean {
    return this.canWrite && !this.leaving && this.changes.dirty();
  }

  protected discard(): void {
    const e = this.current();
    if (!e) {
      void this.leave(['/sklep', this.ctx.tenantId(), this.kind() === 'POST' ? 'blog' : 'tresci']);
      return;
    }
    this.f = { title: e.title, slug: e.slug, excerpt: e.excerpt ?? '', body: e.body, showInFooter: e.showInFooter,
      seoTitle: e.seoTitle ?? '', seoDescription: e.seoDescription ?? '' };
    this.bodyVersion.update((v) => v + 1);
    this.changes.markSaved();
  }

  private async leave(path: unknown[], extras: { replaceUrl?: boolean; queryParams?: Record<string, string | null> } = {}): Promise<void> {
    this.leaving = true;
    if (!(await this.router.navigate(path, extras))) this.leaving = false;
  }

  protected onBody(md: string): void {
    this.f.body = md;
    this.bodyVersion.update((v) => v + 1);
  }

  /** Words and reading time of the text (about 200 words a minute). */
  protected readonly stats = computed(() => {
    this.bodyVersion();
    const words = this.f.body.replace(/[#*\[\]()_>-]+/g, ' ').split(/\s+/).filter((w) => /\p{L}|\d/u.test(w)).length;
    return { words, minutes: Math.max(1, Math.round(words / 200)) };
  });
  protected readonly host = computed(() => this.ctx.store()?.primaryHostname ?? '');

  protected pubLabel(s: ContentStatus): string {
    return s === 'DRAFT' ? 'Szkic' : this.kind() === 'POST' ? 'Opublikowany' : 'Opublikowana';
  }

  /** Text for the automatic Google description: the excerpt, or the body without headings and list markers. */
  protected seoText(): string {
    if (this.f.excerpt.trim()) return this.f.excerpt;
    return this.f.body.split('\n').filter((l) => !/^#{1,6}\s/.test(l) && l.trim() !== '---')
      .map((l) => l.replace(/^\s*(-|\d+\.)\s+/, '')).join(' ');
  }
  protected slugPreview(): string {
    return slugify(this.f.title) || (this.kind() === 'POST' ? 'adres-z-tytulu-wpisu' : 'adres-z-tytulu');
  }

  protected async save(status: ContentStatus): Promise<void> {
    this.error.set(null);
    this.saving.set(status);
    const e = this.current();
    const input: ContentInput = {
      kind: this.kind(), title: this.f.title.trim(), slug: this.f.slug.trim() || null, excerpt: this.f.excerpt.trim() || null, body: this.f.body,
      status, showInFooter: this.f.showInFooter, seoTitle: this.f.seoTitle.trim() || null, seoDescription: this.f.seoDescription.trim() || null,
      version: e?.version ?? 0,
    };
    try {
      const result = await firstValueFrom(e ? this.api.update(this.ctx.tenantId(), e.id, input) : this.api.create(this.ctx.tenantId(), input));
      this.saved.set(result);
      this.loadedId = result.id;
      this.f.slug = result.slug;
      this.bodyVersion.update((v) => v + 1);
      this.changes.markSaved();
      this.toast.success(status === 'PUBLISHED' ? 'Opublikowano.' : e?.status === 'PUBLISHED' ? 'Wycofano publikację.' : 'Zapisano szkic.');
      if (!e) await this.leave(['/sklep', this.ctx.tenantId(), 'tresci', result.id], { replaceUrl: true });
    } catch (err) {
      this.error.set(ApiError.from(err).message);
    } finally {
      this.saving.set(null);
    }
  }

  protected async remove(): Promise<void> {
    const e = this.current();
    if (!e) return;
    this.deleting.set(true);
    try {
      await firstValueFrom(this.api.delete(this.ctx.tenantId(), e.id));
      this.toast.success('Usunięto.');
      await this.leave(['/sklep', this.ctx.tenantId(), e.kind === 'POST' ? 'blog' : 'tresci']);
    } catch (err) {
      this.confirmDelete.set(false);
      this.error.set(ApiError.from(err).message);
    } finally {
      this.deleting.set(false);
    }
  }

  protected async preview(path: string): Promise<void> {
    const tab = window.open('', '_blank');
    try {
      const link = new URL((await firstValueFrom(this.admin.previewLink(this.ctx.tenantId()))).url);
      link.pathname = path;
      if (tab) {
        tab.opener = null;
        tab.location.href = link.toString();
      } else {
        window.location.assign(link.toString());
      }
    } catch (err) {
      tab?.close();
      this.toast.error(ApiError.from(err).message);
    }
  }
}
