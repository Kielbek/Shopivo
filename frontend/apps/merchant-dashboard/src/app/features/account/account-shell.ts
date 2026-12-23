import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SessionStore } from '@shopivo/api-client';
import { AvatarComponent, BackIconComponent, ButtonComponent, IconName, icons } from '@shopivo/shared-ui';
import { LucideDynamicIcon } from '@lucide/angular';
import { TopBar } from '../onboarding/top-bar';

interface Section { path: string; label: string; icon: IconName }

/** Account settings: one page per section, with the section menu on the left (tabs on a phone). */
@Component({
  selector: 'sv-account-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LucideDynamicIcon, TopBar, AvatarComponent, BackIconComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-top-bar />
    <main class="mx-auto max-w-[1040px] px-4 pb-16 pt-8 sm:px-6">
      <a routerLink="/" class="group inline-flex items-center text-[13px] text-ink-muted hover:text-ink"><sv-back-icon icon="dashboard" [size]="15" label="Wróć do panelu" /></a>

      <header class="mt-5 flex items-center gap-4">
        <sv-avatar [name]="fullName()" [src]="session.avatarUrl()" size="lg" />
        <div class="min-w-0 flex-1">
          <h1 class="truncate text-[22px] font-semibold tracking-[-0.02em] text-ink">{{ fullName() || 'Konto' }}</h1>
          <p class="truncate text-[13.5px] text-ink-soft">{{ session.user()?.email }}</p>
        </div>
      </header>

      <!-- Section tabs (phone and tablet) -->
      <nav aria-label="Sekcje konta" class="-mx-4 mt-6 overflow-x-auto border-b border-line px-4 lg:hidden">
        <ul class="flex gap-5">
          @for (s of sections; track s.path) {
            <li><a [routerLink]="s.path" routerLinkActive="!border-ink !text-ink" ariaCurrentWhenActive="page"
              class="block whitespace-nowrap border-b-2 border-transparent pb-2.5 text-[13.5px] font-medium text-ink-soft hover:text-ink">{{ s.label }}</a></li>
          }
        </ul>
      </nav>

      <div class="mt-6 grid gap-8 lg:mt-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Sekcje konta" class="hidden lg:block">
          <ul class="sticky top-6 space-y-0.5">
            @for (s of sections; track s.path) {
              <li><a [routerLink]="s.path" routerLinkActive="!bg-canvas !font-medium !text-ink" ariaCurrentWhenActive="page"
                class="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-[13.5px] text-ink-soft transition-colors hover:bg-hover hover:text-ink">
                <svg [lucideIcon]="icons[s.icon]" [size]="16" [strokeWidth]="1.75" />{{ s.label }}</a></li>
            }
            <li class="!mt-3 border-t border-line pt-3">
              <button type="button" class="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13.5px] text-ink-soft transition-colors hover:bg-hover hover:text-ink" (click)="logout()">
                <svg [lucideIcon]="icons.logout" [size]="16" [strokeWidth]="1.75" />Wyloguj</button>
            </li>
          </ul>
        </nav>
        <div class="min-w-0">
          <router-outlet />
          <div class="mt-10 border-t border-line pt-5 lg:hidden">
            <button sv-button variant="secondary" size="sm" (click)="logout()"><svg [lucideIcon]="icons.logout" />Wyloguj</button>
          </div>
        </div>
      </div>
    </main>
  `,
})
export class AccountShell {
  protected readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly sections: Section[] = [
    { path: 'profil', label: 'Profil', icon: 'user' },
    { path: 'bezpieczenstwo', label: 'Bezpieczeństwo', icon: 'shieldCheck' },
    { path: 'wyglad', label: 'Wygląd panelu', icon: 'appearance' },
    { path: 'urzadzenia', label: 'Urządzenia', icon: 'monitor' },
    { path: 'sklepy', label: 'Sklepy', icon: 'store' },
    { path: 'dane', label: 'Prywatność', icon: 'shield' },
  ];
  protected readonly fullName = computed(() => `${this.session.user()?.firstName ?? ''} ${this.session.user()?.lastName ?? ''}`.trim());

  async logout(): Promise<void> {
    await this.session.logout();
    await this.router.navigate(['/logowanie']);
  }
}
