import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, firstValueFrom, map } from 'rxjs';
import { customerName } from '../sales/customer-format';
import { LucideDynamicIcon } from '@lucide/angular';
import { CatalogApi, MessagesApi, OrdersApi, SessionStore, StoresApi, maintenanceNotice } from '@shopivo/api-client';
import { ORDER_STATUS_LABELS, STORE_ROLE_LABELS, StorePermission } from '@shopivo/shared-models';
import {
  AlertComponent, AppShellComponent, AvatarComponent, BadgeComponent, ButtonComponent, LoadingComponent, LogoComponent,
  MenuComponent, MenuItemComponent, NavIconComponent, NavItem, NavSection, SearchHit, formatMoney, icons, rxResource } from '@shopivo/shared-ui';
import { BackIconComponent, MaintenanceBarComponent, ToastService, installDecimalGuard } from '@shopivo/shared-ui';
import { SubscriptionBanner } from './subscription-banner';
import { StoreAnnouncements } from './store-announcements';
import { SubscriptionOffer } from './subscription-offer';
import { NotificationsBell } from '../notifications/notifications-bell';
import { StoreContext } from './store-context';
import { ThemeChoice, ThemePreference } from '../../shared/theme-preference';

export type MerchantNavItem = Omit<NavItem, 'children'> & { path?: string; permission?: StorePermission; children?: MerchantNavItem[] };

/**
 * Merchant navigation. Items without `path` are planned modules (roadmap phases 2–8): they are shown
 * so the information architecture is complete, but are not links.
 */
export const NAV: { title?: string; items: MerchantNavItem[] }[] = [
  { items: [
    { label: 'Przegląd', icon: 'dashboard', path: '', exact: true, permission: 'STORE_READ' },
    { label: 'Statystyki', icon: 'analytics', path: 'statystyki', permission: 'ORDERS_READ' },
  ] },
  {
    title: 'Sprzedaż',
    // Related pages open under their parent on click (fewer items at a glance)
    items: [
      { label: 'Zamówienia', icon: 'orders', path: 'zamowienia', permission: 'ORDERS_READ', children: [
        { label: 'Wszystkie zamówienia', icon: 'orders', path: 'zamowienia', permission: 'ORDERS_READ' },
        { label: 'Zwroty i reklamacje', icon: 'undo', path: 'zwroty', permission: 'ORDERS_READ' },
        { label: 'Automatyzacje', icon: 'automation', path: 'automatyzacje', permission: 'ORDERS_READ' },
      ] },
      { label: 'Produkty', icon: 'products', path: 'produkty', permission: 'PRODUCTS_READ', children: [
        { label: 'Wszystkie produkty', icon: 'products', path: 'produkty', permission: 'PRODUCTS_READ' },
        { label: 'Kategorie i marki', icon: 'categories', path: 'kategorie', permission: 'PRODUCTS_READ' },
        { label: 'Magazyn', icon: 'inventory', path: 'magazyn', permission: 'PRODUCTS_READ' },
        { label: 'Opinie', icon: 'star', path: 'opinie', permission: 'PRODUCTS_READ' },
      ] },
      { label: 'Promocje', icon: 'discount', path: 'promocje', permission: 'PRODUCTS_READ', children: [
        { label: 'Promocje czasowe', icon: 'schedule', path: 'promocje', exact: true, permission: 'PRODUCTS_READ' },
        { label: 'Rabaty i kody', icon: 'tag', path: 'promocje/kody', permission: 'PRODUCTS_READ' },
        { label: 'Karty podarunkowe', icon: 'gift', path: 'promocje/karty', permission: 'ORDERS_READ' },
        { label: 'Program lojalnościowy', icon: 'star', path: 'promocje/punkty', permission: 'CUSTOMERS_READ' },
      ] },
      { label: 'Klienci', icon: 'users', path: 'klienci', permission: 'CUSTOMERS_READ', children: [
        { label: 'Wszyscy klienci', icon: 'users', path: 'klienci', permission: 'CUSTOMERS_READ' },
        { label: 'Wiadomości', icon: 'inbox', path: 'wiadomosci', permission: 'CUSTOMERS_READ' },
        { label: 'Newsletter', icon: 'mail', path: 'newsletter', exact: true, permission: 'CUSTOMERS_READ' },
        { label: 'Kampanie e-mail', icon: 'marketing', path: 'newsletter/kampanie', permission: 'MARKETING_WRITE' },
        { label: 'Porzucone koszyki', icon: 'cart', path: 'porzucone-koszyki', permission: 'MARKETING_WRITE' },
        { label: 'E-maile automatyczne', icon: 'automation', path: 'emaile-automatyczne', permission: 'MARKETING_WRITE' },
      ] },
    ],
  },
  {
    title: 'Sklep internetowy',
    items: [
      { label: 'Wygląd sklepu', icon: 'appearance', path: 'wyglad/szablony', permission: 'STORE_READ' },
      { label: 'Strony i blog', icon: 'pages', path: 'tresci', permission: 'STORE_READ', children: [
        { label: 'Strony', icon: 'pages', path: 'tresci', permission: 'STORE_READ' },
        { label: 'Blog', icon: 'pen', path: 'blog', permission: 'STORE_READ' },
        { label: 'Kontakt', icon: 'mail', path: 'kontakt', permission: 'STORE_READ' },
        { label: 'FAQ', icon: 'question', path: 'faq', permission: 'STORE_READ' },
        { label: 'Menu sklepu', icon: 'menu', path: 'menu-sklepu', permission: 'STORE_READ' },
        { label: 'Przekierowania', icon: 'redirect', path: 'przekierowania', permission: 'STORE_READ' },
        { label: 'SEO i Google', icon: 'search', path: 'seo', permission: 'STORE_READ' },
      ] },
    ],
  },
];

