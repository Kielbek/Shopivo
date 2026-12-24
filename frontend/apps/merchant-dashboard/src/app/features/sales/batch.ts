import { Component, computed, inject, input, output, signal } from '@angular/core';
import { ApiError, OrdersApi, ShippingApi, InvoicingApi } from '@shopivo/api-client';
import { Order, OrderRow, Shipment, ShipmentInput } from '@shopivo/shared-models';
import { ButtonComponent, DialogComponent, ToastService, downloadBlob } from '@shopivo/shared-ui';
import { firstValueFrom, forkJoin } from 'rxjs';
import { FulfilmentApi, physical, suggest, Plan } from './fulfilment';
import { StoreContext } from '../store/store-context';

interface Row {
  o: Order;
  p: Plan;
  shipments: Shipment[];
  input: ShipmentInput | null;
}

@Component({
  selector: 'sv-batch',
  imports: [ButtonComponent, DialogComponent],
  template: ` <sv-dialog [open]="true" heading="Realizacja zbiorcza" (closed)="close()">
    @if (loading()) {
      <p role="status">Sprawdzam zaznaczone zamówienia…</p>
    } @else {
      <p class="mb-3 text-sm text-ink-soft">Zamówienia: {{ rows().length }} · Pozycje do zebrania: {{ picks().length }}</p>
      <section class="divide-y divide-line border-y border-line">
        @for (i of picks(); track $index) {
          <div class="flex items-center justify-between gap-3 py-3 text-sm">
            <div>
              {{ i.title }}
              <p class="text-xs text-ink-muted">{{ i.orders.join(' · ') }}</p>
            </div>
            <b>{{ i.qty }} szt.</b>
          </div>
        }
      </section>
      <button sv-button size="sm" variant="secondary" class="my-4" (click)="print()" [disabled]="!picks().length">
        Drukuj listę zbiorczą
      </button>
      <h3 class="font-semibold">Przesyłki i dokumenty</h3>
      <p class="my-2 text-xs text-ink-muted">
        Nowe nadania obejmują wyłącznie spakowane pojedyncze paczki z pełnymi wymiarami. Sprawdź szacunki z zapasem 2 cm i 150 g.
        Podział i ponowne nadania obsłuż w zamówieniu.
      </p>
      @for (row of rows(); track row.o.id) {
        <p class="py-1 text-[13px]">
          <b>#{{ row.o.number }}</b> · {{ row.o.shippingMethodName }} · {{ description(row) }}
        </p>
      }
      <div class="mt-4 flex flex-wrap gap-2">
        <button sv-button size="sm" variant="secondary" (click)="run('create')" [disabled]="busy() || !eligible().length">
          Utwórz przesyłki ({{ eligible().length }})
        </button>
        <button sv-button size="sm" variant="secondary" (click)="run('invoices')" [disabled]="busy() || !invoices().length">
          Wystaw faktury ({{ invoices().length }})
        </button>
        <button sv-button size="sm" (click)="pdf()" [disabled]="busy() || !labels().length || labels().length > 25">
          Etykiety PDF ({{ labels().length }})
        </button>
      </div>
      @if (labels().length > 25) {
        <p>Wybierz mniejszą grupę, do 25 etykiet.</p>
      }
      <div class="mt-4 text-sm" role="status">
        @for (message of log(); track $index) {
          <p>{{ message }}</p>
        }
      </div>
    }
    <ng-container dialog-actions
      ><button sv-button variant="secondary" [disabled]="busy()" (click)="close()">Zamknij</button></ng-container
    >
  </sv-dialog>`,
})
export class Batch {
  readonly selected = input.required<OrderRow[]>();
  readonly done = output<void>();
  private t = inject(StoreContext).tenantId();
  private orders = inject(OrdersApi);
  private api = inject(FulfilmentApi);
  private shipping = inject(ShippingApi);
  private invoicing = inject(InvoicingApi);
  private toast = inject(ToastService);
  rows = signal<Row[]>([]);
  log = signal<string[]>([]);
  busy = signal(false);
  loading = signal(true);
  labels = computed(() =>
    this.rows().flatMap((r) =>
      r.shipments.filter((s) => s.labelAvailable && !['FAILED', 'CANCELED', 'RETURNED'].includes(s.status)).map((s) => s.id),
    ),
  );
  eligible = computed(() => this.rows().filter((r) => !!r.input));
  invoices = computed(() =>
    this.rows().filter((r) => r.o.paymentStatus === 'PAID' && r.o.billing?.invoice && r.o.status !== 'CANCELED'),
  );
  picks = computed(() => {
    const map = new Map<string, { title: string; orders: string[]; qty: number }>();
    for (const { o, p } of this.rows()) {
      if (
        p.packedAt ||
        !['NEW', 'PROCESSING'].includes(o.status) ||
        !(o.paymentStatus === 'PAID' || (o.paymentMethod === 'COD' && o.paymentStatus === 'UNPAID'))
      )
        continue;
      for (const i of physical(o, p)) {
        const key = i.variantId ?? i.id;
        const row = map.get(key) ?? {
          title: [i.name, i.variantTitle, i.sku].filter(Boolean).join(' · '),
          orders: [] as string[],
          qty: 0,
        };
        row.qty += i.quantity;
        row.orders.push('#' + o.number + ' × ' + i.quantity);
        map.set(key, row);
      }
    }
    return [...map.values()];
  });
  async ngOnInit() {
    for (const selected of this.selected()) {
      try {
        const id = selected.id;
        const { o, p, shipments } = await firstValueFrom(
          forkJoin({
            o: this.orders.order(this.t, id),
            p: this.api.plan(this.t, id),
            shipments: this.shipping.shipments(this.t, id),
          }),
        );
        const input =
          o.shippingCarrier &&
          o.status === 'PROCESSING' &&
          p.packedAt &&
          !shipments.length &&
          (o.paymentStatus === 'PAID' || (o.paymentStatus === 'UNPAID' && o.paymentMethod === 'COD'))
            ? suggest(o, p)
            : null;
        if (input)
          try {
            if (localStorage.getItem('sending:' + this.t) === 'COURIER_PICKUP') input.sendingMethod = 'COURIER_PICKUP';
          } catch {}
        this.rows.update((rows) => [...rows, { o, p, shipments, input }]);
      } catch {
        this.add('#' + selected.number + ' · Nie udało się pobrać danych. Pominięto.');
      }
    }
    this.loading.set(false);
  }
  description({ input: i, shipments }: Row) {
    if (!i) return shipments.length ? 'Przesyłki: ' + shipments.length : 'Bez nowego nadania';
    return (
      (i.template ? 'Gabaryt ' + (i.template==='small'?'A':i.template==='medium'?'B':'C') : [i.lengthMm, i.widthMm, i.heightMm].join(' × ') + ' mm, ' + i.weightGrams + ' g') +
      (i.sendingMethod === 'COURIER_PICKUP' ? ' · Kurier' : ' · Nadanie własne')
    );
  }
  private add(m: string) {
    this.log.update((log) => [...log, m]);
  }
  async run(kind: 'create' | 'invoices') {
    const create = kind === 'create',
      rows = create ? this.eligible() : this.invoices();
    if (
      this.busy() ||
      !confirm(
        (create ? 'Utworzyć płatne przesyłki' : 'Wystawić brakujące faktury dla opłaconych zamówień z żądaniem faktury') +
          '? ' +
          rows.map((r) => '#' + r.o.number).join(', '),
      )
    )
      return;
    this.busy.set(true);
    try {
      for (const row of rows) {
        const id = row.o.id;
        try {
          let result = '';
          const current = await firstValueFrom(this.orders.order(this.t, id));
          if (current.version !== row.o.version) throw new Error('Zamówienie zmieniło się. Odśwież dane.');
          if (create && row.input) {
            const shipment = await firstValueFrom(this.shipping.createShipment(this.t, id, row.input));
            this.rows.update((rs) => rs.map((r) => (r === row ? { ...r, input: null, shipments: [shipment] } : r)));
            result = shipment.labelAvailable ? 'Etykieta gotowa' : 'Trwa tworzenie. Sprawdź w zamówieniu.';
          } else if (!create) {
            const existing = await firstValueFrom(this.invoicing.invoice(this.t, id));
            if (existing) result = 'Dokument już zgłoszony. Sprawdź status w zamówieniu.';
            else {
              const inv = await firstValueFrom(this.invoicing.issue(this.t, id));
              result = inv.status === 'ISSUED' ? 'Wystawiono ' + inv.number : 'Sprawdź błąd faktury w zamówieniu.';
            }
          }
          this.add('#' + row.o.number + ' · ' + result);
        } catch (e) {
          if (create) this.rows.update((rs) => rs.map((r) => (r === row ? { ...r, input: null } : r)));
          this.add('#' + row.o.number + ' · ' + ApiError.from(e).message + ' Sprawdź przed ponowieniem.');
        }
      }
    } finally {
      this.busy.set(false);
    }
  }
  async pdf() {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      downloadBlob(await firstValueFrom(this.api.labels(this.t, this.labels())), 'etykiety.pdf');
    } catch {
      this.toast.error('Nie udało się pobrać etykiet. Sprawdź status u przewoźnika.');
    } finally {
      this.busy.set(false);
    }
  }
  print() {
    const w = window.open('', '_blank');
    if (!w) {
      this.toast.error('Zezwól na otwieranie okna wydruku.');
      return;
    }
    w.opener = null;
    w.document.title = 'Lista kompletacji';
    const list = w.document.createElement('main');
    w.document.body.append(list);
    list.style.cssText = 'font:16px system-ui;white-space:pre-wrap;line-height:1.6';
    list.textContent = [
      'Lista kompletacji',
      ...this.picks().map((i) => i.qty + ' × ' + i.title + '\n' + i.orders.join(' · ')),
    ].join('\n\n');
    w.print();
  }
  close() {
    if (!this.busy()) this.done.emit();
  }
}
