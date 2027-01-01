import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApi, ApiError, SessionStore } from '@shopivo/api-client';
import { PlatformRole, UserView } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, ButtonComponent, DatePipe, DialogComponent, EmptyStateComponent, LoadingComponent, PageHeaderComponent,
  SelectComponent, SelectOption, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';

const ROLE_LABELS: Record<PlatformRole, string> = { PLATFORM_ADMIN: 'Administrator', PLATFORM_SUPPORT: 'Wsparcie' };

/** People who run the platform: administrators (can change everything) and support (can look, not change). */
@Component({
  selector: 'sv-admin-staff',
  imports: [FormsModule, AlertComponent, BadgeComponent, ButtonComponent, DatePipe, DialogComponent, EmptyStateComponent, LoadingComponent,
    PageHeaderComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Zespół platformy" description="Osoby z dostępem do panelu administracyjnego i ich uprawnienia.">
      @if (isAdmin) {<button sv-button type="button" (click)="openAdd()">Dodaj osobę</button>}
    </sv-page-header>

    <div class="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div class="sv-card p-5"><p class="font-medium">Administrator</p><p class="mt-1 text-ink-muted">Widzi wszystko i może zmieniać: zawieszać sklepy i konta, plany, klucze, zespół.</p></div>
      <div class="sv-card p-5"><p class="font-medium">Wsparcie</p><p class="mt-1 text-ink-muted">Widzi sklepy, konta, subskrypcje i dziennik, ale niczego nie zmienia.</p></div>
    </div>

    <div class="sv-card mt-4 overflow-hidden">
      @if (staff.isLoading() && !staff.value()) {
        <sv-loading variant="table" [rows]="3" />
      } @else if (staff.error()) {
        <div class="p-4"><sv-alert tone="error">Nie udało się wczytać zespołu.</sv-alert></div>
      } @else if (!staff.value()?.length) {
        <sv-empty-state icon="users" title="Brak osób w zespole" />
      } @else {
        <div class="overflow-x-auto px-3 pt-3 sm:px-5"><table class="sv-table sv-table--cards min-w-[720px]">
          <thead><tr><th scope="col">Osoba</th><th scope="col">Rola</th><th scope="col">Weryfikacja dwuetapowa</th><th scope="col">Ostatnie logowanie</th><th scope="col"><span class="sr-only">Akcje</span></th></tr></thead>
          <tbody>
            @for (u of staff.value()!; track u.id) {
              <tr>
                <td data-card="full">
                  <p class="font-medium">{{ name(u) }}@if (u.id === meId) {<span class="text-ink-muted"> · Ty</span>}</p>
                  <p class="text-ink-muted">{{ u.email }}</p>
                </td>
                <td data-label="Rola">{{ roleLabels[u.platformRole!] }}</td>
                <td data-label="Weryfikacja dwuetapowa">
                  @if (u.mfaEnabled) {<sv-badge tone="success">Włączona</sv-badge>} @else {<sv-badge tone="warning">Wyłączona</sv-badge>}
                </td>
                <td data-label="Ostatnie logowanie" class="whitespace-nowrap text-ink-soft">{{ u.lastLoginAt | svDate }}</td>
                <td class="whitespace-nowrap text-right" data-card="full">
                  @if (isAdmin && u.id !== meId) {
                    <button sv-button variant="ghost" size="sm" type="button" (click)="editRole(u)">Zmień rolę</button>
                    <button sv-button variant="ghost" size="sm" type="button" (click)="toRemove.set(u)">Odbierz dostęp</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table></div>
        <p class="px-5 py-4 text-[12px] text-ink-muted">Bez włączonej weryfikacji dwuetapowej konto pracownika może nie mieć dostępu do panelu, jeśli na serwerze jest ona wymagana.</p>
      }
    </div>

    <sv-dialog heading="Dodaj osobę do zespołu" [open]="addOpen()" (closed)="addOpen.set(false)">
      <p class="text-ink-soft">Osoba musi mieć konto w Sklepoo z potwierdzonym adresem e-mail. Uprawnienia działają od razu, bez ponownego logowania.</p>
      <form id="staff-add" class="mt-4 grid gap-3" (ngSubmit)="add()">
        <div><label for="staff-email" class="sv-label">E-mail konta</label>
          <input id="staff-email" name="email" type="email" class="sv-input mt-1.5" autocomplete="off" required [(ngModel)]="email" /></div>
        <div><span class="sv-label">Rola</span>
          <sv-select class="mt-1.5 block" ariaLabel="Rola" [options]="roleOptions" [value]="role()" (valueChange)="role.set($any($event))" /></div>
      </form>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="addOpen.set(false)">Anuluj</button>
        <button sv-button type="submit" form="staff-add" [disabled]="!email.trim()" [loading]="busy()">Dodaj</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Zmień rolę" [open]="!!toEdit()" (closed)="toEdit.set(null)">
      <p class="text-ink-soft">{{ toEdit() ? name(toEdit()!) : '' }} · {{ toEdit()?.email }}</p>
      <sv-select class="mt-4 block" ariaLabel="Rola" [options]="roleOptions" [value]="role()" (valueChange)="role.set($any($event))" />
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="toEdit.set(null)">Anuluj</button>
        <button sv-button type="button" [disabled]="role() === toEdit()?.platformRole" [loading]="busy()" (click)="saveRole()">Zapisz</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Odebrać dostęp?" [open]="!!toRemove()" (closed)="toRemove.set(null)">
      {{ toRemove() ? name(toRemove()!) : '' }} straci dostęp do panelu administracyjnego od razu. Konto w Sklepoo i ewentualne sklepy tej osoby zostają.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="toRemove.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="remove()">Odbierz dostęp</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class StaffPage {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionStore);
  protected readonly isAdmin = this.session.isPlatformAdmin();
  protected readonly meId = this.session.user()?.id;
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly roleOptions: SelectOption[] = [
    { value: 'PLATFORM_SUPPORT', label: 'Wsparcie' },
    { value: 'PLATFORM_ADMIN', label: 'Administrator' },
  ];
  protected readonly staff = rxResource({ stream: () => this.api.staff() });
  protected readonly busy = signal(false);
  protected readonly addOpen = signal(false);
  protected readonly toEdit = signal<UserView | null>(null);
  protected readonly toRemove = signal<UserView | null>(null);
  protected readonly role = signal<PlatformRole>('PLATFORM_SUPPORT');
  protected email = '';

  protected name(u: UserView): string {
    return [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email;
  }

  protected openAdd(): void {
    this.email = '';
    this.role.set('PLATFORM_SUPPORT');
    this.addOpen.set(true);
  }

  protected editRole(u: UserView): void {
    this.role.set(u.platformRole ?? 'PLATFORM_SUPPORT');
    this.toEdit.set(u);
  }

  protected async add(): Promise<void> {
    if (!this.email.trim()) return;
    await this.run(async () => {
      const u = await firstValueFrom(this.api.addStaff(this.email.trim(), this.role()));
      this.addOpen.set(false);
      this.toast.success(`Dodano ${this.name(u)} do zespołu.`);
    });
  }

  protected async saveRole(): Promise<void> {
    const u = this.toEdit();
    if (!u) return;
    await this.run(async () => {
      await firstValueFrom(this.api.changeStaffRole(u.id, this.role()));
      this.toEdit.set(null);
      this.toast.success('Zmieniono rolę.');
    });
  }

  protected async remove(): Promise<void> {
    const u = this.toRemove();
    if (!u) return;
    await this.run(async () => {
      await firstValueFrom(this.api.removeStaff(u.id));
      this.toRemove.set(null);
      this.toast.success(`Odebrano dostęp: ${this.name(u)}.`);
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await action();
      this.staff.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
