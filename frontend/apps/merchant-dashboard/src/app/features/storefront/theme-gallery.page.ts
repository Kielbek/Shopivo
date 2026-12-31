import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, StorefrontAdminApi } from '@shopivo/api-client';
import { StoreIndustry, ThemePreset } from '@shopivo/shared-models';
import { EmptyStateComponent, AlertComponent, BadgeComponent, ButtonComponent, DatePipe, LoadingComponent, PageHeaderComponent, SelectComponent, SelectOption, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { INDUSTRIES, industryLabels, industryOf, storeIndustries } from '../catalog/industries';
import { StoreContext } from '../store/store-context';
import { STYLE_LABELS, THEME_META, ThemeStyle, metaOf, templatePreview } from './theme-meta';
import { storesLabel } from './theme-choice';
import { ThemeSwitchDialogComponent } from './theme-switch-dialog';

/**
 * Template gallery: every template is free. Filters by industry and style, the store's own industry first, a details
 * page with a live demo and "Use this template" — which only changes the draft; nothing reaches customers before publishing.
 */
@Component({
  selector: 'sv-theme-gallery-page',
  imports: [EmptyStateComponent, PageHeaderComponent, DatePipe, RouterLink, LucideDynamicIcon, AlertComponent, BadgeComponent, ButtonComponent, LoadingComponent, SelectComponent, ThemeSwitchDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .theme-filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; margin-top: 24px; }
    .industry-select { flex: 1 1 220px; max-width: 260px; }
    .theme-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr)); gap: 20px; }
    .theme-grid li { min-width: 0; }
    .theme-cover { display: block; padding: 18px 16px 0; background: var(--color-hover); border-bottom: 1px solid var(--color-line); overflow: hidden; }
    .theme-window { background: var(--color-card); border-radius: 9px 9px 0 0; overflow: hidden; box-shadow: 0 2px 12px #11182714, 0 0 0 1px #1118270a; }
    .window-bar { display: flex; gap: 4px; padding: 7px 9px; border-bottom: 1px solid var(--color-line); }
    .window-bar i { width: 5px; height: 5px; background: var(--color-field-line); border-radius: 50%; }
    .theme-image, .theme-placeholder { display: block; width: 100%; aspect-ratio: 800 / 538; height: auto; object-fit: cover; object-position: top; }
    .theme-placeholder { display: grid; place-items: center; padding: 12px; text-align: center; }
    .theme-placeholder strong { padding: 8px 14px; background: var(--color-card); color: var(--color-ink); border-radius: 10px; }
    @media (prefers-reduced-motion: no-preference) {
      .theme-window { transition: transform 200ms ease; }
      .theme-cover:is(:hover, :focus-visible) .theme-window { transform: translateY(-4px); }
    }
    @media (max-width: 639px) {
      .industry-select { max-width: none; }
      .theme-grid { gap: 16px; }
      .theme-grid [sv-button] { min-height: 44px; }
    }
  `,
  template: `
    <sv-page-header [title]="chosen() ? 'Wygląd sklepu' : 'Wybierz szablon sklepu'"
      description="Wybierz szablon i dostosuj go w edytorze. Klienci zobaczą zmiany dopiero po publikacji.">
      <p class="inline-flex items-center gap-1.5 text-[13px] text-ink-soft"><svg [lucideIcon]="icons.check" [size]="14" class="text-success-ink" />Wszystkie szablony są bezpłatne</p>
    </sv-page-header>

    @if (data.isLoading() && !data.hasValue()) {
      <sv-loading class="mt-6" variant="cards" [rows]="6" />
    } @else if (data.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać szablonów.</sv-alert>
    } @else {
      @if (current(); as cur) {
        <!-- the store's template -->
        <section class="mt-6 overflow-hidden rounded-[var(--radius-card)] border border-line bg-card" aria-labelledby="cur-name">
          <div class="flex flex-col gap-5 p-4 lg:flex-row lg:items-center sm:p-5">
            <div class="relative w-full shrink-0 overflow-hidden rounded-[10px] border border-line bg-canvas lg:w-[220px]">
              @if (previewOf(cur.code); as src) {
                <img [src]="src" alt="" width="800" height="538" class="theme-image" (error)="previewFailed(src)" />
              } @else {
                <div class="theme-placeholder" [style.background]="cur.colors[0]">
                  <strong>{{ cur.name }}</strong>
                </div>
              }
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-[12px] font-medium uppercase tracking-wide text-ink-muted">Twój szablon</p>
              <h2 id="cur-name" class="mt-0.5 text-[18px] font-semibold text-ink">{{ cur.name }}</h2>
              <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-soft">
                <span class="inline-flex items-center gap-1.5"><span class="size-2 rounded-full" [style.background]="draftChanges() ? '#d97706' : publishedAt() ? '#16a34a' : '#a3a3a3'"></span>
                  {{ draftChanges() ? 'Nieopublikowane zmiany' : publishedAt() ? 'Opublikowany' : 'Jeszcze nie opublikowany' }}</span>
                @if (publishedAt(); as at) {<span class="text-ink-muted" aria-hidden="true">·</span><span class="text-ink-muted">ostatnia publikacja <time [attr.datetime]="at" [title]="at | svDate">{{ at | svDate:'relative' }}</time></span>}
                <span class="text-ink-muted" aria-hidden="true">·</span>
                <span>{{ styleLabels[metaFor(cur.code).style] }}</span>
              </p>
            </div>
            <div class="flex flex-wrap gap-2 sm:justify-end">
              <a sv-button variant="secondary" [routerLink]="[cur.code]"><svg [lucideIcon]="icons.eye" />Podgląd</a>
              @if (canWrite && draftChanges()) {
                <button sv-button variant="secondary" [loading]="publishing()" (click)="publish()">Opublikuj zmiany</button>
              }
              @if (canWrite) {
                <a sv-button [routerLink]="['/sklep', ctx.tenantId(), 'edytor-wygladu']"><svg [lucideIcon]="icons.pencil" />Dostosuj</a>
              }
            </div>
          </div>
        </section>
      }

      <!-- filters -->
      <div class="theme-filters" role="group" aria-label="Filtry szablonów">
        <div class="flex flex-wrap gap-1.5" role="toolbar" aria-label="Styl">
          <button type="button" class="shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] transition-colors" [attr.aria-pressed]="!style()"
            [class]="!style() ? 'border-ink bg-ink text-card' : 'border-line bg-card text-ink-soft hover:border-line-strong hover:text-ink'"
            (click)="style.set(null)">Wszystkie style</button>
          @for (st of styles; track st) {
            <button type="button" class="shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] transition-colors" [attr.aria-pressed]="style() === st"
              [class]="style() === st ? 'border-ink bg-ink text-card' : 'border-line bg-card text-ink-soft hover:border-line-strong hover:text-ink'"
              (click)="style.set(style() === st ? null : st)">{{ styleLabels[st] }}</button>
          }
        </div>
        <div class="industry-select">
          <sv-select class="w-full lg:w-64" [options]="industryOptions()" [value]="industry() ?? ''" ariaLabel="Branża" leadingIcon="store"
            (valueChange)="industry.set($any($event) || null)" />
        </div>
      </div>

      <div class="mt-5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="text-[15px] font-semibold text-ink">{{ current() ? 'Inne szablony' : 'Wszystkie szablony' }}
          <span class="ml-1 text-[13px] font-normal text-ink-muted">{{ list().length }}</span></h2>
        @if (style() || industry()) {
          <button type="button" class="text-[13px] font-medium text-primary hover:underline" (click)="style.set(null); industry.set(null)">Wyczyść filtry</button>
        } @else if (storeIndustry(); as own) {
          <p class="text-[12.5px] text-ink-muted">Najpierw szablony dla branży: {{ own }}</p>
        }
      </div>

      @if (!list().length) {
        <sv-empty-state class="mt-3" illustration="search" title="Brak szablonów dla tych filtrów">
          <button type="button" class="mt-1 text-[13px] text-primary hover:underline" (click)="style.set(null); industry.set(null)">Pokaż wszystkie szablony</button>
        </sv-empty-state>
      }
      <ul class="theme-grid mt-3">
        @for (p of list(); track p.code) {
          @let meta = metaFor(p.code);
          <li>
            <article class="group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-card transition-[box-shadow,border-color] hover:border-line-strong hover:shadow-[0_12px_32px_rgba(15,18,16,0.08)]">
              <a class="theme-cover" [routerLink]="[p.code]" [attr.aria-label]="'Podgląd szablonu ' + p.name">
                <div class="theme-window">
                  <div class="window-bar" aria-hidden="true"><i></i><i></i><i></i></div>
                  @if (previewOf(p.code); as src) {
                    <img [src]="src" alt="" width="800" height="538" class="theme-image" (error)="previewFailed(src)" />
                  } @else {
                    <div class="theme-placeholder" [style.background]="p.colors[0]">
                      <strong>{{ p.name }}</strong>
                    </div>
                  }
                </div>
              </a>
              <div class="flex flex-1 flex-col p-4">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    @if (recommended(p)) {<sv-badge tone="success">Dla Twojej branży</sv-badge>}
                    <h3 class="text-[15.5px] font-semibold text-ink">{{ p.name }}</h3>
                    <p class="mt-0.5 text-[12.5px] text-ink-muted">{{ styleLabels[meta.style] }}@if (usageOf(p.code); as n) { · {{ stores(n) }}}</p>
                  </div>
                  <div class="flex shrink-0 -space-x-1 pt-1" [attr.aria-label]="'Kolory szablonu ' + p.name" role="img">
                    @for (c of swatches(p); track $index) {<span class="size-5 rounded-full border-2 border-card ring-1 ring-black/10" [style.background]="c"></span>}
                  </div>
                </div>
                <p class="mt-2 text-[13px] leading-5 text-ink-soft">{{ meta.summary ?? p.description }}</p>
                <div class="mt-auto flex gap-2 pt-4">
                  <a sv-button variant="secondary" size="sm" class="flex-1" [routerLink]="[p.code]"><svg [lucideIcon]="icons.eye" />Podgląd</a>
                  @if (canWrite) {
                    <button sv-button size="sm" class="flex-1" [loading]="choosing() === p.code" (click)="pick(p)">Wybierz</button>
                  }
                </div>
              </div>
            </article>
          </li>
        }
      </ul>
    }

    <sv-theme-switch-dialog [from]="current()?.name ?? ''" [to]="confirm()?.name ?? null" [loading]="!!choosing()"
      (confirmed)="choose(confirm()!)" (cancelled)="confirm.set(null)" />
  `,
})
export class ThemeGalleryPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(StorefrontAdminApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('THEMES_WRITE');
  protected readonly styleLabels = STYLE_LABELS;
  /** Only styles some template has (an empty filter would lead nowhere). */
  protected readonly styles = (Object.keys(STYLE_LABELS) as ThemeStyle[]).filter((s) => Object.values(THEME_META).some((m) => m.style === s));
  protected readonly industries = INDUSTRIES;

  protected readonly data = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.theme(params) });
  private readonly failedPreviews = signal(new Set<string>());

  protected previewOf(code: string): string | null {
    const local = '/_sklepo/szablony/' + code.toLowerCase() + '.webp';
    if (Object.hasOwn(THEME_META, code) && !this.failedPreviews().has(local)) return local;
    const remote = templatePreview(this.data.value()?.templateImages, code);
    return remote && !this.failedPreviews().has(remote) ? remote : null;
  }

  protected previewFailed(src: string): void {
    this.failedPreviews.update(urls => new Set(urls).add(src));
  }

  protected readonly style = signal<ThemeStyle | null>(null);
  protected readonly industry = signal<StoreIndustry | null>(null);
  protected readonly choosing = signal<string | null>(null);

  protected readonly storeIndustry = computed(() => industryLabels(storeIndustries(this.ctx.store())) || null);
  private readonly own = computed(() => storeIndustries(this.ctx.store()));
  /** A template counts as chosen once the store saved one (version ≥ 0). */
  protected readonly chosen = computed(() => (this.data.hasValue() ? this.data.value().state.version >= 0 : false));

  protected readonly state = computed(() => (this.data.hasValue() ? this.data.value().state : null));
  /** The template document (sections, colours) — its own draft counts as unpublished changes too. */
  protected readonly tpl = rxResource({ params: () => (this.chosen() ? this.ctx.tenantId() : undefined), stream: ({ params }) => this.api.template(params) });
  protected readonly draftChanges = computed(() => !!(this.tpl.value()?.state.unpublishedChanges ?? this.state()?.unpublishedChanges));
  protected readonly publishedAt = computed(() => this.tpl.value()?.state.publishedAt ?? this.state()?.publishedAt ?? null);
  protected readonly publishing = signal(false);

  protected async publish(): Promise<void> {
    this.publishing.set(true);
    try {
      // The template document goes live together with the template choice
      await firstValueFrom(this.api.publishTemplate(this.ctx.tenantId()));
      this.tpl.reload();
      this.data.reload();
      this.toast.success('Opublikowano — klienci widzą nowy wygląd.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.publishing.set(false);
    }
  }
  /** The store's template, shown above the gallery instead of in it. */
  protected readonly current = computed(() => (this.chosen() ? this.data.value()!.presets.find((p) => p.code === this.state()!.draft.code) ?? null : null));
  protected readonly industryOptions = computed<SelectOption[]>(() => [{ value: '', label: 'Wszystkie branże' },
    ...this.industries.filter((i) => Object.values(THEME_META).some((m) => m.industries.includes(i.id))).map((i) => ({ value: i.id, label: i.label }))]);

  protected readonly list = computed(() => {
    if (!this.data.hasValue()) return [];
    return this.data.value().presets
      .filter((p) => !this.isCurrent(p))
      .filter((p) => !this.style() || this.metaFor(p.code).style === this.style())
      .filter((p) => !this.industry() || this.metaFor(p.code).industries.includes(this.industry()!))
      .sort((a, b) => Number(this.isCurrent(b)) - Number(this.isCurrent(a))
        || Number(this.recommended(b)) - Number(this.recommended(a)));
  });

  protected metaFor(code: string) {
    return metaOf(code);
  }

  protected isCurrent(p: ThemePreset): boolean {
    return this.chosen() && this.data.value()?.state.draft.code === p.code;
  }

  protected recommended(p: ThemePreset): boolean {
    return this.own().some((i) => this.metaFor(p.code).industries.includes(i));
  }

  protected swatches(p: ThemePreset): string[] {
    return p.colors;
  }

  protected usageOf(code: string): number {
    return this.data.hasValue() ? this.data.value().usage?.[code] ?? 0 : 0;
  }

  protected stores(n: number): string {
    return storesLabel(n);
  }

  protected industryNames(ids: StoreIndustry[]): string {
    return ids.map((i) => industryOf(i)?.label).filter(Boolean).join(', ');
  }

  /** A store without a template picks at once; switching from one asks first. */
  protected readonly confirm = signal<ThemePreset | null>(null);

  protected pick(p: ThemePreset): void {
    if (this.current()) this.confirm.set(p);
    else void this.choose(p);
  }

  protected async choose(p: ThemePreset): Promise<void> {
    const d = this.data.value();
    if (!d) return;
    this.choosing.set(p.code);
    try {
      await firstValueFrom(this.api.saveTheme(this.ctx.tenantId(), p.code, d.state.version));
      this.toast.success(`Wybrano szablon „${p.name}”. Dopasuj go w edytorze i opublikuj, gdy będzie gotowy.`);
      await this.router.navigate(['/sklep', this.ctx.tenantId(), 'edytor-wygladu']);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.choosing.set(null);
    }
  }
}
