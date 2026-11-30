import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ApiError, BaseLinkerApi, BaseLinkerCatalogue, BaseLinkerSettings } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, DatePipe, DialogComponent, FieldComponent, LoadingComponent, ToastService } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { BrandLogoComponent } from './brand-logo';
import { StoreContext } from '../store/store-context';

/**
 * BaseLinker (Base.com) on the merchant's own account: the store's products, prices (with promotions) and stock go to a
 * BaseLinker catalogue — from there to Allegro, Amazon, eBay, Erli… — and what sells there lowers the stock here.
 * The token is write-only (stored encrypted). Synchronisation runs by itself every 15 minutes once switched on.
 */
@Component({
  selector: 'sv-baselinker',
  imports: [BrandLogoComponent, FormsModule, FieldComponent, ButtonComponent, AlertComponent, LoadingComponent, DatePipe, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [class.mt-7]="heading()" [attr.aria-labelledby]="heading() ? 'bl-h' : null">
      @if (heading()) {
      <h2 id="bl-h" class="text-[14.5px] font-semibold text-ink">Allegro, Amazon i inne — przez BaseLinker</h2>
      <p class="mt-0.5 max-w-2xl text-[13px] text-ink-soft">Twoje produkty, ceny (z promocjami) i stany trafiają do katalogu BaseLinkera, skąd wystawisz je na marketplace'ach.
        Gdy coś się tam sprzeda, stan w sklepie zmniejsza się sam — bez sprzedawania dwa razy tej samej sztuki.</p>
      }

      @if (settings.isLoading() && !settings.value()) {
        <div class="mt-3"><sv-loading variant="form" /></div>
      } @else if (settings.error()) {
        <sv-alert tone="error" class="mt-3">Nie udało się wczytać ustawień BaseLinkera.</sv-alert>
      } @else if (settings.value(); as s) {
        <div class="sv-card mt-3 p-5">
          <div class="flex flex-wrap items-center gap-3">
            @if (heading()) {<sv-brand-logo brand="baselinker" name="BaseLinker" class="h-10 w-24" />}
            <p class="flex-1 text-[14px] font-semibold text-ink">{{ heading() ? 'BaseLinker' : 'Połączenie' }} @if (heading()) {<span class="font-normal text-ink-muted">(teraz Base)</span>}
              <span class="settings-pill ml-1" [class]="s.enabled ? '!bg-success-soft !text-success-ink' : ''">{{ s.enabled ? 'Synchronizacja włączona' : s.connected ? 'Połączono' : 'Nie połączono' }}</span></p>
          </div>

          @if (!s.connected) {
            <details class="mt-4 rounded-[10px] border border-line px-4 py-3 text-[13px] text-ink-soft" open>
              <summary class="cursor-pointer font-semibold text-ink">Jak połączyć (2 minuty)</summary>
              <ol class="mt-3 list-decimal space-y-1.5 pl-5">
                <li>Zaloguj się w <a class="font-semibold text-primary-strong underline" href="https://login.baselinker.com/" target="_blank" rel="noopener">BaseLinkerze</a>.</li>
                <li>Wejdź w <b>Moje konto → API</b> i wygeneruj token.</li>
                <li>Wklej go poniżej. Zapiszemy go zaszyfrowany i nigdy nie pokażemy.</li>
              </ol>
            </details>
            @if (canWrite) {
              <form class="mt-4 flex flex-wrap items-end gap-2" (ngSubmit)="connect()">
                <sv-field class="min-w-[260px] flex-1" label="Token API BaseLinkera" for="bl-token">
                  <input id="bl-token" name="token" type="password" class="sv-input" autocomplete="off" maxlength="200" [ngModel]="token()" (ngModelChange)="token.set($event)" />
                </sv-field>
                <button sv-button type="submit" [loading]="busy() === 'connect'" [disabled]="!token().trim()">Połącz</button>
              </form>
            }
          } @else {
            @if (catalogues.value(); as cats) {
              <form class="mt-4 grid gap-4 sm:grid-cols-3" (ngSubmit)="save(s)">
                <fieldset class="contents" [disabled]="!canWrite">
                  <sv-field label="Katalog w BaseLinkerze" for="bl-inv">
                    <select id="bl-inv" name="inventory" class="sv-input" [ngModel]="inventoryId()" (ngModelChange)="pickCatalogue(cats, +$event)">
                      <option [ngValue]="null" disabled>Wybierz katalog</option>
                      @for (c of cats; track c.id) {<option [ngValue]="c.id">{{ c.name }}{{ c.isDefault ? ' (domyślny)' : '' }}</option>}
                    </select>
                  </sv-field>
                  <sv-field label="Grupa cenowa" for="bl-pg" hint="Tu wpisujemy cenę ze sklepu (brutto, z promocją).">
                    <select id="bl-pg" name="priceGroup" class="sv-input" [ngModel]="priceGroupId()" (ngModelChange)="priceGroupId.set(+$event)">
                      @for (g of current()?.priceGroups ?? []; track g.id) {<option [ngValue]="+g.id">{{ g.name }}</option>}
                    </select>
                  </sv-field>
                  <sv-field label="Magazyn" for="bl-wh" hint="Tu wpisujemy wolny stan ze sklepu.">
                    <select id="bl-wh" name="warehouse" class="sv-input" [ngModel]="warehouseId()" (ngModelChange)="warehouseId.set($event)">
                      @for (w of current()?.warehouses ?? []; track w.id) {<option [ngValue]="w.id">{{ w.name }}</option>}
                    </select>
                  </sv-field>
                  <label class="flex items-center gap-2.5 text-[13px] text-ink sm:col-span-3">
                    <input type="checkbox" role="switch" class="sv-switch" name="enabled" [ngModel]="enabled()" (ngModelChange)="enabled.set($event)" />
                    Synchronizuj automatycznie co 15 minut
                  </label>
                </fieldset>
                @if (canWrite) {
                  <div class="flex flex-wrap gap-2 sm:col-span-3">
                    <button sv-button type="submit" [loading]="busy() === 'save'" [disabled]="!ready()">Zapisz</button>
                    @if (s.inventoryId) {<button sv-button type="button" variant="secondary" [loading]="busy() === 'sync'" (click)="sync()">Synchronizuj teraz</button>}
                    <button sv-button type="button" variant="ghost" class="text-danger-ink" (click)="confirming.set(true)">Odłącz</button>
                  </div>
                }
              </form>
            } @else if (catalogues.error()) {
              <sv-alert tone="error" class="mt-4">{{ errorOf(catalogues.error()) }}</sv-alert>
            } @else {
              <div class="mt-4"><sv-loading variant="form" /></div>
            }
            @if (s.lastSyncAt) {
              <p class="mt-4 rounded-[10px] px-3 py-2.5 text-[12.5px]" role="status"
                [class]="s.lastSyncStatus === 'ERROR' ? 'bg-danger-soft text-danger-ink' : s.lastSyncStatus === 'WARNING' ? 'bg-warning-soft text-warning-ink' : 'bg-canvas text-ink-soft'">
                Ostatnia synchronizacja {{ s.lastSyncAt | svDate: 'datetime' }}: {{ s.lastSyncMessage }}
                · produkty w BaseLinkerze: {{ s.linkedProducts }} · sprzedaże z marketplace'ów: {{ s.marketplaceSales }}</p>
            }
            <p class="mt-3 text-[12px] text-ink-muted">Sprzedaże liczymy od chwili połączenia. Produkty wystawiasz na Allegro i innych kanałach w BaseLinkerze; nowe zamówienia z marketplace'ów obsługujesz tam.</p>
          }
          @if (error(); as e) {<sv-alert tone="error" class="mt-3">{{ e }}</sv-alert>}
        </div>
      }
    </section>

    <sv-dialog heading="Odłączyć BaseLinkera?" [open]="confirming()" (closed)="confirming.set(false)">
      <p class="text-[13.5px] text-ink-soft">Produkty zostaną w BaseLinkerze, ale przestaniemy aktualizować ich ceny i stany, a sprzedaże z marketplace'ów nie będą zmniejszać stanu w sklepie.</p>
      <div class="mt-5 flex justify-end gap-2">
        <button sv-button variant="secondary" (click)="confirming.set(false)">Anuluj</button>
        <button sv-button variant="danger" [loading]="busy() === 'remove'" (click)="disconnect()">Odłącz</button>
      </div>
    </sv-dialog>
  `,
})
export class BaseLinkerComponent {
  /** Section title and intro (off on the integration\'s own page, which has its own header). */
  readonly heading = input(true);
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(BaseLinkerApi);
  private readonly toast = inject(ToastService);
  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly settings = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.get(params) });
  protected readonly catalogues = rxResource({
    params: () => (this.settings.value()?.connected && this.canWrite ? this.ctx.tenantId() : undefined),
    stream: ({ params }) => this.api.catalogues(params!),
  });
  protected readonly token = signal('');
  protected readonly inventoryId = signal<number | null>(null);
  protected readonly priceGroupId = signal<number | null>(null);
  protected readonly warehouseId = signal<string | null>(null);
  protected readonly enabled = signal(true);
  protected readonly busy = signal<'connect' | 'save' | 'sync' | 'remove' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly confirming = signal(false);
  protected readonly current = computed(() => (this.catalogues.value() ?? []).find((c) => c.id === this.inventoryId()) ?? null);
  protected readonly ready = computed(() => !!this.inventoryId() && !!this.priceGroupId() && !!this.warehouseId());

  constructor() {
    effect(() => {
      const s = this.settings.value();
      const cats = this.catalogues.value();
      if (!s || !cats) return;
      if (s.inventoryId) {
        this.inventoryId.set(s.inventoryId);
        this.priceGroupId.set(s.priceGroupId);
        this.warehouseId.set(s.warehouseId);
        this.enabled.set(s.enabled);
      } else {
        // a first connection: the account's default catalogue with its first price group and warehouse
        const c = cats.find((x) => x.isDefault) ?? cats[0];
        if (c) this.pickCatalogue(cats, c.id);
      }
    });
  }

  protected pickCatalogue(cats: BaseLinkerCatalogue[], id: number): void {
    const c = cats.find((x) => x.id === id);
    this.inventoryId.set(id);
    this.priceGroupId.set(c?.priceGroups[0] ? +c.priceGroups[0].id : null);
    this.warehouseId.set(c?.warehouses[0]?.id ?? null);
  }

  protected errorOf(e: unknown): string {
    return ApiError.from(e).message;
  }

  protected async connect(): Promise<void> {
    await this.run('connect', async () => {
      await firstValueFrom(this.api.connect(this.ctx.tenantId(), this.token().trim()));
      this.token.set('');
      this.settings.reload();
      this.toast.success('Połączono z BaseLinkerem. Wybierz katalog i zapisz.');
    });
  }

  protected async save(s: BaseLinkerSettings): Promise<void> {
    await this.run('save', async () => {
      const saved = await firstValueFrom(this.api.configure(this.ctx.tenantId(),
        { inventoryId: this.inventoryId()!, priceGroupId: this.priceGroupId()!, warehouseId: this.warehouseId()!, enabled: this.enabled(), version: s.version }));
      this.settings.set(saved);
      this.toast.success(saved.enabled ? 'Zapisano. Pierwsza synchronizacja ruszy za chwilę (albo kliknij „Synchronizuj teraz”).' : 'Zapisano.');
    });
  }

  protected async sync(): Promise<void> {
    await this.run('sync', async () => {
      const r = await firstValueFrom(this.api.sync(this.ctx.tenantId()));
      this.settings.reload();
      if (r.status === 'ERROR') this.toast.error(r.message);
      else this.toast.success(r.message);
    });
  }

  protected async disconnect(): Promise<void> {
    await this.run('remove', async () => {
      await firstValueFrom(this.api.disconnect(this.ctx.tenantId()));
      this.confirming.set(false);
      this.settings.reload();
      this.toast.success('Odłączono BaseLinkera.');
    });
  }

  private async run(kind: 'connect' | 'save' | 'sync' | 'remove', action: () => Promise<void>): Promise<void> {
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
