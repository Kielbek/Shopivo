import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiError, SessionStore, TenantApi } from '@shopivo/api-client';
import { InvitableRole, STORE_ROLE_DESCRIPTIONS, STORE_ROLE_LABELS, StoreRole, TeamMember } from '@shopivo/shared-models';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  AlertComponent, AvatarComponent, ButtonComponent, DatePipe, DialogComponent,
  EmptyStateComponent, FieldComponent, LoadingComponent, ToastService,
  controlError, icons, rxResource, PageHeaderComponent } from '@shopivo/shared-ui';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from './store-context';
import { ACCESS_AREAS, ACCESS_LABELS, ROLE_ACCESS, accessChanges } from './role-access';

const INVITABLE: InvitableRole[] = ['ADMIN', 'MANAGER', 'PRODUCT_MANAGER', 'ORDER_MANAGER', 'CUSTOMER_SUPPORT'];

@Component({
  selector: 'sv-team-page',
  imports: [PageHeaderComponent, ReactiveFormsModule, LucideDynamicIcon, ButtonComponent, AlertComponent,
    DatePipe, DialogComponent, EmptyStateComponent, FieldComponent, LoadingComponent, AvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Zespół" description="Osoby z dostępem do sklepu, ich role i zaproszenia." class="mb-6">
      @if (canManage) {
        <button sv-button (click)="inviteOpen.set(true)"><svg [lucideIcon]="icons.userPlus" [size]="17" />Zaproś osobę</button>
      }
    </sv-page-header>

    <section class="sv-card roster" aria-label="Dostęp do sklepu">
      <div class="toolbar">
        <div class="tabs" role="group" aria-label="Widok zespołu">
          <button [attr.aria-pressed]="!pending()" (click)="switchList(false)">Członkowie
            @if (members.hasValue()) {<span>{{ members.value().length }}</span>}
          </button>
          @if (canManage) {
            <button [attr.aria-pressed]="pending()" (click)="switchList(true)">Zaproszenia
              @if (invitations.hasValue()) {<span>{{ invitations.value().length }}</span>}
            </button>
          }
        </div>
        <label class="search">
          <svg [lucideIcon]="icons.search" [size]="17" />
          <input #search type="search" [placeholder]="pending() ? 'Szukaj zaproszeń' : 'Szukaj osób lub ról'"
            aria-label="Szukaj w zespole" [value]="query()" (input)="query.set(search.value)" />
        </label>
      </div>
      @if (list().isLoading() && !(pending() ? invitations.hasValue() : members.hasValue())) {
        <sv-loading />
      } @else if (list().error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać listy.
          <button class="underline" (click)="list().reload()">Spróbuj ponownie</button></sv-alert></div>
      } @else if (!list().value()?.length) {
        <sv-empty-state illustration="team" [title]="pending() ? 'Brak oczekujących zaproszeń' : 'Brak osób w zespole'"
          [description]="pending() ? 'Wysłane zaproszenia pojawią się tutaj. Link jest ważny przez 7 dni.' : 'Tutaj zobaczysz osoby z dostępem do sklepu.'" />
      } @else if (pending() ? !filteredInvites().length : !filteredMembers().length) {
        <div class="p-8 text-center" role="status">
          <p class="mb-3 text-sm">Nie znaleziono pasujących wyników.</p>
          <button sv-button variant="secondary" size="sm" (click)="query.set(''); search.focus()">Wyczyść wyszukiwanie</button>
        </div>
      } @else {
        <div class="line columns" aria-hidden="true">
          <span>{{ pending() ? 'Adres e-mail' : 'Osoba' }}</span><span>Rola</span>
          <span>{{ pending() ? 'Wygasa' : 'W zespole od' }}</span>
        </div>
        @if (!pending()) {
          <ul>
            @for (m of filteredMembers(); track m.membershipId) {
              <li class="line">
                <div class="identity">
                  <sv-avatar [name]="m.fullName" [src]="photo(m)" />
                  <div>
                    <strong>{{ m.fullName }} @if (m.userId === me()) {<small>(Ty)</small>}</strong>
                    <small>{{ m.email }}</small>
                    @if (m.status === 'DISABLED') {<small class="disabled">Dostęp wyłączony</small>}
                  </div>
                </div>
                @if (canChange(m)) {
                  <button class="role" [attr.aria-label]="'Zmień rolę: ' + m.fullName + ', ' + labels[m.role]"
                    aria-haspopup="dialog" (click)="openRole(m)">
                    {{ labels[m.role] }} <svg [lucideIcon]="icons.pencil" [size]="14" />
                  </button>
                } @else {
                  <span class="role" [class.owner]="m.role === 'OWNER'">
                    @if (m.role === 'OWNER') {<svg [lucideIcon]="icons.shieldCheck" [size]="16" />}
                    {{ labels[m.role] }}
                  </span>
                }
                <span class="date"><span>W zespole od </span>{{ m.joinedAt | svDate: 'date' }}</span>
                @if (canChange(m)) {
                  <button class="remove" title="Usuń z zespołu" [attr.aria-label]="'Usuń z zespołu: ' + m.fullName" (click)="toRemove.set(m)">
                    <svg [lucideIcon]="icons.trash" [size]="17" />
                  </button>
                }
              </li>
            }
          </ul>
        } @else {
          <ul>
            @for (inv of filteredInvites(); track inv.id) {
              <li class="line invitation">
                <div class="identity"><span class="mail"><svg [lucideIcon]="icons.mail" [size]="17" /></span><strong>{{ inv.email }}</strong></div>
                <span class="role">{{ labels[inv.role] }}</span>
                <span class="date"><span>Wygasa </span>{{ inv.expiresAt | svDate: 'date' }}</span>
                <div class="actions">
                  <button sv-button variant="secondary" size="sm" (click)="resend(inv.id)">Wyślij ponownie</button>
                  <button sv-button variant="ghost" size="sm" (click)="revoke(inv.id)">Anuluj</button>
                </div>
              </li>
            }
          </ul>
        }
      }
    </section>

    <sv-dialog heading="Zaproś osobę do zespołu" [width]="560" [sheet]="true" [open]="inviteOpen()" (closed)="closeInvite()">
      @if (inviteOpen()) {
        <form [formGroup]="inviteForm" (ngSubmit)="invite()" id="invite-form" class="mt-3 text-ink" novalidate>
          @if (inviteError(); as e) {<sv-alert tone="error">{{ e }}</sv-alert>}
          <sv-field label="Adres e-mail" for="invite-email" [error]="inviteEmailError()">
            <input id="invite-email" type="email" class="sv-input" formControlName="email" placeholder="anna@firma.pl" autocomplete="off" />
          </sv-field>
          <p class="mt-2 text-ink-soft">Wyślemy link do sklepu. Zaproszenie jest ważne przez 7 dni.</p>
          <fieldset>
            <legend>Rola w sklepie</legend>
            <div class="options">
              @for (r of invitable; track r) {
                <label><input type="radio" formControlName="role" [value]="r" />{{ labels[r] }}</label>
              }
            </div>
          </fieldset>
          <p class="mt-2 text-ink-soft">{{ descriptions[inviteRole()] }}</p>
          <details class="mt-4">
            <summary>Zakres dostępu</summary>
            @for (a of access(); track a.area) {
              <div class="diff"><span>{{ a.area }}</span><b>{{ accessLabels[a.level] }}</b></div>
            }
          </details>
        </form>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="closeInvite()">Anuluj</button>
        <button sv-button type="submit" form="invite-form" [loading]="inviting()">Wyślij zaproszenie</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Zmień rolę w zespole" [width]="560" [sheet]="true" [open]="!!roleChange()" (closed)="cancelRole()">
      @if (roleChange(); as rc) {
        <div class="identity person">
          <sv-avatar [name]="rc.member.fullName" [src]="photo(rc.member)" />
          <div><strong>{{ rc.member.fullName }}</strong><small>{{ rc.member.email }}</small></div>
          <span>{{ labels[rc.member.role] }}</span>
        </div>
        <fieldset [disabled]="changingRole()">
          <legend>Rola w sklepie</legend>
          <div class="options">
            @for (r of assignableRoles(); track r) {
              <label>
                <input type="radio" name="new-role" [value]="r" [checked]="rc.role === r" (change)="chooseRole(rc.member, r)" />
                {{ labels[r] }}
              </label>
            }
          </div>
        </fieldset>
        <p class="mt-2">{{ descriptions[rc.role] }}</p>
        @if (rc.role === 'OWNER' && rc.member.role !== 'OWNER') {
          <sv-alert tone="warning" class="block mt-3">Ta osoba będzie mogła zmienić plan, zarządzać płatnościami za subskrypcję i usunąć sklep.</sv-alert>
        }
        <div class="compare">
          <strong aria-live="polite">{{ rc.role === rc.member.role ? 'Uprawnienia' : 'Zmiany dostępu (' + changes().length + ')' }}</strong>
          <button type="button" (click)="showAll.set(!showAll())" [attr.aria-expanded]="showAll()">
            {{ !showAll() ? 'Wszystkie uprawnienia' : rc.role === rc.member.role ? 'Zwiń' : 'Tylko zmiany' }}
          </button>
        </div>
        @if (rc.role === rc.member.role && !showAll()) {
          <p>Wybierz inną rolę, aby porównać uprawnienia przed zapisaniem.</p>
        }
        @for (a of (showAll() ? roleDiff() : changes()); track a.area) {
          <div class="diff">
            <span>{{ a.area }}</span>
            <div>
              @if (a.change !== 'same') {
                {{ accessLabels[a.before] }} <svg [lucideIcon]="icons.arrowRight" [size]="14" aria-hidden="true" />
                <span class="sr-only">po zmianie</span>
              }
              <b [class]="a.change">{{ accessLabels[a.after] }}</b>
            </div>
          </div>
        }
        @if (roleError(); as error) {<sv-alert tone="error">{{ error }}</sv-alert>}
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" [disabled]="changingRole()" (click)="cancelRole()">Anuluj</button>
        <button sv-button type="button" [disabled]="roleChange()?.role === roleChange()?.member?.role" [loading]="changingRole()" (click)="confirmRole()">Zapisz zmianę</button>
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
  styles: `
    :host { display:block; container: team / inline-size; color:var(--color-ink); }
    header, .toolbar, .tabs, .tabs button, .search, .identity, .role, .actions, .compare, .diff, .diff div, .options label {
      display:flex; align-items:center; gap:9px;
    }
    header, .toolbar, .compare, .diff { justify-content:space-between; }
    header { margin-bottom:21px; }
    button, summary, .options label { cursor:pointer; }
    .roster { overflow:hidden; }
    .toolbar { padding:16px 19px; flex-wrap:wrap; gap:15px; }
    .tabs { gap:3px; }
    .tabs button { border-radius:10px; padding:9px 12px; font-size:13px; font-weight:500; color:var(--color-ink-soft); }
    .tabs button:hover, .tabs [aria-pressed=true] { background:var(--color-chip); color:var(--color-ink); }
    .tabs span { font-size:12px; color:var(--color-ink-soft); font-variant-numeric:tabular-nums; }
    .search { width:240px; padding:0 12px; border:1px solid var(--color-line-strong); border-radius:11px; color:var(--color-ink-soft); }
    .search input { min-width:0; flex:1; height:36px; outline:none; color:var(--color-ink); font-size:13px; }
    .search:focus-within, .options label:has(:focus-visible) { outline:2px solid #3265ce; outline-offset:2px; }
    .line { display:grid; grid-template-columns:minmax(0,1fr) 25% 19% 34px; align-items:center; gap:14px;
      padding:17px 24px; border-top:1px solid var(--color-line); font-size:13px; }
    .columns { background:var(--color-table-head); color:var(--color-ink-soft); padding-block:10px; font-size:12px; font-weight:500; }
    .identity { gap:12px; min-width:0; }
    .identity > sv-avatar { flex:none; }
    .identity > div, .identity strong { min-width:0; overflow-wrap:anywhere; }
    strong, legend { font-weight:550; color:var(--color-ink); font-size:14px; }
    small, .date { font-size:12.5px; color:var(--color-ink-soft); }
    .identity > div > small { display:block; margin-top:2px; }
    .identity strong small { font-weight:400; }
    .role { width:fit-content; font-weight:500; text-align:left; font-size:13px; gap:7px; }
    button.role { min-height:36px; border-radius:10px; padding:4px 8px; margin-left:-8px; }
    button.role svg { color:var(--color-ink-muted); flex:none; }
    button.role:hover { background:var(--color-primary-soft); color:var(--color-primary); }
    .owner { color:var(--color-primary); }
    .remove, .mail { width:34px; height:34px; display:grid; place-items:center; border-radius:10px; color:var(--color-ink-muted); flex:none; }
    .mail { background:var(--color-primary-soft); color:var(--color-primary); border-radius:50%; }
    .remove:hover, .disabled { background:var(--color-danger-soft); color:var(--color-danger-ink); }
    .date span { display:none; }
    .roster:has(.invitation) .line { grid-template-columns:minmax(0,1fr) 21% 15% 200px; }
    .actions { justify-content:end; gap:4px; }
    .person { flex-wrap:wrap; padding:14px; background:var(--color-table-head); border-radius:14px; margin-top:7px; }
    .person div { flex:1 1 155px; }
    .person > span { font-size:12px; font-weight:500; }
    fieldset { margin-top:20px; min-width:0; }
    legend { margin-bottom:10px; }
    .options { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
    .options label { padding:10px 12px; min-height:44px; border:1px solid var(--color-line); border-radius:11px; color:var(--color-ink); font-weight:500; }
    .options label:hover { border-color:#adb6c4; }
    .options label:has(:checked) { border-color:var(--color-primary); color:var(--color-primary); background:var(--color-primary-soft); }
    .options input { accent-color:#245ab8; width:15px; height:15px; flex:none; }
    .compare { margin:20px 0 8px; flex-wrap:wrap; }
    .compare button, summary { color:var(--color-primary); font-size:12.5px; font-weight:500; }
    .diff { padding:8px 0; border-top:1px solid var(--color-line); font-size:13px; }
    .diff > span { color:var(--color-ink); }
    .diff div { font-size:12px; gap:7px; flex:none; }
    .diff b { font-size:12px; font-weight:500; }
    .up, .down { border-radius:7px; padding:1px 8px; }
    .up { background:var(--color-success-soft); color:var(--color-success-ink); }
    .down { background:var(--color-danger-soft); color:var(--color-danger-ink); }
    @container team (max-width:710px) {
      .columns { display:none; }
      .line, .roster:has(.invitation) .line { grid-template-columns:minmax(0,1fr) auto; gap:5px 8px; padding:16px; }
      .remove { grid-area:1 / 2; }
      .role, .date, .actions { grid-column:1/-1; justify-self:start; }
      .role { margin-top:4px; }
      .line:not(.invitation) .role { margin-left:48px; }
      .line:not(.invitation) button.role { margin-left:40px; }
      .line:not(.invitation) .date { margin-left:48px; }
      .date span { display:inline; }
      .actions { margin-top:6px; flex-wrap:wrap; }
      .toolbar { padding:12px; gap:10px; }
      .tabs button { padding:8px; gap:5px; }
      .search { width:100%; }
      .search input { font-size:16px; }
    }
    @media (max-width:500px) {
      .options label { padding:8px; gap:6px; font-size:12.5px; line-height:1.3; }
      .diff { font-size:12.5px; }
    }
    @media (max-width:359px) {
      .options { grid-template-columns:1fr; }
      .diff { flex-wrap:wrap; gap:4px; }
    }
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
  protected readonly pending = signal(false);
  protected readonly query = signal('');
  protected readonly list = computed(() => this.pending() ? this.invitations : this.members);
  protected readonly filteredMembers = computed(() => this.members.value()?.filter(m =>
    this.matches(m.fullName, m.email, this.labels[m.role])) ?? []);
  protected readonly filteredInvites = computed(() => this.invitations.value()?.filter(i =>
    this.matches(i.email, this.labels[i.role])) ?? []);

  private matches(...values: string[]): boolean {
    const normalize = (v: string) => v.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');
    return normalize(values.join(' ')).includes(normalize(this.query().trim()));
  }

  protected switchList(pending: boolean): void {
    this.pending.set(pending);
    this.query.set('');
  }

  protected readonly assignableRoles = computed<StoreRole[]>(() => (this.isOwner() ? ['OWNER', ...INVITABLE] : INVITABLE));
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
    if (!this.canManage || this.inviting()) return;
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
      this.switchList(true);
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
  protected readonly changes = computed(() => this.roleDiff().filter(a => a.change !== 'same'));
  protected readonly showAll = signal(false);
  protected readonly roleError = signal<string | null>(null);

  protected openRole(member: TeamMember): void {
    if (!this.canChange(member) || this.changingRole()) return;
    this.chooseRole(member, member.role);
  }

  protected chooseRole(member: TeamMember, role: StoreRole): void {
    this.showAll.set(false);
    this.roleError.set(null);
    this.roleChange.set({ member, role });
  }

  protected cancelRole(): void {
    this.roleChange.set(null);
  }

  protected async confirmRole(): Promise<void> {
    const rc = this.roleChange();
    if (!rc || this.changingRole() || !this.canChange(rc.member) || rc.member.role === rc.role ||
        !this.assignableRoles().includes(rc.role)) return;
    this.changingRole.set(true);
    this.roleError.set(null);
    try {
      await firstValueFrom(this.api.updateMember(this.ctx.tenantId(), rc.member.membershipId, { role: rc.role }));
      this.toast.success(`Zmieniono rolę: ${rc.member.fullName} — ${STORE_ROLE_LABELS[rc.role]}.`);
      this.roleChange.set(null);
      this.members.reload();
    } catch (e) {
      const message = ApiError.from(e).message;
      if (this.roleChange()) this.roleError.set(message);
      else this.toast.error(message);
    } finally {
      this.changingRole.set(false);
    }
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
