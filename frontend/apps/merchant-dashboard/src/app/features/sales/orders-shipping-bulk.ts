import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ShippingApi } from '@shopivo/api-client';
import { BulkShipmentResult, ShippingDefaults } from '@shopivo/shared-models';
import { AlertComponent, ButtonComponent, DialogComponent, LoadingComponent, ToastService, downloadBlob, icons, plural } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { ParcelFieldsComponent, parcelError } from './parcel-fields';

/** Most orders in one batch (the server's limit). */
export const SHIPPING_BULK_LIMIT = 50;

/**
 * Bulk shipping on the order list: shipments at the carriers for the ticked orders (default parcel, changeable for the
 * batch) and their labels in one PDF to print.
 */
@Component({
  selector: 'sv-orders-shipping-bulk',
  imports: [RouterLink, LucideDynamicIcon, AlertComponent, ButtonComponent, DialogComponent, LoadingComponent, ParcelFieldsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <button sv-button size="sm" variant="secondary" [disabled]="disabled() || tooMany()" [attr.title]="tooMany() ? limitText : null" (click)="start()">
      <svg [lucideIcon]="icons.shipping" />Utwórz przesyłki</button>
    <button sv-button size="sm" variant="secondary" [disabled]="disabled() || tooMany()" [attr.title]="tooMany() ? limitText : null"
      [loading]="downloading()" (click)="download(orderIds())"><svg [lucideIcon]="icons.download" />Pobierz etykiety</button>

    @if (open()) {
      <sv-dialog [open]="true" heading="Utwórz przesyłki" [width]="560" (closed)="close()">
        @if (results(); as r) {
          <p class="text-[14px]">{{ summary() }}</p>
          @if (problems().length) {
            <ul class="my-3 max-h-64 divide-y divide-line overflow-auto rounded-[10px] border border-line text-[13px]">
              @for (p of problems(); track p.orderId) {
                <li class="flex gap-3 px-3 py-2">
                  <strong class="shrink-0">{{ p.number ? '#' + p.number : '—' }}</strong>
                  <span [class]="p.outcome === 'FAILED' ? 'text-danger-ink' : 'text-ink-soft'">{{ p.message }}</span>
                </li>
              }
            </ul>
          }
          <div class="mt-4 flex flex-wrap justify-end gap-2">
            <button sv-button variant="secondary" (click)="close()">Zamknij</button>
            @if (createdIds().length) {
              <button sv-button [loading]="downloading()" (click)="download(createdIds())"><svg [lucideIcon]="icons.download" />Pobierz etykiety ({{ createdIds().length }})</button>
            }
          </div>
        } @else {
          <p class="text-[14px]">Zaznaczone zamówienia: <b>{{ orderIds().length }}</b></p>
          <p class="mt-1 text-[13px] text-ink-muted">Pominiemy zamówienia anulowane, wysłane, z dostawą bez przewoźnika i te, które mają już przesyłkę.</p>
          @if (parcel(); as p) {
            <div class="mt-4">
              <sv-parcel-fields id="bulk-parcel" [value]="p" (valueChange)="parcel.set($event)" />
              <p class="mt-2 text-[12.5px] text-ink-muted">Zmiany dotyczą tylko tych przesyłek.
                <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'wysylka']" (click)="close()">Domyślna paczka</a></p>
            </div>
          } @else if (defaultsError()) {
            <sv-alert class="mt-4 block" tone="error">Nie udało się wczytać domyślnej paczki.</sv-alert>
          } @else {
            <sv-loading />
          }
          @if (error(); as e) {<sv-alert class="mt-3 block" tone="error">{{ e }}</sv-alert>}
          <div class="mt-5 flex flex-wrap justify-end gap-2">
            <button sv-button variant="secondary" [disabled]="busy()" (click)="close()">Anuluj</button>
            <button sv-button [disabled]="!parcel()" [loading]="busy()" (click)="create()">Utwórz przesyłki ({{ orderIds().length }})</button>
          </div>
          @if (busy()) {<p class="mt-3 text-right text-[12.5px] text-ink-muted" role="status">Łączymy się z przewoźnikami. To może potrwać do minuty.</p>}
        }
      </sv-dialog>
    }
  `,
})
export class OrdersShippingBulkComponent {
  protected readonly icons = icons;
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(ShippingApi);
  private readonly toast = inject(ToastService);

  readonly orderIds = input.required<string[]>();
  readonly disabled = input(false);
  /** Shipments were created: the list shows new tracking numbers. */
  readonly changed = output<void>();

  protected readonly limitText = `Naraz do ${SHIPPING_BULK_LIMIT} zamówień`;
  protected readonly tooMany = computed(() => this.orderIds().length > SHIPPING_BULK_LIMIT);
  protected readonly open = signal(false);
  protected readonly parcel = signal<ShippingDefaults | null>(null);
  protected readonly defaultsError = signal(false);
  protected readonly busy = signal(false);
  protected readonly downloading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly results = signal<BulkShipmentResult[] | null>(null);
  protected readonly createdIds = computed(() => (this.results() ?? []).filter((r) => r.outcome === 'CREATED').map((r) => r.orderId));
  protected readonly problems = computed(() => (this.results() ?? []).filter((r) => r.outcome !== 'CREATED'));
  protected readonly summary = computed(() => {
    const r = this.results() ?? [];
    const created = r.filter((x) => x.outcome === 'CREATED').length;
    const skipped = r.filter((x) => x.outcome === 'SKIPPED').length;
    const failed = r.filter((x) => x.outcome === 'FAILED').length;
    const parts = [`Utworzono ${plural(created, 'przesyłkę', 'przesyłki', 'przesyłek')}.`];
    if (skipped) parts.push(`Pominięto: ${skipped}.`);
    if (failed) parts.push(`Przewoźnik odrzucił: ${failed}.`);
    return parts.join(' ');
  });

  protected async start(): Promise<void> {
    this.results.set(null);
    this.error.set(null);
    this.defaultsError.set(false);
    this.parcel.set(null);
    this.open.set(true);
    try {
      this.parcel.set(await firstValueFrom(this.api.defaults(this.ctx.tenantId())));
    } catch {
      this.defaultsError.set(true);
    }
  }

  protected close(): void {
    if (this.busy()) return;
    this.open.set(false);
  }

  protected async create(): Promise<void> {
    const p = this.parcel();
    if (!p) return;
    const invalid = parcelError(p);
    if (invalid) {
      this.error.set(invalid);
      return;
    }
    this.error.set(null);
    this.busy.set(true);
    try {
      const results = await firstValueFrom(this.api.createShipments(this.ctx.tenantId(), this.orderIds(), p));
      this.results.set(results);
      if (results.some((r) => r.outcome === 'CREATED')) this.changed.emit();
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async download(ids: string[]): Promise<void> {
    if (!ids.length) return;
    this.downloading.set(true);
    try {
      const res = await firstValueFrom(this.api.labels(this.ctx.tenantId(), ids));
      if (res.body) downloadBlob(res.body, 'etykiety.pdf');
      const missing = (res.headers.get('X-Labels-Missing') ?? '').split(',').filter(Boolean);
      if (missing.length) {
        this.toast.info(`Bez gotowej etykiety: ${missing.map((n) => '#' + n).join(', ')}. Pobraliśmy pozostałe.`);
      }
    } catch (e) {
      this.toast.error(await errorMessage(e));
    } finally {
      this.downloading.set(false);
    }
  }
}

/** Errors of blob requests arrive as a Blob: read the server's message from it. */
async function errorMessage(e: unknown): Promise<string> {
  const body = (e as { error?: unknown })?.error;
  if (body instanceof Blob) {
    try {
      const json = JSON.parse(await body.text());
      if (json?.detail) return String(json.detail);
    } catch {
      /* not JSON */
    }
  }
  return ApiError.from(e).message;
}
