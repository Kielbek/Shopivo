import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiError, AuthApi, SessionStore, safeReturnUrl } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, FieldComponent, PasswordRevealComponent, controlError } from '@shopivo/shared-ui';
import { catchError, firstValueFrom, of } from 'rxjs';

const OAUTH_ERRORS: Record<string, string> = {
  oauth: 'Logowanie przez Google nie powiodło się. Spróbuj ponownie.',
  'oauth-email': 'Konto Google nie ma potwierdzonego adresu e-mail.',
  'oauth-wylaczone': 'Logowanie przez Google jest teraz niedostępne. Zaloguj się adresem e-mail i hasłem.',
  'konto-zablokowane': 'Konto zostało zablokowane. Skontaktuj się z pomocą techniczną.',
};

@Component({
  selector: 'sv-login-page',
  imports: [ReactiveFormsModule, RouterLink, AlertComponent, ButtonComponent, FieldComponent, PasswordRevealComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Witaj ponownie.</h1>
    <p>Zaloguj się, aby zarządzać swoim sklepem.</p>

    @if (providers().includes('google')) {
      <a class="mt-7 flex h-[50px] w-full items-center justify-center gap-3 rounded-full border border-[#d5d5d5] bg-white text-[14px] font-semibold text-[#161616]
        transition-colors hover:bg-[#f6f6f6]" href="/api/v1/auth/oauth2/authorization/google">
        <svg viewBox="0 0 24 24" class="size-[19px]" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.6 10.6 0 0 0 12 1 11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/></svg>
        Zaloguj się przez Google
      </a>
      <div class="my-6 flex items-center gap-3.5 text-[12px] text-[#777]"><span class="h-px flex-1 bg-[#e8e8e8]"></span>lub użyj adresu e-mail<span class="h-px flex-1 bg-[#e8e8e8]"></span></div>
    } @else {
      <div class="mt-7"></div>
    }

    @if (blad() && oauthError(blad()!); as message) {<sv-alert tone="error" class="mb-5">{{ message }}</sv-alert>}
    @if (error(); as e) {
      <sv-alert tone="error" class="mb-5">
        {{ e.message }}
        @if (e.code === 'EMAIL_NOT_VERIFIED') {
          <button type="button" class="sv-link ml-1" (click)="resend()" [disabled]="resent()">{{ resent() ? 'Wysłano ponownie.' : 'Wyślij link ponownie' }}</button>
        }
      </sv-alert>
    }

    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <sv-field label="Adres e-mail" for="email" [error]="err('email')">
        <input id="email" type="email" class="sv-input sv-input-outline" formControlName="email" autocomplete="username" placeholder="ty@twojsklep.pl"
          [attr.aria-invalid]="!!err('email')" />
      </sv-field>
      <div class="mt-[18px]">
        <label class="sv-label" for="password">Hasło</label>
        <div class="relative mt-1.5">
          <input #pw id="password" type="password" class="sv-input sv-input-outline !pr-[70px]" formControlName="password" autocomplete="current-password"
            placeholder="Wpisz hasło" [attr.aria-invalid]="!!err('password')" [attr.aria-describedby]="err('password') ? 'password-error' : null" />
          <sv-password-reveal [input]="pw" [label]="true" />
        </div>
        @if (err('password'); as e) {<p id="password-error" class="mt-1.5 text-[12px] text-danger-ink">{{ e }}</p>}
      </div>
      <div class="mt-[18px] flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px]">
        <label class="flex items-center gap-2.5 text-[#555]">
          <input type="checkbox" formControlName="rememberMe" class="sv-checkbox" />Nie wylogowuj mnie
        </label>
        <a routerLink="/przypomnij-haslo" class="text-[#161616] underline-offset-4 hover:underline">Nie pamiętasz hasła?</a>
      </div>
      <button sv-button type="submit" class="mt-[22px]" [block]="true" size="lg" [loading]="submitting()">Zaloguj się <span aria-hidden="true">→</span></button>
    </form>
    <p class="mt-6 text-center text-[14px] text-[#626262]">Nie masz konta? <a routerLink="/rejestracja" class="font-semibold text-[#111] underline underline-offset-4">Załóż sklep</a></p>
  `,
})
export class LoginPage {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(AuthApi);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);

  readonly powrot = input<string>();
  readonly blad = input<string>();

  protected readonly providers = toSignal(this.api.providers().pipe(catchError(() => of<string[]>([]))), {
    initialValue: [] as string[],
  });
  protected readonly submitting = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly resent = signal(false);

  protected readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    rememberMe: [false],
  });

  protected err(name: 'email' | 'password'): string | null {
    return controlError(this.form.controls[name]);
  }

  protected oauthError(code: string): string | null {
    return OAUTH_ERRORS[code] ?? null;
  }

  async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    const { email, password, rememberMe } = this.form.getRawValue();
    try {
      const result = await firstValueFrom(this.api.login(email, password, rememberMe));
      await this.session.refresh();
      const target = safeReturnUrl(this.powrot());
      if (result.mfaRequired) {
        await this.router.navigate(['/logowanie/weryfikacja'], { queryParams: { powrot: target } });
      } else {
        await this.router.navigateByUrl(target);
      }
    } catch (e) {
      this.error.set(ApiError.from(e));
      this.form.controls.password.reset();
    } finally {
      this.submitting.set(false);
    }
  }

  async resend(): Promise<void> {
    try {
      await firstValueFrom(this.api.resendVerification(this.form.controls.email.value));
      this.resent.set(true);
    } catch (e) {
      this.error.set(ApiError.from(e));
    }
  }
}
