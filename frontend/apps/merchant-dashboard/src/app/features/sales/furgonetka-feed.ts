import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ApiError, FurgonetkaFeedApi } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, DatePipe, DialogComponent, LoadingComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { LucideDynamicIcon } from '@lucide/angular';

/**
 * Furgonetka.pl "Własne": Furgonetka pulls the store's orders to ship (paid, or cash on delivery) into its "Sprzedaż" tab
 * and, once a label is made, sends the parcel number back to the order. The merchant copies the address and token
 * generated here into Furgonetka (Ustawienia → Integracje → Skonfiguruj integrację → Własne).
 */
@Component({
  selector: 'sv-furgonetka-feed',
  imports: [ButtonComponent, AlertComponent, LoadingComponent, DatePipe, DialogComponent, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mt-7" aria-labelledby="fgf-h">
      <h2 id="fgf-h" class="text-[14.5px] font-semibold text-ink">Zamówienia w panelu Furgonetki (integracja „Własne”)</h2>
      <p class="mt-0.5 max-w-2xl text-[13px] text-ink-soft">Furgonetka sama pobiera zamówienia do wysłania (opłacone i za pobraniem) do zakładki <b>Sprzedaż</b>.
        Gdy wygenerujesz tam etykietę, numer przesyłki wraca do zamówienia w sklepie.</p>

      @if (settings.isLoading() && !settings.value()) {
        <div class="mt-3"><sv-loading variant="form" /></div>
      } @else if (settings.error()) {
        <sv-alert tone="error" class="mt-3">{{ errorOf(settings.error()) }}</sv-alert>
      } @else if (settings.value(); as s) {
        <div class="sv-card mt-3 p-5">
          <p class="text-[14px] font-semibold text-ink">Integracja „Własne”
            <span class="settings-pill ml-1" [class]="s.enabled ? '!bg-success-soft !text-success-ink' : ''">{{ s.enabled ? 'Włączona' : 'Wyłączona' }}</span></p>

          @if (!s.enabled) {
            <p class="mt-3 text-[13px] text-ink-soft">Wygeneruj token, a potem wklej adres i token w Furgonetce.</p>
            @if (canWrite) {
              <button sv-button class="mt-3" [loading]="busy() === 'token'" (click)="generate()">Wygeneruj token</button>
            }
          } @else {
            <dl class="mt-4 grid gap-3 text-[13px]">
              <div>
                <dt class="font-semibold text-ink">Adres sklepu</dt>
                <dd class="mt-1 flex flex-wrap items-center gap-2">
                  <code class="min-w-0 flex-1 break-all rounded-[8px] bg-canvas px-3 py-2 text-[12.5px] text-ink">{{ s.url }}</code>
                  <button sv-button variant="secondary" size="sm" type="button" (click)="copy(s.url, 'adres')">@if (copied() === 'adres') {<svg [lucideIcon]="icons.check" [size]="14" />Skopiowano} @else {<svg [lucideIcon]="icons.copy" [size]="14" />Kopiuj}</button>
                </dd>
              </div>
              <div>
                <dt class="font-semibold text-ink">Token</dt>
                <dd class="mt-1 flex flex-wrap items-center gap-2">
                  <code class="min-w-0 flex-1 break-all rounded-[8px] bg-canvas px-3 py-2 text-[12.5px] text-ink">{{ shown() ? s.token : '••••••••••••••••••••••••' }}</code>
                  <button sv-button variant="ghost" size="sm" type="button" (click)="shown.set(!shown())">{{ shown() ? 'Ukryj' : 'Pokaż' }}</button>
                  <button sv-button variant="secondary" size="sm" type="button" (click)="copy(s.token ?? '', 'token')">@if (copied() === 'token') {<svg [lucideIcon]="icons.check" [size]="14" />Skopiowano} @else {<svg [lucideIcon]="icons.copy" [size]="14" />Kopiuj}</button>
                </dd>
              </div>
            </dl>

            <details class="mt-4 rounded-[10px] border border-line px-4 py-3 text-[13px] text-ink-soft">
              <summary class="cursor-pointer font-semibold text-ink">Jak skonfigurować w Furgonetce</summary>
              <ol class="mt-3 list-decimal space-y-1.5 pl-5">
                <li>W <a class="font-semibold text-primary-strong underline" href="https://furgonetka.pl/konto/integracje/dodaj/universal" target="_blank" rel="noopener">Furgonetce</a>
                  wejdź w <b>Ustawienia → Integracje → Skonfiguruj integrację → Własne</b>.</li>
                <li><b>Nazwa wyświetlana</b>: dowolna, np. nazwa sklepu.</li>
                <li><b>Adres sklepu</b> i <b>Token</b>: skopiuj z pól powyżej.</li>
                <li>Zaznacz <b>Włącz synchronizację zamówień</b> i <b>Wysyłaj informacje o przesyłce</b>, potem zapisz.</li>
              </ol>
              <p class="mt-2">Furgonetka musi mieć dostęp do adresu przez internet. Adres <code>localhost</code> działa tylko na Twoim komputerze, więc do testów lokalnych potrzebny jest publiczny adres API (np. tunel).</p>
            </details>

            <p class="mt-4 rounded-[10px] bg-canvas px-3 py-2.5 text-[12.5px] text-ink-soft" role="status">
              @if (s.lastPullAt) {
                Ostatnie pobranie przez Furgonetkę: {{ s.lastPullAt | svDate: 'datetime' }} (zamówień: {{ s.lastPullCount ?? 0 }})
              } @else {
                Furgonetka jeszcze nie pobierała zamówień.
              }
              @if (s.lastTrackingAt) {<br />Ostatni numer przesyłki od Furgonetki: {{ s.lastTrackingAt | svDate: 'datetime' }}}
            </p>

            @if (canWrite) {
              <div class="mt-4 flex flex-wrap gap-2">
                <button sv-button variant="secondary" [loading]="busy() === 'token'" (click)="confirm.set('renew')">Wygeneruj nowy token</button>
                <button sv-button variant="ghost" class="text-danger-ink" (click)="confirm.set('off')">Wyłącz</button>
              </div>
            }
          }
          @if (error(); as e) {<sv-alert tone="error" class="mt-3">{{ e }}</sv-alert>}
        </div>
      }
    </section>

    <sv-dialog [heading]="confirm() === 'off' ? 'Wyłączyć integrację „Własne”?' : 'Wygenerować nowy token?'" [open]="!!confirm()" (closed)="confirm.set(null)">
      <p class="text-[13.5px] text-ink-soft">{{ confirm() === 'off'
        ? 'Furgonetka przestanie pobierać zamówienia i przesyłać numery przesyłek. Zamówienia już pobrane zostaną w Furgonetce.'
        : 'Obecny token przestanie działać od razu. Wklej nowy token w ustawieniach integracji w Furgonetce.' }}</p>
      <div class="mt-5 flex justify-end gap-2">
        <button sv-button variant="secondary" (click)="confirm.set(null)">Anuluj</button>
        @if (confirm() === 'off') {
          <button sv-button variant="danger" [loading]="busy() === 'off'" (click)="disable()">Wyłącz</button>
        } @else {
          <button sv-button [loading]="busy() === 'token'" (click)="generate()">Wygeneruj</button>
        }
      </div>
    </sv-dialog>
  `,
})
export class FurgonetkaFeedComponent {
  protected readonly icons = icons;
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(FurgonetkaFeedApi);
  private readonly toast = inject(ToastService);
  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly settings = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.get(params) });
  protected readonly busy = signal<'token' | 'off' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly shown = signal(false);
  protected readonly confirm = signal<'renew' | 'off' | null>(null);

  protected errorOf(e: unknown): string {
    return ApiError.from(e).message;
  }

  /** What was just copied: its button shows a tick and "Skopiowano" for a moment. */
  protected readonly copied = signal<string | null>(null);
  private copiedTimer?: ReturnType<typeof setTimeout>;

  private flashCopied(key: string): void {
    clearTimeout(this.copiedTimer);
    this.copied.set(key);
    this.copiedTimer = setTimeout(() => this.copied.set(null), 2000);
  }

  protected copy(text: string, what: string): void {
    void navigator.clipboard?.writeText(text).then(() => this.flashCopied(what), () => this.toast.error('Nie udało się skopiować.'));
  }

  protected async generate(): Promise<void> {
    const renew = this.settings.value()?.enabled;
    await this.run('token', async () => {
      this.settings.set(await firstValueFrom(this.api.generateToken(this.ctx.tenantId())));
      this.confirm.set(null);
      this.toast.success(renew ? 'Wygenerowano nowy token. Wklej go w Furgonetce.' : 'Integracja włączona. Skopiuj adres i token do Furgonetki.');
    });
  }

  protected async disable(): Promise<void> {
    await this.run('off', async () => {
      await firstValueFrom(this.api.disable(this.ctx.tenantId()));
      this.confirm.set(null);
      this.shown.set(false);
      this.settings.reload();
      this.toast.success('Integracja „Własne” wyłączona.');
    });
  }

  private async run(kind: 'token' | 'off', action: () => Promise<void>): Promise<void> {
    this.busy.set(kind);
    this.error.set(null);
    try {
      await action();
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }
}
