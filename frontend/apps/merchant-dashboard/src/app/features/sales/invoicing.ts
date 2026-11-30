import { ChangeDetectionStrategy, Component, effect, inject, signal, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ApiError, InvoicingApi, InvoicingSettings } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, DialogComponent, FieldComponent, LoadingComponent, ToastService } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { BrandLogoComponent } from './brand-logo';
import { StoreContext } from '../store/store-context';

/**
 * Invoices through the merchant's Fakturownia account: issued by themselves when an order is paid (cash on delivery:
 * when completed) or by hand from the order, optionally sent to the customer by Fakturownia. The token is write-only.
 */
@Component({
  selector: 'sv-invoicing',
  imports: [BrandLogoComponent, FormsModule, FieldComponent, ButtonComponent, AlertComponent, LoadingComponent, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [class.mt-7]="heading()" id="faktury" [attr.aria-labelledby]="heading() ? 'inv-h' : null">
      @if (heading()) {
      <h2 id="inv-h" class="text-[14.5px] font-semibold text-ink">Faktury do zamówień — Fakturownia</h2>
      <p class="mt-0.5 max-w-2xl text-[13px] text-ink-soft">Faktury VAT wystawiają się same w Twoim koncie Fakturowni, gdy zamówienie zostanie opłacone,
        i trafiają do klienta e-mailem. Do każdego zamówienia najwyżej jedna faktura. KSeF obsługuje Fakturownia, jeśli masz go tam włączonego.</p>
      }

      @if (settings.isLoading() && !settings.value()) {
        <div class="mt-3"><sv-loading variant="form" /></div>
      } @else if (settings.error()) {
        <sv-alert tone="error" class="mt-3">Nie udało się wczytać ustawień faktur.</sv-alert>
      } @else if (settings.value(); as s) {
        <div class="sv-card mt-3 p-5">
          <div class="flex flex-wrap items-center gap-3">
            @if (heading()) {<sv-brand-logo brand="fakturownia" name="Fakturownia" class="h-10 w-24" />}
            <p class="flex-1 text-[14px] font-semibold text-ink">{{ heading() ? 'Fakturownia' : 'Połączenie' }}
              <span class="settings-pill ml-1" [class]="s.connected ? '!bg-success-soft !text-success-ink' : ''">{{ s.connected ? 'Połączono · wystawiono ' + s.issued : 'Nie połączono' }}</span></p>
          </div>
          @if (!s.connected) {
            <details class="mt-4 rounded-[10px] border border-line px-4 py-3 text-[13px] text-ink-soft" open>
              <summary class="cursor-pointer font-semibold text-ink">Jak połączyć (2 minuty)</summary>
              <ol class="mt-3 list-decimal space-y-1.5 pl-5">
                <li>Zaloguj się w Fakturowni. Adres konta to np. <b>mojafirma</b>.fakturownia.pl — wpisz poniżej pierwszą część.</li>
                <li>W <b>Ustawienia → Ustawienia konta → Integracja</b> skopiuj <b>Kod autoryzacyjny API</b>.</li>
                <li>Wklej go poniżej. Zapiszemy go zaszyfrowany i nigdy nie pokażemy.</li>
              </ol>
            </details>
          }
          <form class="mt-4 grid gap-4 sm:grid-cols-2" (ngSubmit)="save(s)">
            <fieldset class="contents" [disabled]="!canWrite">
              <sv-field label="Adres konta" for="inv-domain" hint="Np. mojafirma — z adresu mojafirma.fakturownia.pl.">
                <input id="inv-domain" name="domain" class="sv-input" autocomplete="off" maxlength="120" [ngModel]="domain()" (ngModelChange)="domain.set($event)" />
              </sv-field>
              <sv-field label="Token API" for="inv-token" [hint]="s.connected ? 'Zapisany — zostaw puste, aby nie zmieniać.' : 'Kod autoryzacyjny API z Fakturowni.'">
                <input id="inv-token" name="token" type="password" class="sv-input" autocomplete="new-password" maxlength="200"
                  [placeholder]="s.connected ? '••••••••••••' : ''" [ngModel]="token()" (ngModelChange)="token.set($event)" />
              </sv-field>
              <sv-field label="Kiedy wystawiać" for="inv-mode">
                <select id="inv-mode" name="mode" class="sv-input" [ngModel]="mode()" (ngModelChange)="mode.set($event)">
                  <option value="AUTO">Automatycznie po opłaceniu (pobranie: po realizacji)</option>
                  <option value="MANUAL">Tylko ręcznie, przyciskiem w zamówieniu</option>
                </select>
              </sv-field>
              <sv-field label="Dla kogo" for="inv-scope">
                <select id="inv-scope" name="scope" class="sv-input" [ngModel]="scope()" (ngModelChange)="scope.set($event)">
                  <option value="ALL">Każde zamówienie</option>
                  <option value="COMPANY">Tylko gdy klient prosi o fakturę (firma, NIP)</option>
                </select>
              </sv-field>
              <label class="flex items-center gap-2.5 text-[13px] text-ink sm:col-span-2">
                <input type="checkbox" role="switch" class="sv-switch" name="sendEmail" [ngModel]="sendEmail()" (ngModelChange)="sendEmail.set($event)" />
                Wysyłaj fakturę klientowi e-mailem (z Fakturowni)
              </label>
            </fieldset>
            @if (error(); as e) {<sv-alert tone="error" class="sm:col-span-2">{{ e }}</sv-alert>}
            @if (canWrite) {
              <div class="flex flex-wrap gap-2 sm:col-span-2">
                <button sv-button type="submit" [loading]="busy() === 'save'" [disabled]="!domain().trim() || (!s.connected && !token().trim())">{{ s.connected ? 'Zapisz' : 'Połącz' }}</button>
                @if (s.connected) {<button sv-button type="button" variant="ghost" class="text-danger-ink" (click)="confirming.set(true)">Odłącz</button>}
              </div>
            }
          </form>
        </div>
      }
    </section>

    <sv-dialog heading="Odłączyć Fakturownię?" [open]="confirming()" (closed)="confirming.set(false)">
      <p class="text-[13.5px] text-ink-soft">Wystawione faktury zostaną w Fakturowni i przy zamówieniach, ale nowe nie będą się wystawiać.</p>
      <div class="mt-5 flex justify-end gap-2">
        <button sv-button variant="secondary" (click)="confirming.set(false)">Anuluj</button>
        <button sv-button variant="danger" [loading]="busy() === 'remove'" (click)="disconnect()">Odłącz</button>
      </div>
    </sv-dialog>
  `,
})
export class InvoicingComponent {
  /** Section title and intro (off on the integration\'s own page, which has its own header). */
  readonly heading = input(true);
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(InvoicingApi);
  private readonly toast = inject(ToastService);
  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly settings = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.get(params) });
  protected readonly domain = signal('');
  protected readonly token = signal('');
  protected readonly mode = signal<'AUTO' | 'MANUAL'>('AUTO');
  protected readonly scope = signal<'ALL' | 'COMPANY'>('ALL');
  protected readonly sendEmail = signal(true);
  protected readonly busy = signal<'save' | 'remove' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly confirming = signal(false);

  constructor() {
    effect(() => {
      const s = this.settings.value();
      if (!s) return;
      this.domain.set(s.domain ?? '');
      this.mode.set(s.mode);
      this.scope.set(s.scope);
      this.sendEmail.set(s.sendEmail);
      this.token.set('');
    });
  }

  protected async save(s: InvoicingSettings): Promise<void> {
    this.busy.set('save');
    this.error.set(null);
    try {
      const saved = await firstValueFrom(this.api.save(this.ctx.tenantId(),
        { domain: this.domain().trim(), token: this.token().trim(), mode: this.mode(), scope: this.scope(), sendEmail: this.sendEmail(), version: s.version }));
      this.settings.set(saved);
      this.toast.success(s.connected ? 'Zapisano ustawienia faktur.' : 'Połączono z Fakturownią.');
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }

  protected async disconnect(): Promise<void> {
    this.busy.set('remove');
    try {
      await firstValueFrom(this.api.disconnect(this.ctx.tenantId()));
      this.confirming.set(false);
      this.settings.reload();
      this.toast.success('Odłączono Fakturownię.');
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }
}
