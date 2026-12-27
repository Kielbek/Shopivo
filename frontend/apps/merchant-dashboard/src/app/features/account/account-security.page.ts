import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AccountApi, ApiError, AuthApi, SessionStore } from '@shopivo/api-client';
import { SignInMethods, TotpSetup } from '@shopivo/shared-models';
import { AlertComponent, BadgeComponent, ButtonComponent, DatePipe, FieldComponent, ToastService, controlError, icons, rxResource } from '@shopivo/shared-ui';
import { LucideDynamicIcon } from '@lucide/angular';
import { toDataURL } from 'qrcode';
import { firstValueFrom } from 'rxjs';
import { AccountCardComponent, AccountPageComponent } from './account-ui';
import { PASSWORD_MIN_LENGTH, matchingPasswords } from '../../shared/validators';

type Msg = { tone: 'success' | 'error'; text: string } | null;

@Component({
  selector: 'sv-account-security',
  imports: [ReactiveFormsModule, LucideDynamicIcon, FieldComponent, AlertComponent, BadgeComponent, ButtonComponent, DatePipe, AccountPageComponent, AccountCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-acc-page heading="Bezpieczeństwo" description="Jak logujesz się do Sklepoo i co dodatkowo chroni Twoje konto.">

      <!-- Sign-in methods -->
      <sv-acc-card heading="Metody logowania" description="Możesz mieć kilka — każda prowadzi do tego samego konta." [flush]="true">
        <ul class="divide-y divide-line">
          <li>
            <div class="flex flex-wrap items-center gap-3 px-5 py-3.5">
              <span class="method-icon"><svg [lucideIcon]="icons.lock" [size]="17" [strokeWidth]="1.75" /></span>
              <span class="min-w-0 flex-1 basis-[200px]">
                <span class="block text-[13.5px] font-medium text-ink">Adres e-mail i hasło</span>
                <span class="block truncate text-[12.5px] text-ink-muted">
                  @if (methods.value(); as m) {
                    @if (m.password) {{{ session.user()?.email }}} @else {Nie masz hasła — logujesz się tylko przez Google.}
                  } @else {&nbsp;}
                </span>
              </span>
              @if (methods.value(); as m) {
                @if (m.password) {
                  @if (!passwordOpen()) {<button sv-button variant="secondary" size="sm" (click)="passwordOpen.set(true)">Zmień hasło</button>}
                } @else if (resetSent()) {
                  <span class="text-[12.5px] text-ink-soft">Link wysłany na e-mail</span>
                } @else {
                  <button sv-button variant="secondary" size="sm" [loading]="sendingReset()" (click)="sendPasswordLink()">Ustaw hasło</button>
                }
              }
            </div>
            @if (passwordOpen()) {
              <form [formGroup]="password" (ngSubmit)="changePassword()" class="grid gap-4 border-t border-line px-5 py-5 md:grid-cols-2" novalidate>
                @if (passwordMsg(); as m) {<sv-alert [tone]="m.tone" class="md:col-span-2">{{ m.text }}</sv-alert>}
                <sv-field label="Obecne hasło" for="currentPassword" [error]="err(password.controls.currentPassword)" class="md:col-span-2 md:max-w-[calc(50%-8px)]">
                  <input id="currentPassword" type="password" class="sv-input" formControlName="currentPassword" autocomplete="current-password" />
                </sv-field>
                <sv-field label="Nowe hasło" for="newPassword" [error]="err(password.controls.password)" hint="Co najmniej 10 znaków.">
                  <input id="newPassword" type="password" class="sv-input" formControlName="password" autocomplete="new-password" />
                </sv-field>
                <sv-field label="Powtórz nowe hasło" for="confirmPassword" [error]="err(password.controls.confirmPassword)">
                  <input id="confirmPassword" type="password" class="sv-input" formControlName="confirmPassword" autocomplete="new-password" />
                </sv-field>
                <div class="flex flex-wrap items-center justify-end gap-2 md:col-span-2">
                  <span class="mr-auto text-[12.5px] text-ink-muted">Po zmianie wylogujemy Cię z pozostałych urządzeń.</span>
                  <button sv-button variant="secondary" type="button" (click)="cancelPassword()">Anuluj</button>
                  <button sv-button type="submit" [loading]="savingPassword()">Zmień hasło</button>
                </div>
              </form>
            }
          </li>
          @if (methods.value(); as m) {
            @if (google(m) || googleAvailable()) {
              <li class="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <span class="method-icon"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.6 10.6 0 0 0 12 1 11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/></svg></span>
                <span class="min-w-0 flex-1 basis-[200px]">
                  <span class="block text-[13.5px] font-medium text-ink">Google</span>
                  <span class="block truncate text-[12.5px] text-ink-muted">
                    @if (google(m); as g) {{{ g.email }} · połączone {{ g.connectedAt | svDate }}} @else {Niepołączone — logowanie jednym kliknięciem, także na inny adres niż ten konta.}
                  </span>
                </span>
                @if (google(m)) {
                  @if (m.password) {<button sv-button variant="ghost" size="sm" [loading]="googleBusy()" (click)="unlinkGoogle()">Odłącz</button>}
                } @else {
                  <button sv-button variant="secondary" size="sm" [loading]="googleBusy()" (click)="linkGoogle()">Połącz z Google</button>
                }
              </li>
            }
          }
        </ul>
      </sv-acc-card>

      <!-- Two-step verification -->
      <sv-acc-card heading="Weryfikacja dwuetapowa" [description]="mfa.value()?.enabled
          ? 'Przy logowaniu, oprócz hasła lub Google, podajesz kod z aplikacji (np. Google Authenticator, 1Password).'
          : 'Przy logowaniu podasz też kod z aplikacji (np. Google Authenticator, 1Password). Zalecamy — w sklepie są dane Twoich klientów.'">
        @if (!mfa.isLoading() && mfa.value()) {
          <sv-badge card-badge [tone]="mfa.value()?.enabled ? 'success' : 'warning'">{{ mfa.value()?.enabled ? 'Włączona' : 'Wyłączona' }}</sv-badge>
        }
        @if (!mfa.isLoading() && !recoveryCodes()) {
          <div card-actions>
            @if (mfa.value()?.enabled && !disableOpen()) {<button sv-button variant="secondary" size="sm" (click)="disableOpen.set(true)">Wyłącz</button>}
            @if (!mfa.value()?.enabled && !setup()) {<button sv-button size="sm" (click)="startMfa()" [loading]="mfaBusy()">Włącz</button>}
          </div>
        }
        @if (mfaMsg(); as m) {<sv-alert [tone]="m.tone" class="mb-4 block">{{ m.text }}</sv-alert>}
        @if (recoveryCodes(); as codes) {
          <sv-alert tone="warning" heading="Zapisz kody zapasowe">Każdy kod działa jednorazowo, gdy nie masz dostępu do telefonu. Nie pokażemy ich ponownie.</sv-alert>
          <ul class="mt-4 grid grid-cols-2 gap-2 rounded-[10px] border border-line bg-canvas p-4 font-mono text-[13px] text-ink sm:grid-cols-5">
            @for (c of codes; track c) {<li>{{ c }}</li>}
          </ul>
          <div class="mt-4 flex justify-end gap-2">
            <button sv-button variant="secondary" (click)="copyCodes(codes)"><svg [lucideIcon]="icons.copy" />{{ copied() ? 'Skopiowano' : 'Kopiuj kody' }}</button>
            <button sv-button (click)="recoveryCodes.set(null)">Zapisałem kody</button>
          </div>
        } @else if (setup(); as s) {
          <div class="grid gap-6 rounded-[12px] border border-line p-5 md:grid-cols-[auto_minmax(0,1fr)]">
            @if (qr()) {<img [src]="qr()" alt="Kod QR do konfiguracji aplikacji uwierzytelniającej" class="size-40 rounded-[10px] border border-line bg-white" />}
            <div class="text-[13px]">
              <p class="font-medium text-ink">1. Zeskanuj kod QR w aplikacji</p>
              <p class="mt-1 text-ink-muted">Albo wpisz klucz ręcznie:</p>
              <code class="mt-1 inline-block break-all rounded-[8px] border border-line bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink">{{ s.secret }}</code>
              <p class="mt-5 font-medium text-ink">2. Wpisz 6-cyfrowy kod z aplikacji</p>
              <form [formGroup]="confirmForm" (ngSubmit)="confirmMfa()" class="mt-2 flex max-w-sm gap-2" novalidate>
                <label for="confirm-code" class="sr-only">Kod z aplikacji</label>
                <input id="confirm-code" class="sv-input font-mono tracking-[0.2em]" formControlName="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" />
                <button sv-button type="submit" [loading]="mfaBusy()">Włącz</button>
                <button sv-button variant="ghost" type="button" (click)="setup.set(null)">Anuluj</button>
              </form>
            </div>
          </div>
        } @else if (mfa.value()?.enabled) {
          @if (disableOpen()) {
            @if (methods.value()?.password === false) {
              <div class="rounded-[12px] border border-line px-4 py-3 text-[13px] text-ink-soft">
                Wyłączenie wymaga potwierdzenia hasłem. Najpierw ustaw hasło w „Metodach logowania” powyżej.
                <button type="button" class="ml-1 font-medium text-ink underline" (click)="disableOpen.set(false)">Zamknij</button>
              </div>
            } @else {
              <form [formGroup]="disableForm" (ngSubmit)="disableMfa()" class="grid gap-4 rounded-[12px] border border-line p-5 md:grid-cols-2" novalidate>
                <p class="text-[13px] text-ink-soft md:col-span-2">Aby wyłączyć, potwierdź hasłem i kodem z aplikacji (albo kodem zapasowym).</p>
                <sv-field label="Hasło" for="disable-password" [error]="err(disableForm.controls.password)">
                  <input id="disable-password" type="password" class="sv-input" formControlName="password" autocomplete="current-password" />
                </sv-field>
                <sv-field label="Kod z aplikacji" for="disable-code" [error]="err(disableForm.controls.code)">
                  <input id="disable-code" class="sv-input font-mono" formControlName="code" inputmode="numeric" autocomplete="one-time-code" />
                </sv-field>
                <div class="flex justify-end gap-2 md:col-span-2">
                  <button sv-button variant="secondary" type="button" (click)="disableOpen.set(false); disableForm.reset()">Anuluj</button>
                  <button sv-button variant="danger" type="submit" [loading]="mfaBusy()">Wyłącz weryfikację</button>
                </div>
              </form>
            }
          } @else {
            <div class="flex items-center gap-3 rounded-[12px] border border-line px-4 py-3">
              <svg [lucideIcon]="icons.legal" [size]="17" class="shrink-0 text-ink-soft" />
              <span class="min-w-0 flex-1 text-[13px]"><span class="block font-medium text-ink">Kody zapasowe</span>
                <span class="block text-[12.5px] text-ink-muted">Na wypadek utraty telefonu. Każdy działa raz.</span></span>
              <span class="shrink-0 text-[13px] tabular-nums" [class.text-warning-ink]="(mfa.value()?.remainingRecoveryCodes ?? 0) <= 2"
                [class.text-ink-soft]="(mfa.value()?.remainingRecoveryCodes ?? 0) > 2">Pozostało {{ mfa.value()?.remainingRecoveryCodes }} z 10</span>
            </div>
          }
        }
      </sv-acc-card>
    </sv-acc-page>
  `,
  styles: `
    .method-icon { display: flex; width: 2.25rem; height: 2.25rem; flex-shrink: 0; align-items: center; justify-content: center;
      border-radius: 10px; border: 1px solid var(--color-line); color: var(--color-ink-soft); }
  `,
})
export class AccountSecurityPage {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(AccountApi);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly passwordOpen = signal(false);
  protected readonly disableOpen = signal(false);
  protected readonly passwordMsg = signal<Msg>(null);
  protected readonly mfaMsg = signal<Msg>(null);
  protected readonly savingPassword = signal(false);
  protected readonly mfaBusy = signal(false);
  protected readonly setup = signal<TotpSetup | null>(null);
  protected readonly qr = signal<string | null>(null);
  protected readonly recoveryCodes = signal<string[] | null>(null);
  protected readonly copied = signal(false);
  protected readonly mfa = rxResource({ stream: () => this.api.mfaStatus() });
  private readonly auth = inject(AuthApi);
  protected readonly methods = rxResource({ stream: () => this.api.signInMethods() });
  private readonly providers = rxResource({ stream: () => this.auth.providers() });
  protected readonly googleAvailable = computed(() => (this.providers.value() ?? []).includes('google'));
  protected readonly sendingReset = signal(false);
  protected readonly resetSent = signal(false);

  protected readonly googleBusy = signal(false);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  constructor() {
    // Back from Google after "Połącz z Google"
    const result = this.route.snapshot.queryParamMap.get('google');
    if (result === 'polaczono') this.toast.success('Połączono konto Google. Możesz się nim logować.');
    if (result === 'zajete') {
      this.toast.error('To konto Google jest już połączone z innym kontem Sklepoo. Zaloguj się nim, usuń tamto konto w Prywatności i połącz ponownie.');
    }
    if (result) void this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  async linkGoogle(): Promise<void> {
    this.googleBusy.set(true);
    try {
      await firstValueFrom(this.api.startGoogleLink());
      window.location.href = '/api/v1/auth/oauth2/authorization/google';
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.googleBusy.set(false);
    }
  }

  async unlinkGoogle(): Promise<void> {
    this.googleBusy.set(true);
    try {
      await firstValueFrom(this.api.unlinkGoogle());
      this.methods.reload();
      this.toast.success('Odłączono konto Google.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.googleBusy.set(false);
    }
  }

  protected google(m: SignInMethods) {
    return m.providers.find((p) => p.provider === 'GOOGLE') ?? null;
  }

  /** Without a password (Google only): the reset link sets the first one and proves the mailbox. */
  async sendPasswordLink(): Promise<void> {
    const email = this.session.user()?.email;
    if (!email) return;
    this.sendingReset.set(true);
    try {
      await firstValueFrom(this.auth.forgotPassword(email));
      this.resetSent.set(true);
      this.toast.success(`Wysłaliśmy link do ustawienia hasła na ${email}.`);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.sendingReset.set(false);
    }
  }

  protected readonly password = this.fb.group(
    {
      currentPassword: ['', Validators.required],
      password: ['', [Validators.required, Validators.minLength(PASSWORD_MIN_LENGTH), Validators.maxLength(128)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: matchingPasswords() },
  );
  protected readonly confirmForm = this.fb.group({ code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]] });
  protected readonly disableForm = this.fb.group({ password: ['', Validators.required], code: ['', Validators.required] });

  protected err(control: Parameters<typeof controlError>[0]): string | null {
    return controlError(control);
  }

  protected cancelPassword(): void {
    this.password.reset();
    this.passwordMsg.set(null);
    this.passwordOpen.set(false);
  }

  async changePassword(): Promise<void> {
    if (this.password.invalid) return this.password.markAllAsTouched();
    this.savingPassword.set(true);
    this.passwordMsg.set(null);
    const v = this.password.getRawValue();
    try {
      await firstValueFrom(this.api.changePassword(v.currentPassword, v.password));
      this.cancelPassword();
      this.toast.success('Hasło zostało zmienione. Inne sesje zostały wylogowane.');
    } catch (e) {
      this.passwordMsg.set({ tone: 'error', text: ApiError.from(e).message });
    } finally {
      this.savingPassword.set(false);
    }
  }

  async startMfa(): Promise<void> {
    this.mfaBusy.set(true);
    this.mfaMsg.set(null);
    try {
      const setup = await firstValueFrom(this.api.startTotpSetup());
      this.setup.set(setup);
      this.qr.set(await toDataURL(setup.otpauthUri, { margin: 1, width: 352 }));
    } catch (e) {
      this.mfaMsg.set({ tone: 'error', text: ApiError.from(e).message });
    } finally {
      this.mfaBusy.set(false);
    }
  }

  async confirmMfa(): Promise<void> {
    if (this.confirmForm.invalid) return this.confirmForm.markAllAsTouched();
    this.mfaBusy.set(true);
    this.mfaMsg.set(null);
    try {
      const { recoveryCodes } = await firstValueFrom(this.api.confirmTotp(this.confirmForm.controls.code.value));
      this.recoveryCodes.set(recoveryCodes);
      this.setup.set(null);
      this.confirmForm.reset();
      this.mfa.reload();
      await this.session.refresh();
    } catch (e) {
      this.mfaMsg.set({ tone: 'error', text: ApiError.from(e).message });
    } finally {
      this.mfaBusy.set(false);
    }
  }

  async disableMfa(): Promise<void> {
    if (this.disableForm.invalid) return this.disableForm.markAllAsTouched();
    this.mfaBusy.set(true);
    this.mfaMsg.set(null);
    const v = this.disableForm.getRawValue();
    try {
      await firstValueFrom(this.api.disableMfa(v.password, v.code.trim()));
      this.disableForm.reset();
      this.disableOpen.set(false);
      this.mfa.reload();
      await this.session.refresh();
      this.mfaMsg.set({ tone: 'success', text: 'Weryfikacja dwuetapowa została wyłączona.' });
    } catch (e) {
      this.mfaMsg.set({ tone: 'error', text: ApiError.from(e).message });
    } finally {
      this.mfaBusy.set(false);
    }
  }

  async copyCodes(codes: string[]): Promise<void> {
    await navigator.clipboard.writeText(codes.join('\n'));
    this.copied.set(true);
  }
}
