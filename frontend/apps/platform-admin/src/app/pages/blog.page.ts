import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { AdminApi, ApiError, PlatformArticleInput, PlatformArticleRow, SessionStore } from '@shopivo/api-client';
import { BLOG_CATEGORIES, BLOG_COVERS, articleHtml, readingMinutes, wordCount } from '@shopivo/landing';
import {
  AlertComponent, BadgeComponent, ButtonComponent, DatePipe, EmptyStateComponent, FieldComponent, LoadingComponent, PageHeaderComponent,
  SelectComponent, ToastService, rxResource, ConfirmService } from '@shopivo/shared-ui';
import { firstValueFrom, of } from 'rxjs';

const CATEGORY_LABEL = Object.fromEntries(BLOG_CATEGORIES.map((c) => [c.code, c.label])) as Record<string, string>;

/** Sklepoo's blog (/blog on the platform's website): list of articles. */
@Component({
  selector: 'sv-admin-blog',
  imports: [PageHeaderComponent, LoadingComponent, AlertComponent, EmptyStateComponent, ButtonComponent, BadgeComponent, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Blog" description="Artykuły na stronie Sklepoo (/blog). Opublikowane widzą wszyscy odwiedzający; szkice tylko zespół.">
      @if (isAdmin) {<a sv-button routerLink="/blog/nowy">Nowy artykuł</a>}
    </sv-page-header>
    <div class="sv-card mt-6 overflow-hidden">
      @if (list.isLoading() && !list.value()) {
        <sv-loading variant="table" [rows]="4" />
      } @else if (list.error()) {
        <div class="p-4"><sv-alert tone="error">Nie udało się wczytać artykułów.</sv-alert></div>
      } @else if (!list.value()?.length) {
        <sv-empty-state title="Nie ma jeszcze artykułów" description="Strona /blog pokazuje odwiedzającym, że pierwsze poradniki są w przygotowaniu." />
      } @else {
        <div class="overflow-x-auto px-3 pt-3 sm:px-5"><table class="sv-table min-w-[720px]">
          <thead><tr><th scope="col">Tytuł</th><th scope="col">Kategoria</th><th scope="col">Status</th><th scope="col">Opublikowano</th><th scope="col">Czytanie</th></tr></thead>
          <tbody>
            @for (a of list.value()!; track a.id) {
              <tr>
                <td><a class="sv-link" [routerLink]="['/blog', a.id]">{{ a.title }}</a>@if (a.featured) { <sv-badge tone="violet">Wyróżniony</sv-badge>}
                  <br /><span class="font-mono text-[12px] text-ink-muted">/blog/{{ a.slug }}</span></td>
                <td class="text-[13px]">{{ category(a) }}</td>
                <td>@if (a.status === 'PUBLISHED') {<sv-badge tone="success">Opublikowany</sv-badge>} @else {<sv-badge>Szkic</sv-badge>}</td>
                <td class="whitespace-nowrap text-[13px] text-ink-soft">{{ a.publishedAt ? (a.publishedAt | svDate) : '—' }}</td>
                <td class="text-[13px] text-ink-soft">{{ minutes(a.words) }} min</td>
              </tr>
            }
          </tbody>
        </table></div>
      }
    </div>
  `,
})
export class BlogPage {
  private readonly api = inject(AdminApi);
  protected readonly isAdmin = inject(SessionStore).isPlatformAdmin();
  protected readonly list = rxResource({ stream: () => this.api.articles() });
  protected category(a: PlatformArticleRow): string {
    return CATEGORY_LABEL[a.category] ?? a.category;
  }
  protected minutes(words: number): number {
    return readingMinutes(words);
  }
}

/** One article: fields, cover, Markdown content with a live preview; draft / publish / unpublish / delete. */
@Component({
  selector: 'sv-admin-article',
  imports: [FormsModule, PageHeaderComponent, LoadingComponent, AlertComponent, ButtonComponent, BadgeComponent, FieldComponent, SelectComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .preview :is(h2) { font-size: 22px; font-weight: 650; margin: 22px 0 8px; letter-spacing: -.02em; }
    .preview :is(h3) { font-size: 17px; font-weight: 650; margin: 18px 0 6px; }
    .preview p { margin: 0 0 12px; }
    .preview ul, .preview ol { margin: 0 0 12px; padding-left: 20px; }
    .preview ul { list-style: disc; } .preview ol { list-style: decimal; }
    .preview a { text-decoration: underline; }
    .preview hr { margin: 20px 0; border-top: 1px solid #e3e3e3; }
  `,
  template: `
    <sv-page-header [title]="id() === 'nowy' ? 'Nowy artykuł' : (form()?.title || 'Artykuł')">
      <a sv-button variant="secondary" routerLink="/blog">Wszystkie artykuły</a>
    </sv-page-header>
    @if (loaded.isLoading()) {
      <div class="sv-card mt-6"><sv-loading [rows]="6" /></div>
    } @else if (loaded.error()) {
      <div class="mt-6"><sv-alert tone="error">Nie udało się wczytać artykułu.</sv-alert></div>
    } @else if (form(); as f) {
      @if (error(); as e) {<div class="mt-6"><sv-alert tone="error">{{ e }}</sv-alert></div>}
      <div class="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div class="sv-card grid gap-4 p-5">
          <div class="flex items-center gap-2">
            @if (f.status === 'PUBLISHED') {<sv-badge tone="success">Opublikowany</sv-badge>} @else {<sv-badge>Szkic</sv-badge>}
            <span class="text-[12.5px] text-ink-muted">{{ minutes() }} min czytania</span>
          </div>
          <sv-field label="Tytuł" for="a-title"><input id="a-title" name="title" class="sv-input" maxlength="200" [disabled]="!isAdmin" [(ngModel)]="f.title" /></sv-field>
          <sv-field label="Adres" for="a-slug" hint="Puste: utworzymy go z tytułu. Małe litery bez polskich znaków, cyfry i myślniki." [optional]="true">
            <div class="flex items-center gap-1"><span class="text-[13px] text-ink-muted">/blog/</span><input id="a-slug" name="slug" class="sv-input" maxlength="120" [disabled]="!isAdmin" [(ngModel)]="f.slug" /></div>
          </sv-field>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <sv-field label="Kategoria" for="a-cat"><sv-select inputId="a-cat" name="category" [options]="categories" [disabled]="!isAdmin" [(ngModel)]="f.category" ariaLabel="Kategoria" /></sv-field>
            <label class="mt-7 flex items-center gap-2 text-[13.5px]"><input type="checkbox" name="featured" [disabled]="!isAdmin" [(ngModel)]="f.featured" /> Wyróżniony na stronie bloga</label>
          </div>
          <sv-field label="Zajawka" for="a-excerpt" hint="Na liście artykułów i pod tytułem. Wymagana do publikacji."><textarea id="a-excerpt" name="excerpt" class="sv-input min-h-[80px]" maxlength="400" [disabled]="!isAdmin" [(ngModel)]="f.excerpt"></textarea></sv-field>
          <fieldset>
            <legend class="mb-2 text-[13px] font-medium text-ink">Okładka</legend>
            <div class="grid grid-cols-3 gap-2 sm:grid-cols-5">
              <button type="button" class="rounded-[8px] border p-1 text-[12px]" [class.border-ink]="!f.cover" [class.border-line]="!!f.cover" [disabled]="!isAdmin" (click)="f.cover = null" [attr.aria-pressed]="!f.cover">Bez okładki</button>
              @for (c of covers; track c.code) {
                <button type="button" class="overflow-hidden rounded-[8px] border-2" [class.border-ink]="f.cover === c.code" [class.border-transparent]="f.cover !== c.code"
                  [disabled]="!isAdmin" (click)="f.cover = c.code" [attr.aria-pressed]="f.cover === c.code" [attr.aria-label]="c.label">
                  <img [src]="'/_sklepo/blog/' + c.code + '.webp'" alt="" class="aspect-[3/2] w-full object-cover" />
                </button>
              }
            </div>
          </fieldset>
          <sv-field label="Treść" for="a-body" hint="## nagłówek sekcji (trafia do spisu treści), ### podtytuł, - lista, 1. lista, **pogrubienie**, *kursywa*, [tekst](/cennik lub https://…).">
            <textarea id="a-body" name="body" class="sv-input min-h-[420px] font-mono text-[13px] leading-relaxed" [disabled]="!isAdmin" [(ngModel)]="f.body" (ngModelChange)="body.set($event)"></textarea>
          </sv-field>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <sv-field label="Tytuł w Google" for="a-seot" [optional]="true"><input id="a-seot" name="seoTitle" class="sv-input" maxlength="200" [disabled]="!isAdmin" [(ngModel)]="f.seoTitle" /></sv-field>
            <sv-field label="Opis w Google" for="a-seod" [optional]="true" hint="Puste: użyjemy zajawki."><input id="a-seod" name="seoDescription" class="sv-input" maxlength="320" [disabled]="!isAdmin" [(ngModel)]="f.seoDescription" /></sv-field>
          </div>
          @if (isAdmin) {
            <div class="flex flex-wrap gap-2 border-t border-line pt-4">
              @if (f.status === 'PUBLISHED') {
                <button sv-button [loading]="saving()" (click)="save('PUBLISHED')">Zapisz zmiany</button>
                <button sv-button variant="secondary" [disabled]="saving()" (click)="save('DRAFT')">Cofnij publikację</button>
              } @else {
                <button sv-button [loading]="saving()" (click)="save('PUBLISHED')">Opublikuj</button>
                <button sv-button variant="secondary" [disabled]="saving()" (click)="save('DRAFT')">Zapisz szkic</button>
              }
              @if (id() !== 'nowy') {<button sv-button variant="danger" class="ml-auto" [disabled]="saving()" (click)="remove()">Usuń</button>}
            </div>
          }
        </div>
        <div class="sv-card self-start p-6">
          <p class="mb-3 text-[12px] font-medium uppercase tracking-wide text-ink-muted">Podgląd treści</p>
          @if (toc().length) {
            <p class="mb-1 text-[12.5px] font-medium">W tym artykule</p>
            <ol class="mb-4 list-decimal pl-5 text-[13px] text-ink-soft">@for (t of toc(); track t.id) {<li>{{ t.text }}</li>}</ol>
          }
          <div class="preview text-[14.5px] leading-relaxed text-ink" [innerHTML]="preview()"></div>
        </div>
      </div>
    }
  `,
})
export class ArticlePage {
  private readonly api = inject(AdminApi);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly id = input.required<string>();
  protected readonly isAdmin = inject(SessionStore).isPlatformAdmin();
  protected readonly categories = BLOG_CATEGORIES.map((c) => ({ value: c.code, label: c.label }));
  protected readonly covers = BLOG_COVERS;
  protected readonly form = signal<PlatformArticleInput | null>(null);
  protected readonly body = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly loaded = rxResource({
    params: () => this.id(),
    stream: ({ params }) => (params === 'nowy' ? of(null) : this.api.article(params)),
  });

  private readonly rendered = computed(() => articleHtml(this.body()));
  /** articleHtml escapes every text and allows only safe links. */
  protected readonly preview = computed(() => this.sanitizer.bypassSecurityTrustHtml(this.rendered().html));
  protected readonly toc = computed(() => this.rendered().toc);
  protected readonly minutes = computed(() => readingMinutes(wordCount(this.body())));

  constructor() {
    // Fill the form once the article arrives (or start empty for a new one)
    effect(() => {
      if (this.loaded.isLoading()) return;
      const a = this.loaded.value();
      untracked(() => {
        if (this.form() && (!a || this.form()!.slug === a.slug)) return;
        const f: PlatformArticleInput = a
          ? { title: a.title, slug: a.slug, excerpt: a.excerpt, category: a.category, cover: a.cover, body: a.body, seoTitle: a.seoTitle,
            seoDescription: a.seoDescription, status: a.status, featured: a.featured }
          : { title: '', slug: null, excerpt: '', category: 'START', cover: null, body: '', seoTitle: null, seoDescription: null, status: 'DRAFT', featured: false };
        this.form.set(f);
        this.body.set(f.body);
      });
    });
  }

  protected async save(status: PlatformArticleInput['status']): Promise<void> {
    const f = this.form();
    if (!f) return;
    this.saving.set(true);
    this.error.set(null);
    const input: PlatformArticleInput = { ...f, status, slug: f.slug?.trim() || null, seoTitle: f.seoTitle?.trim() || null, seoDescription: f.seoDescription?.trim() || null };
    try {
      const saved = this.id() === 'nowy' ? await firstValueFrom(this.api.createArticle(input)) : await firstValueFrom(this.api.updateArticle(this.id(), input));
      this.form.set({ ...input, slug: saved.slug, status: saved.status });
      this.toast.success(status === 'PUBLISHED' ? 'Artykuł jest opublikowany.' : 'Zapisano szkic.');
      if (this.id() === 'nowy') void this.router.navigate(['/blog', saved.id], { replaceUrl: true });
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Usunąć artykuł?', message: 'Artykuł zniknie z bloga Sklepoo. Tej operacji nie można cofnąć.', confirmLabel: 'Usuń', danger: true }))) return;
    try {
      await firstValueFrom(this.api.deleteArticle(this.id()));
      this.toast.success('Usunięto artykuł.');
      void this.router.navigate(['/blog']);
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    }
  }
}
