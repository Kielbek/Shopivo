import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApi, ApiError, SessionStore } from '@shopivo/api-client';
import { UserView } from '@shopivo/shared-models';
import {
  PagerComponent,
  AlertComponent, BadgeComponent, ButtonComponent, DatePipe, EmptyStateComponent, LoadingComponent, PageHeaderComponent, rxResource, ConfirmService } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'sv-admin-users',
  imports: [RouterLink, PagerComponent, FormsModule, PageHeaderComponent, LoadingComponent, AlertComponent, BadgeComponent, ButtonComponent, DatePipe,
    EmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Użytkownicy" description="Zarządzaj kontami, dostępem do platformy i bezpieczeństwem logowania." />
    <form class="mt-6 flex gap-2" (ngSubmit)="page.set(0); query.set(queryDraft)">
      <label for="q" class="sr-only">Szukaj</label>
      <input id="q" name="q" type="search" class="sv-input max-w-xs bg-card" placeholder="E-mail lub nazwisko" [(ngModel)]="queryDraft" />
      <button sv-button variant="secondary" type="submit">Szukaj</button>
    </form>
    @if (message(); as m) {<sv-alert [tone]="m.tone" class="mt-4">{{ m.text }}</sv-alert>}
    <div class="sv-card mt-4 overflow-hidden">
      @if (users.isLoading() && !users.value()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (users.error()) {
        <div class="p-4"><sv-alert tone="error">Nie udało się wczytać użytkowników.</sv-alert><button sv-button variant="secondary" class="mt-3" (click)="users.reload()">Spróbuj ponownie</button></div>
      } @else if (!users.value()?.items?.length) {
        <sv-empty-state icon="search" title="Brak użytkowników spełniających kryteria" description="Sprawdź pisownię e-maila lub nazwiska.">@if (query()) {<button sv-button variant="secondary" (click)="queryDraft = ''; query.set(''); page.set(0)">Wyczyść wyszukiwanie</button>}</sv-empty-state>
      } @else {
        <div class="overflow-x-auto px-3 pt-3 sm:px-5"><table class="sv-table sv-table--cards min-w-[720px]">
          <thead><tr><th scope="col">Użytkownik</th><th scope="col">Status</th><th scope="col">MFA</th><th scope="col">Ostatnie logowanie</th><th scope="col"><span class="sr-only">Akcje</span></th></tr></thead>
          <tbody>
            @for (u of users.value()!.items; track u.id) {
              <tr>
                <td data-card="full">
                  <p class="font-medium"><a class="hover:underline" [routerLink]="['/uzytkownicy', u.id]">{{ u.firstName }} {{ u.lastName }}</a>
                    @if (u.platformRole) {<sv-badge tone="brand" class="ml-1">{{ u.platformRole === 'PLATFORM_ADMIN' ? 'Administrator' : 'Wsparcie' }}</sv-badge>}
                  </p>
                  <p class="text-ink-muted">{{ u.email }}</p>
                </td>
                <td>
                  @switch (u.status) {
                    @case ('ACTIVE') {<sv-badge tone="success">Aktywny</sv-badge>}
                    @case ('PENDING_VERIFICATION') {<sv-badge tone="warning">Niepotwierdzony</sv-badge>}
                    @case ('SUSPENDED') {<sv-badge tone="danger">Zablokowany</sv-badge>}
                    @default {<sv-badge>Usunięty</sv-badge>}
                  }
                </td>
                <td data-label="MFA">{{ u.mfaEnabled ? 'Tak' : 'Nie' }}</td>
                <td data-label="Ostatnie logowanie" class="whitespace-nowrap text-ink-soft">{{ u.lastLoginAt | svDate }}</td>
                <td class="text-right" data-card="full">
                  @if (session.isPlatformAdmin() && !u.platformRole) {
                    @if (u.status === 'SUSPENDED') {
                      <button sv-button variant="ghost" size="sm" (click)="reactivate(u)">Odblokuj</button>
                    } @else if (u.status !== 'DELETED') {
                      <button sv-button variant="ghost" size="sm" (click)="suspend(u)">Zablokuj</button>
                    }
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
        </div>
        <sv-pager [(page)]="page" [totalPages]="users.value()!.totalPages">{{ users.value()!.totalItems }} użytkowników</sv-pager>
      }
    </div>
  `,
})
export class UsersPage {
  private readonly api = inject(AdminApi);
  private readonly confirm = inject(ConfirmService);
  protected readonly session = inject(SessionStore);
  protected queryDraft = '';
  protected readonly query = signal('');
  protected readonly page = signal(0);
  protected readonly message = signal<{ tone: 'success' | 'error'; text: string } | null>(null);
  protected readonly users = rxResource({
    params: () => ({ q: this.query(), page: this.page() }),
    stream: ({ params }) => this.api.users(params.q, params.page),
  });

  async suspend(u: UserView): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Zablokować konto?', message: `Konto ${u.email} zostanie wylogowane ze wszystkich urządzeń i nie będzie można się na nie zalogować, dopóki go nie odblokujesz.`, confirmLabel: 'Zablokuj', danger: true }))) return;
    await this.run(() => firstValueFrom(this.api.suspendUser(u.id)), `Zablokowano konto ${u.email}.`);
  }

  async reactivate(u: UserView): Promise<void> {
    await this.run(() => firstValueFrom(this.api.reactivateUser(u.id)), `Odblokowano konto ${u.email}.`);
  }

  private async run(action: () => Promise<unknown>, success: string): Promise<void> {
    try {
      await action();
      this.message.set({ tone: 'success', text: success });
      this.users.reload();
    } catch (e) {
      this.message.set({ tone: 'error', text: ApiError.from(e).message });
    }
  }
}
