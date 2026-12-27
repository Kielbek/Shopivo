import { CameraScan } from '../../shared/camera-scan';
import { ProductPhoto } from '../../shared/product-photo';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, forkJoin } from 'rxjs';
import { ApiError, OrdersApi } from '@shopivo/api-client';
import { ButtonComponent, ToastService, rxResource, icons } from '@shopivo/shared-ui';
import { LucideDynamicIcon } from '@lucide/angular';
import { OrderItem } from '@shopivo/shared-models';
import { StoreContext } from '../store/store-context';
import { FulfilmentApi, physical, scanned } from './fulfilment';
import { OrderShipmentsComponent } from './order-shipments';

@Component({
  selector: 'sv-packing-page',
  imports: [CameraScan, ProductPhoto, RouterLink, FormsModule, ButtonComponent, LucideDynamicIcon, OrderShipmentsComponent],
  template: ` <main class="mx-auto max-w-[920px] pb-10">
    <a
      class="inline-flex items-center gap-2 text-sm text-ink-soft"
      [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', orderId()]"
      ><svg [lucideIcon]="icons.arrowLeft" [size]="16" /> Zamówienie</a
    >
    @if (data.error()) {
      <p role="alert">Nie udało się pobrać danych. <button (click)="data.reload()">Spróbuj ponownie</button></p>
    } @else if (data.value(); as d) {
      <div class="my-6 flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-semibold tracking-tight">Pakowanie #{{ d.o.number }}</h1>
        <span class="text-sm text-ink-soft">{{ d.o.shippingMethodName }} · {{ d.o.firstName }} {{ d.o.lastName }}</span>
      </div>
      @if (d.p.packedAt) {
        <section class="sv-card mb-5 flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <h2 class="flex items-center gap-2 font-semibold"><svg [lucideIcon]="icons.check" [size]="19" />Spakowano</h2>
            <p class="mt-1 text-sm text-ink-soft">
              Liczba paczek: {{ d.p.parcels }}.
              {{
                d.o.shippingCarrier ? 'Sprawdź dane przed utworzeniem etykiet.' : 'Potwierdź wydanie w szczegółach zamówienia.'
              }}
            </p>
          </div>
          <button sv-button (click)="next()" [loading]="busy()">
            Następne zamówienie <svg [lucideIcon]="icons.arrowRight" />
          </button>
        </section>
        @if (d.o.shippingCarrier) {
          <sv-order-shipments [order]="d.o" [plan]="d.p" (changed)="data.reload()" />
        }
      } @else if (!allowed() || !items().length) {
        <p>Pakowanie jest dostępne dla fizycznych zamówień w realizacji po wpłacie lub za pobraniem.</p>
      } @else {
        @if (d.o.customerNote || d.o.giftWrap || d.o.giftMessage) {
          <p class="mb-4 rounded-xl bg-warning-soft p-4 text-sm">
            {{ d.o.customerNote }} {{ d.o.giftWrap ? 'Zapakuj na prezent. Nie dołączaj cen.' : '' }} {{ d.o.giftMessage }}
          </p>
        }
        <section class="sv-card overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <h2 class="font-semibold" aria-live="polite">{{ packed() }} z {{ total() }} szt.</h2>
              <p class="text-sm text-ink-soft">Zeskanuj kod lub zaznacz ręcznie.</p>
            </div>
            <div class="flex w-full items-center gap-2 sm:w-auto">
            <input
              #scanner
              class="sv-input max-w-full sm:!w-72"
              aria-label="Kod produktu"
              placeholder="Skanuj EAN lub wpisz SKU"
              (keydown.enter)="scan(scanner, $event)"
            />
            <sv-camera-scan title="Skanuj pakowany produkt" label="Skanuj" (scanned)="scanCode($event.value)" />
            </div>
          </div>
          <div class="h-1 bg-line"><div class="h-1 bg-primary" [style.width.%]="(packed() / total()) * 100"></div></div>
          @if (warning()) {
            <p role="alert" class="p-4 text-sm text-danger-ink">{{ warning() }}</p>
          }
          @for (i of items(); track i.id) {
            <div
              class="flex flex-wrap items-center gap-4 border-b border-line p-5"
              [class.bg-success-soft]="counts()[i.id] === i.quantity"
            >
              <sv-product-photo [size]="80" [src]="i.imageUrl" />
              <div class="min-w-32 flex-1">
                <strong class="text-[15px]">{{ i.name }}</strong>
                <div class="text-sm text-ink-soft">{{ i.variantTitle }} {{ i.sku }}</div>
              </div>
              <div class="ml-auto flex items-center gap-4">
                <button
                  sv-button
                  variant="secondary"
                  [disabled]="!counts()[i.id] || busy()"
                  [attr.aria-label]="'Odejmij ' + i.name"
                  (click)="adjust(i, -1)"
                >
                  −
                </button>
                <span class="text-sm font-semibold tabular-nums">{{ counts()[i.id] || 0 }} / {{ i.quantity }}</span>
                <button
                  sv-button
                  variant="secondary"
                  [disabled]="counts()[i.id] === i.quantity || busy()"
                  [attr.aria-label]="'Dodaj ' + i.name"
                  (click)="adjust(i, 1)"
                >
                  +
                </button>
              </div>
            </div>
          }
          <div class="flex flex-wrap items-center gap-3 p-5">
            @if (d.o.shippingCarrier && d.o.paymentMethod !== 'COD' && !d.o.trackingNumber) {
              <label class="flex items-center gap-3 text-sm"
                >Liczba paczek
                <select class="sv-input !w-20" [(ngModel)]="parcels">
                  @for (n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; track n) {
                    <option [ngValue]="n">{{ n }}</option>
                  }
                </select></label
              >
            }
            <button sv-button class="ml-auto" [disabled]="packed() !== total()" [loading]="busy()" (click)="finish()">
              Zakończ pakowanie <svg [lucideIcon]="icons.check" />
            </button>
          </div>
        </section>
      }
    } @else {
      <p role="status">Wczytywanie zamówienia…</p>
    }
  </main>`,
})
export class PackingPage {
  readonly icons = icons;
  readonly orderId = input.required<string>();
  readonly ctx = inject(StoreContext);
  private api = inject(OrdersApi);
  private fulfil = inject(FulfilmentApi);
  private router = inject(Router);
  private toast = inject(ToastService);
  readonly data = rxResource({
    params: () => ({ t: this.ctx.tenantId(), id: this.orderId() }),
    stream: ({ params: { t, id } }) => forkJoin({ o: this.api.order(t, id), p: this.fulfil.plan(t, id) }),
  });
  readonly items = computed(() => {
    const d = this.data.value();
    return d ? physical(d.o, d.p) : [];
  });
  readonly allowed = computed(() => {
    const o = this.data.value()?.o;
    return (
      this.ctx.can('ORDERS_WRITE') &&
      o?.status === 'PROCESSING' &&
      (o.paymentStatus === 'PAID' || (o.paymentStatus === 'UNPAID' && o.paymentMethod === 'COD'))
    );
  });
  readonly counts = signal<Record<string, number>>({});
  readonly total = computed(() => this.items().reduce((n, i) => n + i.quantity, 0));
  readonly packed = computed(() => this.items().reduce((n, i) => n + (this.counts()[i.id] || 0), 0));
  readonly busy = signal(false);
  readonly warning = signal('');
  parcels = 1;
  adjust(i: OrderItem, delta: number) {
    const n = (this.counts()[i.id] || 0) + delta;
    if (n > i.quantity || n < 0) {
      this.warning.set('Masz już komplet tego produktu.');
      return;
    }
    this.warning.set('');
    this.counts.update((c) => ({ ...c, [i.id]: n }));
  }
  scan(el: HTMLInputElement, e: Event) {
    e.preventDefault();
    if (this.busy()) return;
    const code = el.value.trim();
    el.value = '';
    this.scanCode(code);
  }
  protected scanCode(code: string) {
    if (this.busy() || !this.allowed()) return;
    const i = code && scanned(this.items(), this.data.value()!.p, code);
    if (i) this.adjust(i, 1);
    else this.warning.set('Kod nie pasuje jednoznacznie do zamówienia. Sprawdź wariant.');
  }
  async finish() {
    if (this.busy() || !this.allowed() || this.packed() !== this.total()) return;
    this.busy.set(true);
    try {
      const o = this.data.value()!.o;
      const p = await firstValueFrom(this.fulfil.pack(this.ctx.tenantId(), o, this.counts(), this.parcels));
      this.data.set({ o, p });
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.data.reload();
    } finally {
      this.busy.set(false);
    }
  }
  async next() {
    this.busy.set(true);
    try {
      const t = this.ctx.tenantId();
      const page = await firstValueFrom(this.api.orders(t, { queue: 'PACK', page: 0, size: 1 }));
      if (!page.items.length) {
        this.toast.success('Kolejka pakowania jest pusta.');
        await this.router.navigate(['/sklep', t, 'zamowienia']);
        return;
      }
      this.counts.set({});
      this.parcels = 1;
      this.warning.set('');
      await this.router.navigate(['/sklep', t, 'zamowienia', page.items[0].id, 'pakowanie']);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
