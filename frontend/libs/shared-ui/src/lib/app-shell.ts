import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, afterNextRender, computed, inject, input, signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { IsActiveMatchOptions, NavigationEnd, Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { filter, map } from 'rxjs';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { LogoComponent } from './brand';
import { attachSwipeToDismiss } from './gestures';
import { IconName, icons } from './icons';
import { ToastOutletComponent } from './toast';
import { NavIconComponent } from './nav-icon';

export interface NavItem {
  label: string;
  icon: IconName;
  /** Absolute router link. Omit together with `soon: true` for modules that are not available yet. */
  link?: string | readonly unknown[];
  exact?: boolean;
  /** Planned module: shown for orientation, not navigable. */
  soon?: boolean;
  /** Forces the active look (e.g. "Ustawienia" while on any settings sub-page). */
  active?: boolean;
  /** Sub-pages, listed under the item while it (or one of them) is open. */
  children?: NavItem[];
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

const EXACT: IsActiveMatchOptions = { paths: 'exact', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' };
const SUBSET: IsActiveMatchOptions = { paths: 'subset', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' };

/**
 * Application frame shared by the merchant dashboard and the platform admin: a dark top bar (logo, search, store and
 * account on the right), a quiet light navigation on the left — an item's sub-pages unfold under it while it is open —
 * and the work surface on a light grey ground. A section navigation ([shell-subnav], e.g. settings) replaces the main
 * navigation in the same column. On phones the navigation is a drawer.
 */
@Component({
  selector: 'sv-app-shell',
  imports: [NavIconComponent, NgTemplateOutlet, RouterLink, LucideDynamicIcon, LogoComponent, ToastOutletComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a href="#sv-main" class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-[8px] focus:bg-card focus:px-4 focus:py-2 focus:shadow">Przejdź do treści</a>
    <div class="flex min-h-dvh flex-col bg-canvas lg:h-dvh lg:min-h-0 lg:overflow-hidden">

      <!-- Top bar -->
      <header class="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 bg-night px-3 text-nav-text sm:px-4">
        <button type="button" class="rounded-[8px] p-2 text-nav-muted hover:bg-nav-hover hover:text-nav-strong lg:hidden" (click)="drawerOpen.set(true)" aria-label="Otwórz menu">
          <svg [lucideIcon]="icons.menu" [size]="20" />
        </button>
        <a [routerLink]="homeLink()" class="flex items-center lg:w-[216px] lg:pl-2" aria-label="Strona główna panelu"><sv-logo [suffix]="logoSuffix()" tone="light" /></a>
        <div class="relative mx-auto hidden w-full max-w-[520px] md:block">
          <svg [lucideIcon]="icons.search" [size]="15" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-nav-muted" />
          <label for="sv-nav-search" class="sr-only">Szukaj w panelu</label>
          <input #search id="sv-nav-search" type="search" autocomplete="off" placeholder="Szukaj"
            class="h-9 w-full rounded-[10px] border border-nav-line bg-nav-field pl-9 pr-10 text-[13px] text-nav-strong placeholder:text-nav-muted hover:bg-nav-hover focus:border-white/30 focus:bg-white/10 focus:outline-none"
            [value]="query()" (input)="query.set($any($event.target).value); activeResult.set(0)"
            (keydown)="onSearchKey($event)" (blur)="closeSearchSoon()" role="combobox" aria-autocomplete="list"
            [attr.aria-expanded]="showResults()" aria-controls="sv-nav-results" />
          <kbd class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-[5px] border border-nav-line px-1.5 text-[10px] font-medium text-nav-muted">/</kbd>
          @if (showResults()) {
            <ul id="sv-nav-results" role="listbox" class="absolute left-0 right-0 top-11 z-40 max-h-80 overflow-auto rounded-[12px] border border-line bg-card p-1.5 text-ink shadow-[var(--shadow-pop)]">
              @for (r of results(); track r.label + r.section; let i = $index) {
                <li role="option" [attr.aria-selected]="i === activeResult()">
                  <button type="button" (mousedown)="go(r)" class="flex w-full items-center gap-3 rounded-[8px] px-2.5 py-2 text-left text-[13px]" [class.bg-hover]="i === activeResult()">
                    <svg [lucideIcon]="icons[r.icon]" [size]="16" class="text-ink-muted" />
                    <span class="flex-1 text-ink">{{ r.label }}</span>
                    @if (r.section) {<span class="text-[11px] text-ink-muted">{{ r.section }}</span>}
                  </button>
                </li>
              } @empty {
                <li class="px-3 py-3 text-[13px] text-ink-muted">Brak wyników dla „{{ query() }}”.</li>
              }
            </ul>
          }
        </div>
        <div class="ml-auto flex min-w-0 items-center gap-1 sm:gap-2 md:ml-0"><ng-content select="[shell-header-end]" /></div>
      </header>

      <div class="flex min-h-0 flex-1">
        <div class="fixed inset-0 z-40 bg-night/50 transition-opacity duration-300 motion-reduce:transition-none lg:hidden"
          [class.pointer-events-none]="!drawerOpen()" [class.opacity-0]="!drawerOpen()" [class.!transition-none]="drawerDrag() !== null"
          [style.opacity]="drawerDrag() !== null ? overlayOpacity() : null" (click)="drawerOpen.set(false)" aria-hidden="true"></div>
        <!-- One sidebar: an off-canvas drawer below lg, a column from lg -->
        <aside #drawer class="fixed inset-y-0 left-0 z-50 flex w-[272px] max-w-[85vw] shrink-0 touch-pan-y flex-col bg-side text-side-text transition-transform duration-300 ease-[cubic-bezier(0.2,0.9,0.25,1)] motion-reduce:transition-none lg:static lg:z-auto lg:w-[240px] lg:max-w-none lg:translate-x-0"
          [class.-translate-x-full]="!drawerOpen()" [class.!transition-none]="drawerDrag() !== null"
          [style.transform]="drawerDrag() !== null ? 'translateX(' + -drawerDrag()! + 'px)' : null" [attr.aria-label]="hasSubnav() ? subnavLabel() : navLabel()"
          [attr.inert]="drawerHidden() ? '' : null">
          <div class="flex h-14 shrink-0 items-center justify-between px-4 lg:hidden">
            <sv-logo [suffix]="logoSuffix()" />
            <button type="button" class="rounded-[8px] p-1.5 text-side-muted hover:bg-side-hover hover:text-side-strong" (click)="drawerOpen.set(false)" aria-label="Zamknij menu">
              <svg [lucideIcon]="icons.close" [size]="18" />
            </button>
          </div>
          @if (hasSubnav()) {
            <div class="min-h-0 flex-1 overflow-y-auto pt-3 [scrollbar-width:thin]"><ng-content select="[shell-subnav]" /></div>
            <div class="shrink-0"><ng-content select="[shell-subnav-bottom]" /></div>
          } @else {
            <div class="px-3 pt-3 empty:hidden"><ng-content select="[shell-sidebar-top]" /></div>
            <nav class="flex min-h-0 flex-1 flex-col" [attr.aria-label]="navLabel()">
              <div class="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3 pt-3 [scrollbar-width:thin]">
                @for (section of sections(); track $index) {
                  @if (section.title) {<p class="mb-1 mt-5 px-2.5 text-[12px] font-semibold text-side-muted">{{ section.title }}</p>}
                  <ul class="space-y-px">
                    @for (item of section.items; track item.label) {
                      @if (!item.soon) {<li><ng-container *ngTemplateOutlet="navItem; context: { $implicit: item }" /></li>}
                    }
                  </ul>
                }
              </div>
              <div class="shrink-0 border-t border-side-line px-2.5 py-2.5">
                @for (section of bottomSections(); track $index) {
                  <ul class="space-y-px">
                    @for (item of section.items; track item.label) {
                      @if (!item.soon) {<li><ng-container *ngTemplateOutlet="navItem; context: { $implicit: item }" /></li>}
                    }
                  </ul>
                }
                <ng-content select="[shell-sidebar-bottom]" />
              </div>
            </nav>
          }
        </aside>

        <div #panel class="flex min-w-0 flex-1 flex-col lg:overflow-y-auto">
          <main id="sv-main" class="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
            <div class="mx-auto w-full" [class]="narrow() ? 'max-w-[860px]' : 'max-w-[1400px]'"><ng-content /></div>
          </main>
        </div>
      </div>
    </div>
    <sv-toast-outlet />

    <ng-template #navItem let-item>
      @if (asNav(item); as it) {
        @let open = isOpen(it);
        @let childActive = hasActiveChild(it);
        @let current = (isActive(it) || !!it.active) && !childActive;
        <a [routerLink]="it.link" [attr.aria-current]="current ? 'page' : null" [attr.aria-expanded]="it.children?.length ? open : null"
          class="group flex h-8 items-center gap-2.5 rounded-[8px] px-2.5 text-[13px] transition-colors"
          [class]="current ? 'bg-side-active font-semibold text-side-strong shadow-[0_1px_1px_rgba(0,0,0,0.06),0_0_0_1px_rgba(0,0,0,0.04)]'
            : open ? 'font-semibold text-side-strong hover:bg-side-hover' : 'text-side-text hover:bg-side-hover hover:text-side-strong'">
          <sv-nav-icon [name]="it.icon" [active]="current || open" [size]="17" [class]="current || open ? 'text-side-strong' : 'text-side-muted group-hover:text-side-strong'" />
          <span class="min-w-0 flex-1 truncate">{{ it.label }}</span>
        </a>
        @if (open && it.children?.length) {
          <ul class="mb-1 mt-px space-y-px">
            @for (c of it.children; track c.label) {
              @if (!c.soon) {
                @let cur = isActive(c);
                <li><a [routerLink]="c.link" [attr.aria-current]="cur ? 'page' : null"
                  class="flex h-8 items-center rounded-[8px] pl-[37px] pr-2.5 text-[13px] transition-colors"
                  [class]="cur ? 'bg-side-active font-semibold text-side-strong shadow-[0_1px_1px_rgba(0,0,0,0.06),0_0_0_1px_rgba(0,0,0,0.04)]' : 'text-side-text hover:bg-side-hover hover:text-side-strong'">{{ c.label }}</a></li>
              }
            }
          </ul>
        }
      }
    </ng-template>
  `,
})
export class AppShellComponent {
  protected readonly icons = icons;
  readonly sections = input.required<NavSection[]>();
  /** Pinned below the scrollable navigation (e.g. settings), always visible. */
  readonly bottomSections = input<NavSection[]>([]);
  readonly homeLink = input<string | readonly unknown[]>('/');
  readonly logoSuffix = input<string>();
  readonly navLabel = input('Nawigacja główna');
  /** Kept for compatibility: the section navigation now replaces the main one in the same column. */
  readonly rail = input(false);
  /** A section navigation (projected as [shell-subnav]) in place of the main navigation, e.g. settings. */
  readonly hasSubnav = input(false);
  readonly subnavLabel = input('Nawigacja sekcji');
  /** Narrower reading column (forms, settings). */
  readonly narrow = input(false);

  protected readonly drawerOpen = signal(false);
  /** Current swipe offset of the mobile drawer (null when not dragging). */
  protected readonly drawerDrag = signal<number | null>(null);
  protected readonly overlayOpacity = computed(() => {
    const width = this.drawerEl()?.nativeElement.getBoundingClientRect().width || 272;
    return Math.max(0, 1 - (this.drawerDrag() ?? 0) / width);
  });
  private readonly drawerEl = viewChild<ElementRef<HTMLElement>>('drawer');
  /** Desktop: the work surface scrolls by itself, so a new page starts at its top. */
  private readonly panelEl = viewChild<ElementRef<HTMLElement>>('panel');
  private lastPath = '';
  /** Below lg the closed drawer must not be reachable by keyboard / screen readers. */
  protected readonly isDesktop = signal(typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches);
  protected readonly drawerHidden = computed(() => !this.isDesktop() && !this.drawerOpen());
  protected readonly query = signal('');
  protected readonly activeResult = signal(0);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('search');
  /** The current address: active states are recomputed when it changes. */
  private readonly url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url });

  protected readonly results = computed(() => {
    const q = normalize(this.query());
    if (!q) return [];
    return [...this.sections(), ...this.bottomSections()]
      .flatMap((s) => s.items.flatMap((i) => [
        { ...i, section: s.title },
        ...(i.children ?? []).map((c) => ({ ...c, icon: i.icon, section: i.label })),
      ]))
      .filter((i) => i.link && !i.soon)
      .filter((i) => normalize(i.label).includes(q) || normalize(i.section ?? '').includes(q))
      .slice(0, 8);
  });
  protected readonly showResults = computed(() => this.query().trim().length > 0);

  constructor() {
    afterNextRender(() => {
      const el = this.drawerEl()?.nativeElement;
      if (!el) return;
      const detach = attachSwipeToDismiss(el, {
        direction: 'left',
        size: () => el.getBoundingClientRect().width,
        canStart: () => this.drawerOpen() && !this.isDesktop(),
        onMove: (offset) => this.drawerDrag.set(Math.min(offset, el.getBoundingClientRect().width)),
        onRelease: (dismiss) => {
          this.drawerDrag.set(null);
          if (dismiss) this.drawerOpen.set(false);
        },
      });
      this.destroyRef.onDestroy(detach);
    });
    if (typeof window !== 'undefined') {
      const mq = window.matchMedia('(min-width: 1024px)');
      mq.addEventListener('change', (e) => this.isDesktop.set(e.matches));
    }
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => {
        this.drawerOpen.set(false);
        // Only a different page starts at the top; filters and tabs (query parameters) keep the position.
        const path = this.router.url.split(/[?#]/)[0];
        const panel = this.panelEl()?.nativeElement;
        if (panel && path !== this.lastPath) panel.scrollTop = 0;
        this.lastPath = path;
      });
  }

  protected asNav(item: unknown): NavItem {
    return item as NavItem;
  }

  protected isActive(item: NavItem): boolean {
    this.url();
    if (!item.link) return false;
    const tree = this.router.createUrlTree(Array.isArray(item.link) ? [...item.link] : [item.link]);
    return this.router.isActive(tree, item.exact ? EXACT : SUBSET);
  }

  protected hasActiveChild(item: NavItem): boolean {
    return (item.children ?? []).some((c) => !c.soon && this.isActive(c));
  }

  /** An item's sub-pages show while the item or one of them is open. */
  protected isOpen(item: NavItem): boolean {
    return !!item.children?.length && (this.isActive(item) || !!item.active || this.hasActiveChild(item));
  }

  protected go(item: NavItem): void {
    this.query.set('');
    if (item.link) {
      void this.router.navigate(Array.isArray(item.link) ? [...item.link] : [item.link]);
    }
  }

  protected onSearchKey(event: KeyboardEvent): void {
    const results = this.results();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeResult.set(Math.min(results.length - 1, this.activeResult() + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeResult.set(Math.max(0, this.activeResult() - 1));
    } else if (event.key === 'Enter' && results[this.activeResult()]) {
      event.preventDefault();
      this.go(results[this.activeResult()]);
      (event.target as HTMLInputElement).blur();
    } else if (event.key === 'Escape') {
      this.query.set('');
    }
  }

  protected closeSearchSoon(): void {
    setTimeout(() => this.query.set(''), 150);
  }

  /** "/" focuses the search (unless typing in a field). */
  @HostListener('document:keydown', ['$event'])
  protected onKey(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) && !target.isContentEditable) {
      event.preventDefault();
      this.searchInput()?.nativeElement.focus();
    }
    if (event.key === 'Escape' && this.drawerOpen()) {
      this.drawerOpen.set(false);
    }
  }
}

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').trim();
}
