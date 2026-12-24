import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CatalogApi, OrderEditLine, OrderEditPreview, OrdersApi } from '@shopivo/api-client';
import { Order, OrderAddress, ProductRow } from '@shopivo/shared-models';
import { AlertComponent, ButtonComponent, DialogComponent, FieldComponent, LoadingComponent, MoneyPipe, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

/** A line in the edit dialog: one already in the order (itemId) or a product being added (variantId). */
interface EditRow { key: string; itemId: string | null; variantId: string | null; name: string; title: string | null; unitMinor: number; quantity: number; }

/**
 * Changing the products of a placed order: quantities, removal, added products. Every change is priced by the server
 * (the same calculation that saves it), so the totals and the payment difference shown are the ones that will apply.
 */
@Component({
  selector: 'sv-order-edit',
  imports: [FormsModule, LucideDynamicIcon, AlertComponent, ButtonComponent, DialogComponent, LoadingComponent, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-dialog [heading]="'Edytuj zamówienie #' + order().number" [open]="open()" [width]="680" (closed)="closed.emit()">
      @if (error(); as e) {<sv-alert tone="error" class="mb-4">{{ e }}</sv-alert>}
      <ul class="divide-y divide-line rounded-[12px] border border-line" aria-label="Produkty w zamówieniu">
        @for (r of rows(); track r.key; let i = $index) {
          <li class="flex flex-wrap items-center gap-3 px-3.5 py-3" [class.opacity-50]="r.quantity === 0">
            <div class="min-w-0 flex-1">
              <p class="truncate text-[13.5px] font-medium text-ink">{{ r.name }}@if (!r.itemId) {<span class="font-normal text-ink-muted">&nbsp;· dodany</span>}</p>
              <p class="text-[12px] text-ink-muted">@if (r.title) {{{ r.title }} · }{{ r.unitMinor | svMoney: order().currency }} / szt.</p>
              @if (problem(r); as p) {<p class="mt-1 text-[12px] font-medium text-danger-ink">{{ p }}</p>}
            </div>
            @if (r.quantity === 0) {
              <span class="text-[12.5px] text-ink-muted">Usunięty</span>
              <button sv-button type="button" size="sm" variant="ghost" (click)="setQty(i, 1)">Przywróć</button>
            } @else {
              <input class="sv-input !h-9 w-20" type="number" min="1" max="999" [name]="'eq' + i" [attr.aria-label]="'Ilość ' + r.name"
                [ngModel]="r.quantity" (ngModelChange)="setQty(i, $event)" />
              <span class="w-24 text-right text-[13.5px] font-medium tabular-nums text-ink">{{ r.unitMinor * r.quantity | svMoney: order().currency }}</span>
              <button sv-button type="button" variant="ghost" size="icon" [attr.aria-label]="'Usuń ' + r.name" (click)="remove(i)"><svg [lucideIcon]="icons.trash" /></button>
            }
          </li>
        }
      </ul>

      <div class="relative mt-4">
        <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
        <input class="sv-input pl-9" name="edit-search" type="search" placeholder="Dodaj produkt — szukaj po nazwie lub SKU" aria-label="Dodaj produkt"
          [ngModel]="query()" (ngModelChange)="query.set($event)" autocomplete="off" />
      </div>
      @if (query().trim().length >= 2) {
        @if (results.isLoading()) {
          <sv-loading />
        } @else {
          <ul class="mt-2 max-h-56 overflow-y-auto rounded-[var(--radius-control)] border border-line">
            @for (p of results.value()?.items; track p.id) {
              <li class="border-b border-line last:border-b-0">
                <button type="button" class="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-[13px] hover:bg-hover" (click)="pick(p)">
                  <span class="min-w-0"><span class="block truncate font-medium text-ink">{{ p.name }}</span>
                    <span class="text-ink-muted">{{ p.variantCount > 1 ? p.variantCount + ' wariantów' : (p.sku || '') }}</span></span>
                  <span class="shrink-0 tabular-nums text-ink-soft">{{ p.minPriceMinor | svMoney: order().currency }}</span>
                </button>
              </li>
            } @empty {
              <li class="px-3 py-2.5 text-[13px] text-ink-muted">Brak aktywnych produktów.</li>
            }
          </ul>
        }
      }
      @if (variantPick(); as vp) {
        <div class="mt-3 rounded-[var(--radius-control)] bg-canvas p-3">
          <p class="text-[13px] font-medium text-ink">Wybierz wariant: {{ vp.name }}</p>
          <div class="mt-2 flex flex-wrap gap-2">
            @for (v of vp.variants; track v.id) {
              <button sv-button type="button" size="sm" variant="secondary" (click)="add(vp.name, v.id, v.title, v.priceMinor)">{{ v.title }} · {{ v.priceMinor | svMoney: order().currency }}</button>
            }
          </div>
        </div>
      }

      <dl class="mt-5 space-y-1.5 border-t border-line pt-4 text-[13px]" aria-live="polite">
        @if (preview(); as p) {
          <div class="flex justify-between gap-4"><dt class="text-ink-soft">Produkty</dt><dd class="tabular-nums">{{ p.subtotalMinor | svMoney: order().currency }}</dd></div>
          @if (p.discountMinor > 0) {
            <div class="flex justify-between gap-4 text-success-ink"><dt>Rabat</dt><dd class="tabular-nums">−{{ p.discountMinor | svMoney: order().currency }}</dd></div>
          }
          @if (p.feesMinor > 0) {
            <div class="flex justify-between gap-4"><dt class="text-ink-soft">Dostawa i opłaty</dt><dd class="tabular-nums">{{ p.feesMinor | svMoney: order().currency }}</dd></div>
          }
          <div class="flex justify-between gap-4 pt-1.5 text-[15px] font-semibold text-ink"><dt>Razem</dt>
            <dd class="tabular-nums">@if (p.totalMinor !== p.previousTotalMinor) {<span class="mr-2 text-[13px] font-normal text-ink-muted line-through">{{ p.previousTotalMinor | svMoney: order().currency }}</span>}{{ p.totalMinor | svMoney: order().currency }}</dd></div>
          @if (p.balanceMinor !== null && p.balanceMinor !== 0) {
            <div class="flex justify-between gap-4 font-medium" [class]="p.balanceMinor > 0 ? 'text-warning-ink' : 'text-info-ink'">
              <dt>{{ p.balanceMinor > 0 ? 'Klient dopłaci' : 'Zwrócisz klientowi' }}</dt><dd class="tabular-nums">{{ abs(p.balanceMinor) | svMoney: order().currency }}</dd></div>
          }
        } @else if (previewing()) {
          <dd class="text-ink-muted">Liczę sumy…</dd>
        }
      </dl>
      <p class="mt-3 text-[12px] leading-5 text-ink-muted">Produkty z zamówienia zostają w swojej cenie. Dodane mają aktualną cenę z katalogu, bez rabatu.
        Koszt dostawy się nie zmienia. Stany magazynowe zmienią się po zapisaniu.</p>
      <label class="mt-4 flex items-center gap-2.5 text-[13px] text-ink">
        <input type="checkbox" class="sv-checkbox" name="notify" [ngModel]="notify()" (ngModelChange)="notify.set($event)" />Wyślij klientowi e-mail z nowym podsumowaniem</label>

      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="closed.emit()">Anuluj</button>
        <button sv-button type="button" [loading]="saving()" [disabled]="!canSave()" (click)="save()">Zapisz zmiany</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class OrderEditComponent {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(OrdersApi);
  private readonly catalog = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;

  readonly order = input.required<Order>();
  readonly open = input(false);
  readonly saved = output<Order>();
  readonly closed = output<void>();

  protected readonly rows = signal<EditRow[]>([]);
  protected readonly query = signal('');
  protected readonly variantPick = signal<{ name: string; variants: { id: string; title: string; priceMinor: number }[] } | null>(null);
  protected readonly preview = signal<OrderEditPreview | null>(null);
  protected readonly previewing = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly notify = signal(true);
  protected readonly canSave = computed(() => {
    const p = this.preview();
    return !!p && p.changed && p.valid && !this.previewing() && this.rows().some((r) => r.quantity > 0);
  });

  protected readonly results = rxResource({
    params: () => (this.query().trim().length >= 2 ? { t: this.ctx.tenantId(), q: this.query() } : undefined),
    stream: ({ params }) => this.catalog.products(params.t, { q: params.q, status: 'ACTIVE', page: 0, size: 8 }),
  });

  private timer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;

  constructor() {
    // Opening starts from the order as it is now
    effect(() => {
      if (!this.open()) return;
      const o = this.order();
      untracked(() => {
        this.rows.set(o.items.map((i) => ({ key: i.id, itemId: i.id, variantId: i.variantId, name: i.name, title: i.variantTitle,
          unitMinor: i.unitPriceMinor, quantity: i.quantity })));
        this.query.set('');
        this.variantPick.set(null);
        this.error.set(null);
        this.notify.set(true);
        this.preview.set(null);
        this.schedule();
      });
    });
    inject(DestroyRef).onDestroy(() => { if (this.timer) clearTimeout(this.timer); });
  }

  protected abs(n: number): number {
    return Math.abs(n);
  }

  protected problem(r: EditRow): string | null {
    const lines = this.preview()?.lines ?? [];
    const line = r.itemId ? lines.find((l) => l.itemId === r.itemId) : lines.find((l) => !l.itemId && l.variantId === r.variantId);
    return line?.problem ?? null;
  }

  protected setQty(i: number, q: number | string): void {
    const n = Math.min(999, Math.max(1, Math.round(Number(q) || 1)));
    this.rows.update((rs) => rs.map((r, j) => (j === i ? { ...r, quantity: n } : r)));
    this.schedule();
  }

  /** A line from the order stays listed as removed (it can be restored); an added one just goes. */
  protected remove(i: number): void {
    this.rows.update((rs) => rs[i].itemId ? rs.map((r, j) => (j === i ? { ...r, quantity: 0 } : r)) : rs.filter((_, j) => j !== i));
    this.schedule();
  }

  protected async pick(p: ProductRow): Promise<void> {
    try {
      const full = await firstValueFrom(this.catalog.product(this.ctx.tenantId(), p.id));
      this.query.set('');
      if (full.variants.length === 1) this.add(full.name, full.variants[0].id, '', full.variants[0].priceMinor);
      else this.variantPick.set({ name: full.name, variants: full.variants.map((v) => ({ id: v.id, title: v.title, priceMinor: v.priceMinor })) });
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }

  /** The same product again: one more on its line (a line from the order keeps its price). */
  protected add(name: string, variantId: string, title: string, unitMinor: number): void {
    this.variantPick.set(null);
    const i = this.rows().findIndex((r) => r.variantId === variantId);
    if (i >= 0) {
      this.rows.update((rs) => rs.map((r, j) => (j === i ? { ...r, quantity: Math.min(999, r.quantity + 1) } : r)));
    } else {
      this.rows.update((rs) => [...rs, { key: 'new-' + variantId, itemId: null, variantId, name, title: title || null, unitMinor, quantity: 1 }]);
    }
    this.schedule();
  }

  private lines(): OrderEditLine[] {
    return this.rows().filter((r) => r.itemId || r.quantity > 0)
      .map((r) => (r.itemId ? { itemId: r.itemId, quantity: r.quantity } : { variantId: r.variantId, quantity: r.quantity }));
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.previewing.set(true);
    this.timer = setTimeout(() => void this.refresh(), 250);
  }

  private async refresh(): Promise<void> {
    const seq = ++this.seq;
    if (!this.rows().some((r) => r.quantity > 0)) {
      this.preview.set(null);
      this.previewing.set(false);
      this.error.set('Zamówienie musi mieć co najmniej jeden produkt. Aby z niego zrezygnować, anuluj je.');
      return;
    }
    try {
      const p = await firstValueFrom(this.api.previewEdit(this.ctx.tenantId(), this.order().id, this.lines()));
      if (seq !== this.seq) return;
      this.preview.set(p);
      this.error.set(null);
    } catch (e) {
      if (seq !== this.seq) return;
      this.preview.set(null);
      this.error.set(ApiError.from(e).message);
    } finally {
      if (seq === this.seq) this.previewing.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    try {
      const o = await firstValueFrom(this.api.applyEdit(this.ctx.tenantId(), this.order().id, this.lines(), this.order().version, this.notify()));
      this.toast.success(this.notify() ? 'Zapisano zmiany. Klient dostanie e-mail.' : 'Zapisano zmiany w zamówieniu.');
      this.saved.emit(o);
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }
}

/** Changing the delivery address of an order that has not shipped yet. */
@Component({
  selector: 'sv-order-address',
  imports: [FormsModule, AlertComponent, ButtonComponent, DialogComponent, FieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-dialog heading="Zmień adres dostawy" [open]="open()" [width]="520" (closed)="closed.emit()">
      @if (error(); as e) {<sv-alert tone="error" class="mb-4">{{ e }}</sv-alert>}
      <div class="grid gap-4 sm:grid-cols-2">
        <sv-field label="Odbiorca" for="ad-name" class="sm:col-span-2"><input id="ad-name" name="ad-name" class="sv-input" maxlength="200" [(ngModel)]="a.name" /></sv-field>
        <sv-field label="Firma" for="ad-co" [optional]="true" class="sm:col-span-2"><input id="ad-co" name="ad-co" class="sv-input" maxlength="200" [(ngModel)]="a.company" /></sv-field>
        <sv-field label="Ulica i numer" for="ad-l1" class="sm:col-span-2"><input id="ad-l1" name="ad-l1" class="sv-input" maxlength="200" [(ngModel)]="a.line1" /></sv-field>
        <sv-field label="Lokal, piętro" for="ad-l2" [optional]="true" class="sm:col-span-2"><input id="ad-l2" name="ad-l2" class="sv-input" maxlength="200" [(ngModel)]="a.line2" /></sv-field>
        <sv-field label="Kod pocztowy" for="ad-pc"><input id="ad-pc" name="ad-pc" class="sv-input" maxlength="12" placeholder="00-000" [(ngModel)]="a.postalCode" /></sv-field>
        <sv-field label="Miejscowość" for="ad-ci"><input id="ad-ci" name="ad-ci" class="sv-input" maxlength="100" [(ngModel)]="a.city" /></sv-field>
        <sv-field label="Telefon odbiorcy" for="ad-ph" [optional]="true" class="sm:col-span-2"><input id="ad-ph" name="ad-ph" type="tel" class="sv-input" maxlength="30" [(ngModel)]="a.phone" /></sv-field>
      </div>
      <p class="mt-3 text-[12px] text-ink-muted">Zmiana trafi do historii zamówienia. Klient nie dostaje osobnego e-maila.</p>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="closed.emit()">Anuluj</button>
        <button sv-button type="button" [loading]="saving()" (click)="save()">Zapisz adres</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class OrderAddressComponent {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(OrdersApi);
  private readonly toast = inject(ToastService);

  readonly order = input.required<Order>();
  readonly open = input(false);
  readonly saved = output<Order>();
  readonly closed = output<void>();

  protected a: OrderAddress = this.empty();
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);

  constructor() {
    const cdr = inject(ChangeDetectorRef);
    effect(() => {
      if (!this.open()) return;
      const current = this.order().shippingAddress;
      untracked(() => {
        this.a = current ? { ...current } : this.empty();
        this.error.set(null);
        cdr.markForCheck();
      });
    });
  }

  private empty(): OrderAddress {
    return { name: '', company: null, line1: '', line2: null, postalCode: '', city: '', countryCode: 'PL', phone: null };
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    const blank = (v: string | null) => (v && v.trim() ? v.trim() : null);
    try {
      const o = await firstValueFrom(this.api.changeShippingAddress(this.ctx.tenantId(), this.order().id,
        { ...this.a, company: blank(this.a.company), line2: blank(this.a.line2), phone: blank(this.a.phone) }, this.order().version));
      this.toast.success('Zmieniono adres dostawy.');
      this.saved.emit(o);
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }
}
