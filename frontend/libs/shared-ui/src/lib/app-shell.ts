import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, afterNextRender, computed, effect, inject, input, signal, untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { IsActiveMatchOptions, NavigationEnd, NavigationSkipped, NavigationSkippedCode, Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { filter, map } from 'rxjs';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { LogoComponent } from './brand';
import { attachSwipeToDismiss } from './gestures';
import { IconName, icons } from './icons';
import { ToastOutletComponent } from './toast';
import { ConfirmOutletComponent } from './confirm';
import { NavIconComponent } from './nav-icon';
import { TooltipDirective } from './tooltip';

/** A record found by the navigation search (an order, a customer…), shown under the matching panel pages. */
export interface SearchHit {
  label: string;
  /** Second line (e-mail, amount, status). */
  detail?: string;
  icon: IconName;
  link: readonly unknown[];
  queryParams?: Record<string, string>;
  /** Group shown on the right ("Zamówienie", "Klient"…). */
  section: string;
}

/** One row of the search list: a panel page or a found record. */
type Result = Omit<SearchHit, 'link' | 'section'> & { link: string | readonly unknown[]; section?: string };

export interface NavItem {
  externalHref?: string;
  label: string;
  icon: IconName;
  /** Absolute router link. Omit together with `soon: true` for modules that are not available yet. */
  link?: string | readonly unknown[];
  exact?: boolean;
  /** Planned module: omitted from navigation until it is available. */
  soon?: boolean;
  /** Forces the active look (e.g. "Ustawienia" while on any settings sub-page). */
  active?: boolean;
  /** Sub-pages, listed under the item while it (or one of them) is open. */
  children?: NavItem[];
  /** A count that needs attention (e.g. unread messages); hidden when 0 or missing. */
  badge?: number;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

const EXACT: IsActiveMatchOptions = { paths: 'exact', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' };
const SUBSET: IsActiveMatchOptions = { paths: 'subset', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' };

/**
 * Application frame shared by the merchant dashboard and the platform admin: a navy navigation column, a searchable header, a light work surface and an off-canvas drawer on phones. In `rail` mode the navigation collapses to icons and an optional section navigation
 * ([shell-subnav], e.g. settings) opens next to it.
 */
@Component({
  selector: 'sv-app-shell',
  imports: [NavIconComponent, TooltipDirective, NgTemplateOutlet, RouterLink, LucideDynamicIcon, LogoComponent, ToastOutletComponent, ConfirmOutletComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a href="#sv-main" class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-[8px] focus:bg-card focus:px-4 focus:py-2 focus:shadow">Przejdź do treści</a>
    <div class="flex min-h-dvh bg-card lg:h-dvh lg:min-h-0 lg:overflow-hidden lg:[background:var(--nav-bg)]">

      <!-- Overlay fades with the drawer and follows the swipe. -->
      <div class="fixed inset-0 z-40 bg-night/50 transition-opacity duration-300 motion-reduce:transition-none lg:hidden"
        [class.pointer-events-none]="!drawerOpen()" [class.opacity-0]="!drawerOpen()" [class.!transition-none]="drawerDrag() !== null"
        [style.opacity]="drawerDrag() !== null ? overlayOpacity() : null" (click)="closeDrawer()" aria-hidden="true"></div>
      <!-- One sidebar element: off-canvas drawer below lg, sticky column (full or icon rail) from lg. -->
      <aside #drawer id="sv-navigation" [attr.role]="!isDesktop() && drawerOpen() ? 'dialog' : null" [attr.aria-modal]="!isDesktop() && drawerOpen() ? 'true' : null" class="fixed inset-y-0 left-0 z-50 flex touch-pan-y w-[280px] max-w-[85vw] shrink-0 flex-col [background:var(--nav-bg)] text-nav-text transition-[translate,transform,width] duration-300 ease-[cubic-bezier(0.2,0.9,0.25,1)] motion-reduce:transition-none lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:max-w-none lg:translate-x-0"
        [class.lg:w-[252px]]="!rail()" [class.lg:w-[68px]]="rail()"
        [class.-translate-x-full]="!drawerOpen()" [class.!transition-none]="drawerDrag() !== null"
        [style.transform]="drawerDrag() !== null ? 'translateX(' + -drawerDrag()! + 'px)' : null" [attr.aria-label]="navLabel()"
        [attr.inert]="drawerHidden() ? '' : null">
        <ng-container *ngTemplateOutlet="sidebar" />
      </aside>

      @if (hasSubnav()) {
        <!-- Section navigation (settings…) next to the icon rail; on phones the page shows it inline instead. -->
        <aside class="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-l border-nav-line [background:var(--nav-bg)] text-nav-text lg:flex" [attr.aria-label]="subnavLabel()">
          <div class="sv-nav-scroll min-h-0 flex-1 overflow-y-auto pr-2"><ng-content select="[shell-subnav]" /></div>
          <div class="relative shrink-0 pr-2"><ng-content select="[shell-subnav-bottom]" /></div>
        </aside>
      }

      <div #panel [attr.inert]="!isDesktop() && drawerOpen() ? '' : null" [class.sv-workspace]="sidebarOnly()" class="flex min-w-0 flex-1 flex-col bg-card lg:my-2.5 lg:mr-2.5 lg:overflow-y-auto lg:rounded-[var(--radius-card)]">
        @if (mobileLinks(); as links) {
          <nav class="merchant-dock lg:hidden" aria-label="Skróty panelu">
            @for (it of links; track it.link) {
              @let active = isActive(it) || hasActiveChild(it);
              <a [routerLink]="it.link" [attr.aria-current]="active ? 'location' : null">
                <sv-nav-icon [name]="it.icon" [active]="active" [size]="22" />
                <span>{{ it.label }}</span>
                @if (it.badge) {<small [attr.aria-label]="it.badge + ' do obsłużenia'">{{ it.badge > 99 ? '99+' : it.badge }}</small>}
              </a>
            }
            <button #drawerTrigger aria-controls="sv-navigation" type="button" aria-label="Otwórz menu" [attr.aria-expanded]="drawerOpen()"
              [class.more-active]="moreActive()" (click)="openDrawer()">
              <sv-nav-icon name="more" [active]="moreActive()" [size]="22" />
              <span>Więcej</span>
            </button>
          </nav>
        } @else if (sidebarOnly()) {
          <button #drawerTrigger type="button" class="ml-4 mt-3 inline-flex h-11 items-center gap-2 self-start rounded-control border border-line bg-card px-3 text-sm font-medium text-ink sm:ml-6 lg:hidden"
            (click)="openDrawer()" aria-controls="sv-navigation" aria-label="Otwórz menu" [attr.aria-expanded]="drawerOpen()">
            <svg [lucideIcon]="icons.menu" [size]="18" /> Menu
          </button>
        } @else {
        <header class="sticky top-0 z-30 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-card px-4 py-2.5 sm:px-6 lg:min-h-16 lg:flex-nowrap lg:px-8">
          <button #drawerTrigger type="button" class="-ml-1 flex size-10 shrink-0 items-center justify-center rounded-[8px] text-ink-soft hover:bg-hover lg:hidden" (click)="openDrawer()"
            aria-label="Otwórz menu" [attr.aria-expanded]="drawerOpen()" aria-controls="sv-navigation">
            <svg [lucideIcon]="icons.menu" [size]="22" />
          </button>
          <div class="flex min-w-0 flex-1 items-center gap-2 lg:flex-none"><ng-content select="[shell-header-start]" /></div>
          <div class="relative order-last w-full lg:order-none lg:mx-auto lg:max-w-[480px]">
            <svg [lucideIcon]="icons.search" [size]="17" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <label for="sv-nav-search" class="sr-only">Szukaj w panelu</label>
            <input #search id="sv-nav-search" type="search" autocomplete="off" placeholder="Szukaj w panelu…"
              class="sv-input bg-canvas pl-10 pr-12"
              [value]="query()" (input)="query.set($any($event.target).value); activeResult.set(0)"
              (focus)="searchFocused.set(true)" (blur)="closeSearchSoon()" (keydown)="onSearchKey($event)"
              role="combobox" aria-autocomplete="list" aria-keyshortcuts="Control+k Meta+k /"
              [attr.aria-expanded]="showResults()" [attr.aria-controls]="showResults() ? 'sv-nav-results' : null"
              [attr.aria-activedescendant]="showResults() && results().length ? 'sv-nav-result-' + activeIndex() : null" />
            <kbd class="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-[4px] border border-line-strong px-1.5 text-[11px] text-ink-muted lg:block">/</kbd>
            @if (showResults()) {
              <div class="absolute inset-x-0 top-full z-40 mt-2 max-h-[min(26rem,55dvh)] overflow-auto rounded-[12px] border border-line bg-card p-1.5 text-ink shadow-[var(--shadow-pop)]">
                <ul id="sv-nav-results" role="listbox" aria-label="Wyniki wyszukiwania">
                  @for (r of results(); track $index; let i = $index) {
                    <li role="option" [id]="'sv-nav-result-' + i" [attr.aria-selected]="i === activeIndex()" (mousedown)="$event.preventDefault()" (click)="go(r)" (mouseenter)="activeResult.set(i)"
                      class="flex cursor-pointer items-center gap-3 rounded-[8px] px-3 py-2.5 text-left text-[13px]" [class.bg-primary-soft]="i === activeIndex()">
                      <svg [lucideIcon]="icons[r.icon]" [size]="17" class="shrink-0 text-ink-muted" />
                      <span class="min-w-0 flex-1">
                        <span class="block truncate font-medium text-ink">{{ r.label }}</span>
                        @if (r.detail) {<span class="block truncate text-[12px] text-ink-muted">{{ r.detail }}</span>}
                      </span>
                      @if (r.section) {<span class="shrink-0 text-[11px] text-ink-muted">{{ r.section }}</span>}
                    </li>
                  }
                </ul>
                <p class="px-3 py-2 text-[12px] text-ink-muted" role="status">
                  @if (searching()) {Szukam…}
                  @else if (results().length) {Wyniki: {{ results().length }}}
                  @else {Brak wyników dla „{{ query() }}”.}
                  @if (searchFailed()) { Nie udało się przeszukać rekordów sklepu.}
                </p>
              </div>
            }
          </div>
          <div class="ml-auto flex shrink-0 items-center gap-1 sm:gap-2"><ng-content select="[shell-header-end]" /></div>
        </header>
        }

        <main #main id="sv-main" tabindex="-1" class="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 focus:outline-none">
          <div class="mx-auto w-full" [class]="narrow() ? 'max-w-[840px]' : 'max-w-[1360px]'"><ng-content /></div>
        </main>
      </div>
    </div>
    <sv-toast-outlet />
    <sv-confirm-outlet />

    <ng-template #sidebar>
      <div class="relative flex h-16 shrink-0 items-center" [class]="rail() ? 'justify-between px-5 lg:justify-center lg:px-0' : 'justify-between px-5'">
        <a [routerLink]="homeLink()" aria-label="Strona główna panelu" class="flex items-center">
          @if (rail()) {
            <span class="hidden lg:inline-flex"><sv-logo [mark]="true" tone="light" /></span>
            <span class="lg:hidden"><sv-logo [suffix]="logoSuffix()" tone="light" /></span>
          } @else {
            <sv-logo [suffix]="logoSuffix()" tone="light" />
          }
        </a>
        <div class="flex items-center gap-1" [class.lg:hidden]="rail()">
          <ng-content select="[shell-brand-end]" />
          <button #drawerClose type="button" class="rounded-[8px] p-2 text-nav-muted hover:bg-nav-hover hover:text-nav-strong lg:hidden" (click)="closeDrawer()" aria-label="Zamknij menu">
            <svg [lucideIcon]="icons.close" [size]="18" />
          </button>
        </div>
      </div>

      @if (sidebarOnly()) {
      <div class="relative px-3" [class.lg:hidden]="rail()">
        <svg [lucideIcon]="icons.search" [size]="15" class="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 text-nav-muted" />
        <label for="sv-nav-search" class="sr-only">Szukaj w panelu</label>
        <input #search id="sv-nav-search" type="search" autocomplete="off" placeholder="Szukaj" [attr.aria-keyshortcuts]="sidebarOnly() ? 'Control+k Meta+k /' : '/'"
          class="h-9 w-full rounded-full border border-nav-line bg-nav-field pl-9 pr-10 text-[13px] text-nav-strong placeholder:text-nav-muted hover:bg-nav-hover focus:border-neon/70 focus:outline-none focus:ring-2 focus:ring-neon/25"
          [value]="query()" (input)="query.set($any($event.target).value); activeResult.set(0)"
          (focus)="searchFocused.set(true)" (keydown)="onSearchKey($event)" (blur)="closeSearchSoon()" role="combobox" aria-autocomplete="list"
          [attr.aria-expanded]="showResults()" [attr.aria-controls]="showResults() ? 'sv-nav-results' : null"
          [attr.aria-activedescendant]="showResults() && results()[activeIndex()] ? 'sv-nav-result-' + activeIndex() : null" />
        <kbd class="pointer-events-none absolute right-5 top-1/2 hidden -translate-y-1/2 rounded-[6] border border-nav-line px-1.5 text-[10px] font-medium text-nav-muted sm:block">/</kbd>
        @if (showResults()) {
          <ul id="sv-nav-results" role="listbox" class="absolute left-3 top-11 z-40 max-h-[min(26rem,calc(100dvh-8rem))] w-[min(28rem,calc(100vw-1.5rem))] overflow-auto rounded-[12px] border border-line bg-card p-1.5 text-ink shadow-[var(--shadow-pop)]">
            @for (r of results(); track $index; let i = $index) {
              <li role="option" [id]="'sv-nav-result-' + i" [attr.aria-selected]="i === activeIndex()">
                <button type="button" (mousedown)="go(r)"
                  class="flex w-full items-center gap-3 rounded-[8px] px-2.5 py-2 text-left text-[13px]"
                  [class.bg-hover]="i === activeIndex()">
                  <svg [lucideIcon]="icons[r.icon]" [size]="16" class="shrink-0 text-ink-muted" />
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-ink">{{ r.label }}</span>
                    @if (r.detail) {<span class="block truncate text-[11.5px] text-ink-muted">{{ r.detail }}</span>}
                  </span>
                  @if (r.section) {<span class="shrink-0 text-[11px] text-ink-muted">{{ r.section }}</span>}
                </button>
              </li>
            } @empty {
              <li class="px-3 py-3 text-[13px] text-ink-muted">{{ searching() ? 'Szukam…' : unavailableSources().length && query().trim().length >= 2 ? 'Brak wyników w dostępnych źródłach.' : 'Brak wyników dla „' + query() + '”.' }}</li>
            }
            @if (!searching() && query().trim().length >= 2 && unavailableSources().length) {
              <li class="px-3 py-2 text-[12px] text-warning-ink" role="status">Nie udało się przeszukać: {{ unavailableSources().join(', ') }}.
                <button type="button" class="sv-link" (mousedown)="$event.preventDefault()" (click)="retrySearch()">Ponów</button>
              </li>
            }
            @if (searching() && results().length) {<li class="px-3 py-2 text-[11.5px] text-ink-muted" aria-live="polite">Szukam w zamówieniach, klientach i produktach…</li>}
          </ul>
        }
      </div>
      }
      <div class="relative px-3 pt-3" [class.lg:hidden]="rail()"><ng-content select="[shell-sidebar-top]" /></div>

      <nav class="relative flex min-h-0 flex-1 flex-col" [attr.aria-label]="navLabel()">
        <div class="sv-nav-scroll min-h-0 flex-1 overflow-y-auto pb-3 pt-2" [class]="rail() ? 'px-3 lg:px-2.5' : 'px-3'">
          <ng-content select="[shell-drawer-links]" />
          <!-- Phones: a section navigation (settings) replaces the main menu in the drawer, as the column does on desktop. -->
          @for (section of visibleSections(); track $index) {
            <div [class.max-lg:hidden]="hasSubnav()">
            @if (section.title) {
              <p class="mb-1 mt-5 px-3 text-[11.5px] font-medium uppercase tracking-[0.06em] text-nav-muted" [class.lg:hidden]="rail()">{{ section.title }}</p>
              @if (rail()) {<div class="mx-2 my-3 hidden h-px bg-nav-line lg:block" aria-hidden="true"></div>}
            }
            <ul class="space-y-0.5">
              @for (item of section.items; track item.label) {
                @if (!(rail() && item.soon)) {
                  <li><ng-container *ngTemplateOutlet="navItem; context: { $implicit: item }" /></li>
                }
              }
            </ul>
            </div>
          }
        </div>
        <!-- Pinned items (settings, help) at the foot, where the green has faded into black. -->
        <div class="shrink-0 border-t border-nav-line pb-3 pt-3" [class]="rail() ? 'px-3 lg:px-2.5' : 'px-3'">
          @for (section of visibleBottomSections(); track $index) {
            <ul class="space-y-0.5" [class.max-lg:hidden]="hasSubnav()">
              @for (item of section.items; track item.label) {
                @if (!(rail() && item.soon)) {
                  <li><ng-container *ngTemplateOutlet="navItem; context: { $implicit: item }" /></li>
                }
              }
            </ul>
          }
          <ng-content select="[shell-sidebar-bottom]" />
        </div>
      </nav>
    </ng-template>

    <ng-template #navItem let-item>
      @if (asNav(item); as it) {
        @if (it.externalHref && !it.soon) {
          <a [href]="it.externalHref" target="_blank" rel="noopener noreferrer" [svTooltip]="rail() ? it.label : null"
            class="group flex h-9 items-center gap-3 rounded-[10px] px-3 text-[13.5px] text-nav-text transition-colors hover:bg-nav-hover hover:text-nav-strong"
            [class.lg:justify-center]="rail()" [class.lg:px-0]="rail()">
            <sv-nav-icon [name]="it.icon" [size]="19" class="text-nav-muted group-hover:text-nav-strong" />
            <span class="min-w-0 flex-1 truncate" [class.lg:sr-only]="rail()">{{ it.label }}<span class="sr-only"> (nowa karta)</span></span>
          </a>
        } @else if (it.link && !it.soon) {
          @let open = isOpen(it);
          @let childActive = hasActiveChild(it);
          @let current = (isActive(it) || !!it.active) && !childActive;
          <a [routerLink]="it.link" [attr.aria-current]="current ? 'page' : null" [attr.aria-expanded]="it.children?.length ? open : null"
            [svTooltip]="rail() ? it.label : null"
            class="group flex h-10 items-center gap-3 rounded-[8px] px-3 text-[13.5px] transition-colors"
            [class.lg:justify-center]="rail()" [class.lg:px-0]="rail()"
            [class]="current ? 'bg-nav-active font-medium text-nav-active-text shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_1px_2px_rgba(0,0,0,0.4)]'
              : open ? 'font-medium text-nav-strong hover:bg-nav-hover' : 'text-nav-text hover:bg-nav-hover hover:text-nav-strong'">
            <sv-nav-icon [name]="it.icon" [active]="current || open" [size]="19"
              [class]="current || open ? 'text-nav-active-text' : 'text-nav-muted group-hover:text-nav-strong'" />
            <span class="min-w-0 flex-1 truncate" [class.lg:sr-only]="rail()">{{ it.label }}</span>
            @if (it.badge && !open) {
              <span class="rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-[18px] text-white" [class.lg:hidden]="rail()"
                [attr.aria-label]="it.badge + ' do obsłużenia'">{{ it.badge > 99 ? '99+' : it.badge }}</span>
            }
          </a>
          @if (open && it.children?.length && !rail()) {
            <ul class="relative mb-1 ml-[21px] mt-0.5 space-y-0.5 border-l border-nav-line pl-3">
              @for (c of it.children; track c.label) {
                @if (!c.soon) {
                  @let cur = isActive(c);
                  <li><a [routerLink]="c.link" [attr.aria-current]="cur ? 'page' : null"
                    class="group flex h-8 items-center gap-2.5 rounded-[8px] px-2.5 text-[13px] transition-colors"
                    [class]="cur ? 'bg-nav-active font-medium text-nav-active-text' : 'text-nav-muted hover:bg-nav-hover hover:text-nav-strong'">
                    <svg [lucideIcon]="icons[c.icon]" [size]="15" [class]="cur ? 'text-nav-active-text' : 'text-nav-muted group-hover:text-nav-strong'" />
                    <span class="min-w-0 flex-1 truncate">{{ c.label }}</span>
                    @if (c.badge) {<span class="rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-[18px] text-white" [attr.aria-label]="c.badge + ' do obsłużenia'">{{ c.badge > 99 ? '99+' : c.badge }}</span>}</a></li>
                }
              }
            </ul>
          }
        } @else {
          <span class="flex h-9 cursor-default items-center gap-3 rounded-[10px] px-3 text-[13.5px] text-nav-muted/60"
            aria-disabled="true" [attr.title]="it.label + ' — moduł w przygotowaniu'">
            <sv-nav-icon [name]="it.icon" [size]="19" class="text-nav-muted/50" />
            <span class="min-w-0 flex-1 truncate whitespace-nowrap">{{ it.label }}<span class="sr-only"> (wkrótce)</span></span>
            <span class="rounded-full border border-nav-line px-1.5 text-[10px] text-nav-muted" aria-hidden="true">wkrótce</span>
          </span>
        }
      }
    </ng-template>
  `,
})
export class AppShellComponent {
  protected readonly icons = icons;
  readonly sections = input.required<NavSection[]>();
  /** Pinned below the scrollable navigation (e.g. settings, help), always visible. */
  readonly bottomSections = input<NavSection[]>([]);
  readonly searchSections = input<NavSection[]>([]);
  protected readonly visibleSections = computed(() => availableSections(this.sections()));
  protected readonly visibleBottomSections = computed(() => availableSections(this.bottomSections()));
  readonly homeLink = input<string | readonly unknown[]>('/');
  readonly logoSuffix = input<string>();
  readonly navLabel = input('Nawigacja główna');
  /** Desktop: collapse the main navigation to an icon rail (settings, focused tools). */
  readonly rail = input(false);
  /** Desktop: a section navigation column next to the rail (projected as [shell-subnav]). */
  readonly hasSubnav = input(false);
  readonly subnavLabel = input('Nawigacja sekcji');
  /** Narrower reading column (forms, settings). */
  readonly narrow = input(false);
  readonly sidebarOnly = input(false);
  readonly mobileLinks = input<NavItem[] | null>(null);
  protected readonly moreActive = computed(() =>
    !(this.mobileLinks() ?? []).some(item => this.isActive(item) || this.hasActiveChild(item)));

  protected readonly drawerOpen = signal(false);
  /** Current swipe offset of the mobile drawer (null when not dragging). */
  protected readonly drawerDrag = signal<number | null>(null);
  protected readonly overlayOpacity = computed(() => {
    const width = this.drawerEl()?.nativeElement.getBoundingClientRect().width || 280;
    return Math.max(0, 1 - (this.drawerDrag() ?? 0) / width);
  });
  private readonly drawerEl = viewChild<ElementRef<HTMLElement>>('drawer');
  private readonly drawerTrigger = viewChild<ElementRef<HTMLElement>>('drawerTrigger');
  private readonly drawerClose = viewChild<ElementRef<HTMLElement>>('drawerClose');
  private readonly mainEl = viewChild<ElementRef<HTMLElement>>('main');
  /** Desktop: the work surface scrolls by itself (inside the frame), so a new page starts at its top. */
  private readonly panelEl = viewChild<ElementRef<HTMLElement>>('panel');
  private lastPath = '';
  /** Below lg the closed drawer must not be reachable by keyboard / screen readers. */
  protected readonly isDesktop = signal(typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 1024px)').matches);
  protected readonly drawerHidden = computed(() => !this.isDesktop() && !this.drawerOpen());
  protected readonly query = signal('');
  protected readonly activeResult = signal(0);
  protected readonly searchFocused = signal(false);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('search');
  /** The current address: active states are recomputed when it changes. */
  private readonly url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url });

  /** Searches the store's records (orders by number, customers by e-mail…); results join the matching pages. */
  readonly unavailableSources = input<string[]>([]);
  readonly search = input<((q: string) => Promise<SearchHit[]>) | null>(null);
  protected readonly hits = signal<SearchHit[]>([]);
  protected readonly searching = signal(false);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchSeq = 0;
  private readonly searchRetry = signal(0);
  protected retrySearch(): void { this.searchRetry.update((n) => n + 1); }
  private blurTimer: ReturnType<typeof setTimeout> | null = null;
  protected readonly searchFailed = signal(false);
  private readonly runSearch = effect(() => {
    this.searchRetry();
    const q = this.query().trim();
    const fn = this.search();
    if (this.searchTimer) clearTimeout(this.searchTimer);
    const seq = ++this.searchSeq;
    untracked(() => { this.hits.set([]); this.searchFailed.set(false); });
    if (!fn || q.length < 2) {
      untracked(() => { this.hits.set([]); this.searching.set(false); });
      return;
    }
    untracked(() => this.searching.set(true));
    this.searchTimer = setTimeout(() => {
      fn(q).then((h) => { if (seq === this.searchSeq) this.hits.set(h); })
        .catch(() => { if (seq === this.searchSeq) { this.hits.set([]); this.searchFailed.set(true); } })
        .finally(() => { if (seq === this.searchSeq) this.searching.set(false); });
    }, 250);
  });

  protected readonly results = computed<Result[]>(() => [
    ...this.pages().slice(0, this.hits().length ? 4 : 8).map((p) => ({ label: p.label, icon: p.icon, link: p.link!, section: p.section ?? undefined })),
    ...this.hits(),
  ]);

  private readonly pages = computed(() => {
    const q = normalize(this.query());
    if (!q) return [];
    return [...this.sections(), ...this.bottomSections(), ...this.searchSections()]
      .flatMap((s) => s.items.flatMap((i) => [
        { ...i, section: s.title },
        ...(i.children ?? []).map((c) => ({ ...c, icon: i.icon, section: i.label })),
      ]))
      .filter((i) => i.link && !i.soon)
      .filter((i) => normalize(i.label).includes(q) || normalize(i.section ?? '').includes(q))
      .slice(0, 8);
  });
  protected readonly activeIndex = computed(() => Math.max(0, Math.min(this.activeResult(), this.results().length - 1)));
  protected readonly showResults = computed(() => this.searchFocused() && this.query().trim().length > 0);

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
          if (dismiss) this.closeDrawer();
        },
      });
      this.destroyRef.onDestroy(detach);
    });
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(min-width: 1024px)');
      const listener = (e: MediaQueryListEvent) => { this.isDesktop.set(e.matches); if (e.matches) this.closeDrawer(false); };
      mq.addEventListener('change', listener);
      this.destroyRef.onDestroy(() => mq.removeEventListener('change', listener));
    }
    this.destroyRef.onDestroy(() => {
      ++this.searchSeq;
      if (this.searchTimer) clearTimeout(this.searchTimer);
      if (this.blurTimer) clearTimeout(this.blurTimer);
    });
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd ||
      (e instanceof NavigationSkipped && e.code === NavigationSkippedCode.IgnoredSameUrlNavigation)), takeUntilDestroyed())
      .subscribe(() => {
        const wasOpen = this.drawerOpen();
        this.closeDrawer(false);
        // Only a different page starts at the top; filters and tabs (query parameters) keep the position.
        const path = this.router.url.split(/[?#]/)[0];
        const panel = this.panelEl()?.nativeElement;
        if (panel && path !== this.lastPath) {
          panel.scrollTop = 0;
          if (typeof window !== 'undefined' && this.mobileLinks() && !this.isDesktop()) window.scrollTo(0, 0);
        }
        if (wasOpen) requestAnimationFrame(() => this.mainEl()?.nativeElement.focus());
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

  protected go(item: Result): void {
    this.query.set('');
    this.searchInput()?.nativeElement.blur();
    void this.router.navigate(Array.isArray(item.link) ? [...item.link] : [item.link], { queryParams: item.queryParams });
  }

  protected onSearchKey(event: KeyboardEvent): void {
    const results = this.results();
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!results.length) return;
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const index = Math.max(0, Math.min(results.length - 1, this.activeIndex() + delta));
      this.activeResult.set(index);
      document.getElementById('sv-nav-result-' + index)?.scrollIntoView?.({ block: 'nearest' });
    } else if (event.key === 'Enter' && results[this.activeIndex()]) {
      event.preventDefault();
      this.go(results[this.activeIndex()]);
      (event.target as HTMLInputElement).blur();
    } else if (event.key === 'Escape' && this.query()) {
      event.stopPropagation();
      this.query.set('');
      event.stopPropagation();
    }
  }

  protected closeSearchSoon(): void {
    if (this.blurTimer) clearTimeout(this.blurTimer);
    this.blurTimer = setTimeout(() => {
      if (this.searchInput()?.nativeElement !== document.activeElement) this.searchFocused.set(false);
    }, 150);
  }

  protected openDrawer(): void {
    this.drawerOpen.set(true);
    requestAnimationFrame(() => this.drawerClose()?.nativeElement.focus());
  }

  protected closeDrawer(restoreFocus = true): void {
    if (!this.drawerOpen()) return;
    this.drawerOpen.set(false);
    this.drawerDrag.set(null);
    if (restoreFocus) requestAnimationFrame(() => this.drawerTrigger()?.nativeElement.focus());
  }

  @HostListener('document:keydown', ['$event'])
  protected onKey(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing || document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]:not(#sv-navigation)')) return;
    const target = event.target as HTMLElement;
    if (this.drawerOpen() && !this.isDesktop()) {
      if (event.key === 'Escape') { event.preventDefault(); this.closeDrawer(); }
      if (event.key === 'Tab') {
        const focusable = Array.from(this.drawerEl()?.nativeElement.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), [tabindex="0"]') ?? [])
          .filter((el) => !!el.getClientRects().length);
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (first && last && ((event.shiftKey && target === first) || (!event.shiftKey && target === last))) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
      return;
    }
    const shortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
    const slash = event.key === '/' && !event.ctrlKey && !event.metaKey &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) && !target.isContentEditable;
    if ((shortcut || slash) && !event.altKey && !(this.sidebarOnly() && this.rail() && this.isDesktop())) {
      event.preventDefault();
      const focus = () => {
        const input = this.searchInput()?.nativeElement;
        input?.focus({ preventScroll: true });
        input?.select();
      };
      if (this.sidebarOnly() && !this.isDesktop() && !this.drawerOpen()) {
        this.drawerOpen.set(true);
        requestAnimationFrame(() => { if (this.drawerOpen()) focus(); });
      } else {
        focus();
      }
    }
  }
}

function availableSections(sections: NavSection[]): NavSection[] {
  return sections.map((section) => ({ ...section, items: section.items.filter((item) => (item.link || item.externalHref) && !item.soon) }))
    .filter((section) => section.items.length);
}

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').trim();
}
