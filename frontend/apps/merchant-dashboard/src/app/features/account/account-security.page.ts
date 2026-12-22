import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AccountApi, ApiError, SessionStore } from '@shopivo/api-client';
import { TotpSetup } from '@shopivo/shared-models';
import { AlertComponent, BadgeComponent, ButtonComponent, FieldComponent, ToastService, controlError, icons, rxResource } from '@shopivo/shared-ui';
import { LucideDynamicIcon } from '@lucide/angular';
import { toDataURL } from 'qrcode';
import { firstValueFrom } from 'rxjs';
import { PASSWORD_MIN_LENGTH, matchingPasswords } from '../../shared/validators';

type Msg = { tone: 'success' | 'error'; text: string } | null;

@Component({
  selector: 'sv-account-security',
  imports: [ReactiveFormsModule, LucideDynamicIcon, FieldComponent, AlertComponent, BadgeComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
                    <section aria-labelledby="h-security">
            <h2 id="h-security" class="acc-h">Bezpieczeństwo</h2>
            <p class="acc-p">Hasło i weryfikacja dwuetapowa chronią dostęp do sklepów, zamówień i danych klientów.</p>
            @if (!mfa.isLoading() && !mfa.value()?.enabled && !setup() && !recoveryCodes()) {
              <div class="mt-3 flex flex-wrap items-center gap-3 rounded-[14px] bg-[#FFF6E5] px-4 py-3 text-[13px] text-warning-ink">
                <svg [lucideIcon]="icons.shield" [size]="18" class="shrink-0" />
                <span class="min-w-0 flex-1">Włącz weryfikację dwuetapową — samo hasło to za mało, gdy masz dostęp do danych klientów.</span>
                <button sv-button size="sm" (click)="startMfa()" [loading]="mfaBusy()">Włącz teraz</button>
              </div>
            }
            <div class="sv-card mt-3 divide-y divide-line overflow-hidden p-0">
              <!-- Password -->
              <div>
                <div class="settings-item cursor-default">
                  <svg [lucideIcon]="icons.lock" [size]="17" class="text-ink-soft" />
                  <span class="min-w-0 flex-1"><span class="block">Hasło</span>
                    <span class="block text-[12.5px] text-ink-muted">Po zmianie wylogujemy Cię z pozostałych urządzeń.</span></span>
                  @if (!passwordOpen()) {<button sv-button variant="tonal" size="sm" (click)="passwordOpen.set(true)">Zmień hasło</button>}
                </div>
                @if (passwordOpen()) {
                  <form [formGroup]="password" (ngSubmit)="changePassword()" class="grid gap-4 bg-[#FAFBF9] px-5 pb-5 pt-1 md:grid-cols-2" novalidate>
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
                    <div class="flex justify-end gap-2 md:col-span-2">
                      <button sv-button variant="secondary" type="button" (click)="cancelPassword()">Anuluj</button>
                      <button sv-button type="submit" [loading]="savingPassword()">Zmień hasło</button>
                    </div>
                  </form>
                }
              </div>

              <!-- Two-step verification -->
              <div>
                <div class="settings-item cursor-default">
                  <svg [lucideIcon]="icons.shieldCheck" [size]="17" class="text-ink-soft" />
                  <span class="min-w-0 flex-1"><span class="block">Weryfikacja dwuetapowa</span>
                    <span class="block text-[12.5px] text-ink-muted">{{ mfa.value()?.enabled ? 'Włączona — ' : '' }}kod z aplikacji (np. Google Authenticator, 1Password) przy logowaniu.</span></span>
                  @if (!mfa.isLoading() && !recoveryCodes()) {
                    <sv-badge class="hidden sm:inline-flex" [tone]="mfa.value()?.enabled ? 'success' : 'warning'">{{ mfa.value()?.enabled ? 'Włączona' : 'Wyłączona' }}</sv-badge>
                    @if (mfa.value()?.enabled && !disableOpen()) {<button sv-button variant="tonal" size="sm" (click)="disableOpen.set(true)">Wyłącz</button>}
                    @if (!mfa.value()?.enabled && !setup()) {<button sv-button variant="tonal" size="sm" (click)="startMfa()" [loading]="mfaBusy()">Skonfiguruj</button>}
                  }
                </div>
                @if (mfaMsg(); as m) {<div class="px-5 pb-4"><sv-alert [tone]="m.tone">{{ m.text }}</sv-alert></div>}
                @if (recoveryCodes(); as codes) {
                  <div class="bg-[#FAFBF9] px-5 pb-5 pt-1">
                    <sv-alert tone="warning" heading="Zapisz kody zapasowe">Każdy kod działa jednorazowo, gdy nie masz dostępu do telefonu. Nie pokażemy ich ponownie.</sv-alert>
                    <ul class="mt-4 grid grid-cols-2 gap-2 rounded-[10px] border border-line bg-white p-4 font-mono text-[13px] text-ink sm:grid-cols-5">
                      @for (c of codes; track c) {<li>{{ c }}</li>}
                    </ul>
                    <div class="mt-4 flex justify-end gap-2">
                      <button sv-button variant="secondary" (click)="copyCodes(codes)"><svg [lucideIcon]="icons.copy" />{{ copied() ? 'Skopiowano' : 'Kopiuj kody' }}</button>
                      <button sv-button (click)="recoveryCodes.set(null)">Zapisałem kody</button>
                    </div>
                  </div>
                } @else if (setup(); as s) {
                  <div class="grid gap-6 bg-[#FAFBF9] px-5 pb-5 pt-1 md:grid-cols-[auto_minmax(0,1fr)]">
                    @if (qr()) {<img [src]="qr()" alt="Kod QR do konfiguracji aplikacji uwierzytelniającej" class="size-40 rounded-[10px] border border-line bg-white" />}
                    <div class="text-[13px]">
                      <p class="font-medium text-ink">1. Zeskanuj kod QR w aplikacji</p>
                      <p class="mt-1 text-ink-muted">Albo wpisz klucz ręcznie:</p>
                      <code class="mt-1 inline-block break-all rounded-[8px] border border-line bg-white px-2.5 py-1.5 font-mono text-[12px] text-ink">{{ s.secret }}</code>
                      <p class="mt-5 font-medium text-ink">2. Wpisz 6-cyfrowy kod z aplikacji</p>
                      <form [formGroup]="confirmForm" (ngSubmit)="confirmMfa()" class="mt-2 flex max-w-sm gap-2" novalidate>
                        <label for="confirm-code" class="sr-only">Kod z aplikacji</label>
                        <input id="confirm-code" class="sv-input font-mono tracking-[0.2em]" formControlName="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" />
                        <button sv-button type="submit" [loading]="mfaBusy()">Włącz</button>
                        <button sv-button variant="ghost" type="button" (click)="setup.set(null)">Anuluj</button>
                      </form>
                    </div>
                  </div>
                } @else if (mfa.value()?.enabled && disableOpen()) {
                  <form [formGroup]="disableForm" (ngSubmit)="disableMfa()" class="grid gap-4 bg-[#FAFBF9] px-5 pb-5 pt-1 md:grid-cols-2" novalidate>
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
              </div>

              @if (mfa.value()?.enabled) {
                <div class="settings-item cursor-default">
                  <svg [lucideIcon]="icons.legal" [size]="17" class="text-ink-soft" />
                  <span class="min-w-0 flex-1"><span class="block">Kody zapasowe</span>
                    <span class="block text-[12.5px] text-ink-muted">Na wypadek utraty telefonu. Każdy działa raz.</span></span>
                  <span class="settings-pill" [class.!bg-[#FFF0D6]]="(mfa.value()?.remainingRecoveryCodes ?? 0) <= 2">Pozostało: {{ mfa.value()?.remainingRecoveryCodes }}</span>
                </div>
              }
            </div>
          </section>

  `,
  styles: `
    .acc-h { font-size: 17px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-ink); }
    .acc-p { margin-top: 0.2rem; font-size: 13px; line-height: 1.55; color: var(--color-ink-soft); }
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
