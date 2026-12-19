import { SectionTabsComponent } from '../store/section-tabs';
import { ChangeDetectionStrategy, Component, effect, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CatalogApi, type SoldOutDisplay } from '@shopivo/api-client';
import { InventoryRow, MOVEMENT_REASON_LABELS, MovementReason } from '@shopivo/shared-models';
import {
  PagerComponent, TooltipDirective, plural,
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, DialogComponent, EmptyStateComponent, FieldComponent,
  LoadingComponent, PageHeaderComponent, IconName, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

type Mode = 'ADD' | 'REMOVE' | 'SET';
const REASONS: Record<Mode, MovementReason[]> = { ADD: ['RECEIPT', 'RETURN', 'ADJUSTMENT'], REMOVE: ['DAMAGE', 'ADJUSTMENT'], SET: ['CORRECTION'] };

@Component({
  selector: 'sv-inventory-page',
  imports: [TooltipDirective, PagerComponent, SectionTabsComponent, FormsModule, RouterLink, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent,
    AlertComponent, LoadingComponent, EmptyStateComponent, DialogComponent, FieldComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Magazyn" description="Stany wariantów z historią każdej zmiany." />
    <sv-section-tabs section="produkty" />

    <sv-card class="mt-6">
      <div class="flex items-start justify-between gap-4">
        <div class="max-w-xl">
          <h2 class="text-[15px] font-semibold text-ink">Wyprzedane produkty w sklepie</h2>
          <p class="mt-1 text-[13px] leading-relaxed text-ink-muted">Produkt jest wyprzedany, gdy żaden wariant nie ma stanu i nie przyjmujesz zamówień na brak. Jego strona zawsze się otwiera — zmienia się tylko miejsce na listach.</p>
        </div>
        @if (savingDisplay()) {
          <span class="shrink-0 pt-0.5 text-[12px] text-ink-muted" aria-live="polite">Zapisywanie…</span>
        }
      </div>
      <div class="mt-4 grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Wyprzedane produkty w sklepie">
        @for (o of soldOutOptions; track o.id) {
          @let on = soldOut() === o.id;
          <label class="relative flex flex-col overflow-hidden rounded-[12px] border bg-white transition-[border-color,box-shadow] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-ring"
            [class]="on ? 'border-primary shadow-[0_0_0_1px_var(--color-primary)]' : canWrite ? 'border-line hover:border-line-strong' : 'border-line'"
            [class.cursor-pointer]="canWrite" [class.opacity-60]="!canWrite">
            <input type="radio" name="soldOut" class="sr-only" [value]="o.id" [checked]="on" [disabled]="!canWrite || savingDisplay()"
              (change)="saveSoldOut(o.id)" />
            <span class="grid grid-cols-4 gap-1.5 border-b border-line px-4 py-3.5 transition-colors" aria-hidden="true"
              [class]="on ? 'bg-primary-soft' : 'bg-canvas'">
              @for (t of o.preview; track $index) {
                @if (t === 'gone') {
                  <span class="aspect-[4/3] rounded-[5px] border border-dashed sm:aspect-[3/4] border-line-strong"></span>
                } @else {
                  <span class="relative flex aspect-[4/3] flex-col sm:aspect-[3/4] overflow-hidden rounded-[5px] border border-line bg-white">
                    <span class="m-[3px] flex-1 rounded-[3px]" [class]="t === 'sold' ? 'bg-line/50' : 'bg-line'"></span>
                    <span class="mx-[3px] mb-[3px] h-[3px] w-2/3 rounded-full" [class]="t === 'sold' ? 'bg-line' : 'bg-line-strong'"></span>
                    @if (t === 'sold') {
                      <span class="absolute left-[3px] top-[3px] h-[5px] w-[55%] rounded-[2px] bg-ink"></span>
                    }
                  </span>
                }
              }
            </span>
            <span class="flex flex-1 items-start gap-3 px-4 py-3">
              <span class="flex-1">
                <span class="block text-[13px] font-semibold text-ink">{{ o.label }}</span>
                <span class="mt-0.5 block text-[12px] leading-snug text-ink-muted">{{ o.hint }}</span>
              </span>
              <span class="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px] transition-colors"
                [class]="on ? 'border-primary bg-primary' : 'border-line-strong'">
                @if (on) { <svg [lucideIcon]="icons.check" [size]="11" [strokeWidth]="3" class="text-white" /> }
              </span>
            </span>
          </label>
        }
      </div>
    </sv-card>

    <sv-card class="mt-4" [flush]="true">
      <div class="flex flex-col gap-3 px-5 pt-5 sm:flex-row sm:items-center">
        <div class="relative sm:w-80">
          <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input class="sv-input pl-9" type="search" placeholder="Produkt lub SKU…" aria-label="Szukaj w magazynie"
            [ngModel]="query()" (ngModelChange)="query.set($event); page.set(0)" />
        </div>
        <label class="flex items-center gap-2.5 text-[13px] text-ink sm:ml-auto">
          <input type="checkbox" role="switch" class="sv-switch" [ngModel]="lowOnly()" (ngModelChange)="lowOnly.set($event); page.set(0)" />
          Tylko do uzupełnienia
        </label>
      </div>
      @if (rows.isLoading() && !rows.value()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (rows.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać stanów.</sv-alert></div>
      } @else if (!rows.value()?.items?.length) {
        <sv-empty-state icon="inventory" [illustration]="query() ? 'search' : lowOnly() ? 'stock-ok' : 'inventory'" [title]="query() ? 'Brak wyników' : lowOnly() ? 'Stany w porządku' : 'Brak śledzonych stanów'"
          [description]="query() ? 'Zmień wyszukiwaną frazę.' : lowOnly() ? 'Żaden wariant nie spadł poniżej progu niskiego stanu.' : 'Stany pojawią się po dodaniu produktów ze śledzeniem magazynu.'" />
      } @else {
        <div class="overflow-x-auto px-5 py-3">
          <table class="sv-table sv-table--cards min-w-[780px]">
            <thead><tr><th scope="col">Produkt</th><th scope="col">SKU</th><th scope="col" class="text-right">Na stanie</th>
              <th scope="col" class="text-right">Zarezerwowane</th><th scope="col" class="text-right">Dostępne</th><th scope="col">Status</th>
              <th scope="col"><span class="sr-only">Akcje</span></th></tr></thead>
            <tbody>
              @for (r of rows.value()!.items; track r.variantId) {
                <tr class="group">
                  <td data-card="full">
                    <div class="flex items-center gap-3">
                      <span class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-canvas text-ink-muted">
                        @if (r.thumbnailUrl) {<img [src]="r.thumbnailUrl" alt="" class="size-full object-cover" loading="lazy" />}
                        @else {<svg [lucideIcon]="icons.image" [size]="16" />}
                      </span>
                      <div class="min-w-0">
                        <a class="font-medium text-ink hover:text-primary-strong" [routerLink]="['/sklep', ctx.tenantId(), 'produkty', r.productId]">{{ r.productName }}</a>
                        @if (r.variantTitle) {<p class="text-[12px] text-ink-muted">{{ r.variantTitle }}</p>}
                      </div>
                    </div>
                  </td>
                  <td class="text-ink-soft" data-label="SKU">{{ r.sku || '—' }}</td>
                  <td class="text-right tabular-nums" data-label="Na stanie">{{ r.onHand }}</td>
                  <td class="text-right tabular-nums text-ink-muted" data-label="Zarezerw.">{{ r.reserved }}</td>
                  <td class="text-right font-medium tabular-nums" data-label="Dostępne">{{ r.available }}</td>
                  <td>
                    @if (r.productStatus !== 'ACTIVE') {<sv-badge tone="neutral" title="Produkt nie jest w sprzedaży, więc stan nie jest alarmem">{{ r.productStatus === 'DRAFT' ? 'Szkic' : 'Archiwum' }}</sv-badge>}
                    @else if (r.available <= 0) {<sv-badge tone="danger">Brak</sv-badge>}
                    @else if (r.low) {<sv-badge tone="warning">Niski (≤ {{ r.lowStockThreshold }})</sv-badge>}
                    @else {<sv-badge tone="success">OK</sv-badge>}
                  </td>
                  <td class="w-px whitespace-nowrap text-right" data-card="full">
                    <!-- Quiet row actions: icon buttons that come forward on row hover or keyboard focus (always visible on touch). -->
                    <span class="inline-flex gap-0.5 transition-opacity [@media(hover:hover)]:opacity-40 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
                      <button sv-button size="icon" variant="ghost" class="!size-8" (click)="openHistory(r)" svTooltip="Historia zmian" svTooltipSide="bottom"
                        [attr.aria-label]="'Historia zmian: ' + r.productName"><svg [lucideIcon]="icons.history" /></button>
                      @if (canWrite) {
                        <button sv-button size="icon" variant="ghost" class="!size-8" (click)="openAdjust(r)" svTooltip="Zmień stan" svTooltipSide="bottom"
                          [attr.aria-label]="'Zmień stan: ' + r.productName"><svg [lucideIcon]="icons.pencil" /></button>
                      }
                    </span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <sv-pager [(page)]="page" [totalPages]="rows.value()?.totalPages ?? 1">{{ plural(rows.value()!.totalItems, 'pozycja', 'pozycje', 'pozycji') }}</sv-pager>
      }
    </sv-card>

    <sv-dialog [heading]="'Zmiana stanu: ' + (adjusting()?.productName ?? '')" [open]="!!adjusting()" (closed)="adjusting.set(null)">
      @if (adjusting(); as r) {
        <form id="adjust-form" class="space-y-5 pb-1" (ngSubmit)="adjust()">
          <div class="flex items-center gap-4 rounded-[14px] bg-canvas px-4 py-3">
            <div class="min-w-0 flex-1">
              <p class="truncate text-[13px] font-medium text-ink">{{ r.variantTitle || 'Wariant domyślny' }}</p>
              <p class="text-[12px] text-ink-muted">@if (r.reserved) {Zarezerwowane w zamówieniach: {{ r.reserved }} · }Dostępne do sprzedaży: {{ r.onHand - r.reserved }}</p>
            </div>
            <div class="text-right">
              <p class="text-[11.5px] uppercase tracking-[0.05em] text-ink-muted">Na stanie</p>
              <p class="text-[22px] font-semibold tabular-nums leading-7 text-ink">{{ r.onHand }}</p>
            </div>
          </div>

          <fieldset>
            <legend class="mb-2 text-[13px] font-medium text-ink">Co chcesz zrobić?</legend>
            <div class="grid grid-cols-3 gap-2">
              @for (m of modeCards; track m.id) {
                <label class="flex cursor-pointer flex-col items-start gap-1 rounded-[12px] border px-3 py-2.5 transition-colors"
                  [class]="mode() === m.id ? 'border-ink bg-[#FAFBF9]' : 'border-line hover:border-ink/30'">
                  <input type="radio" class="sr-only" name="mode" [value]="m.id" [checked]="mode() === m.id" (change)="setMode(m.id)" />
                  <span class="flex items-center gap-1.5 text-[13px] font-semibold text-ink"><svg [lucideIcon]="icons[m.icon]" [size]="15" />{{ m.label }}</span>
                  <span class="text-[11.5px] leading-4 text-ink-muted">{{ m.hint }}</span>
                </label>
              }
            </div>
          </fieldset>

          <div>
            <label for="adj-qty" class="text-[13px] font-medium text-ink">{{ mode() === 'SET' ? 'Ile sztuk jest naprawdę?' : mode() === 'ADD' ? 'Ile sztuk przyjmujesz?' : 'Ile sztuk wydajesz?' }}</label>
            <div class="mt-2 flex items-center gap-3">
              <div class="flex items-center rounded-[12px] border border-line">
                <button type="button" class="grid size-10 place-items-center text-ink-soft hover:text-ink disabled:opacity-40" aria-label="Mniej" [disabled]="(+quantity! || 0) <= 0" (click)="step(-1)"><svg [lucideIcon]="icons.minus" [size]="16" /></button>
                <input id="adj-qty" name="qty" type="number" min="0" inputmode="numeric" class="h-10 w-20 border-x border-line bg-transparent text-center text-[15px] font-semibold tabular-nums outline-none" placeholder="0" [(ngModel)]="quantity" />
                <button type="button" class="grid size-10 place-items-center text-ink-soft hover:text-ink" aria-label="Więcej" (click)="step(1)"><svg [lucideIcon]="icons.plus" [size]="16" /></button>
              </div>
              <p class="text-[13px] text-ink-soft" aria-live="polite">Stan: <span class="tabular-nums">{{ r.onHand }}</span> →
                <strong class="tabular-nums" [class]="resultFor(r) < 0 ? 'text-danger-ink' : resultFor(r) === r.onHand ? 'text-ink' : resultFor(r) > r.onHand ? 'text-success-ink' : 'text-warning-ink'">{{ resultFor(r) }}</strong> szt.</p>
            </div>
            @if (resultFor(r) < 0) {<p class="sv-error-text mt-1.5">Nie możesz wydać więcej, niż jest na stanie ({{ r.onHand }}).</p>}
            @else if (resultFor(r) < r.reserved) {<p class="mt-1.5 text-[12px] text-warning-ink">Stan będzie niższy niż sztuki zarezerwowane w zamówieniach ({{ r.reserved }}).</p>}
          </div>

          @if (mode() !== 'SET') {
            <fieldset>
              <legend class="mb-2 text-[13px] font-medium text-ink">Powód</legend>
              <div class="flex flex-wrap gap-1.5">
                @for (o of reasonsFor(); track o) {
                  <label class="cursor-pointer rounded-full border px-3 py-1.5 text-[12.5px] transition-colors"
                    [class]="reason === o ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:border-ink/30'">
                    <input type="radio" class="sr-only" name="reason" [value]="o" [(ngModel)]="reason" />{{ reasons[o] }}</label>
                }
              </div>
            </fieldset>
          }
          <sv-field label="Notatka" for="adj-note" [optional]="true"><input id="adj-note" name="note" class="sv-input" maxlength="300" [placeholder]="mode() === 'ADD' ? 'np. faktura FV/12/2026' : mode() === 'REMOVE' ? 'np. pęknięte opakowanie' : 'np. inwentaryzacja 30.11'" [(ngModel)]="note" /></sv-field>

          <details class="group rounded-[12px] border border-line px-4 py-3" [open]="thresholdOpen">
            <summary class="flex cursor-pointer list-none items-center justify-between gap-3 text-[13px] text-ink">
              <span class="flex items-center gap-2"><svg [lucideIcon]="icons.bell" [size]="15" class="text-ink-muted" />Alert o niskim stanie</span>
              <span class="text-[12.5px] text-ink-muted">przy {{ threshold }} szt. i mniej</span>
            </summary>
            <div class="mt-3 flex items-center gap-3">
              <input id="adj-threshold" name="threshold" type="number" min="0" class="sv-input w-24" aria-label="Próg niskiego stanu" [(ngModel)]="threshold" />
              <p class="text-[12px] text-ink-muted">Gdy dostępnych sztuk będzie tyle lub mniej, wariant pojawi się na liście „Niski stan” i na pulpicie.</p>
            </div>
          </details>
          @if (adjustError(); as e) {<sv-alert tone="error">{{ e }}</sv-alert>}
        </form>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="adjusting.set(null)">Anuluj</button>
        <button sv-button type="submit" form="adjust-form" [loading]="busy()">Zapisz</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog [heading]="'Historia: ' + (historyOf()?.productName ?? '')" [open]="!!historyOf()" (closed)="historyOf.set(null)">
      @if (movements.isLoading()) {
        <sv-loading />
      } @else if (!movements.value()?.length) {
        <sv-empty-state icon="history" illustration="history" title="Brak zmian stanu" description="Każda zmiana stanu tego wariantu pojawi się tutaj." />
      } @else {
        <ol class="divide-y divide-line text-[13px]">
          @for (m of movements.value(); track m.id) {
            <li class="flex items-start justify-between gap-3 py-2.5">
              <div class="min-w-0">
                <p class="font-medium text-ink">{{ reasons[m.reason] }}@if (m.reference) { · {{ m.reference }}}</p>
                <p class="text-ink-muted">{{ m.createdAt | svDate }}@if (m.actorName) { · {{ m.actorName }}}@if (m.note) { · {{ m.note }}}</p>
              </div>
              <div class="shrink-0 text-right tabular-nums">
                <p class="font-medium" [class.text-success-ink]="m.delta > 0" [class.text-danger-ink]="m.delta < 0">{{ m.delta > 0 ? '+' : '' }}{{ m.delta }}</p>
                <p class="text-[12px] text-ink-muted">stan: {{ m.onHandAfter }}</p>
              </div>
            </li>
          }
        </ol>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="historyOf.set(null)">Zamknij</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class InventoryPage implements OnInit {
  protected readonly plural = plural;
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly reasons = MOVEMENT_REASON_LABELS;
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');

  /** Optional `?q=` from the product editor link. */
  readonly q = input<string>();
  /** `?niski=1` (overview to-do) shows only low and sold-out stock. */
  readonly niski = input<string>();

  protected readonly modeCards: { id: Mode; label: string; hint: string; icon: IconName }[] = [
    { id: 'ADD', label: 'Przyjmij', hint: 'Dostawa, zwrot', icon: 'plus' },
    { id: 'REMOVE', label: 'Wydaj', hint: 'Uszkodzenie, strata', icon: 'minus' },
    { id: 'SET', label: 'Ustaw stan', hint: 'Po policzeniu', icon: 'check' },
  ];

  protected readonly query = signal('');
  protected readonly lowOnly = signal(false);
  protected readonly page = signal(0);
  protected readonly adjusting = signal<InventoryRow | null>(null);
  protected readonly historyOf = signal<InventoryRow | null>(null);
  protected readonly mode = signal<Mode>('ADD');
  protected thresholdOpen = false;
  protected readonly busy = signal(false);
  protected readonly adjustError = signal<string | null>(null);
  protected quantity: number | null = null;
  protected reason: MovementReason = 'RECEIPT';
  protected note = '';
  protected threshold = 3;

  protected readonly soldOutOptions: { id: SoldOutDisplay; label: string; hint: string; preview: ('ok' | 'sold' | 'gone')[] }[] = [
    { id: 'SHOW', label: 'Pokazuj normalnie', hint: 'Zostają na swoim miejscu, z etykietą „Wyprzedane”.', preview: ['ok', 'sold', 'ok', 'ok'] },
    { id: 'LAST', label: 'Na końcu listy', hint: 'Najpierw dostępne, wyprzedane przesuwają się na koniec.', preview: ['ok', 'ok', 'ok', 'sold'] },
    { id: 'HIDE', label: 'Ukryj', hint: 'Znikają z kategorii, wyszukiwarki i sekcji strony.', preview: ['ok', 'ok', 'ok', 'gone'] },
  ];
  protected readonly soldOut = signal<SoldOutDisplay>('SHOW');
  protected readonly savingDisplay = signal(false);
  private readonly display = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.catalogDisplay(params) });
  private readonly syncDisplay = effect(() => {
    const v = this.display.value();
    if (v) this.soldOut.set(v.soldOut);
  });

  protected async saveSoldOut(value: SoldOutDisplay): Promise<void> {
    const before = this.soldOut();
    this.soldOut.set(value);
    this.savingDisplay.set(true);
    try {
      await firstValueFrom(this.api.saveCatalogDisplay(this.ctx.tenantId(), value));
      this.toast.success('Zapisano ustawienie wyprzedanych produktów.');
    } catch (e) {
      this.soldOut.set(before);
      this.toast.error(e instanceof ApiError ? e.message : 'Nie udało się zapisać ustawienia.');
    } finally {
      this.savingDisplay.set(false);
    }
  }

  protected readonly rows = rxResource({
    params: () => ({ t: this.ctx.tenantId(), q: this.query(), low: this.lowOnly(), page: this.page() }),
    stream: ({ params }) => this.api.inventory(params.t, params.q, params.low, params.page),
  });
  protected readonly movements = rxResource({
    params: () => (this.historyOf() ? { t: this.ctx.tenantId(), v: this.historyOf()!.variantId } : undefined),
    stream: ({ params }) => this.api.movements(params.t, params.v),
  });

  ngOnInit(): void {
    if (this.q()) this.query.set(this.q()!);
    if (this.niski()) this.lowOnly.set(true);
  }

  protected resultFor(r: InventoryRow): number {
    const q = Number(this.quantity) || 0;
    return this.mode() === 'SET' ? q : this.mode() === 'ADD' ? r.onHand + q : r.onHand - q;
  }

  /** Reasons that fit the kind of change (setting the counted stock is always a stocktake). */
  protected reasonsFor(): MovementReason[] {
    return REASONS[this.mode()];
  }

  protected setMode(m: Mode): void {
    this.mode.set(m);
    this.reason = REASONS[m][0];
  }

  protected step(d: number): void {
    this.quantity = Math.max(0, (Number(this.quantity) || 0) + d);
  }

  protected openAdjust(r: InventoryRow): void {
    this.thresholdOpen = false;
    this.quantity = null;
    this.note = '';
    this.mode.set('ADD');
    this.reason = 'RECEIPT';
    this.threshold = r.lowStockThreshold;
    this.adjustError.set(null);
    this.adjusting.set(r);
  }

  protected openHistory(r: InventoryRow): void {
    this.historyOf.set(r);
  }

  protected async adjust(): Promise<void> {
    const r = this.adjusting();
    if (!r || this.busy()) return;
    if (!Number.isInteger(this.threshold) || this.threshold < 0 || this.threshold > 1_000_000) {
      this.adjustError.set('Próg musi być liczbą całkowitą od 0 do 1 000 000.');
      return;
    }
    const q = Number(this.quantity);
    const thresholdChanged = Number(this.threshold) !== r.lowStockThreshold;
    if ((this.quantity === null || String(this.quantity) === '') && !thresholdChanged) {
      this.adjustError.set('Podaj ilość.');
      return;
    }
    if (this.quantity !== null && String(this.quantity) !== '' && (!Number.isInteger(q) || q < 0)) {
      this.adjustError.set('Ilość musi być liczbą całkowitą ≥ 0.');
      return;
    }
    this.busy.set(true);
    this.adjustError.set(null);
    try {
      const t = this.ctx.tenantId();
      if (this.quantity !== null && String(this.quantity) !== '') {
        const delta = this.mode() === 'SET' ? q : this.mode() === 'ADD' ? q : -q;
        if (this.resultFor(r) < 0) {
          this.adjustError.set(`Na stanie jest ${r.onHand} szt. — nie możesz wydać więcej.`);
          return;
        }
        await firstValueFrom(this.api.adjust(t, r.variantId, this.mode() === 'SET' ? 'SET' : 'DELTA', delta, this.mode() === 'SET' ? 'CORRECTION' : this.reason,
          this.note.trim() || null, thresholdChanged ? this.threshold : undefined, r.onHand));
      } else if (thresholdChanged) await firstValueFrom(this.api.setThreshold(t, r.variantId, Number(this.threshold)));
      this.toast.success('Zapisano stan magazynowy.');
      this.adjusting.set(null);
      this.rows.reload();
    } catch (e) {
      const error = ApiError.from(e);
      if (error.code === 'STOCK_CHANGED') this.rows.reload();
      this.adjustError.set(error.message);
    } finally {
      this.busy.set(false);
    }
  }
}
