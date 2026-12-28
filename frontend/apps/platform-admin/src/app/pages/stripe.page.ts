import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { AdminStripeApi, ApiError, SessionStore, StripePlatformSettings } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, FieldComponent, LoadingComponent,
  PageHeaderComponent, ToastService, icons, rxResource, ConfirmService } from '@shopivo/shared-ui';
import { Observable, firstValueFrom } from 'rxjs';

/**
 * Stripe Connect of the platform: the admin pastes the secret key, Sklepoo checks it with Stripe, stores it encrypted and
 * registers the Connect webhook itself through the Stripe API. Without a public API address payments are confirmed by
 * asking Stripe for the Checkout Session status instead.
 */
@Component({
  selector: 'sv-admin-stripe',
  imports: [FormsModule, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent,
    FieldComponent, LoadingComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Stripe"
      description="Konto Stripe platformy, przez które sklepy przyjmują płatności (Stripe Connect). Klucz tajny jest szyfrowany i nigdy nie jest wyświetlany." />

    @if (!isAdmin) {
      <sv-alert tone="info" class="mt-6">Zmiany może wprowadzać tylko administrator platformy.</sv-alert>
    }

    @if (settings.isLoading() && !settings.value()) {
      <sv-loading />
    } @else if (settings.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać ustawień.</sv-alert>
    } @else if (settings.value(); as s) {
      <div class="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <div class="space-y-4">
          <sv-card heading="Klucz API" subheading="Stripe → Developers → API keys → Secret key (sk_test_… w trybie testowym, sk_live_… na produkcji).">
            <div card-actions class="flex items-center gap-1.5">
              @if (s.configured) {
                <sv-badge [tone]="s.testMode ? 'warning' : 'success'">{{ s.testMode ? 'Tryb testowy' : 'Tryb produkcyjny' }}</sv-badge>
              } @else {
                <sv-badge>Nieskonfigurowane</sv-badge>
              }
            </div>
            @if (s.source === 'environment') {
              <sv-alert tone="info" class="mb-4">Teraz działają klucze ze zmiennych środowiskowych serwera (SHOPIVO_STRIPE_SECRET_KEY). Zapisanie klucza tutaj zastąpi je.</sv-alert>
            }
            <form class="space-y-4" (ngSubmit)="save()">
              <sv-field label="Klucz tajny (Secret key)" for="stripe-key"
                [hint]="s.source === 'panel' ? 'Zostaw puste, aby zachować zapisany klucz i zmienić tylko prowizję.' : 'Sklepoo sprawdzi klucz w Stripe przed zapisaniem.'">
                <input class="sv-input" id="stripe-key" name="secretKey" type="password" autocomplete="new-password" spellcheck="false"
                  [disabled]="!isAdmin" [(ngModel)]="secretKey"
                  [placeholder]="s.source === 'panel' && s.keyHint ? s.keyHint + ' — wpisz, aby zmienić' : 'sk_test_…'" />
              </sv-field>
              <sv-field label="Prowizja platformy od płatności (%)" for="stripe-fee" hint="Pobierana przez Stripe od każdej płatności w sklepie i przekazywana na konto platformy. 0–20%.">
                <input class="sv-input max-w-40" id="stripe-fee" name="fee" type="number" min="0" max="20" step="0.01"
                  [disabled]="!isAdmin" [(ngModel)]="feePercent" />
              </sv-field>
              @if (s.updatedAt) {
                <p class="text-[12px] text-ink-muted">Ostatnia zmiana: {{ s.updatedAt | svDate }}</p>
              }
              @if (isAdmin) {
                <div class="flex flex-wrap gap-2 border-t border-line pt-4">
                  <button sv-button type="submit" size="sm" [loading]="busy()">Sprawdź i zapisz</button>
                  <a sv-button variant="ghost" size="sm" href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noopener noreferrer">
                    Otwórz klucze w Stripe
                  </a>
                  @if (s.source === 'panel') {
                    <button sv-button type="button" size="sm" variant="ghost" class="ml-auto" (click)="remove()" [disabled]="busy()">Usuń klucz z panelu</button>
                  }
                </div>
              }
            </form>
          </sv-card>

          <sv-card heading="Webhook" subheading="Stripe powiadamia Sklepoo o płatnościach i zmianach kont sklepów.">
            <div card-actions>
              @switch (s.webhook) {
                @case ('AUTO') { <sv-badge tone="success">Założony automatycznie</sv-badge> }
                @case ('ENVIRONMENT') { <sv-badge tone="success">Z konfiguracji serwera</sv-badge> }
                @default { <sv-badge>Brak</sv-badge> }
              }
            </div>
            @if (s.webhook === 'AUTO') {
              <p class="text-[13px] text-ink">Sklepoo założyło w Stripe webhook typu Connect i zapisało jego sekret. Nic nie trzeba kopiować.</p>
            } @else if (!s.apiPublic) {
              <p class="text-[13px] leading-relaxed text-ink">
                Adres API nie jest dostępny z internetu (np. środowisko lokalne), więc Stripe nie może wysyłać powiadomień.
                Płatności i tak działają: po powrocie klienta ze Stripe i co 2 minuty Sklepoo samo pyta Stripe o status płatności,
                a status konta sklepu odświeża się po powrocie z weryfikacji.
              </p>
            } @else {
              <p class="text-[13px] text-ink">Webhooka jeszcze nie ma. Załóż go jednym kliknięciem — Sklepoo zrobi to przez API Stripe.</p>
            }
            <div class="mt-4">
              <p class="text-[12px] font-medium text-ink-muted">Adres webhooka</p>
              <div class="mt-1 flex items-center gap-2">
                <code class="min-w-0 flex-1 truncate rounded-lg border border-line bg-canvas px-3 py-2 text-[12.5px]">{{ s.webhookUrl ?? s.expectedWebhookUrl }}</code>
                <button sv-button type="button" size="sm" variant="secondary" (click)="copy(s.webhookUrl ?? s.expectedWebhookUrl)" aria-label="Kopiuj adres webhooka">
                  <svg [lucideIcon]="icons.copy" [size]="14" />Kopiuj
                </button>
              </div>
            </div>
            @if (isAdmin && s.source === 'panel' && s.apiPublic) {
              <div class="mt-4 border-t border-line pt-4">
                <button sv-button type="button" size="sm" variant="secondary" (click)="registerWebhook()" [loading]="busy()">
                  {{ s.webhook === 'AUTO' ? 'Załóż webhook ponownie' : 'Załóż webhook' }}
                </button>
              </div>
            }
          </sv-card>
        </div>

        <sv-card heading="Stan" subheading="Konto Stripe, z którym łączą się sklepy.">
          <dl class="divide-y divide-line text-[13px]">
            <div class="flex justify-between gap-4 py-2.5">
              <dt class="text-ink-muted">Źródło kluczy</dt>
              <dd class="text-right text-ink">{{ s.source === 'panel' ? 'Panel administratora' : s.source === 'environment' ? 'Zmienne środowiskowe' : 'Brak' }}</dd>
            </div>
            @if (s.keyHint) {
              <div class="flex justify-between gap-4 py-2.5">
                <dt class="text-ink-muted">Klucz</dt>
                <dd class="text-right font-mono text-[12.5px] text-ink">{{ s.keyHint }}</dd>
              </div>
            }
            @if (s.accountId) {
              <div class="flex justify-between gap-4 py-2.5">
                <dt class="text-ink-muted">Konto Stripe</dt>
                <dd class="text-right text-ink">{{ s.accountName || '—' }} <span class="block font-mono text-[12px] text-ink-muted">{{ s.accountId }}</span></dd>
              </div>
            }
            <div class="flex justify-between gap-4 py-2.5">
              <dt class="text-ink-muted">Prowizja platformy</dt>
              <dd class="text-right text-ink">{{ s.applicationFeeBps / 100 }}%</dd>
            </div>
            <div class="flex justify-between gap-4 py-2.5">
              <dt class="text-ink-muted">Połączone sklepy</dt>
              <dd class="text-right text-ink">{{ s.connectedStores }}</dd>
            </div>
          </dl>
          <div class="mt-5 rounded-lg border border-line bg-canvas p-4 text-[12.5px] leading-relaxed text-ink-muted">
            <p class="font-medium text-ink">Jak zacząć</p>
            <ol class="mt-2 list-decimal space-y-1.5 pl-5">
              <li>W Stripe włącz Connect (Settings → Connect) i wybierz konta typu „Standard”/pełny dashboard.</li>
              <li>Skopiuj Secret key z Developers → API keys i wklej go obok.</li>
              <li>Sprzedawcy łączą swoje konta w panelu sklepu: Integracje → Stripe → Połącz.</li>
            </ol>
            <p class="mt-2">Zmiana klucza na inne konto Stripe (albo z testowego na produkcyjny) odłącza sklepy połączone z poprzednim kontem — będą musiały połączyć się ponownie.</p>
          </div>
        </sv-card>
      </div>
    }
  `,
})
export class StripePage {
  private readonly api = inject(AdminStripeApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly isAdmin = inject(SessionStore).user()?.platformRole === 'PLATFORM_ADMIN';

  protected readonly settings = rxResource({ stream: () => this.api.settings() });
  protected readonly busy = signal(false);
  protected secretKey = '';
  protected feePercent = 0;

  constructor() {
    effect(() => {
      const s = this.settings.value();
      if (s) this.reset(s);
    });
  }

  private reset(s: StripePlatformSettings): void {
    this.secretKey = '';
    this.feePercent = s.applicationFeeBps / 100;
  }

  protected async save(): Promise<void> {
    const key = this.secretKey.trim();
    const fee = Math.round(Number(this.feePercent) * 100);
    const done = await this.run(() => this.api.save(key, fee, false), true);
    if (done === 'STRIPE_ACCOUNT_CHANGE') {
      const n = this.settings.value()?.connectedStores ?? 0;
      if (!(await this.confirm.ask({ title: 'Zmienić konto Stripe?', message: `Ten klucz należy do innego konta Stripe (albo innego trybu). ${n} połączonych sklepów zostanie odłączonych i będą musiały połączyć się ponownie.`, confirmLabel: 'Zmień konto', danger: true }))) return;
      await this.run(() => this.api.save(key, fee, true));
    }
  }

  protected registerWebhook(): Promise<unknown> {
    return this.run(() => this.api.registerWebhook());
  }

  protected async remove(): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Usunąć klucz Stripe?', message: 'Webhook założony przez Sklepoo zostanie usunięty. Jeśli serwer ma klucze w zmiennych środowiskowych, zaczną działać one.', confirmLabel: 'Usuń klucz', danger: true }))) return;
    await this.run(() => this.api.remove());
  }

  /** Runs a call; returns the error code when `passAccountChange` and Stripe account changed, so the caller can confirm. */
  private async run(call: () => Observable<StripePlatformSettings>, passAccountChange = false): Promise<string | void> {
    this.busy.set(true);
    try {
      const s = await firstValueFrom(call());
      this.settings.set(s);
      this.reset(s);
      this.toast.success('Zapisano.');
    } catch (e) {
      const err = ApiError.from(e);
      if (passAccountChange && err.code === 'STRIPE_ACCOUNT_CHANGE') return err.code;
      // The key may be saved even though the webhook failed: show the current state
      if (err.code === 'STRIPE_WEBHOOK_FAILED') this.settings.reload();
      this.toast.error(err.message);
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
