import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, DiscountCode, DiscountCodesApi, DiscountUniqueCodes } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, DialogComponent, ToastService, icons } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

const SHOWN = 200;

/** The codes as CSV (Excel-friendly: BOM, semicolons): code, free/used, when, order number. */
export function uniqueCsv(list: DiscountUniqueCodes): string {
  const rows = list.codes.map((c) => [c.code, c.usedAt ? 'wykorzystany' : 'wolny', c.usedAt ?? '', c.orderNumber ?? ''].join(';'));
  return '\uFEFF' + ['kod;status;wykorzystany;zamowienie', ...rows].join('\r\n');
}

/**
 * "Kody jednorazowe" of a discount: a batch of different codes (e.g. one per printed card), each working once with the
 * discount's conditions. The merchant creates them, sees which were used by which order, downloads them as CSV,
 * decides whether the discount's own code still works and removes the unused ones.
 */
@Component({
  selector: 'sv-discount-unique',
  imports: [FormsModule, RouterLink, LucideDynamicIcon, DialogComponent, ButtonComponent, AlertComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lbl { display: block; margin-bottom: 6px; font-size: 12.5px; font-weight: 600; color: var(--color-ink); }
    .stat { font-size: 20px; font-weight: 600; color: var(--color-ink); font-variant-numeric: tabular-nums; }
    th { text-align: left; font-weight: 500; font-size: 12px; color: var(--color-ink-muted); padding: 8px 12px; }
    td { padding: 7px 12px; border-top: 1px solid var(--color-line); }
  `,
  template: `
    <sv-dialog heading="Kody jednorazowe" [width]="760" [open]="open()" (closed)="closed.emit()">
      @if (discount(); as d) {
        <div class="text-[13px] text-ink">
          <p class="text-ink-soft">Każdy kod działa raz, na tych samych warunkach co rabat {{ d.code }}. Wydrukuj je na kartach (każda karta z innym kodem) albo rozdaj
            w inny sposób — kod, którego ktoś już użył, nie zadziała drugi raz.</p>

          <div class="mt-4 grid grid-cols-3 rounded-[10px] border border-line">
            <div class="px-4 py-3"><span class="block text-[12px] text-ink-muted">Utworzone</span><span class="stat">{{ data()?.total ?? d.uniqueTotal }}</span></div>
            <div class="border-l border-line px-4 py-3"><span class="block text-[12px] text-ink-muted">Wykorzystane</span><span class="stat">{{ data()?.used ?? d.uniqueUsed }}</span></div>
            <div class="border-l border-line px-4 py-3"><span class="block text-[12px] text-ink-muted">Wolne</span><span class="stat">{{ (data()?.total ?? d.uniqueTotal) - (data()?.used ?? d.uniqueUsed) }}</span></div>
          </div>

          @if (canWrite) {
            <div class="mt-5 flex flex-wrap items-end gap-3">
              <div><label class="lbl" for="du-count">Liczba nowych kodów</label>
                <input id="du-count" type="number" min="1" max="1000" class="sv-input h-[34px] w-28 text-[13px] tabular-nums" [ngModel]="count()" (ngModelChange)="count.set(clamp($event))" /></div>
              <div><label class="lbl" for="du-prefix">Początek kodu <span class="font-normal text-ink-muted">(opcjonalnie)</span></label>
                <input id="du-prefix" class="sv-input h-[34px] w-44 text-[13px] uppercase" maxlength="20" placeholder="np. KARTA" [ngModel]="prefix()" (ngModelChange)="prefix.set($event)" /></div>
              <button sv-button size="sm" type="button" [loading]="busy()" (click)="generate()"><svg [lucideIcon]="icons.plus" />Utwórz kody</button>
            </div>
            <p class="mt-1.5 text-[12px] text-ink-muted">Przykład: {{ example() }}. Do 1000 naraz, do 10 000 na rabat. Bez liter, które łatwo pomylić (O/0, I/1).</p>

            <label class="mt-4 flex cursor-pointer items-start gap-2.5">
              <input type="checkbox" class="sv-checkbox mt-0.5" [disabled]="busy() || !(data()?.total)" [ngModel]="!(data()?.uniqueOnly ?? d.uniqueOnly)" (ngModelChange)="setShared($event)" />
              <span><span class="font-medium">Kod {{ d.code }} też działa</span>
                <span class="block text-[12px] text-ink-muted">Wyłącz, jeśli rabat ma działać tylko z kodami jednorazowymi (np. kod główny był gdzieś opublikowany).</span></span>
            </label>
          }

          @if (error(); as e) {<sv-alert tone="error" class="mt-4">{{ e }}</sv-alert>}

          @if (data(); as list) {
            @if (list.total) {
              <div class="mt-5 flex items-center justify-between gap-3">
                <span class="font-semibold">Kody</span>
                <div class="flex gap-2">
                  <button sv-button size="sm" variant="secondary" type="button" (click)="download(list)"><svg [lucideIcon]="icons.download" />Pobierz CSV</button>
                  @if (canWrite && list.total > list.used) {
                    <button sv-button size="sm" variant="ghost" type="button" class="!text-danger-ink" (click)="confirmDelete.set(true)"><svg [lucideIcon]="icons.trash" />Usuń wolne</button>
                  }
                </div>
              </div>
              <div class="mt-2 max-h-[320px] overflow-auto rounded-[10px] border border-line">
                <table class="w-full text-[13px]">
                  <thead class="sticky top-0 bg-table-head"><tr><th>Kod</th><th>Status</th><th>Zamówienie</th></tr></thead>
                  <tbody>
                    @for (c of shown(); track c.id) {
                      <tr>
                        <td class="font-mono tracking-wide">{{ c.code }}</td>
                        <td>@if (c.usedAt) {<span class="text-ink-soft">Wykorzystany {{ date(c.usedAt) }}</span>} @else {<span class="text-ink-muted">Wolny</span>}</td>
                        <td>@if (c.orderId) {<a class="text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', c.orderId]" (click)="closed.emit()">#{{ c.orderNumber }}</a>}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              @if (list.codes.length > shown().length) {
                <p class="mt-1.5 text-[12px] text-ink-muted">Pokazano {{ shown().length }} z {{ list.codes.length }} — pełną listę zawiera plik CSV.</p>
              }
            }
          }
        </div>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="closed.emit()">Zamknij</button>
        @if ((data()?.total ?? 0) > (data()?.used ?? 0)) {
          <button sv-button type="button" (click)="print.emit()"><svg [lucideIcon]="icons.printer" />Drukuj karty</button>
        }
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Usunąć wolne kody?" [open]="confirmDelete()" (closed)="confirmDelete.set(false)">
      Kody, których nikt jeszcze nie użył, przestaną działać — także te już wydrukowane. Wykorzystane zostają przy swoich zamówieniach.
      <ng-container dialog-actions>
        <button sv-button size="sm" variant="secondary" type="button" (click)="confirmDelete.set(false)">Anuluj</button>
        <button sv-button size="sm" variant="danger" type="button" [loading]="busy()" (click)="removeUnused()">Usuń</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class DiscountUniqueDialog {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(DiscountCodesApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');

  readonly discount = input<DiscountCode | null>(null);
  readonly open = input(false);
  readonly closed = output<void>();
  /** The discount again after a change (counts, "only single-use codes"). */
  readonly changed = output<void>();
  readonly print = output<void>();

  protected readonly data = signal<DiscountUniqueCodes | null>(null);
  protected readonly count = signal(100);
  protected readonly prefix = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly confirmDelete = signal(false);
  protected readonly shown = computed(() => (this.data()?.codes ?? []).slice(0, SHOWN));
  protected readonly example = computed(() => {
    const p = this.prefix().trim().toUpperCase().replace(/\s+/g, '-');
    return (p ? p + '-' : '') + '7KQ2M9XA';
  });

  constructor() {
    effect(() => {
      const d = this.discount();
      if (d && this.open()) {
        this.error.set(null);
        if (!this.prefix()) this.prefix.set((d.code ?? '').slice(0, 20));
        void this.load(d.id);
      }
    });
  }

  protected clamp(v: unknown): number {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(1000, Math.max(1, n)) : 1;
  }

  protected date(iso: string): string {
    return new Date(iso).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Warsaw' });
  }

  private async load(id: string): Promise<void> {
    try {
      this.data.set(await firstValueFrom(this.api.uniqueCodes(this.ctx.tenantId(), id)));
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    }
  }

  protected generate(): Promise<void> {
    return this.run({ count: this.count(), prefix: this.prefix().trim() || null }, (before, after) =>
      `Utworzono ${after.total - before} ${after.total - before === 1 ? 'kod' : 'kodów'}.`);
  }

  protected setShared(works: boolean): Promise<void> {
    return this.run({ uniqueOnly: !works }, () => (works ? 'Kod główny znów działa.' : 'Rabat działa teraz tylko z kodami jednorazowymi.'));
  }

  private async run(body: { count?: number; prefix?: string | null; uniqueOnly?: boolean }, done: (before: number, after: DiscountUniqueCodes) => string): Promise<void> {
    const d = this.discount();
    if (!d || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const before = this.data()?.total ?? 0;
    try {
      const after = await firstValueFrom(this.api.generateUnique(this.ctx.tenantId(), d.id, body));
      this.data.set(after);
      this.toast.success(done(before, after));
      this.changed.emit();
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async removeUnused(): Promise<void> {
    const d = this.discount();
    if (!d) return;
    this.busy.set(true);
    try {
      this.data.set(await firstValueFrom(this.api.deleteUnusedUnique(this.ctx.tenantId(), d.id)));
      this.toast.success('Usunięto wolne kody.');
      this.changed.emit();
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
      this.confirmDelete.set(false);
    }
  }

  protected download(list: DiscountUniqueCodes): void {
    const url = URL.createObjectURL(new Blob([uniqueCsv(list)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `kody-${(this.discount()?.code ?? 'rabat').toLowerCase()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
