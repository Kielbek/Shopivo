import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AdminApi, AdminHelpdeskApi, SessionStore, maintenanceNotice } from '@shopivo/api-client';
import {
  AppShellComponent, AvatarComponent, BadgeComponent, MaintenanceBarComponent, MenuComponent, MenuItemComponent, NavSection, icons, installDecimalGuard,
} from '@shopivo/shared-ui';
import { catchError, filter, forkJoin, map, merge, of, switchMap, timer } from 'rxjs';

/** Platform administration navigation — separate from the merchant dashboard. */
const NAV_BASE: NavSection[] = [
  { items: [{ label: 'Przegląd', icon: 'dashboard', link: '/', exact: true }] },
  {
    title: 'Platforma',
    items: [
      { label: 'Sklepy', icon: 'store', link: '/sklepy' },
      { label: 'Moderacja', icon: 'shield', link: '/moderacja' },
      { label: 'Użytkownicy', icon: 'users', link: '/uzytkownicy' },
      { label: 'Zespół platformy', icon: 'shieldCheck', link: '/zespol' },
    ],
  },
  {
    title: 'Rozliczenia',
    items: [
      { label: 'Subskrypcje', icon: 'wallet', link: '/subskrypcje' },
      { label: 'Faktury', icon: 'receipt', link: '/faktury' },
      { label: 'Plany i limity', icon: 'inventory', link: '/plany' },
      { label: 'Kupony', icon: 'discount', link: '/kupony' },
      { label: 'Zużycie i rentowność', icon: 'chartPie', link: '/zuzycie' },
      { label: 'Operatorzy płatności', icon: 'payments', link: '/operatorzy-platnosci' },
    ],
  },
  {
    title: 'Ekosystem',
    items: [
      { label: 'Motywy', icon: 'appearance', link: '/motywy' },
      { label: 'Integracje', icon: 'integrations', link: '/integracje' },
    ],
  },
  {
    title: 'Operacje',
    items: [
      { label: 'Komunikaty', icon: 'bell', link: '/komunikaty' },
      { label: 'Wiadomości', icon: 'mail', link: '/wiadomosci' },
      { label: 'Blog', icon: 'pages', link: '/blog' },
      { label: 'Zgłoszenia', icon: 'support', link: '/zgloszenia' },
      { label: 'Stan systemu', icon: 'chartLine', link: '/stan-systemu' },
    ],
  },
];

const NAV_BOTTOM: NavSection[] = [
  {
    items: [
      { label: 'Stripe', icon: 'payments', link: '/stripe' },
      { label: 'Logowanie przez Google', icon: 'lock', link: '/logowanie-google' },
      { label: 'Tryb serwisowy', icon: 'wrench', link: '/tryb-serwisowy' },
      { label: 'Dziennik zdarzeń', icon: 'audit', link: '/dziennik' },
      { label: 'Ustawienia', icon: 'settings', link: '/ustawienia' },
    ],
  },
];

@Component({
  selector: 'sv-admin-shell',
  imports: [RouterOutlet, LucideDynamicIcon, AppShellComponent, MenuComponent, MenuItemComponent, AvatarComponent, BadgeComponent, MaintenanceBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-app-shell [sections]="nav()" [bottomSections]="navBottom" logoSuffix="Admin" navLabel="Administracja platformy">
      <span shell-header-start class="whitespace-nowrap text-[13px] font-semibold text-ink">Administracja</span>
      <ng-container shell-header-end>
        <sv-menu label="Menu użytkownika" triggerClass="gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-hover">
          <span menu-trigger class="flex items-center gap-2">
            <sv-avatar [name]="fullName()" size="sm" />
            <span class="hidden text-[13px] font-medium text-ink md:inline">{{ fullName() }}</span>
            <svg [lucideIcon]="icons.chevronDown" [size]="14" class="hidden text-ink-muted md:block" />
          </span>
          <div class="px-2.5 pb-2 pt-1.5">
            <p class="truncate text-[13px] font-medium text-ink">{{ fullName() }}</p>
            <p class="truncate text-[12px] text-ink-muted">{{ session.user()?.email }}</p>
            <sv-badge tone="violet" class="mt-1.5">{{ session.isPlatformAdmin() ? 'Administrator platformy' : 'Wsparcie' }}</sv-badge>
          </div>
          <div class="my-1 h-px bg-line"></div>
          <button sv-menu-item type="button" (click)="logout()"><svg [lucideIcon]="icons.logout" />Wyloguj</button>
        </sv-menu>
      </ng-container>
      <sv-maintenance-bar [notice]="maintenance()" fallback="Sprzedawcy nie mogą zapisywać zmian, a klienci składać zamówień. Wyłączysz go w zakładce Tryb serwisowy." />
      <router-outlet />
    </sv-app-shell>
  `,
})
export class AdminShell {
  constructor() {
    installDecimalGuard(document); // amounts: at most 2 decimals, "279" → "279,00"
  }

  protected readonly session = inject(SessionStore);
  /** Reminder that maintenance is on (easy to forget after the works). */
  protected readonly maintenance = maintenanceNotice();
  private readonly router = inject(Router);
  protected readonly icons = icons;
  private readonly admin = inject(AdminApi);
  private readonly helpdesk = inject(AdminHelpdeskApi);
  /** Counts that need staff attention, refreshed every minute and after each navigation (e.g. after answering). */
  private readonly attention = toSignal(merge(timer(0, 60_000), this.router.events.pipe(filter((e) => e instanceof NavigationEnd))).pipe(
    switchMap(() => forkJoin({
      tickets: this.helpdesk.summary().pipe(map((r) => r.open), catchError(() => of(0))),
      messages: this.admin.contactSummary().pipe(map((r) => r.unhandled), catchError(() => of(0))),
    })),
  ), { initialValue: { tickets: 0, messages: 0 } });
  protected readonly nav = computed<NavSection[]>(() => {
    const a = this.attention();
    const badges: Record<string, number> = { '/zgloszenia': a.tickets, '/wiadomosci': a.messages };
    return NAV_BASE.map((sec) => ({ ...sec, items: sec.items.map((it) => {
      const n = typeof it.link === 'string' ? badges[it.link] : 0;
      return n ? { ...it, badge: n } : it;
    }) }));
  });
  protected readonly navBottom = NAV_BOTTOM;
  protected readonly fullName = computed(() => {
    const u = this.session.user();
    return u ? `${u.firstName} ${u.lastName}`.trim() || u.email : '';
  });

  async logout(): Promise<void> {
    await this.session.logout();
    await this.router.navigate(['/logowanie']);
  }
}
