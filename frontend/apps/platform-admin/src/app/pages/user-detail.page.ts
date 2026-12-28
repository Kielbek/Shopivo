import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApi, ApiError, SessionStore } from '@shopivo/api-client';
import { STORE_ROLE_LABELS, StoreRole, UserView } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, DialogComponent, LoadingComponent, ToastService,
  rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';

/** One account as platform staff see it: status, sign-in security, the stores it belongs to and the help staff can give. */
@Component({
  selector: 'sv-admin-user-detail',
  imports: [RouterLink, AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, DialogComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/uzytkownicy" class="text-[13px] text-ink-muted hover:text-ink">← Użytkownicy</a>
    @if (details.isLoading() && !details.value()) {
      <sv-loading class="mt-6 block" variant="table" [rows]="6" />
    } @else if (details.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać użytkownika.</sv-alert>
    } @else if (details.value(); as d) {
      <header class="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="text-[22px] font-semibold tracking-tight text-ink">{{ name(d.user) }}</h1>
            @switch (d.user.status) {
              @case ('ACTIVE') {<sv-badge tone="success">Aktywny</sv-badge>}
              @case ('PENDING_VERIFICATION') {<sv-badge tone="warning">Niepotwierdzony</sv-badge>}
              @case ('SUSPENDED') {<sv-badge tone="danger">Zablokowany</sv-badge>}
              @default {<sv-badge>Usunięty</sv-badge>}
            }
          </div>
          <p class="mt-1 truncate text-ink-muted">{{ d.user.email }} · konto od {{ d.user.createdAt | svDate: 'date' }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          @if (d.user.status === 'ACTIVE' || d.user.status === 'PENDING_VERIFICATION') {
            <button sv-button variant="secondary" type="button" (click)="resetOpen.set(true)">Wyślij link do zmiany hasła</button>
          }
          @if (isAdmin && !d.user.platformRole) {
            @if (d.user.status === 'SUSPENDED') {<button sv-button type="button" [loading]="busy()" (click)="reactivate(d.user)">Odblokuj</button>}
            @else if (d.user.status !== 'DELETED') {<button sv-button variant="danger" type="button" (click)="suspendOpen.set(true)">Zablokuj</button>}
          }
        </div>
      </header>

      <div class="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <sv-card heading="Sklepy" subheading="Sklepy, do których należy konto, z rolą w zespole sklepu." [flush]="true">
          @if (!d.stores.length) {
            <p class="px-5 pb-5 text-ink-muted">Konto nie należy do żadnego sklepu.</p>
          } @else {
            <div class="overflow-x-auto px-3 pb-3 sm:px-5"><table class="sv-table min-w-[480px]">
              <thead><tr><th scope="col">Sklep</th><th scope="col">Rola</th><th scope="col">W zespole od</th></tr></thead>
              <tbody>
                @for (s of d.stores; track s.tenantId) {
                  <tr>
                    <td data-card="full">
                      <a class="font-medium hover:underline" [routerLink]="['/sklepy', s.tenantId]">{{ s.storeName }}</a>
                      @if (s.tenantStatus === 'SUSPENDED') {<sv-badge tone="danger" class="ml-2">Zawieszony</sv-badge>}
                      @else if (s.tenantStatus === 'CLOSED') {<sv-badge class="ml-2">Zamknięty</sv-badge>}
                      @if (s.status !== 'ACTIVE') {<span class="ml-2 text-ink-muted">· dostęp wyłączony</span>}
                    </td>
                    <td data-label="Rola">{{ role(s.role) }}</td>
                    <td data-label="W zespole od" class="whitespace-nowrap text-ink-soft">{{ s.since | svDate: 'date' }}</td>
                  </tr>
                }
              </tbody>
            </table></div>
          }
        </sv-card>

        <div class="grid content-start gap-4">
          <sv-card heading="Logowanie">
            <dl class="grid gap-3 text-[13px]">
              <div class="flex justify-between gap-3"><dt class="text-ink-muted">E-mail potwierdzony</dt><dd>{{ d.user.emailVerified ? 'Tak' : 'Nie' }}</dd></div>
              <div class="flex justify-between gap-3"><dt class="text-ink-muted">Ostatnie logowanie</dt><dd>{{ d.user.lastLoginAt | svDate }}</dd></div>
              <div class="flex items-center justify-between gap-3"><dt class="text-ink-muted">Weryfikacja dwuetapowa</dt>
                <dd>@if (d.user.mfaEnabled) {<sv-badge tone="success">Włączona</sv-badge>} @else {Wyłączona}</dd></div>
              @if (d.user.platformRole) {
                <div class="flex justify-between gap-3"><dt class="text-ink-muted">Zespół platformy</dt>
                  <dd><a routerLink="/zespol" class="hover:underline">{{ d.user.platformRole === 'PLATFORM_ADMIN' ? 'Administrator' : 'Wsparcie' }}</a></dd></div>
              }
            </dl>
            @if (isAdmin && d.user.mfaEnabled && d.user.id !== meId) {
              <div class="mt-4 border-t border-line pt-4">
                <p class="text-[13px] text-ink-muted">Gdy właściciel konta stracił telefon i kody zapasowe.</p>
                <button sv-button variant="secondary" size="sm" class="mt-2" type="button" (click)="mfaOpen.set(true)">Wyłącz weryfikację dwuetapową</button>
              </div>
            }
          </sv-card>
        </div>
      </div>

      <sv-dialog heading="Wysłać link do zmiany hasła?" [open]="resetOpen()" (closed)="resetOpen.set(false)">
        Link trafi na adres {{ d.user.email }} i będzie ważny przez ograniczony czas. Obecne hasło działa, dopóki właściciel konta go nie zmieni.
        <ng-container dialog-actions>
          <button sv-button variant="secondary" type="button" (click)="resetOpen.set(false)">Anuluj</button>
          <button sv-button type="button" [loading]="busy()" (click)="sendReset(d.user)">Wyślij link</button>
        </ng-container>
      </sv-dialog>

      <sv-dialog heading="Wyłączyć weryfikację dwuetapową?" [open]="mfaOpen()" (closed)="mfaOpen.set(false)">
        Zrób to tylko po potwierdzeniu tożsamości właściciela konta. Wszystkie sesje tego konta zostaną zakończone, a do logowania wystarczy hasło, dopóki właściciel nie włączy weryfikacji ponownie.
        <ng-container dialog-actions>
          <button sv-button variant="secondary" type="button" (click)="mfaOpen.set(false)">Anuluj</button>
          <button sv-button variant="danger" type="button" [loading]="busy()" (click)="resetMfa(d.user)">Wyłącz</button>
        </ng-container>
      </sv-dialog>

      <sv-dialog heading="Zablokować konto?" [open]="suspendOpen()" (closed)="suspendOpen.set(false)">
        {{ d.user.email }} zostanie wylogowany ze wszystkich urządzeń i nie zaloguje się, dopóki konto nie zostanie odblokowane. Sklepy tego konta działają dalej.
        <ng-container dialog-actions>
          <button sv-button variant="secondary" type="button" (click)="suspendOpen.set(false)">Anuluj</button>
          <button sv-button variant="danger" type="button" [loading]="busy()" (click)="suspend(d.user)">Zablokuj</button>
        </ng-container>
      </sv-dialog>
    }
  `,
})
export class UserDetailPage {
  readonly id = input.required<string>();
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionStore);
  protected readonly isAdmin = this.session.isPlatformAdmin();
  protected readonly meId = this.session.user()?.id;
  protected readonly details = rxResource({ params: () => this.id(), stream: ({ params }) => this.api.userDetails(params) });
  protected readonly busy = signal(false);
  protected readonly resetOpen = signal(false);
  protected readonly mfaOpen = signal(false);
  protected readonly suspendOpen = signal(false);

  protected name(u: UserView): string {
    return [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email;
  }

  protected role(r: string): string {
    return STORE_ROLE_LABELS[r as StoreRole] ?? r;
  }

  protected sendReset(u: UserView): Promise<void> {
    return this.run(() => firstValueFrom(this.api.sendPasswordReset(u.id)), `Wysłano link na ${u.email}.`, () => this.resetOpen.set(false));
  }

  protected resetMfa(u: UserView): Promise<void> {
    return this.run(() => firstValueFrom(this.api.resetMfa(u.id)), 'Weryfikacja dwuetapowa wyłączona, sesje zakończone.', () => this.mfaOpen.set(false));
  }

  protected suspend(u: UserView): Promise<void> {
    return this.run(() => firstValueFrom(this.api.suspendUser(u.id)), `Zablokowano konto ${u.email}.`, () => this.suspendOpen.set(false));
  }

  protected reactivate(u: UserView): Promise<void> {
    return this.run(() => firstValueFrom(this.api.reactivateUser(u.id)), `Odblokowano konto ${u.email}.`);
  }

  private async run(action: () => Promise<unknown>, success: string, done?: () => void): Promise<void> {
    this.busy.set(true);
    try {
      await action();
      done?.();
      this.toast.success(success);
      this.details.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
