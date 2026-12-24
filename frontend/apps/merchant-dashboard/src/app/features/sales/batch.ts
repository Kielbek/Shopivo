import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ProductPhoto } from '../../shared/product-photo';
import { Component, computed, inject, signal } from '@angular/core';
import { ApiError, OrdersApi, ShippingApi, InvoicingApi } from '@shopivo/api-client';
import { Order, OrderItem, Shipment, ShipmentInput } from '@shopivo/shared-models';
import { ButtonComponent, icons, ToastService, downloadBlob } from '@shopivo/shared-ui';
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
  imports: [ButtonComponent, RouterLink, LucideDynamicIcon, ProductPhoto],
  styles: `
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1.8fr) minmax(310px, 1fr);
      gap: 20px;
      align-items: start;
    }
    header,
    .row,
    .heading,
    .action {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    header,
    .heading {
      justify-content: space-between;
      flex-wrap: wrap;
    }
    header {
      margin: 20px 0 24px;
    }
    h1 {
      font-size: clamp(23px, 3vw, 29px);
      font-weight: 600;
      letter-spacing: -0.045em;
    }
    .heading,
    h2 {
      font-size: 15px;
      font-weight: 600;
    }
    .heading,
    .row,
    .action {
      padding: 18px 20px;
    }
    .row,
    .action {
      border-top: 1px solid var(--color-line);
      font-size: 14px;
    }
    .row p,
    small {
      display: block;
      color: var(--color-ink-soft);
      font-size: 13px;
      font-weight: 400;
      margin-top: 3px;
    }
    .body {
      min-width: 0;
      flex: 1;
      overflow-wrap: anywhere;
    }
    .ref {
      display: inline-flex;
      align-items: center;
      margin: 8px 6px 0 0;
      background: var(--color-canvas);
      border: 1px solid var(--color-line);
      border-radius: 8px;
      font-size: 12px;
      padding: 3px 8px;
    }
    .ref:hover,
    a:hover {
      color: var(--color-primary);
    }
    .count {
      white-space: nowrap;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .action {
      width: 100%;
      text-align: left;
    }
    .action:disabled {
      opacity: 0.55;
    }
    .action:hover:enabled {
      background: var(--color-canvas);
    }
    .symbol {
      display: grid;
      place-items: center;
      flex: none;
      border-radius: 50%;
      width: 36px;
      height: 36px;
      background: var(--color-canvas);
    }
    .notice {
      padding: 16px 20px;
      background: #f2f6ff;
      font-size: 13px;
      overflow-wrap: anywhere;
    }
    .notice p {
      margin-bottom: 12px;
    }
    .empty {
      padding: 32px 20px;
      text-align: center;
      border-top: 1px solid var(--color-line);
      font-size: 14px;
    }
    @media (max-width: 980px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    @media (max-width: 520px) {
      .heading,
      .action,
      .row {
        padding: 14px;
        gap: 10px;
      }
      .count {
        font-size: 13px;
      }
      .row p,
      small {
        font-size: 12px;
      }
    }
  `,
  template: `
    <a class="inline-flex items-center gap-2 text-sm text-ink-soft" [routerLink]="back"
      ><svg [lucideIcon]="icons.arrowLeft" [size]="16" /> Zamówienia</a
    >
    <header>
      <div>
        <h1>Realizacja zbiorcza</h1>
        <small aria-live="polite">{{
          loading() ? 'Wczytywanie zamówień…' : 'Wybrane zamówienia: ' + rows().length + ' · Do zebrania: ' + units() + ' szt.'
        }}</small>
      </div>
      <button sv-button [disabled]="!picks().length || loading()" (click)="print()">
        <svg [lucideIcon]="icons.printer" />Drukuj listę kompletacji
      </button>
    </header>
    @if (!loading()) {
      <div class="layout">
        <div class="space-y-5 min-w-0">
          <section class="sv-card">
            <div class="heading">
              <h2>Produkty do zebrania</h2>
              <svg [lucideIcon]="icons.box" [size]="19" class="text-ink-muted" />
            </div>
            @for (i of picks(); track i.key) {
              <div class="row">
                <sv-product-photo [size]="64" [src]="i.item.imageUrl" />
                <div class="body">
                  <strong class="font-medium">{{ i.item.name }}</strong>
                  <p>
                    {{ i.item.variantTitle }} {{ i.item.sku ? (i.item.variantTitle ? ' · ' : '') + 'SKU ' + i.item.sku : '' }}
                  </p>
                  @for (ref of i.orders; track $index) {
                    <a class="ref" [routerLink]="['/sklep', t, 'zamowienia', ref.id]">#{{ ref.number }} × {{ ref.qty }}</a>
                  }
                </div>
                <span class="count">{{ i.qty }} szt.</span>
              </div>
            } @empty {
              <p class="empty">
                Brak produktów do zebrania.<small>Lista obejmuje niespakowane zamówienia opłacone i za pobraniem.</small>
              </p>
            }
          </section>
          <section class="sv-card">
            <div class="heading">
              <h2>Zamówienia</h2>
              <small>{{ rows().length }}</small>
            </div>
            @for (row of rows(); track row.o.id) {
              <div class="row">
                <div class="body">
                  <a class="font-semibold" [routerLink]="['/sklep', t, 'zamowienia', row.o.id]">#{{ row.o.number }}</a> ·
                  {{ row.o.shippingMethodName || 'Bez dostawy' }}
                  <small>{{ description(row) }}</small>
                </div>
                @if (row.o.status === 'PROCESSING' && !row.p.packedAt && hasPick(row)) {
                  <a sv-button variant="secondary" size="sm" [routerLink]="['/sklep', t, 'zamowienia', row.o.id, 'pakowanie']"
                    >Pakuj</a
                  >
                } @else if (row.p.packedAt) {
                  <span class="rounded-full bg-success-soft text-success-ink px-2 py-1 text-xs">Spakowano</span>
                }
              </div>
            }
          </section>
        </div>
        <aside class="min-w-0 space-y-4">
          <section class="sv-card overflow-hidden">
            <h2 class="heading">Przesyłki i dokumenty</h2>
            @for (a of actions; track a.kind) {
              <button
                type="button"
                class="action"
                [disabled]="busy() || !a.count || (a.kind === 'pdf' && a.count > 25)"
                (click)="choose(a.kind)"
              >
                <span class="symbol"><svg [lucideIcon]="a.icon" [size]="18" /></span>
                <span class="body font-medium"
                  >{{ a.title }}<small>{{ a.hint }}</small></span
                >
                <svg [lucideIcon]="icons.chevronRight" [size]="16" />
              </button>
              @if (pending() === a.kind) {
                <div class="notice">
                  <p>
                    {{
                      a.kind === 'create'
                        ? 'Nadanie może wiązać się z opłatą. Sprawdź gabaryty paczek.'
                        : 'Wystawimy tylko brakujące faktury dla opłaconych zamówień.'
                    }}
                  </p>
                  <p>{{ targets() }}</p>
                  <div class="flex flex-wrap gap-2">
                    <button sv-button size="sm" (click)="confirmAction()">Potwierdź</button>
                    <button sv-button size="sm" variant="secondary" (click)="pending.set(null)">Anuluj</button>
                  </div>
                </div>
              }
            }
          </section>
          @if (busy() || log().length) {
            <section role="status" class="sv-card p-5 text-sm">
              <h2>{{ busy() ? 'Przetwarzanie…' : 'Wyniki' }}</h2>
              @for (message of log(); track $index) {
                <p class="mt-2">{{ message }}</p>
              }
            </section>
          }
          <p class="px-2 text-xs leading-5 text-ink-muted">
            Nadania zbiorcze obejmują spakowane zamówienia z jedną paczką i kompletem wymiarów. Szacunek uwzględnia 2 cm i 150 g
            na opakowanie.
          </p>
        </aside>
      </div>
    }
  `,
})
export class Batch {
  readonly icons = icons;
  private ctx = inject(StoreContext);
  readonly t = this.ctx.tenantId();
  readonly back = ['/sklep', this.t, 'zamowienia'];
  private ids = [
    ...new Set(
      (inject(ActivatedRoute).snapshot.queryParamMap.get('ids') ?? '').split(',').filter((id) => /^[a-zA-Z0-9-]{1,64}$/.test(id)),
    ),
  ].slice(0, 100);
  pending = signal<'create' | 'invoices' | null>(null);
  units = computed(() => this.picks().reduce((n, i) => n + i.qty, 0));
  targets = computed(() =>
    (this.pending() === 'create' ? this.eligible() : this.invoices()).map((r) => '#' + r.o.number).join(', '),
  );
  get actions() {
    return [
      {
        kind: 'create',
        icon: icons.shipping,
        title: 'Utwórz przesyłki',
        hint: 'Gotowe do nadania: ' + this.eligible().length,
        count: this.eligible().length,
      },
      {
        kind: 'pdf',
        icon: icons.printer,
        title: 'Pobierz etykiety PDF',
        hint: this.labels().length > 25 ? 'Wybierz do 25 etykiet' : 'Dostępne etykiety: ' + this.labels().length,
        count: this.labels().length,
      },
      {
        kind: 'invoices',
        icon: icons.receipt,
        title: 'Wystaw faktury',
        hint: 'Prośby o fakturę: ' + this.invoices().length,
        count: this.invoices().length,
      },
    ] as const;
  }
  hasPick(row: Row) {
    return this.picks().some((i) => i.orders.some((o) => o.id === row.o.id));
  }
  choose(kind: 'create' | 'invoices' | 'pdf') {
    if (kind === 'pdf') {
      this.pending.set(null);
      void this.pdf();
      return;
    }
    this.pending.set(this.pending() === kind ? null : kind);
  }
  confirmAction() {
    const kind = this.pending();
    this.pending.set(null);
    if (kind) void this.run(kind);
  }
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
    const map = new Map<
      string,
      { key: string; item: OrderItem; orders: { id: string; number: number; qty: number }[]; qty: number }
    >();
    for (const { o, p } of this.rows()) {
      if (
        p.packedAt ||
        !['NEW', 'PROCESSING'].includes(o.status) ||
        !(o.paymentStatus === 'PAID' || (o.paymentMethod === 'COD' && o.paymentStatus === 'UNPAID'))
      )
        continue;
      for (const i of physical(o, p)) {
        const key = i.variantId ?? o.id + ':' + i.id;
        const row = map.get(key) ?? { key, item: i, orders: [] as { id: string; number: number; qty: number }[], qty: 0 };
        if (!row.item.imageUrl && i.imageUrl) row.item = i;
        row.qty += i.quantity;
        row.orders.push({ id: o.id, number: o.number, qty: i.quantity });
        map.set(key, row);
      }
    }
    return [...map.values()];
  });
  async ngOnInit() {
    if (!this.ctx.can('ORDERS_WRITE') || !this.ids.length) {
      this.add('Wróć do listy i wybierz zamówienia z uprawnieniami do edycji.');
      this.loading.set(false);
      return;
    }
    for (const id of this.ids) {
      try {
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
        this.add('Pominięto pozycję ' + (this.ids.indexOf(id) + 1) + ' z listy. Nie udało się pobrać danych.');
      }
    }
    this.loading.set(false);
  }
  description({ input: i, shipments }: Row) {
    if (!i) return shipments.length ? 'Przesyłki: ' + shipments.length : 'Bez nowego nadania';
    return (
      (i.template
        ? 'Gabaryt ' + (i.template === 'small' ? 'A' : i.template === 'medium' ? 'B' : 'C')
        : [i.lengthMm, i.widthMm, i.heightMm].join(' × ') + ' mm, ' + i.weightGrams + ' g') +
      (i.sendingMethod === 'COURIER_PICKUP' ? ' · Kurier' : ' · Nadanie własne')
    );
  }
  private add(m: string) {
    this.log.update((log) => [...log, m]);
  }
  async run(kind: 'create' | 'invoices') {
    const create = kind === 'create',
      rows = create ? this.eligible() : this.invoices();
    if (this.busy() || !rows.length) return;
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
    list.style.cssText = 'font:15px system-ui;line-height:1.55';
    list.textContent = 'Lista kompletacji';
    for (const { item, orders, qty } of this.picks()) {
      const line = w.document.createElement('div');
      line.style.cssText =
        'display:flex;align-items:center;gap:14px;padding:12px 0;border-bottom:1px solid #ddd;break-inside:avoid;white-space:pre-line';
      if (item.imageUrl) {
        const photo = w.document.createElement('img');
        photo.src = new URL(item.imageUrl, document.baseURI).href;
        photo.alt = '';
        photo.style.cssText = 'width:58px;height:58px;object-fit:contain';
        line.append(photo);
      }
      line.append(
        qty +
          ' × ' +
          [item.name, item.variantTitle, item.sku].filter(Boolean).join(' · ') +
          '\n' +
          orders.map((o) => '#' + o.number + ' × ' + o.qty).join(' · '),
      );
      list.append(line);
    }
    void Promise.allSettled(Array.from(w.document.images, (image) => image.decode())).then(() => {
      if (!w.closed) w.print();
    });
  }
}
