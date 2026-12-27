import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContentApi } from '@shopivo/api-client';
import { ContentStatus, ContentSummary } from '@shopivo/shared-models';
import {
  AlertComponent, ButtonComponent, CardComponent, DatePipe, EmptyStateComponent, LoadingComponent, PagerComponent, DialogComponent, MenuComponent, MenuItemComponent,
  SelectComponent, SelectOption, TabOption, TabsComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { BlogCategoriesComponent, CategoryChange, postsLabel } from './blog-categories';

type StatusFilter = 'all' | ContentStatus;


/** Blog posts: status tabs with counts, search, category filter, covers and dates; categories managed in a dialog. */
@Component({
  selector: 'sv-blog-list',
  imports: [DialogComponent, MenuComponent, MenuItemComponent, FormsModule, RouterLink, DatePipe, LucideDynamicIcon, CardComponent, ButtonComponent, AlertComponent, LoadingComponent, EmptyStateComponent,
    TabsComponent, PagerComponent, SelectComponent, BlogCategoriesComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-card class="mt-6">
      <div class="flex items-start gap-4">
        <span class="flex size-10 shrink-0 items-center justify-center rounded-[10px]"
          [class]="blogOn() ? 'bg-primary-soft text-primary-strong' : 'bg-canvas text-ink-muted ring-1 ring-line'">
          <svg [lucideIcon]="icons.pen" [size]="18" />
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <h2 id="blog-switch-label" class="text-[14px] font-semibold text-ink">Blog w sklepie</h2>
            @if (settings.value()) {
              <span class="rounded-full px-2 py-0.5 text-[11.5px] font-medium"
                [class]="blogOn() ? 'bg-success-soft text-success-ink' : 'bg-chip text-ink-soft'">{{ blogOn() ? 'Włączony' : 'Wyłączony' }}</span>
            }
          </div>
          <p class="mt-0.5 text-[13px] text-ink-soft">
            @if (empty()) {
              Nie ma jeszcze opublikowanych ani zaplanowanych wpisów, więc sklep nie pokazuje bloga. Opublikuj pierwszy wpis, wtedy włączysz blog.
            } @else if (blogOn()) {
              Klienci widzą listę wpisów pod adresem /blog, a wpisy trafiają do mapy strony dla Google.
            } @else {
              Wpisy zostają w panelu, ale sklep nie pokazuje bloga: strona /blog i wpisy są niedostępne, a linki do bloga znikają z menu i stopki.
            }
          </p>
        </div>
        @if (settings.value()) {
          <input type="checkbox" role="switch" class="sv-switch mt-1 shrink-0" aria-labelledby="blog-switch-label"
            [attr.title]="empty() ? 'Najpierw opublikuj wpis' : null"
            [checked]="blogOn()" [disabled]="!canWrite || savingSwitch() || empty()" (change)="toggleBlog($any($event.target).checked)" />
        }
      </div>
    </sv-card>

    <sv-card class="mt-4" [flush]="true">
      <div class="flex flex-col gap-3 px-5 pb-4 pt-5">
        <sv-tabs label="Status wpisów" [panels]="false" [tabs]="statusTabs()" [active]="status()" (activeChange)="setStatus($any($event))" />
        <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div class="relative lg:w-80">
            <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input type="search" class="sv-input pl-9" placeholder="Szukaj po tytule…" aria-label="Szukaj wpisów" [ngModel]="query()" (ngModelChange)="search($event)" />
          </div>
          <sv-select class="lg:w-60" [options]="categoryOptions()" [value]="category()" (valueChange)="setCategory($event || '')"
            ariaLabel="Kategoria" leadingIcon="categories" />
          <button sv-button variant="secondary" class="lg:ml-auto" (click)="manage.set(true)"><svg [lucideIcon]="icons.categories" />Kategorie bloga</button>
        </div>
      </div>
      <div class="border-t border-line"></div>

      @if (posts.isLoading() && !posts.value()) {
        <sv-loading />
      } @else if (posts.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać wpisów. Odśwież stronę.</sv-alert></div>
      } @else if (!posts.value()?.items?.length) {
        <sv-empty-state icon="pen" [illustration]="filtered() ? 'search' : status() === 'DRAFT' ? 'page-draft' : status() === 'PUBLISHED' ? 'page-published' : 'pages'"
          [title]="emptyTitle()" [description]="emptyText()">
          @if (canWrite && !filtered() && status() === 'all') {
            <a sv-button [routerLink]="['/sklep', ctx.tenantId(), 'blog', 'nowy']"><svg [lucideIcon]="icons.plus" />Napisz pierwszy wpis</a>
          } @else if (filtered()) {
            <button sv-button variant="secondary" (click)="clearFilters()">Wyczyść filtry</button>
          }
        </sv-empty-state>
      } @else {
        <div class="hidden grid-cols-[minmax(0,1fr)_170px_150px_16px] gap-4 border-b border-line bg-canvas px-5 py-2 text-[12px] font-medium text-ink-muted md:grid">
          <span>Wpis</span><span>Data</span><span>Status</span><span></span>
        </div>
        <ul [class.opacity-60]="posts.isLoading()">
          @for (e of posts.value()!.items; track e.id) {
            <li class="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-line px-5 py-3 last:border-b-0 hover:bg-hover md:grid-cols-[minmax(0,1fr)_170px_150px_32px]">
              <div class="flex min-w-0 items-center gap-3.5">
                <span class="flex h-[46px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-canvas text-ink-muted ring-1 ring-line">
                  @if (e.coverUrl) {<img [src]="e.coverUrl" alt="" class="size-full object-cover" loading="lazy" />} @else {<svg [lucideIcon]="icons.image" [size]="16" />}
                </span>
                <div class="min-w-0">
                  <a [routerLink]="['/sklep', ctx.tenantId(), 'blog', e.id]" class="line-clamp-1 text-[13.5px] font-medium text-ink after:absolute after:inset-0">{{ e.title }}</a>
                  <p class="mt-0.5 truncate text-[12.5px] text-ink-muted">{{ meta(e) }}</p>
                </div>
              </div>
              <span class="hidden text-[12.5px] tabular-nums text-ink-soft md:block">
                @if (e.status === 'SCHEDULED') {{{ e.scheduledAt | svDate }}}
                @else if (e.status === 'PUBLISHED') {{{ e.publishedAt | svDate: 'date' }}}
                @else {<span class="text-ink-muted">zmieniono</span> <time [attr.datetime]="e.updatedAt" [title]="e.updatedAt | svDate">{{ e.updatedAt | svDate: 'relative' }}</time>}
              </span>
              <span class="flex items-center gap-2 whitespace-nowrap text-[12.5px] text-ink-soft">
                <span class="size-[7px] shrink-0 rounded-full" [style.background]="dot(e.status)"></span>{{ label(e.status) }}
              </span>
              <div class="relative z-10 hidden md:block" (click)="$event.stopPropagation()">
                <sv-menu floating [label]="'Akcje: ' + e.title" triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-card hover:text-ink">
                  <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
                  <a sv-menu-item [routerLink]="['/sklep', ctx.tenantId(), 'blog', e.id]"><svg [lucideIcon]="icons.pencil" />{{ canWrite ? 'Edytuj' : 'Otwórz' }}</a>
                  @if (canWrite) {<button sv-menu-item type="button" class="!text-danger-ink" (click)="deleting.set(e)"><svg [lucideIcon]="icons.trash" />Usuń</button>}
                </sv-menu>
              </div>
            </li>
          }
        </ul>
        @if ((posts.value()?.totalPages ?? 1) > 1) {
          <div class="border-t border-line px-5 py-3"><sv-pager [(page)]="page" [totalPages]="posts.value()!.totalPages">{{ posts.value()!.totalItems }} wpisów</sv-pager></div>
        }
      }
    </sv-card>

    <sv-blog-categories [open]="manage()" [categories]="categories.value()" [loading]="categories.isLoading()" [canWrite]="canWrite"
      (closed)="manage.set(false)" (changed)="categoriesChanged($event.change)" />

    <sv-dialog heading="Usunąć wpis?" [open]="!!deleting()" (closed)="deleting.set(null)">
      „{{ deleting()?.title }}” zniknie ze sklepu i z panelu. Tego nie da się cofnąć.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="deleting.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="removing()" (click)="removeEntry()">Usuń</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class BlogListComponent {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('CONTENT_WRITE');
  protected readonly deleting = signal<{ id: string; title: string } | null>(null);
  protected readonly removing = signal(false);

  protected async removeEntry(): Promise<void> {
    const e = this.deleting();
    if (!e) return;
    this.removing.set(true);
    try {
      await firstValueFrom(this.api.delete(this.ctx.tenantId(), e.id));
      this.toast.success('Wpis usunięty.');
      this.deleting.set(null);
      this.posts.reload();
    } catch (err) {
      this.toast.error(ApiError.from(err).message);
    } finally {
      this.removing.set(false);
    }
  }



  protected readonly status = signal<StatusFilter>('all');
  protected readonly query = signal('');
  private readonly debounced = signal('');
  protected readonly category = signal('');
  protected readonly page = signal(0);
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly posts = rxResource({
    params: () => ({ t: this.ctx.tenantId(), q: this.debounced().trim(), status: this.status(), categoryId: this.category(), page: this.page() }),
    stream: ({ params }) => this.api.list(params.t, 'POST', params.q, params.page,
      { status: params.status === 'all' ? null : params.status, categoryId: params.categoryId || null, size: 20 }),
  });
  protected readonly counts = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.counts(params, 'POST') });
  protected readonly categories = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.blogCategories(params) });

  protected readonly statusTabs = computed<TabOption[]>(() => {
    const c = this.counts.value();
    return [{ id: 'all', label: 'Wszystkie', count: c?.all }, { id: 'PUBLISHED', label: 'Opublikowane', count: c?.published },
      { id: 'SCHEDULED', label: 'Zaplanowane', count: c?.scheduled }, { id: 'DRAFT', label: 'Szkice', count: c?.draft }];
  });
  protected readonly categoryOptions = computed<SelectOption[]>(() => [{ value: '', label: 'Wszystkie kategorie' },
    ...(this.categories.value() ?? []).map((c) => ({ value: c.id, label: c.name, description: postsLabel(c.posts) }))]);

  protected readonly settings = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.blogSettings(params) });
  /** No published or scheduled post: the store has no blog and the switch stays off until the first one. */
  protected readonly empty = computed(() => { const c = this.counts.value(); return !!c && c.published + c.scheduled === 0; });
  protected readonly blogOn = computed(() => (this.settings.value()?.enabled ?? true) && !this.empty());
  protected readonly savingSwitch = signal(false);

  protected async toggleBlog(enabled: boolean): Promise<void> {
    this.savingSwitch.set(true);
    try {
      this.settings.set(await firstValueFrom(this.api.saveBlogSettings(this.ctx.tenantId(), enabled)));
      this.toast.success(enabled ? 'Blog jest widoczny w sklepie.' : 'Blog jest ukryty w sklepie. Wpisy zostały w panelu.');
    } catch (e) {
      this.settings.reload();
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.savingSwitch.set(false);
    }
  }
  protected readonly filtered = computed(() => !!this.debounced().trim() || !!this.category());

  constructor() {
    // A deleted category can't stay selected in the filter
    effect(() => {
      const list = this.categories.value();
      untracked(() => {
        if (list && this.category() && !list.some((c) => c.id === this.category())) this.category.set('');
      });
    });
  }

  protected search(q: string): void {
    this.query.set(q);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.page.set(0);
      this.debounced.set(q);
    }, 250);
  }
  protected setStatus(s: StatusFilter): void {
    this.status.set(s);
    this.page.set(0);
  }
  protected setCategory(id: string): void {
    this.category.set(id);
    this.page.set(0);
  }
  protected clearFilters(): void {
    this.query.set('');
    this.debounced.set('');
    this.category.set('');
    this.page.set(0);
  }

  protected emptyTitle(): string {
    if (this.filtered()) return 'Brak pasujących wpisów';
    return { all: 'Brak wpisów', PUBLISHED: 'Brak opublikowanych wpisów', SCHEDULED: 'Brak zaplanowanych wpisów', DRAFT: 'Brak szkiców' }[this.status()];
  }
  protected emptyText(): string {
    if (this.filtered()) return 'Zmień wyszukiwaną frazę albo kategorię.';
    return {
      all: 'Poradniki, nowości i kulisy marki pomagają klientom w wyborze i poprawiają widoczność sklepu w wyszukiwarkach.',
      PUBLISHED: 'Klienci widzą tylko opublikowane wpisy. Opublikuj szkic, gdy będzie gotowy.',
      SCHEDULED: 'Zaplanuj wpis w edytorze — pojawi się w sklepie sam, o wybranej godzinie.',
      DRAFT: 'Szkice są widoczne tylko w panelu — klienci ich nie widzą.',
    }[this.status()];
  }

  protected meta(e: ContentSummary): string {
    return [e.categoryName, e.authorName, e.excerpt].filter(Boolean).join(' · ') || e.path;
  }
  protected label(s: ContentStatus): string {
    return s === 'PUBLISHED' ? 'Opublikowany' : s === 'SCHEDULED' ? 'Zaplanowany' : 'Szkic';
  }
  protected dot(s: ContentStatus): string {
    return s === 'PUBLISHED' ? '#16a34a' : s === 'SCHEDULED' ? '#2563eb' : '#a3a3a3';
  }

  // ------------------------------------------------------------------------------------------------ categories

  protected readonly manage = signal(false);

  protected categoriesChanged(change: CategoryChange): void {
    this.categories.reload();
    // post rows show the category name
    if (change === 'renamed' || change === 'removed') this.posts.reload();
  }
}
