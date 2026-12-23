import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiError, SessionStore, TenantApi } from '@shopivo/api-client';
import { InvitableRole, STORE_ROLE_DESCRIPTIONS, STORE_ROLE_LABELS, StoreRole, TeamMember } from '@shopivo/shared-models';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  AlertComponent, AvatarComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, DialogComponent,
  EmptyStateComponent, FieldComponent, LoadingComponent, PageHeaderComponent, SelectComponent, SelectOption, ToastService,
  controlError, icons, rxResource } from '@shopivo/shared-ui';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from './store-context';
import { ACCESS_AREAS, ACCESS_LABELS, ROLE_ACCESS, accessChanges } from './role-access';

const INVITABLE: InvitableRole[] = ['ADMIN', 'MANAGER', 'PRODUCT_MANAGER', 'ORDER_MANAGER', 'CUSTOMER_SUPPORT'];

@Component({
  selector: 'sv-team-page',
  imports: [ReactiveFormsModule, LucideDynamicIcon, PageHeaderComponent, ButtonComponent, AlertComponent, BadgeComponent,
    DatePipe, DialogComponent, EmptyStateComponent, FieldComponent, LoadingComponent, CardComponent, AvatarComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Zespół" description="Osoby z dostępem do panelu i ich role.">
      @if (canManage) {
        <button sv-button (click)="inviteOpen.set(true)"><svg [lucideIcon]="icons.userPlus" />Zaproś osobę</button>
      }
    </sv-page-header>

    <sv-card class="mt-6" heading="Członkowie zespołu" [subheading]="membersCount()" [flush]="true">
      @if (members.isLoading()) {
        <sv-loading />
      } @else if (members.error()) {
        <div class="px-5 pb-5"><sv-alert tone="error">Nie udało się wczytać zespołu.</sv-alert></div>
      } @else if (!members.value()?.length) {
        <sv-empty-state illustration="team" title="Brak osób w zespole"
          description="Tutaj zobaczysz osoby, które mają dostęp do sklepu." />
      } @else {
        <div class="overflow-x-auto px-5 pb-3">
          <table class="sv-table min-w-[560px]">
            <thead><tr><th scope="col">Osoba</th><th scope="col">Rola</th><th scope="col">Dołączył(a)</th>@if (canManage) {<th scope="col"><span class="sr-only">Akcje</span></th>}</tr></thead>
            <tbody>
              @for (m of members.value(); track m.membershipId + ':' + m.role + ':' + roleRevision()) {
                <tr>
                  <td>
                    <div class="flex items-center gap-3">
                      <sv-avatar [name]="m.fullName" [src]="photo(m)" />
                      <div class="min-w-0">
                        <p class="truncate font-medium text-ink">{{ m.fullName }}
                          @if (m.userId === me()) {<span class="text-[12px] font-normal text-ink-muted"> (Ty)</span>}
                        </p>
                        <p class="truncate text-[12px] text-ink-muted">{{ m.email }}</p>
                      </div>
                    </div>
                  </td>
                  <td>
                    @if (canChange(m)) {
                      <sv-select size="sm" class="w-[190px]" [options]="roleOptions()" [value]="roleChange()?.member === m ? roleChange()!.role : m.role"
                        [ariaLabel]="'Rola: ' + m.fullName" (valueChange)="askRole(m, $any($event))" />
                    } @else {
                      <sv-badge [tone]="m.role === 'OWNER' ? 'violet' : 'info'">{{ labels[m.role] }}</sv-badge>
                    }
                    @if (m.status === 'DISABLED') {<sv-badge tone="danger" class="ml-1">Wyłączony</sv-badge>}
                  </td>
                  <td class="whitespace-nowrap text-ink-soft">{{ m.joinedAt | svDate: 'date' }}</td>
                  @if (canManage) {
                    <td class="text-right">
                      @if (canChange(m)) {
                        <button sv-button variant="ghost" size="sm" (click)="toRemove.set(m)">Usuń</button>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </sv-card>

    @if (canManage) {
      <sv-card class="mt-4" heading="Oczekujące zaproszenia" subheading="Zaproszenia są ważne przez 7 dni." [flush]="true">
        @if (invitations.isLoading()) {
          <sv-loading />
        } @else if (!invitations.value()?.length) {
          <sv-empty-state icon="mail" illustration="team" title="Brak oczekujących zaproszeń"
            description="Zaproś wspólnika lub pracownika — każdy dostanie własne konto i uprawnienia wynikające z wybranej roli, np. obsługa zamówień.">
            <button sv-button variant="secondary" (click)="inviteOpen.set(true)"><svg [lucideIcon]="icons.userPlus" />Zaproś osobę</button>
          </sv-empty-state>
        } @else {
          <div class="overflow-x-auto px-5 pb-3">
            <table class="sv-table min-w-[560px]">
              <thead><tr><th scope="col">E-mail</th><th scope="col">Rola</th><th scope="col">Wygasa</th><th scope="col"><span class="sr-only">Akcje</span></th></tr></thead>
              <tbody>
                @for (inv of invitations.value(); track inv.id) {
                  <tr>
                    <td class="font-medium">{{ inv.email }}</td>
                    <td><sv-badge tone="info">{{ labels[inv.role] }}</sv-badge></td>
                    <td class="whitespace-nowrap text-ink-soft">{{ inv.expiresAt | svDate: 'date' }}</td>
                    <td class="whitespace-nowrap text-right">
                      <button sv-button variant="ghost" size="sm" (click)="resend(inv.id)">Wyślij ponownie</button>
                      <button sv-button variant="ghost" size="sm" (click)="revoke(inv.id)">Anuluj</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </sv-card>
    }

    <sv-dialog heading="Zaproś osobę do zespołu" [width]="600" [open]="inviteOpen()" (closed)="closeInvite()">
      <p class="text-[13px] leading-5 text-ink-soft">Wyślemy link z zaproszeniem — jest ważny 7 dni. Jeśli ta osoba nie ma jeszcze konta w Sklepo, założy je po kliknięciu w link.</p>
      <form [formGroup]="inviteForm" (ngSubmit)="invite()" id="invite-form" class="mt-5 space-y-5 text-ink" novalidate>
        @if (inviteError(); as e) {<sv-alert tone="error">{{ e }}</sv-alert>}
        <sv-field label="Adres e-mail" for="invite-email" [error]="inviteEmailError()">
          <input id="invite-email" type="email" class="sv-input" formControlName="email" placeholder="np. anna.kowalska@firma.pl" autocomplete="off" />
        </sv-field>
        <fieldset>
          <legend class="text-[13px] font-medium text-ink">Rola</legend>
          <p class="mt-0.5 text-[12.5px] text-ink-muted">Określa, które części panelu zobaczy ta osoba. Rolę możesz później zmienić.</p>
          <div class="mt-2.5 overflow-hidden rounded-[10px] border border-line">
            @for (r of invitable; track r) {
              <label class="flex cursor-pointer items-start gap-3 border-b border-line px-3.5 py-2.5 last:border-b-0 transition-colors"
                [class.bg-primary-soft]="inviteRole() === r" [class.hover:bg-hover]="inviteRole() !== r">
                <input type="radio" class="mt-[3px] accent-[#2e59ae]" formControlName="role" [value]="r" />
                <span class="min-w-0">
                  <span class="block text-[13.5px] font-medium text-ink">{{ labels[r] }}</span>
                  <span class="block text-[12.5px] text-ink-soft">{{ descriptions[r] }}</span>
                </span>
              </label>
            }
          </div>
        </fieldset>
        <div class="rounded-[10px] bg-canvas px-4 py-3.5">
          <p class="text-[12.5px] font-medium text-ink">Dostęp roli „{{ labels[inviteRole()] }}”</p>
          <ul class="mt-2 grid gap-y-1.5">
            @for (a of access(); track a.area) {
              <li class="flex items-center justify-between gap-3 text-[12.5px]" [class.text-ink-muted]="a.level === 'none'" [class.text-ink]="a.level !== 'none'">
                <span class="flex items-center gap-2">
                  @if (a.level === 'none') {<svg [lucideIcon]="icons.minus" [size]="13" class="text-ink-muted" />}
                  @else {<svg [lucideIcon]="icons.check" [size]="13" class="text-success" [attr.stroke-width]="2.5" />}
                  {{ a.area }}
                </span>
                <span class="text-[11.5px] text-ink-muted">{{ a.level === 'edit' ? 'edycja' : a.level === 'view' ? 'podgląd' : 'brak' }}</span>
              </li>
            }
            <li class="flex items-center justify-between gap-3 text-[12.5px] text-ink-muted">
              <span class="flex items-center gap-2"><svg [lucideIcon]="icons.minus" [size]="13" class="text-ink-muted" />Plan i płatności</span>
              <span class="text-[11.5px]">tylko właściciel</span>
            </li>
          </ul>
        </div>
      </form>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="closeInvite()">Anuluj</button>
        <button sv-button type="submit" form="invite-form" [loading]="inviting()"><svg [lucideIcon]="icons.mail" />Wyślij zaproszenie</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Zmienić rolę?" [width]="560" [open]="!!roleChange()" (closed)="cancelRole()">
      @if (roleChange(); as rc) {
        <div class="rounded-[12px] border border-line px-3.5 py-3">
          <div class="flex items-center gap-3">
            <sv-avatar [name]="rc.member.fullName" [src]="photo(rc.member)" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-[13.5px] font-medium text-ink">{{ rc.member.fullName }}</p>
              <p class="truncate text-[12px] text-ink-muted">{{ rc.member.email }}</p>
            </div>
          </div>
          <div class="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t border-line pt-3 text-[12px]">
            <span class="text-ink-muted">Rola:</span>
            <sv-badge tone="neutral">{{ labels[rc.member.role] }}</sv-badge>
            <svg [lucideIcon]="icons.arrowRight" [size]="14" class="text-ink-muted" aria-hidden="true" /><span class="sr-only">zmieni się na</span>
            <sv-badge [tone]="rc.role === 'OWNER' ? 'violet' : 'info'">{{ labels[rc.role] }}</sv-badge>
          </div>
        </div>
        <p class="mt-3 text-[13px] leading-5 text-ink-soft">{{ descriptions[rc.role] }}</p>
        @if (rc.role === 'OWNER') {
          <sv-alert tone="warning" class="mt-3">Ta osoba dostanie pełny dostęp do sklepu — także do planu, płatności za subskrypcję i usunięcia sklepu.</sv-alert>
        }
        <div class="mt-4 overflow-hidden rounded-[12px] border border-line">
          <div class="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 sm:gap-x-4 bg-page px-3.5 py-2 text-[11.5px] font-medium uppercase tracking-wide text-ink-muted">
            <span>Część panelu</span><span class="w-14 text-right sm:w-16">Teraz</span><span class="w-[76px] text-right sm:w-[88px]">Po zmianie</span>
          </div>
          <ul class="divide-y divide-line">
            @for (a of roleDiff(); track a.area) {
              <li class="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 sm:gap-x-4 px-3.5 py-2 text-[12.5px]">
                <span class="flex min-w-0 items-start gap-2 leading-snug" [class.text-ink]="a.after !== 'none'" [class.text-ink-muted]="a.after === 'none'">
                  @if (a.after === 'none') {<svg [lucideIcon]="icons.minus" [size]="13" class="mt-[3px] shrink-0 text-ink-muted" />}
                  @else {<svg [lucideIcon]="icons.check" [size]="13" class="mt-[3px] shrink-0 text-success" [attr.stroke-width]="2.5" />}
                  <span>{{ a.area }}</span>
                </span>
                <span class="w-14 text-right sm:w-16 text-ink-muted">{{ accessLabels[a.before] }}</span>
                <span class="w-[76px] text-right sm:w-[88px]">
                  <span class="inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-medium"
                    [class]="a.change === 'up' ? 'bg-success-soft text-success-ink' : a.change === 'down' ? 'bg-danger-soft text-danger-ink' : 'text-ink-soft'">
                    {{ accessLabels[a.after] }}</span>
                </span>
              </li>
            }
            <li class="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 sm:gap-x-4 px-3.5 py-2 text-[12.5px]">
              <span class="flex items-center gap-2 leading-snug" [class.text-ink-muted]="rc.role !== 'OWNER'">
                @if (rc.role === 'OWNER') {<svg [lucideIcon]="icons.check" [size]="13" class="text-success" [attr.stroke-width]="2.5" />}
                @else {<svg [lucideIcon]="icons.minus" [size]="13" class="text-ink-muted" />}
                Plan i płatności
              </span>
              <span class="w-14 text-right sm:w-16 text-ink-muted">{{ rc.member.role === 'OWNER' ? 'edycja' : 'brak' }}</span>
              <span class="w-[76px] text-right sm:w-[88px]"><span class="inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-medium"
                [class]="rc.role === 'OWNER' && rc.member.role !== 'OWNER' ? 'bg-success-soft text-success-ink' : rc.role !== 'OWNER' && rc.member.role === 'OWNER' ? 'bg-danger-soft text-danger-ink' : 'text-ink-soft'">
                {{ rc.role === 'OWNER' ? 'edycja' : 'brak' }}</span></span>
            </li>
          </ul>
        </div>
        @if (lost()) {
          <p class="mt-3 text-[12.5px] text-ink-soft">Części oznaczone na czerwono będą dla tej osoby ograniczone lub niedostępne.</p>
        }
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="cancelRole()">Anuluj</button>
        <button sv-button type="button" [loading]="changingRole()" (click)="confirmRole()">Zmień rolę</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Usunąć osobę z zespołu?" [open]="!!toRemove()" (closed)="toRemove.set(null)">
      {{ toRemove()?.fullName }} ({{ toRemove()?.email }}) natychmiast straci dostęp do panelu sklepu.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="toRemove.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="removing()" (click)="remove()">Usuń z zespołu</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class TeamPage {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(TenantApi);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;

  protected readonly labels = STORE_ROLE_LABELS;
  protected readonly descriptions = STORE_ROLE_DESCRIPTIONS;
  protected readonly invitable = INVITABLE;
  protected readonly canManage = this.ctx.can('TEAM_MANAGE');
  protected photo(m: TeamMember): string | null {
    return m.avatarVersion ? `/api/v1/tenants/${this.ctx.tenantId()}/members/${m.userId}/avatar?v=${m.avatarVersion}` : null;
  }
  protected readonly me = computed(() => this.session.user()?.id);
  protected readonly isOwner = computed(() => this.ctx.membership()?.role === 'OWNER');
  protected readonly membersCount = computed(() => {
    const n = this.members.value()?.length ?? 0;
    return n === 1 ? '1 osoba' : `${n} ${n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'osoby' : 'osób'}`;
  });
  protected readonly assignableRoles = computed<StoreRole[]>(() => (this.isOwner() ? ['OWNER', ...INVITABLE] : INVITABLE));
  protected readonly roleOptions = computed<SelectOption[]>(() =>
    this.assignableRoles().map((r) => ({ value: r, label: STORE_ROLE_LABELS[r], description: STORE_ROLE_DESCRIPTIONS[r] })));
  /** Bumped after every role change attempt so a rejected change re-renders the row with the server value. */
  protected readonly roleRevision = signal(0);

  protected readonly inviteOpen = signal(false);
  protected readonly inviting = signal(false);
  protected readonly inviteError = signal<string | null>(null);
  protected readonly toRemove = signal<TeamMember | null>(null);
  protected readonly removing = signal(false);

  protected readonly inviteForm = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    role: ['MANAGER' as InvitableRole],
  });

  protected readonly inviteRole = toSignal(this.inviteForm.controls.role.valueChanges, { initialValue: this.inviteForm.controls.role.value });
  protected readonly access = computed(() => ACCESS_AREAS.map((area, i) => ({ area, level: ROLE_ACCESS[this.inviteRole()][i] })));

  protected readonly members = rxResource({
    params: () => this.ctx.tenantId(),
    stream: ({ params }) => this.api.members(params),
  });
  protected readonly invitations = rxResource({
    params: () => (this.canManage ? this.ctx.tenantId() : undefined),
    stream: ({ params }) => this.api.invitations(params),
  });

  protected canChange(m: TeamMember): boolean {
    if (!this.canManage || m.userId === this.me()) return false;
    return m.role !== 'OWNER' || this.isOwner();
  }

  protected inviteEmailError(): string | null {
    return controlError(this.inviteForm.controls.email);
  }

  protected closeInvite(): void {
    this.inviteOpen.set(false);
    this.inviteError.set(null);
    this.inviteForm.reset({ email: '', role: 'MANAGER' });
  }

  async invite(): Promise<void> {
    if (this.inviteForm.invalid) {
      this.inviteForm.markAllAsTouched();
      return;
    }
    this.inviting.set(true);
    this.inviteError.set(null);
    const { email, role } = this.inviteForm.getRawValue();
    try {
      await firstValueFrom(this.api.invite(this.ctx.tenantId(), email.trim(), role));
      this.closeInvite();
      this.toast.success(`Wysłano zaproszenie na adres ${email.trim()}.`);
      this.invitations.reload();
    } catch (e) {
      this.inviteError.set(ApiError.from(e).message);
    } finally {
      this.inviting.set(false);
    }
  }

  // ------------------------------------------------------------------------------------------------ role change

  protected readonly accessLabels = ACCESS_LABELS;
  protected readonly roleChange = signal<{ member: TeamMember; role: StoreRole } | null>(null);
  protected readonly changingRole = signal(false);
  protected readonly roleDiff = computed(() => {
    const rc = this.roleChange();
    return rc ? accessChanges(rc.member.role, rc.role) : [];
  });
  protected readonly lost = computed(() => this.roleDiff().filter((a) => a.change === 'down').length);

  /** Picking a role in the row only asks: the change is made after confirming in the dialog. */
  protected askRole(member: TeamMember, role: StoreRole): void {
    if (!role || role === member.role) return;
    this.roleChange.set({ member, role });
  }

  protected cancelRole(): void {
    if (this.changingRole()) return;
    // the row's select shows the pending role while the dialog is open; this puts the current one back
    this.roleChange.set(null);
  }

  protected async confirmRole(): Promise<void> {
    const rc = this.roleChange();
    if (!rc) return;
    this.changingRole.set(true);
    await this.run(() => this.api.updateMember(this.ctx.tenantId(), rc.member.membershipId, { role: rc.role }),
      `Zmieniono rolę: ${rc.member.fullName} — ${STORE_ROLE_LABELS[rc.role]}.`);
    this.changingRole.set(false);
    this.roleChange.set(null);
    this.roleRevision.update((v) => v + 1);
    this.members.reload();
  }

  async remove(): Promise<void> {
    const member = this.toRemove();
    if (!member) return;
    this.removing.set(true);
    await this.run(() => this.api.removeMember(this.ctx.tenantId(), member.membershipId), `Usunięto ${member.fullName} z zespołu.`);
    this.removing.set(false);
    this.toRemove.set(null);
    this.members.reload();
  }

  async resend(id: string): Promise<void> {
    await this.run(() => this.api.resendInvitation(this.ctx.tenantId(), id), 'Zaproszenie zostało wysłane ponownie.');
  }

  async revoke(id: string): Promise<void> {
    await this.run(() => this.api.revokeInvitation(this.ctx.tenantId(), id), 'Zaproszenie zostało anulowane.');
    this.invitations.reload();
  }

  private async run(action: () => import('rxjs').Observable<unknown>, success: string): Promise<void> {
    try {
      await firstValueFrom(action());
      this.toast.success(success);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }
}
