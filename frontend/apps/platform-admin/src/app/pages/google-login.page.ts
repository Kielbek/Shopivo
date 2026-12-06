import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { AdminLoginProvidersApi, ApiError, GoogleLoginSettings, SessionStore } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, FieldComponent, LoadingComponent,
  PageHeaderComponent, ToastService, icons,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';

/**
 * "Zaloguj się przez Google" for merchants: the platform's Google OAuth client. The secret is stored encrypted and never
 * shown; an empty secret field keeps the saved one. The change applies to the next login, without a restart.
 */
@Component({
  selector: 'sv-admin-google-login',
  imports: [FormsModule, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent,
    FieldComponent, LoadingComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Logowanie przez Google"
      description="Przycisk „Zaloguj się przez Google” i „Załóż konto przez Google” w panelu sprzedawcy. Sekret klienta jest szyfrowany i nigdy nie jest wyświetlany." />

    @if (!isAdmin) {
      <sv-alert tone="info" class="mt-6">Zmiany może wprowadzać tylko administrator platformy.</sv-alert>
    }

    @if (settings.isLoading() && !settings.value()) {
      <sv-loading />
    } @else if (settings.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać ustawień.</sv-alert>
    } @else if (settings.value(); as s) {
      <div class="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <sv-card heading="Klient OAuth Google" subheading="Dane z Google Cloud Console → Interfejsy API i usługi → Dane logowania.">
          <div card-actions class="flex items-center gap-1.5">
            @if (s.enabled && s.secretConfigured && s.clientId) {<sv-badge tone="success">Włączone</sv-badge>}
            @else {<sv-badge>Wyłączone</sv-badge>}
          </div>
          @if (s.source === 'environment') {
            <sv-alert tone="info" class="mb-4">Teraz działa klient ustawiony w zmiennych środowiskowych serwera (GOOGLE_CLIENT_ID). Zapisanie tutaj zastąpi go konfiguracją z panelu.</sv-alert>
          }
          <form class="space-y-4" (ngSubmit)="save()">
            <label class="flex items-center gap-2.5 text-[13px] text-ink">
              <input type="checkbox" role="switch" class="sv-switch" name="enabled" [(ngModel)]="enabled" [disabled]="!isAdmin" />
              Pokazuj logowanie przez Google w panelu sprzedawcy
            </label>
            <sv-field label="Identyfikator klienta (Client ID)" for="client-id" hint="Kończy się na .apps.googleusercontent.com">
              <input class="sv-input" id="client-id" name="clientId" autocomplete="off" spellcheck="false" [disabled]="!isAdmin"
                [(ngModel)]="clientId" placeholder="123456789-abc.apps.googleusercontent.com" />
            </sv-field>
            <sv-field label="Sekret klienta (Client secret)" for="client-secret"
              [hint]="s.secretConfigured && s.source === 'panel' ? 'Zostaw puste, aby zachować zapisany sekret.' : undefined">
              <input class="sv-input" id="client-secret" name="clientSecret" type="password" autocomplete="new-password" [disabled]="!isAdmin"
                [(ngModel)]="clientSecret" [placeholder]="s.secretConfigured && s.source === 'panel' ? '•••••• zapisany — wpisz, aby zmienić' : 'GOCSPX-…'" />
            </sv-field>
            @if (s.updatedAt) {
              <p class="text-[12px] text-ink-muted">Ostatnia zmiana: {{ s.updatedAt | svDate }}</p>
            }
            @if (isAdmin) {
              <div class="flex flex-wrap gap-2 border-t border-line pt-4">
                <button sv-button type="submit" size="sm" [loading]="busy()">Zapisz</button>
                <a sv-button variant="ghost" size="sm" href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer">
                  Otwórz Google Cloud Console
                </a>
              </div>
            }
          </form>
        </sv-card>

        <sv-card heading="Jak utworzyć klienta" subheading="Jednorazowo, w projekcie Google Cloud firmy.">
          <ol class="list-decimal space-y-2.5 pl-5 text-[13px] leading-relaxed text-ink">
            <li>W Google Cloud Console utwórz projekt (lub wybierz istniejący).</li>
            <li>W „Ekranie zgody OAuth” (Google Auth Platform → Branding) wpisz nazwę aplikacji, e-mail pomocy, adres strony i linki do regulaminu oraz polityki prywatności. Typ odbiorców: zewnętrzni.</li>
            <li>Zakresy: tylko <b>openid</b>, <b>email</b> i <b>profile</b> — nie wymagają weryfikacji aplikacji przez Google.</li>
            <li>W „Danych logowania” utwórz <b>Identyfikator klienta OAuth</b> typu <b>Aplikacja internetowa</b>.</li>
            <li>Wklej poniższy adres przekierowania, a potem skopiuj Client ID i Client secret do formularza obok.</li>
            <li>Opublikuj aplikację (status „W produkcji”), żeby mogli logować się wszyscy, a nie tylko użytkownicy testowi.</li>
          </ol>
          <div class="mt-5 space-y-3">
            @for (row of [{ label: 'Autoryzowany identyfikator URI przekierowania', value: s.redirectUri }]; track row.label) {
              <div>
                <p class="text-[12px] font-medium text-ink-muted">{{ row.label }}</p>
                <div class="mt-1 flex items-center gap-2">
                  <code class="min-w-0 flex-1 truncate rounded-lg border border-line bg-canvas px-3 py-2 text-[12.5px]">{{ row.value }}</code>
                  <button sv-button type="button" size="sm" variant="secondary" (click)="copy(row.value)" [attr.aria-label]="'Kopiuj: ' + row.label">
                    <svg [lucideIcon]="icons.copy" [size]="14" />Kopiuj
                  </button>
                </div>
              </div>
            }
          </div>
          <p class="mt-4 text-[12px] text-ink-muted">
            Logować mogą się tylko konta Google z potwierdzonym adresem e-mail. Konto o tym samym adresie zostaje połączone z Google;
            nowy adres zakłada konto sprzedawcy. Gdy konto ma włączoną weryfikację dwuetapową, po Google panel i tak poprosi o kod.
          </p>
        </sv-card>
      </div>
    }
  `,
})
export class GoogleLoginPage {
  private readonly api = inject(AdminLoginProvidersApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly isAdmin = inject(SessionStore).user()?.platformRole === 'PLATFORM_ADMIN';

  protected readonly settings = rxResource({ stream: () => this.api.google() });
  protected readonly busy = signal(false);
  protected enabled = false;
  protected clientId = '';
  protected clientSecret = '';

  constructor() {
    effect(() => {
      const s = this.settings.value();
      if (s) this.reset(s);
    });
  }

  private reset(s: GoogleLoginSettings): void {
    this.enabled = s.enabled;
    this.clientId = s.clientId ?? '';
    this.clientSecret = '';
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    try {
      const saved = await firstValueFrom(this.api.saveGoogle(this.enabled, this.clientId, this.clientSecret));
      this.settings.set(saved);
      this.reset(saved);
      this.toast.success(saved.enabled ? 'Zapisano. Logowanie przez Google jest włączone.' : 'Zapisano. Logowanie przez Google jest wyłączone.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async copy(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.toast.success('Skopiowano.');
    } catch {
      this.toast.error('Nie udało się skopiować — zaznacz adres i skopiuj ręcznie.');
    }
  }
}