/** Settings area: opens next to the collapsed navigation (desktop) or as a strip above the page (phones). */
export const SETTINGS_NAV: MerchantNavItem[] = [
  { label: 'Ogólne', icon: 'store', path: 'ustawienia', exact: true, permission: 'STORE_READ' },
  { label: 'Sklep i zakupy', icon: 'cart', path: 'ustawienia/sklep-i-zakupy', permission: 'STORE_READ' },
  { label: 'Dane firmy', icon: 'company', path: 'ustawienia/firma', permission: 'STORE_READ' },
  { label: 'Płatności', icon: 'payments', path: 'platnosci', permission: 'STORE_READ' },
  { label: 'Wysyłka i dostawa', icon: 'shipping', path: 'wysylka', permission: 'STORE_READ' },
  { label: 'Integracje', icon: 'integrations', path: 'integracje', permission: 'STORE_READ' },
  { label: 'Zespół', icon: 'users', path: 'zespol', permission: 'TEAM_READ' },
  { label: 'Plan i rozliczenia', icon: 'wallet', path: 'subskrypcja', permission: 'STORE_READ' },
  { label: 'Dziennik zdarzeń', icon: 'audit', path: 'dziennik', permission: 'AUDIT_READ' },
  { label: 'Domeny', icon: 'domains', path: 'domeny', permission: 'STORE_READ' },
];
/** Planned modules are listed only in the settings navigation; the main navigation shows what works today. */
const SETTINGS_NAV_GROUP = [{ items: SETTINGS_NAV }];
const SETTINGS_PATHS = SETTINGS_NAV.filter((i) => i.path).map((i) => i.path!);

/** Pinned at the bottom of the sidebar (always visible, like Settings / Help Center in the reference). */
const NAV_BOTTOM: { title?: string; items: MerchantNavItem[] }[] = [
  {
    items: [
      { label: 'Zgłoszenia', icon: 'support', path: 'pomoc', permission: 'STORE_READ' },
      { label: 'Ustawienia', icon: 'settings', path: 'ustawienia', permission: 'STORE_READ' },
    ],
  },
];

