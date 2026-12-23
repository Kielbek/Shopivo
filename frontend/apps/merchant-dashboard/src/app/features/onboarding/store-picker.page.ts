import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { ApiError, SessionStore, StoresApi } from '@shopivo/api-client';
import { STORE_ROLE_LABELS } from '@shopivo/shared-models';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertComponent, BadgeComponent, ButtonComponent, EmptyStateComponent, LoadingComponent, icons, rxResource } from '@shopivo/shared-ui';
import { TopBar } from './top-bar';
import { InvitationCard } from '../notifications/invitation-card';
import { InvitationInbox } from '../notifications/invitation-inbox';

@Component({
  selector: 'sv-store-picker-page',
  imports: [NgTemplateOutlet, InvitationCard, RouterLink, LucideDynamicIcon, TopBar, AlertComponent, BadgeComponent, ButtonComponent, EmptyStateComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-top-bar />
    @if (welcome()) {
      <!-- First sign-in without any store: the person may be opening their own store or joining someone else's team -->
      <main class="mx-auto max-w-[880px] px-4 py-12 sm:px-6">
        <h1 class="text-[26px] font-semibold tracking-[-0.02em] text-ink">Witaj w Sklepo{{ firstName() ? ', ' + firstName() : '' }}</h1>
        <p class="mt-1.5 text-[14px] text-ink-soft">Jak chcesz zacząć? Konto nie musi mieć własnego sklepu — możesz też pracować w zespole innego sklepu.</p>
        <ng-container *ngTemplateOutlet="invitations" />
        <div class="mt-8 grid gap-4 md:grid-cols-2">
          <section class="sv-card flex flex-col p-6" aria-labelledby="start-own">
            <span class="flex size-11 items-center justify-center rounded-[10px] bg-primary-soft text-primary-strong"><svg [lucideIcon]="icons.store" [size]="20" /></span>
            <h2 id="start-own" class="mt-4 text-[16px] font-semibold text-ink">Zakładam własny sklep</h2>
            <p class="mt-1.5 flex-1 text-[13.5px] leading-6 text-ink-soft">Kreator przeprowadzi Cię przez nazwę i adres sklepu, branżę i dane firmy. Zajmie to kilka minut, a dane firmy możesz uzupełnić później.</p>
            <a sv-button class="mt-5 self-start" routerLink="/nowy-sklep">Załóż sklep</a>
          </section>
          <section class="sv-card flex flex-col p-6" aria-labelledby="start-team">
            <span class="flex size-11 items-center justify-center rounded-[10px] bg-violet-soft text-violet-ink"><svg [lucideIcon]="icons.users" [size]="20" /></span>
            <h2 id="start-team" class="mt-4 text-[16px] font-semibold text-ink">Dołączam do zespołu</h2>
            <p class="mt-1.5 text-[13.5px] leading-6 text-ink-soft">
              Otwórz link z e-maila z zaproszeniem, wysłanego na adres <strong class="font-medium text-ink">{{ email() }}</strong>, albo wklej go poniżej. Zaproszenie jest ważne 7 dni.
            </p>
            <form class="mt-4 flex flex-col gap-2 sm:flex-row" (submit)="$event.preventDefault(); join()">
              <label for="invite-link" class="sr-only">Link z zaproszenia</label>
              <input id="invite-link" class="sv-input flex-1" placeholder="Wklej link z zaproszenia" autocomplete="off"
                [value]="link()" (input)="link.set($any($event.target).value); linkError.set(null)" [attr.aria-invalid]="!!linkError()"
                [attr.aria-describedby]="linkError() ? 'invite-error' : null" />
              <button sv-button variant="secondary" type="submit">Dołącz</button>
            </form>
            @if (linkError(); as e) {<p id="invite-error" class="mt-1.5 text-[12px] text-danger-ink">{{ e }}</p>}
            <p class="mt-3 text-[12.5px] leading-5 text-ink-muted">Nie widzisz e-maila? Sprawdź folder spam albo poproś właściciela sklepu, by wysłał zaproszenie ponownie (Ustawienia → Zespół) — na adres, którym logujesz się do Sklepo.</p>
          </section>
        </div>
      </main>
    } @else {
    <main class="mx-auto max-w-[880px] px-4 py-10 sm:px-6">
      <div class="flex items-end justify-between gap-4">
        <div>
          <h1 class="text-[24px] font-semibold tracking-[-0.02em]">Moje sklepy</h1>
          <p class="mt-1 text-[13px] text-ink-soft">Sklepy, w których jesteś właścicielem lub członkiem zespołu.</p>
        </div>
        <a sv-button routerLink="/nowy-sklep"><svg [lucideIcon]="icons.plus" />Nowy sklep</a>
      </div>
      <ng-container *ngTemplateOutlet="invitations" />
      <div class="sv-card mt-6">
        @if (stores.isLoading()) {
          <sv-loading />
        } @else if (stores.error()) {
          <div class="p-4"><sv-alert tone="error">{{ errorMessage() }}</sv-alert></div>
        } @else if (!stores.value()?.length) {
          <sv-empty-state icon="store" illustration="store" title="Nie masz jeszcze sklepu" description="Utwórz pierwszy sklep — zajmie to mniej niż minutę.">
            <a sv-button routerLink="/nowy-sklep">Utwórz sklep</a>
          </sv-empty-state>
        } @else {
          <ul class="divide-y divide-line">
            @for (store of stores.value(); track store.tenantId) {
              <li>
                @if (store.tenantStatus === 'ACTIVE') {
                  <a [routerLink]="['/sklep', store.tenantId]" class="flex items-center justify-between gap-4 px-5 py-4 hover:bg-hover">
                    <div class="flex min-w-0 items-center gap-3">
                      @if (store.icon) {
                        <span class="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-line bg-white p-1.5">
                          <img [src]="store.icon" alt="" class="size-full object-contain" />
                        </span>
                      } @else {
                        <span class="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-primary-strong">
                          <svg [lucideIcon]="icons.store" [size]="18" />
                        </span>
                      }
                      <div class="min-w-0">
                      <p class="truncate font-medium text-ink">{{ store.name }}</p>
                      <p class="truncate text-[13px] text-ink-muted">{{ store.primaryHostname }}</p>
                      </div>
                    </div>
                    <div class="flex shrink-0 items-center gap-2">
                      <sv-badge tone="info">{{ roleLabels[store.role] }}</sv-badge>
                      @if (store.status === 'DRAFT') {<sv-badge tone="warning">Szkic</sv-badge>}
                    </div>
                  </a>
                } @else {
                  <div class="flex items-center justify-between gap-4 px-5 py-4 opacity-70">
                    <div class="min-w-0">
                      <p class="truncate font-medium">{{ store.name }}</p>
                      <p class="truncate text-[13px] text-ink-muted">{{ store.primaryHostname }}</p>
                    </div>
                    <sv-badge tone="danger">Zawieszony</sv-badge>
                  </div>
                }
              </li>
            }
          </ul>
        }
      </div>
    </main>
    }

    <!-- Pending invitations to other stores' teams (the same list as under the bell). -->
    <ng-template #invitations>
      @if (inbox.items().length) {
        <section class="sv-card mt-6 overflow-hidden" aria-labelledby="invitations-title">
          <div class="flex items-center gap-2.5 border-b border-line px-5 py-3.5">
            <svg [lucideIcon]="icons.bell" [size]="16" class="text-primary" />
            <h2 id="invitations-title" class="text-[14px] font-semibold text-ink">{{ inbox.items().length === 1 ? 'Masz zaproszenie do zespołu' : 'Masz zaproszenia do zespołów' }}</h2>
            <span class="ml-auto rounded-full bg-primary-soft px-2 py-0.5 text-[11.5px] font-medium text-primary-strong">{{ inbox.items().length }}</span>
          </div>
          <ul class="divide-y divide-line">
            @for (inv of inbox.items(); track inv.id) {
              <li class="px-5 py-4"><sv-invitation-card [inv]="inv" /></li>
            }
          </ul>
        </section>
      }
    </ng-template>
  `,
})
export class StorePickerPage {
  private readonly api = inject(StoresApi);
  protected readonly roleLabels = STORE_ROLE_LABELS;
  protected readonly icons = icons;
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  protected readonly inbox = inject(InvitationInbox);
  protected readonly stores = rxResource({ stream: () => this.api.myStores() });
  /** No store at all (not even a suspended one): the welcome screen with both ways to start. */
  protected readonly welcome = computed(() => !this.stores.isLoading() && !this.stores.error() && this.stores.value()?.length === 0);
  protected readonly firstName = computed(() => this.session.user()?.firstName ?? '');
  protected readonly email = computed(() => this.session.user()?.email ?? '');
  protected readonly link = signal('');
  protected readonly linkError = signal<string | null>(null);

  /** The pasted invitation link (or just its token) opens the regular acceptance page, which checks it on the server. */
  protected join(): void {
    const token = invitationToken(this.link());
    if (!token) {
      this.linkError.set('To nie wygląda na link z zaproszenia. Skopiuj cały link z e-maila.');
      return;
    }
    void this.router.navigate(['/zaproszenie'], { queryParams: { token } });
  }

  protected errorMessage(): string {
    return ApiError.from(this.stores.error()).message;
  }
}

/** The token of an invitation link (…/zaproszenie?token=…), or a bare token; null when it is neither. */
export function invitationToken(input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  let token: string | null = v;
  if (/^https?:\/\//i.test(v) || v.includes('zaproszenie')) {
    try {
      const url = new URL(v, 'https://x.invalid');
      token = url.pathname.endsWith('/zaproszenie') ? url.searchParams.get('token') : null;
    } catch {
      token = null;
    }
  }
  return token && /^[A-Za-z0-9_-]{16,100}$/.test(token) ? token : null;
}
