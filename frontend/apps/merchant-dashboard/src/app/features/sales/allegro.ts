import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ApiError, AllegroApi, AllegroSettings } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, DatePipe, DialogComponent, LoadingComponent, ToastService } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { BrandLogoComponent } from './brand-logo';
import { StoreContext } from '../store/store-context';

/**
 * Allegro directly: the merchant signs in at Allegro (no keys to copy), then lists products from their pages
 * ("Wystaw na Allegro", by EAN). Sales on Allegro lower the store's stock; prices and stock go to the offers.
 */
@Component({
  selector: 'sv-allegro',
  imports: [RouterLink, BrandLogoComponent, ButtonComponent, AlertComponent, LoadingComponent, DatePipe, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [class.mt-7]="heading()" id="allegro" [attr.aria-labelledby]="heading() ? 'al-h' : null">
      @if (heading()) {
      <h2 id="al-h" class="text-[14.5px] font-semibold text-ink">Allegro — bezpośrednio</h2>
      <p class="mt-0.5 max-w-2xl text-[13px] text-ink-soft">Zaloguj się na swoje konto Allegro i wystawiaj produkty jednym przyciskiem na stronie produktu.
        Oferta łączy się z katalogiem Allegro po kodzie EAN; cena i stan idą ze sklepu, a sprzedaż na Allegro zmniejsza stan w sklepie.</p>
      }

      @if (settings.isLoading() && !settings.value()) {
        <div class="mt-3"><sv-loading variant="form" /></div>
      } @else if (settings.error()) {
        <sv-alert tone="error" class="mt-3">Nie udało się wczytać ustawień Allegro.</sv-alert>
      } @else if (settings.value(); as s) {
        <div class="sv-card mt-3 p-5">
          <div class="flex flex-wrap items-center gap-3">
            @if (heading()) {<sv-brand-logo brand="allegro" name="Allegro" class="h-10 w-24" />}
            <p class="flex-1 text-[14px] font-semibold text-ink">{{ heading() ? 'Allegro' : 'Połączenie' }}
              <span class="settings-pill ml-1" [class]="s.connected ? '!bg-success-soft !text-success-ink' : ''">{{ s.connected ? 'Połączono: ' + s.login + (s.sandbox ? ' (sandbox)' : '') : 'Nie połączono' }}</span></p>
          </div>
          @if (result() === 'anulowano') {<sv-alert tone="warning" class="mt-3">Logowanie do Allegro przerwano — konto nie zostało połączone.</sv-alert>}
          @if (result() === 'blad') {<sv-alert tone="error" class="mt-3">Allegro nie wydało dostępu. Spróbuj połączyć jeszcze raz.</sv-alert>}
          @if (!s.available) {
            <p class="mt-4 rounded-[10px] bg-canvas px-4 py-3 text-[13px] text-ink-soft">Integracja z Allegro czeka na włączenie na platformie Shopivo (rejestracja aplikacji Shopivo w Allegro).
              Do tego czasu możesz sprzedawać na Allegro przez
              <a class="font-medium text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'integracje', 'baselinker']">BaseLinkera</a>.</p>
          } @else if (!s.connected) {
            <ol class="mt-4 list-decimal space-y-1.5 pl-5 text-[13px] text-ink-soft">
              <li>Kliknij „Połącz z Allegro” i zaloguj się na konto sprzedawcy.</li>
              <li>Upewnij się, że na Allegro masz domyślny cennik dostawy, warunki zwrotów i reklamacji — oferty je przejmą.</li>
              <li>Na stronie produktu (z kodem EAN) kliknij „Wystaw na Allegro”.</li>
            </ol>
            @if (canWrite) {<button sv-button class="mt-4" [loading]="busy() === 'connect'" (click)="connect()">Połącz z Allegro</button>}
          } @else {
            <div class="mt-4 flex flex-wrap items-center gap-3 text-[13px] text-ink-soft">
              <span>Ofert ze sklepu: <b class="text-ink">{{ s.offers }}</b></span>
              <span>Sprzedaży z Allegro: <b class="text-ink">{{ s.sales }}</b></span>
            </div>
            @if (canWrite) {
              <label class="mt-3 flex items-center gap-2.5 text-[13px] text-ink">
                <input type="checkbox" role="switch" class="sv-switch" [checked]="s.enabled" [disabled]="busy() !== null" (change)="setEnabled(s, $any($event.target).checked)" />
                Synchronizuj automatycznie co 15 minut (sprzedaż, ceny, stany)
              </label>
              <div class="mt-4 flex flex-wrap gap-2">
                <button sv-button variant="secondary" [loading]="busy() === 'sync'" (click)="sync()">Synchronizuj teraz</button>
                <button sv-button variant="ghost" class="text-danger-ink" (click)="confirming.set(true)">Odłącz</button>
              </div>
            }
            @if (s.lastSyncAt) {
              <p class="mt-4 rounded-[10px] px-3 py-2.5 text-[12.5px]" role="status"
                [class]="s.lastSyncStatus === 'ERROR' ? 'bg-danger-soft text-danger-ink' : 'bg-canvas text-ink-soft'">
                Ostatnia synchronizacja {{ s.lastSyncAt | svDate: 'datetime' }}: {{ s.lastSyncMessage }}</p>
            }
          }
          @if (error(); as e) {<sv-alert tone="error" class="mt-3">{{ e }}</sv-alert>}
        </div>
      }
    </section>

    <sv-dialog heading="Odłączyć Allegro?" [open]="confirming()" (closed)="confirming.set(false)">
      <p class="text-[13.5px] text-ink-soft">Oferty zostaną na Allegro, ale przestaniemy aktualizować ich ceny i stany, a sprzedaż na Allegro nie będzie zmniejszać stanu w sklepie.</p>
      <div class="mt-5 flex justify-end gap-2">
        <button sv-button variant="secondary" (click)="confirming.set(false)">Anuluj</button>
        <button sv-button variant="danger" [loading]="busy() === 'remove'" (click)="disconnect()">Odłącz</button>
      </div>
    </sv-dialog>
  `,
})
export class AllegroComponent {
  /** Section title and intro (off on the integration\'s own page, which has its own header). */
  readonly heading = input(true);
  /** ?allegro= after coming back from Allegro's sign-in. */
  readonly result = input<string | null>(null);
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(AllegroApi);
  private readonly toast = inject(ToastService);
  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly settings = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.get(params) });
  protected readonly busy = signal<'connect' | 'sync' | 'remove' | 'toggle' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly confirming = signal(false);

  protected async connect(): Promise<void> {
    await this.run('connect', async () => {
      const { url } = await firstValueFrom(this.api.connect(this.ctx.tenantId()));
      window.location.assign(url);
    });
  }

  protected async setEnabled(s: AllegroSettings, enabled: boolean): Promise<void> {
    await this.run('toggle', async () => this.settings.set(await firstValueFrom(this.api.setEnabled(this.ctx.tenantId(), enabled, s.version))));
  }

  protected async sync(): Promise<void> {
    await this.run('sync', async () => {
      const r = await firstValueFrom(this.api.sync(this.ctx.tenantId()));
      this.settings.reload();
      if (r.status === 'ERROR') this.toast.error(r.message);
      else this.toast.success(`${r.message} Zaktualizowano ofert: ${r.offersUpdated}, sprzedaży z Allegro: ${r.salesApplied}.`);
    });
  }

  protected async disconnect(): Promise<void> {
    await this.run('remove', async () => {
      await firstValueFrom(this.api.disconnect(this.ctx.tenantId()));
      this.confirming.set(false);
      this.settings.reload();
      this.toast.success('Odłączono Allegro.');
    });
  }

  private async run(kind: 'connect' | 'sync' | 'remove' | 'toggle', action: () => Promise<void>): Promise<void> {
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