@Component({
  selector: 'sv-store-shell',
  imports: [NgTemplateOutlet, BackIconComponent, MaintenanceBarComponent, NavIconComponent, RouterOutlet, RouterLink, RouterLinkActive, LucideDynamicIcon, AppShellComponent, LoadingComponent, AlertComponent, ButtonComponent,
    MenuComponent, MenuItemComponent, AvatarComponent, LogoComponent, SubscriptionBanner, SubscriptionOffer, NotificationsBell, StoreAnnouncements],
  providers: [StoreContext],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (ctx.loading() && !ctx.store()) {
      <sv-loading variant="page" label="Wczytywanie sklepu…" />
    } @else if (ctx.error(); as e) {
      <div class="flex min-h-dvh items-start justify-center bg-page px-4 pt-24">
        <div class="sv-card w-full max-w-md p-6">
          <sv-logo />
          <sv-alert tone="error" heading="Nie można otworzyć sklepu" class="mt-6">{{ e.message }}</sv-alert>
          <a sv-button variant="secondary" class="mt-5" routerLink="/sklepy">Moje sklepy</a>
        </div>
      </div>
    } @else if (ctx.store(); as store) {
      <sv-app-shell [sidebarOnly]="true" [mobileLinks]="mobileLinks()" [sections]="sections()" [bottomSections]="bottomSections()" [homeLink]="base()" navLabel="Sekcje sklepu" [search]="searchRecords" [searchSections]="[{ title: 'Ustawienia', items: settingsNav() }]" [unavailableSources]="unavailableSources()"
        [rail]="inSettings()" [hasSubnav]="inSettings()" subnavLabel="Ustawienia" [narrow]="inSettings()">
        <ng-template #storeMenu>
          <sv-menu class="block w-full" align="start" label="Wybierz sklep"
            triggerClass="w-full gap-2.5 rounded-[12px] border border-nav-line bg-nav-field px-2.5 py-2 text-left hover:bg-nav-hover">
            <span menu-trigger class="flex w-full min-w-0 items-center gap-2.5">
              @if (currentIcon(); as icon) {
                <span class="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-white p-1"><img [src]="icon" alt="" class="size-full object-contain" /></span>
              } @else {
                <span class="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-neon text-[12px] font-bold text-on-neon">{{ initials() }}</span>
              }
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[13px] font-medium text-nav-strong">{{ store.name }}</span>
                <span class="flex items-center gap-1.5 truncate text-[11.5px] text-nav-muted" [attr.title]="store.status === 'PUBLISHED' ? null : 'Sklep jest niewidoczny dla klientów do czasu publikacji'">
                  <span class="size-1.5 rounded-full" [class]="store.status === 'PUBLISHED' ? 'bg-success' : 'bg-warning'"></span>
                  {{ store.status === 'PUBLISHED' ? 'Sklep otwarty' : 'Szkic' }}</span>
              </span>
              <svg [lucideIcon]="icons.chevronsUpDown" [size]="15" class="shrink-0 text-nav-muted" />
            </span>
            @if (store.status === 'PUBLISHED' && storeUrl()) {
              <a sv-menu-item [href]="storeUrl()" target="_blank" rel="noopener">
                <span class="grid min-w-0 flex-1 gap-0.5">
                  <span class="whitespace-nowrap font-semibold text-ink">Otwórz sklep</span>
                  <span class="truncate text-[11.5px] text-ink-muted" [title]="store.primaryHostname ?? ''">{{ store.primaryHostname }}</span>
                </span>
                <svg [lucideIcon]="icons.external" class="shrink-0" />
              </a>
              <div class="my-1 h-px bg-line"></div>
            }
            <p class="px-2.5 pb-1 pt-1.5 text-[12px] font-medium text-ink-muted">Twoje sklepy</p>
            @for (s of ctx.allStores(); track s.tenantId) {
              @if (s.tenantStatus === 'ACTIVE') {
                <a sv-menu-item [routerLink]="['/sklep', s.tenantId]" [active]="s.tenantId === store.tenantId"
                  [attr.aria-current]="s.tenantId === store.tenantId ? 'true' : null"
                  class="my-0.5 !py-1.5 aria-current:bg-[#263955] aria-current:!text-[#c8dfff] aria-current:[&>span:first-child]:bg-[#324c73]">
                  @if (s.icon) {
                    <span class="grid size-7 shrink-0 place-items-center rounded-lg border border-line !bg-white p-1"><img [src]="s.icon" alt="" class="size-full object-contain" /></span>
                  } @else {
                    <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-hover text-ink-muted">
                      <sv-nav-icon name="store" [size]="16" />
                    </span>
                  }
                  <span class="min-w-0 flex-1 truncate" [title]="s.name">{{ s.name }}</span>
                  @if (s.tenantId === store.tenantId) {<svg [lucideIcon]="icons.check" class="!text-primary-strong" />}
                </a>
              }
            }
            <div class="my-1 h-px bg-line"></div>
            <a sv-menu-item routerLink="/nowy-sklep"><svg [lucideIcon]="icons.plus" />Nowy sklep</a>
            <a sv-menu-item routerLink="/sklepy"><svg [lucideIcon]="icons.bag" />Wszystkie sklepy</a>
          </sv-menu>
        </ng-template>
        <div shell-sidebar-top class="lg:hidden"><ng-container [ngTemplateOutlet]="storeMenu" /></div>
        <ng-template #userMenu>
          <sv-menu class="block w-full" align="start" side="top" label="Menu użytkownika"
            triggerClass="w-full gap-2.5 rounded-[10px] px-1.5 py-1.5 text-left hover:bg-nav-hover">
            <span menu-trigger class="flex w-full min-w-0 items-center gap-2.5">
              <sv-avatar [name]="fullName()" [src]="session.avatarUrl()" size="sm" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[13px] font-medium text-nav-strong">{{ fullName() }}</span>
                <span class="block truncate text-[11.5px] text-nav-muted">{{ roleLabel() }}</span>
              </span>
              <span class="shrink-0 text-nav-muted"><svg [lucideIcon]="icons.chevronsUpDown" [size]="15" /></span>
            </span>
            <div class="flex items-center gap-2.5 px-2 py-2.5">
              <sv-avatar class="shrink-0" [name]="fullName()" [src]="session.avatarUrl()" size="sm" />
              <div class="min-w-0">
                <p class="truncate text-[13px] font-semibold text-ink" [title]="fullName()">{{ fullName() }}</p>
                <p class="truncate text-[11.5px] text-ink-muted" [title]="session.user()?.email ?? ''">{{ session.user()?.email }}</p>
              </div>
            </div>
            <div class="my-1 h-px bg-line"></div>
            <a sv-menu-item routerLink="/konto"><sv-nav-icon name="settings" />Ustawienia konta</a>
            <div class="flex items-center justify-between gap-2 py-1 pl-2.5 pr-1">
              <span id="sv-theme-label" class="text-[13px] text-ink-soft">Motyw</span>
              <div class="flex items-center gap-0.5 rounded-[9px] bg-white/[0.05] p-0.5" role="group" aria-labelledby="sv-theme-label">
                @for (t of themes; track t.value) {
                  <button type="button" class="grid size-7 place-items-center rounded-[7px] transition-colors"
                    [class]="theme.choice() === t.value ? 'bg-white/[0.14] text-ink' : 'text-ink-muted hover:text-ink'"
                    [attr.aria-pressed]="theme.choice() === t.value" [attr.aria-label]="t.label" [title]="t.label" (click)="chooseTheme(t.value)">
                    <svg [lucideIcon]="icons[t.icon]" [size]="16" [strokeWidth]="1.6" /></button>
                }
              </div>
            </div>
            <button sv-menu-item type="button" class="hover:!bg-[#492c2a] hover:!text-[#ffb4ad] hover:[&_svg]:!text-[#ffb4ad]" (click)="logout()"><svg [lucideIcon]="icons.logout" />Wyloguj</button>
          </sv-menu>
        </ng-template>
        <div shell-sidebar-bottom class="lg:hidden"><ng-container [ngTemplateOutlet]="userMenu" /></div>
        <sv-notifications-bell shell-brand-end tone="light" />
        @if (inSettings()) {
          <div shell-subnav>
            <div class="flex h-16 items-center gap-2 px-3">
              <a [routerLink]="base()" class="group flex items-center rounded-[8px] px-2 py-1.5 text-[14px] font-semibold text-nav-strong hover:bg-nav-hover" aria-label="Wróć do panelu sklepu">
                <sv-back-icon icon="settings" label="Ustawienia" hoverLabel="Wróć" /></a>
            </div>
            <!-- Store switcher (with the store's status). -->
            <div class="mx-3 mb-4">
          <ng-container [ngTemplateOutlet]="storeMenu" />
        </div>
            <ul class="space-y-0.5 px-3">
              @for (it of settingsNav(); track it.label) {
                <li>
                  @if (it.link) {
                    <a [routerLink]="it.link" routerLinkActive #rla="routerLinkActive" [routerLinkActiveOptions]="{ exact: !!it.exact }"
                      [attr.aria-current]="rla.isActive ? 'page' : null"
                      class="flex h-9 items-center gap-3 rounded-[10px] px-3 text-[13.5px] transition-colors"
                      [class]="rla.isActive ? 'bg-nav-active font-medium text-nav-active-text shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_1px_2px_rgba(0,0,0,0.4)]' : 'text-nav-text hover:bg-nav-hover hover:text-nav-strong'">
                      <sv-nav-icon [name]="it.icon" [active]="rla.isActive" [size]="18" [class]="rla.isActive ? 'text-nav-active-text' : 'text-nav-muted'" />{{ it.label }}</a>
                  } @else {
                    <span class="flex h-9 items-center gap-3 rounded-[10px] px-3 text-[13.5px] text-nav-muted/60" aria-disabled="true">
                      <sv-nav-icon [name]="it.icon" [size]="18" class="text-nav-muted/50" />
                      <span class="flex-1">{{ it.label }}<span class="sr-only"> (wkrótce)</span></span>
                      <span class="rounded-full border border-nav-line px-1.5 text-[10px] text-nav-muted" aria-hidden="true">wkrótce</span></span>
                  }
                </li>
              }
            </ul>
          </div>
        }
        @if (inSettings()) {
          <!-- Account (opens upwards). -->
          <div shell-subnav-bottom class="border-t border-nav-line px-3 py-3">
          <ng-container [ngTemplateOutlet]="userMenu" />
        </div>
        }


        <div shell-drawer-links class="lg:hidden">
          @if (inSettings()) {
            <a [routerLink]="base()" class="group mb-2 flex min-h-11 items-center rounded-control px-2 text-[15px] font-semibold text-nav-strong hover:bg-nav-hover" aria-label="Wróć do panelu sklepu">
              <sv-back-icon icon="settings" label="Ustawienia" hoverLabel="Wróć" /></a>
            <ul class="space-y-0.5">
              @for (it of settingsNav(); track it.label) {
                @if (it.link) {
                  <li><a [routerLink]="it.link" routerLinkActive #rlm="routerLinkActive" [routerLinkActiveOptions]="{ exact: !!it.exact }"
                    [attr.aria-current]="rlm.isActive ? 'page' : null"
                    class="flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[14px] transition-colors"
                    [class]="rlm.isActive ? 'bg-nav-active font-medium text-nav-active-text' : 'text-nav-text hover:bg-nav-hover hover:text-nav-strong'">
                    <sv-nav-icon [name]="it.icon" [active]="rlm.isActive" [size]="19" [class]="rlm.isActive ? 'text-nav-active-text' : 'text-nav-muted'" />{{ it.label }}</a></li>
                }
              }
            </ul>
          }
        </div>
        <sv-maintenance-bar [notice]="maintenance()" fallback="Zapisywanie zmian w panelu i składanie zamówień w sklepie są chwilowo wstrzymane. Możesz przeglądać dane." />
        <sv-store-announcements [tenantId]="ctx.tenantId()" />
        @if (!onSubscriptionPage()) {
          <sv-subscription-banner [subscription]="ctx.subscription()" [link]="[...base(), 'subskrypcja']" />
        }
        <router-outlet />
      </sv-app-shell>
      @if (showOffer(); as sub) {
        <sv-subscription-offer [subscription]="sub" [storeName]="ctx.store()?.name ?? ''" [subscriptionLink]="[...base(), 'subskrypcja']"
          [canManage]="ctx.can('BILLING_MANAGE')" (closed)="dismissOffer()" (chosen)="dismissOffer()" />
      }
    }
  `,
})
export class StoreShell {
  /** Platform maintenance (Sklepo admin): a bar above every page while changes are refused. */
  protected readonly maintenance = maintenanceNotice();
  protected readonly ctx = inject(StoreContext);
  protected readonly session = inject(SessionStore);
  private readonly storesApi = inject(StoresApi);
  private readonly ordersApi = inject(OrdersApi);
  private readonly catalogApi = inject(CatalogApi);
  private readonly messagesApi = inject(MessagesApi);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly theme = inject(ThemePreference);
  private readonly toast = inject(ToastService);
  protected readonly themes = [
    { value: 'light', label: 'Jasny', icon: 'sun' }, { value: 'dark', label: 'Ciemny', icon: 'moon' }, { value: 'system', label: 'Systemowy', icon: 'system' },
  ] as const;

  protected chooseTheme(choice: ThemeChoice): void {
    this.theme.set(choice).catch(() => this.toast.error('Motyw działa na tym urządzeniu, ale nie udało się zapisać go na koncie. Spróbuj ponownie.'));
  }

  readonly tenantId = input.required<string>();

  protected readonly base = computed(() => ['/sklep', this.tenantId()]);
  private readonly platformConfig = rxResource({ stream: () => this.storesApi.config() });
  protected readonly storeUrl = computed(() => {
    const host = this.ctx.store()?.primaryHostname;
    return host ? (this.platformConfig.value()?.storefrontUrlTemplate ?? 'https://{host}').replace('{host}', host) : null;
  });
  private readonly url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url });
  protected readonly onSubscriptionPage = computed(() => this.url().split('?')[0].endsWith('/subskrypcja'));
  /** Stores whose offer was closed in this browser session (it comes back in the next one). */
  private readonly offerClosed = signal<ReadonlySet<string>>(readOfferClosed());
  /** A read-only store (subscription ended) opens with the full-screen offer, except on the subscription page itself. */
  protected readonly showOffer = computed(() => {
    const sub = this.ctx.subscription();
    return sub?.access === 'READ_ONLY' && !this.onSubscriptionPage() && !this.offerClosed().has(this.tenantId()) ? sub : null;
  });

  protected dismissOffer(): void {
    const next = new Set(this.offerClosed()).add(this.tenantId());
    this.offerClosed.set(next);
    try { sessionStorage.setItem(OFFER_KEY, JSON.stringify([...next])); } catch { /* storage unavailable: closed until reload */ }
  }
  private readonly path = computed(() => this.url().split('?')[0].split('#')[0].replace(/^\/sklep\/[^/]+\/?/, ''));
  /** Settings area: any of its sections (and sub-pages, e.g. ustawienia/firma). */
  protected readonly inSettings = computed(() => SETTINGS_PATHS.some((p) => this.path() === p || this.path().startsWith(p + '/')));
  protected readonly sections = computed<NavSection[]>(() => this.buildNav(NAV));
  // Use the same permission checks and child routes as the main navigation.
  protected readonly mobileLinks = computed(() =>
    this.buildNav([{ items: NAV.flatMap(section => section.items)
      .filter(item => item.path !== undefined && ['', 'zamowienia', 'produkty', 'klienci'].includes(item.path))
      .map(item => item.path === '' ? { ...item, label: 'Start' } : item) }])[0]?.items ?? []);
  protected readonly bottomSections = computed<NavSection[]>(() => {
    const sections = this.buildNav(NAV_BOTTOM);
    for (const section of sections) {
      section.items = section.items.map(i => ({ ...i, active: this.inSettings() }));
    }
    const config = this.platformConfig.value();
    if (config?.platformDomain && config.storefrontUrlTemplate) {
      const origin = config.storefrontUrlTemplate.replace('{host}', config.platformDomain).replace(/\/$/, '');
      // Send only a public navigation key. Never forward a tenant, record ID or query string.
      const [area, tab] = this.path().split('/');
      const section = area === 'produkty' && tab === 'import' ? 'import'
        : area === 'ustawienia' && tab === 'sklep-i-zakupy' ? 'zakupy'
        : ['blog', 'kontakt', 'faq', 'seo', 'menu-sklepu', 'przekierowania'].includes(area) ? 'tresci'
        : ['integracje', 'produkty', 'kategorie', 'magazyn', 'opinie', 'zamowienia', 'zwroty', 'platnosci', 'wysylka',
           'promocje', 'newsletter', 'porzucone-koszyki', 'wiadomosci', 'wyglad', 'ustawienia', 'domeny', 'zespol',
           'dziennik', 'subskrypcja'].includes(area) ? area : '';
      const href = '/pomoc' + (section ? '?widok=' + section : '');
      const help: NavItem = { label: 'Centrum pomocy', icon: 'help', externalHref: origin + href };
      if (sections.length) sections[0].items.push(help);
      else sections.push({ items: [help] });
    }
    return sections;
  });
  protected readonly settingsNav = computed<NavItem[]>(() => this.buildNav(SETTINGS_NAV_GROUP)[0]?.items ?? []);
  /** The current store's icon (Ustawienia → Ogólne → Ikona sklepu), shown in the switcher instead of the initials. */
  protected readonly currentIcon = computed(() => this.ctx.allStores().find((s) => s.tenantId === this.ctx.tenantId())?.icon ?? null);
  protected readonly initials = computed(() => (this.ctx.store()?.name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase());

  private buildNav(nav: { title?: string; items: MerchantNavItem[] }[]): NavSection[] {
    this.ctx.membership();
    return nav.map((section) => ({
      title: section.title,
      items: section.items
        .filter((i) => (i.soon ? nav === SETTINGS_NAV_GROUP : !i.permission || this.ctx.can(i.permission)))
        .map((i) => this.linked(i)),
    })).filter((s) => s.items.length > 0);
  }
  private linked(i: MerchantNavItem): NavItem {
    const children = i.children?.filter((c) => !c.permission || this.ctx.can(c.permission)).map((c) => this.linked(c));
    // Unread contact form messages: on "Wiadomości" and, while the submenu is closed, on its parent
    const unread = this.ctx.inbox()?.unread ?? 0;
    const badge = i.path === 'wiadomosci' ? unread : children?.some((c) => c.badge) ? unread : undefined;
    return { ...i, link: i.path === undefined ? undefined : [...this.base(), ...(i.path ? i.path.split('/') : [])], children, badge };
  }
  protected readonly fullName = computed(() => {
    const u = this.session.user();
    return u ? `${u.firstName} ${u.lastName}`.trim() || u.email : '';
  });
  protected readonly roleLabel = computed(() => {
    const role = this.ctx.membership()?.role;
    return role ? STORE_ROLE_LABELS[role] : '';
  });

  constructor() {
    installDecimalGuard(document); // amounts: at most 2 decimals, "279" → "279,00"
    effect(() => {
      void this.ctx.load(this.tenantId());
    });
    // Inbox counters follow the merchant around the panel (a new message shows up on the next page change)
    effect(() => {
      this.url();
      if (this.ctx.membership()) void this.ctx.refreshInbox();
    });
    effect(() => {
      if (this.ctx.membership()) void this.ctx.refreshActivity();
    });
    // …and refresh on their own every minute while the tab is visible, and right after coming back to it
    const tick = () => {
      if (document.visibilityState !== 'visible' || !this.ctx.membership()) return;
      void this.ctx.refreshInbox();
      void this.ctx.refreshActivity();
    };
    const timer = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    });
  }

  /**
   * The "/" search across the store's records: orders (by number, customer or e-mail), customers, products and
   * messages — each only with the permission to see it, a few of each, through the lists' own search.
   */
  protected readonly unavailableSources = signal<string[]>([]);
  private searchRequest = 0;
  protected readonly searchRecords = async (q: string): Promise<SearchHit[]> => {
    const t = this.ctx.tenantId();
    const base = ['/sklep', t];
    const jobs: Promise<SearchHit[]>[] = [];
    const request = ++this.searchRequest;
    const missing: string[] = [];
    const safe = (source: string, p: Promise<SearchHit[]>) => p.catch(() => {
      missing.push(source);
      return [] as SearchHit[];
    });
    if (this.ctx.can('ORDERS_READ')) {
      jobs.push(safe('zamówienia', firstValueFrom(this.ordersApi.orders(t, { q, page: 0, size: 4 })).then((r) => r.items.map((o) => ({
        label: `Zamówienie #${o.number}`, detail: `${o.customerName} · ${formatMoney(o.totalMinor, o.currency)} · ${ORDER_STATUS_LABELS[o.status]}`,
        icon: 'orders' as const, link: [...base, 'zamowienia', o.id], section: 'Zamówienie',
      })))));
    }
    if (this.ctx.can('CUSTOMERS_READ')) {
      jobs.push(safe('klienci', firstValueFrom(this.ordersApi.customers(t, q, false, 'LAST_ORDER', 0)).then((r) => r.items.slice(0, 3).map((c) => ({
        label: customerName(c), detail: c.email, icon: 'user' as const, link: [...base, 'klienci', c.id], section: 'Klient',
      })))));
      jobs.push(safe('wiadomości', firstValueFrom(this.messagesApi.list(t, 'ALL', q, 0)).then((r) => r.items.slice(0, 3).map((m) => ({
        label: m.subject || 'Wiadomość od ' + m.name, detail: `${m.name} · ${m.email}`, icon: 'inbox' as const,
        link: [...base, 'wiadomosci', m.id], section: 'Wiadomość',
      })))));
    }
    if (this.ctx.can('PRODUCTS_READ')) {
      jobs.push(safe('produkty', firstValueFrom(this.catalogApi.products(t, { q, page: 0, size: 4 })).then((r) => r.items.map((p) => ({
        label: p.name, detail: p.sku ?? undefined, icon: 'products' as const, link: [...base, 'produkty', p.id], section: 'Produkt',
      })))));
    }
    const hits = (await Promise.all(jobs)).flat();
    if (request === this.searchRequest) this.unavailableSources.set(missing);
    return hits;
  };

  async logout(): Promise<void> {
    await this.session.logout();
    await this.router.navigate(['/logowanie']);
  }
}

const OFFER_KEY = 'sv-subscription-offer-closed';

function readOfferClosed(): ReadonlySet<string> {
  try {
    const v = JSON.parse(sessionStorage.getItem(OFFER_KEY) ?? '[]');
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}
