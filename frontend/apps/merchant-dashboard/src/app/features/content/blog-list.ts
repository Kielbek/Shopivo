import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContentApi } from '@shopivo/api-client';
import { BlogCategory, ContentStatus, ContentSummary } from '@shopivo/shared-models';
import {
  AlertComponent, ButtonComponent, CardComponent, DatePipe, DialogComponent, EmptyStateComponent, LoadingComponent, PagerComponent,
  SelectComponent, SelectOption, TabOption, TabsComponent, ToastService, icons,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

type StatusFilter = 'all' | ContentStatus;

/** 1 wpis, 2–4 wpisy, 5+ wpisów (12–14 wpisów). */
function postsLabel(n: number): string {
  const tens = n % 100, ones = n % 10;
  return `${n} ${n === 1 ? 'wpis' : ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? 'wpisy' : 'wpisów'}`;
}

/** Blog posts: status tabs with counts, search, category filter, covers and dates; categories managed in a dialog. */
@Component({
  selector: 'sv-blog-list',
  imports: [FormsModule, RouterLink, DatePipe, LucideDynamicIcon, CardComponent, ButtonComponent, AlertComponent, LoadingComponent, EmptyStateComponent,
    TabsComponent, PagerComponent, DialogComponent, SelectComponent],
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
            @if (settings.value(); as s) {
              <span class="rounded-full px-2 py-0.5 text-[11.5px] font-medium"
                [class]="s.enabled ? 'bg-[#E7F4EC] text-[#1F7A45]' : 'bg-[#EEF0EC] text-ink-soft'">{{ s.enabled ? 'Włączony' : 'Wyłączony' }}</span>
            }
          </div>
          <p class="mt-0.5 text-[13px] text-ink-soft">
            @if (blogOn()) {
              Klienci widzą listę wpisów pod adresem /blog, a wpisy trafiają do mapy strony dla Google.
            } @else {
              Wpisy zostają w panelu, ale sklep nie pokazuje bloga: strona /blog i wpisy są niedostępne, a linki do bloga znikają z menu i stopki.
            }
          </p>
        </div>
        @if (settings.value(); as s) {
          <input type="checkbox" role="switch" class="sv-switch mt-1 shrink-0" aria-labelledby="blog-switch-label"
            [checked]="s.enabled" [disabled]="!canWrite || savingSwitch()" (change)="toggleBlog($any($event.target).checked)" />
        }
      </div>
    </sv-card>

    <sv-card class="mt-4" [flush]="true">
      <div class="flex flex-col gap-3 px-5 pb-4 pt-5">
        <sv-tabs label="Status wpisów" [tabs]="statusTabs()" [active]="status()" (activeChange)="setStatus($any($event))" />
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
        <div class="hidden grid-cols-[minmax(0,1fr)_170px_150px_16px] gap-4 border-b border-line bg-[#fafafa] px-5 py-2 text-[12px] font-medium text-ink-muted md:grid">
          <span>Wpis</span><span>Data</span><span>Status</span><span></span>
        </div>
        <ul [class.opacity-60]="posts.isLoading()">
          @for (e of posts.value()!.items; track e.id) {
            <li class="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-line px-5 py-3 last:border-b-0 hover:bg-hover md:grid-cols-[minmax(0,1fr)_170px_150px_16px]">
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
                @else {<span class="text-ink-muted">zmieniono</span> {{ e.updatedAt | svDate: 'relative' }}}
              </span>
              <span class="flex items-center gap-2 whitespace-nowrap text-[12.5px] text-ink-soft">
                <span class="size-[7px] shrink-0 rounded-full" [style.background]="dot(e.status)"></span>{{ label(e.status) }}
              </span>
              <svg [lucideIcon]="icons.chevronRight" [size]="16" class="hidden shrink-0 text-ink-muted md:block" aria-hidden="true" />
            </li>
          }
        </ul>
        @if ((posts.value()?.totalPages ?? 1) > 1) {
          <div class="border-t border-line px-5 py-3"><sv-pager [(page)]="page" [totalPages]="posts.value()!.totalPages">{{ posts.value()!.totalItems }} wpisów</sv-pager></div>
        }
      }
    </sv-card>

    <sv-dialog heading="Kategorie bloga" [open]="manage()" [width]="560" (closed)="closeManage()">
      <p class="text-[13px] text-ink-soft">Kategorie porządkują wpisy — klienci filtrują po nich listę na blogu. Pokazujemy tylko te, w których są opublikowane wpisy.</p>
      @if (categoryError(); as e) {<sv-alert tone="error" class="mt-3">{{ e }}</sv-alert>}
      @if (categories.value()?.length) {
        <ul class="mt-4 divide-y divide-line rounded-[10px] border border-line">
          @for (c of categories.value()!; track c.id; let i = $index, last = $last) {
            <li class="flex items-center gap-2 px-3 py-2">
              @if (editing() === c.id) {
                <label class="sr-only" [for]="'cat-' + c.id">Nazwa kategorii</label>
                <input [id]="'cat-' + c.id" class="sv-input !h-8 flex-1" maxlength="60" [(ngModel)]="editName" (keydown.enter)="rename(c)" (keydown.escape)="editing.set(null)" />
                <button sv-button size="sm" [loading]="busy()" (click)="rename(c)">Zapisz</button>
                <button sv-button size="sm" variant="ghost" (click)="editing.set(null)">Anuluj</button>
              } @else if (deleting() === c.id) {
                <span class="min-w-0 flex-1 text-[13px] text-ink">Usunąć „{{ c.name }}”?@if (c.posts) { <span class="text-ink-muted">Wpisy ({{ c.posts }}) zostaną bez kategorii.</span>}</span>
                <button sv-button size="sm" variant="danger" [loading]="busy()" (click)="removeCategory(c)">Usuń</button>
                <button sv-button size="sm" variant="ghost" (click)="deleting.set(null)">Anuluj</button>
              } @else {
                <span class="min-w-0 flex-1 truncate text-[13.5px] text-ink">{{ c.name }} <span class="text-[12px] text-ink-muted">· {{ c.posts }} {{ c.posts === 1 ? 'wpis' : 'wpisów' }}</span></span>
                @if (canWrite) {
                  <button sv-button size="icon" variant="ghost" [disabled]="i === 0 || busy()" [attr.aria-label]="'Przesuń wyżej: ' + c.name" (click)="move(i, -1)"><svg [lucideIcon]="icons.arrowUp" /></button>
                  <button sv-button size="icon" variant="ghost" [disabled]="last || busy()" [attr.aria-label]="'Przesuń niżej: ' + c.name" (click)="move(i, 1)"><svg [lucideIcon]="icons.arrowDown" /></button>
                  <button sv-button size="icon" variant="ghost" [attr.aria-label]="'Zmień nazwę: ' + c.name" (click)="startEdit(c)"><svg [lucideIcon]="icons.pencil" /></button>
                  <button sv-button size="icon" variant="ghost" class="!text-danger-ink" [attr.aria-label]="'Usuń: ' + c.name" (click)="deleting.set(c.id)"><svg [lucideIcon]="icons.trash" /></button>
                }
              }
            </li>
            }
        </ul>
      } @else if (!categories.isLoading()) {
        <p class="mt-4 rounded-[10px] bg-canvas px-4 py-5 text-center text-[13px] text-ink-muted">Nie masz jeszcze kategorii. Dodaj pierwszą, np. „Poradniki” albo „Nowości”.</p>
      }
      @if (canWrite) {
        <form class="mt-4 flex gap-2" (ngSubmit)="addCategory()">
          <label class="sr-only" for="cat-new">Nowa kategoria</label>
          <input id="cat-new" name="newCategory" class="sv-input flex-1" maxlength="60" placeholder="Nazwa nowej kategorii" [(ngModel)]="newName" />
          <button sv-button type="submit" variant="secondary" [loading]="busy() && !editing() && !deleting()" [disabled]="!newName.trim()"><svg [lucideIcon]="icons.plus" />Dodaj</button>
        </form>
      }
      <ng-container dialog-actions>
        <button sv-button type="button" (click)="closeManage()">Gotowe</button>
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
  protected readonly blogOn = computed(() => this.settings.value()?.enabled ?? true);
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
  protected readonly editing = signal<string | null>(null);
  protected readonly deleting = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly categoryError = signal<string | null>(null);
  protected newName = '';
  protected editName = '';

  protected closeManage(): void {
    this.manage.set(false);
    this.editing.set(null);
    this.deleting.set(null);
    this.categoryError.set(null);
  }

  protected startEdit(c: BlogCategory): void {
    this.deleting.set(null);
    this.editName = c.name;
    this.editing.set(c.id);
  }

  private async run(action: () => Promise<unknown>, done: string): Promise<boolean> {
    this.categoryError.set(null);
    this.busy.set(true);
    try {
      await action();
      this.categories.reload();
      this.toast.success(done);
      return true;
    } catch (e) {
      this.categoryError.set(ApiError.from(e).message);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  protected async addCategory(): Promise<void> {
    const name = this.newName.trim();
    if (!name) return;
    if (await this.run(() => firstValueFrom(this.api.createBlogCategory(this.ctx.tenantId(), name)), 'Dodano kategorię.')) this.newName = '';
  }

  protected async rename(c: BlogCategory): Promise<void> {
    const name = this.editName.trim();
    if (!name || name === c.name) {
      this.editing.set(null);
      return;
    }
    if (await this.run(() => firstValueFrom(this.api.renameBlogCategory(this.ctx.tenantId(), c.id, name)), 'Zmieniono nazwę.')) {
      this.editing.set(null);
      this.posts.reload();
    }
  }

  protected async removeCategory(c: BlogCategory): Promise<void> {
    if (await this.run(() => firstValueFrom(this.api.deleteBlogCategory(this.ctx.tenantId(), c.id)), 'Usunięto kategorię.')) {
      this.deleting.set(null);
      this.posts.reload();
    }
  }

  protected async move(i: number, by: number): Promise<void> {
    const ids = (this.categories.value() ?? []).map((c) => c.id);
    const j = i + by;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await this.run(() => firstValueFrom(this.api.reorderBlogCategories(this.ctx.tenantId(), ids)), 'Zmieniono kolejność.');
  }
}
