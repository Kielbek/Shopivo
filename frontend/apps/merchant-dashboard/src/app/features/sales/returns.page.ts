import { addDocumentQr } from '../../shared/document-qr';
import { CameraScan } from '../../shared/camera-scan';
import { ProductPhoto } from '../../shared/product-photo';
import type { IllustrationName } from '@shopivo/shared-ui';
import { SectionTabsComponent } from '../store/section-tabs';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, OrdersApi, ReturnsApi } from '@shopivo/api-client';
import { ReturnRequest, ReturnStatus } from '@shopivo/shared-models';
import { PagerComponent,
  AlertComponent, BadgeComponent, BadgeTone, ButtonComponent, CardComponent, DatePipe, DialogComponent, EmptyStateComponent, LoadingComponent,
  MoneyPipe, PageHeaderComponent, TabOption, TabsComponent, ToastService, formatMoney, icons, plural, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

const STATUS: Record<ReturnStatus, { label: string; tone: BadgeTone }> = {
  REQUESTED: { label: 'Do rozpatrzenia', tone: 'warning' },
  ACCEPTED: { label: 'Przyjęte — czeka na zwrot', tone: 'info' },
  REJECTED: { label: 'Odrzucone', tone: 'neutral' },
  COMPLETED: { label: 'Zakończone', tone: 'success' },
};

type Filter = 'open' | ReturnStatus | 'all';

/**
 * Returns and complaints from customer accounts: accept or reject (with a message for the customer), then mark as
 * completed once the goods are back and the money is refunded.
 */
const HOW = 'Klienci zgłaszają zwroty (14 dni od otrzymania) i reklamacje ze swojego konta, na stronie zamówienia.';
const EMPTY: Record<string, { title: string; text: string; ill: IllustrationName }> = {
  REQUESTED: { title: 'Nic do rozpatrzenia', text: HOW, ill: 'returns-open' },
  open: { title: 'Brak otwartych zgłoszeń', text: HOW, ill: 'returns-open' },
  ACCEPTED: { title: 'Brak przyjętych zgłoszeń', text: 'Przyjęte zwroty i reklamacje czekają tu, aż odbierzesz towar i rozliczysz się z klientem.', ill: 'returns-accepted' },
  COMPLETED: { title: 'Brak zakończonych zgłoszeń', text: 'Rozliczone zwroty i reklamacje zostają tu jako historia.', ill: 'returns-completed' },
  REJECTED: { title: 'Brak odrzuconych zgłoszeń', text: 'Tu znajdziesz zgłoszenia, które odrzucisz — klient dostaje e-mail z Twoim wyjaśnieniem.', ill: 'returns-rejected' },
  all: { title: 'Brak zgłoszeń', text: HOW, ill: 'returns' },
};

@Component({
  selector: 'sv-returns-page',
  imports: [CameraScan, ProductPhoto, PagerComponent, SectionTabsComponent, FormsModule, RouterLink, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent,
    LoadingComponent, EmptyStateComponent, DialogComponent, TabsComponent, DatePipe, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Zwroty i reklamacje" description="Zgłoszenia klientów — przy każdej zmianie statusu klient dostaje e-mail.">
      <sv-camera-scan kind="return" title="Skanuj kartę zgłoszenia" label="Skanuj kartę" (scanned)="scanReturn($event)" />
    </sv-page-header>
    <sv-section-tabs section="zamowienia" />

    <sv-card class="mt-6" [flush]="true">
      <div class="border-b border-line px-5 py-3"><sv-tabs class="flex-wrap" label="Status zgłoszeń" [panels]="false" [tabs]="tabs" [active]="filter()" (activeChange)="setFilter($any($event))" /></div>
      @if (rows.isLoading() && !rows.value()) {
        <sv-loading variant="list" />
      } @else if (rows.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać zgłoszeń. <button type="button" class="sv-link ml-2" (click)="rows.reload()">Spróbuj ponownie</button></sv-alert></div>
      } @else if (!items().length) {
        <sv-empty-state icon="undo" [illustration]="empty().ill" [title]="empty().title" [description]="empty().text" />
      } @else {
        <ul>
          @for (r of items(); track r.id) {
            <li class="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-b border-line px-4 py-4 last:border-b-0 hover:bg-hover sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:px-5">
              <span class="hidden size-9 items-center justify-center rounded-[10px] sm:row-span-2 sm:flex" [class]="r.kind === 'WITHDRAWAL' ? 'bg-primary-soft text-primary' : 'bg-warning-soft text-warning-ink'">
                <svg [lucideIcon]="r.kind === 'WITHDRAWAL' ? icons.undo : icons.wrench" [size]="16" /></span>
              <button type="button" class="min-w-0 text-left font-semibold text-ink [overflow-wrap:anywhere] after:absolute after:inset-0 hover:underline sm:col-start-2 sm:row-start-1" (click)="open(r)">
                {{ r.kind === 'WITHDRAWAL' ? 'Zwrot' : 'Reklamacja' }} nr {{ r.number }}</button>
              <span class="tabular-nums text-right text-[13px] font-medium text-ink sm:col-start-3 sm:row-span-2 sm:row-start-1">{{ r.valueMinor | svMoney: r.currency }}</span>
              <p class="col-span-2 min-w-0 text-[12px] text-ink-muted [overflow-wrap:anywhere] sm:col-span-1 sm:col-start-2 sm:row-start-2">
                {{ r.customerName || r.customerEmail }} · zamówienie #{{ r.orderNumber }}
                <span class="block sm:inline"><span class="hidden sm:inline"> · </span>{{ plural(count(r), 'produkt', 'produkty', 'produktów') }} · <time [attr.datetime]="r.createdAt" [title]="r.createdAt | svDate">{{ r.createdAt | svDate: 'relative' }}</time></span></p>
              <sv-badge class="col-span-2 justify-self-start sm:col-span-1 sm:col-start-4 sm:row-span-2 sm:row-start-1" [tone]="labels[r.status].tone">{{ labels[r.status].label }}</sv-badge>
            </li>
          }
        </ul>
        @if ((rows.value()?.totalPages ?? 1) > 1) {<sv-pager [(page)]="page" [totalPages]="rows.value()?.totalPages ?? 1" />}
      }
    </sv-card>

    <sv-dialog [heading]="selected() ? (selected()!.kind === 'WITHDRAWAL' ? 'Zwrot' : 'Reklamacja') + ' nr ' + selected()!.number : ''" [open]="!!selected()" (closed)="close()">
      @if (selected(); as r) {
        <div class="space-y-4 text-[13px] [overflow-wrap:anywhere]">
          <div class="flex flex-wrap items-center gap-2">
            <sv-badge [tone]="labels[r.status].tone">{{ labels[r.status].label }}</sv-badge>
            <span class="text-ink-muted">zgłoszono {{ r.createdAt | svDate }}</span>
          </div>
          <button sv-button type="button" size="sm" variant="secondary" (click)="printCard(r)"><svg [lucideIcon]="icons.printer" />Karta zgłoszenia · Drukuj / PDF</button>
          <dl class="grid gap-3 min-[400px]:grid-cols-2">
            <div><dt class="text-ink-muted">Klient</dt><dd class="break-all text-ink">{{ r.customerName }}<br />{{ r.customerEmail }}</dd></div>
            <div><dt class="text-ink-muted">Zamówienie</dt><dd><a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', r.orderId]">#{{ r.orderNumber }}</a></dd></div>
            <div><dt class="text-ink-muted">Rodzaj</dt><dd class="text-ink">{{ r.kind === 'WITHDRAWAL' ? 'Odstąpienie od umowy (14 dni)' : 'Reklamacja' }}</dd></div>
            <div><dt class="text-ink-muted">Rachunek do zwrotu</dt><dd class="break-all tabular-nums text-ink">{{ r.refundAccount ? iban(r.refundAccount) : 'nie podano' }}</dd></div>
          </dl>
          <ul class="divide-y divide-line rounded-[10px] border border-line">
            @for (i of r.items; track i.orderItemId) {
              <li class="flex items-center gap-3 px-3 py-2"><sv-product-photo [src]="photos().get(i.orderItemId)" /><span class="min-w-0 flex-1 break-words">{{ i.quantity }} × {{ i.name }}@if (i.variantTitle) { <span class="ml-1 text-ink-muted">({{ i.variantTitle }})</span>}</span>
                <span class="tabular-nums">{{ (i.lineValueMinor ?? i.quantity * i.unitPriceMinor) | svMoney: r.currency }}</span></li>
            }
            <li class="flex flex-wrap justify-between gap-x-3 gap-y-1 px-3 py-2 font-medium"><span>Wartość produktów</span><span class="tabular-nums">{{ r.valueMinor | svMoney: r.currency }}</span></li>
          </ul>
          @if (r.reason) {<div><p class="text-ink-muted">{{ r.kind === 'COMPLAINT' ? 'Opis wady' : 'Powód' }}</p><p class="mt-0.5 whitespace-pre-line text-ink">{{ r.reason }}</p></div>}
          @if (r.kind === 'COMPLAINT' && r.status === 'REQUESTED') {
            <sv-alert tone="warning">Na reklamację konsumenta trzeba odpowiedzieć w ciągu 14 dni — inaczej uznaje się ją za przyjętą.</sv-alert>
          }
          @if (r.photos?.length) {
              <div class="my-3 flex flex-wrap gap-2">@for (photo of r.photos; track $index) {
                <details><summary class="cursor-zoom-in"><img class="h-20 w-20 rounded object-cover" [src]="'data:image/jpeg;base64,' + photo" alt="Zdjęcie klienta"></summary>
                <img class="max-h-96 max-w-full object-contain" [src]="'data:image/jpeg;base64,' + photo" alt="Powiększone zdjęcie klienta"></details>
              }</div>
            }
            @if (r.merchantNote && r.status !== 'REQUESTED') {<div><p class="text-ink-muted">Twoja wiadomość do klienta</p><p class="mt-0.5 whitespace-pre-line text-ink">{{ r.merchantNote }}</p></div>}
          @if (r.closingNote) { <p class="whitespace-pre-line">Przy zamknięciu · {{ r.closingNote }}</p> }
          @if (r.resolution && r.disposition) {
            <p class="rounded-lg bg-canvas p-3">{{ resolutions[r.resolution] }} · {{ dispositions[r.disposition] }}
              @if (r.settlementReference) { · {{ r.settlementReference }} }</p>
          }
          @if (canWrite && r.status === 'ACCEPTED') {
            <section class="space-y-3 rounded-xl border border-line p-3">
              <h3 class="font-semibold">Zamknięcie sprawy</h3>
              <p>Ten formularz nie zleca wypłaty. <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', r.orderId]">Sprawdź płatność w zamówieniu</a></p>
              <fieldset [disabled]="!!busy()">
                <legend class="mb-1 font-medium text-ink">1. Jak rozliczono zgłoszenie?</legend>
                @for (method of (r.kind === 'COMPLAINT' ? complaintMethods : returnMethods); track method) {
                  <label class="sv-choice" [class.bg-primary-soft]="resolution === method">
                    <input type="radio" name="resolution" class="sv-radio" [value]="method" [(ngModel)]="resolution" />
                    {{ resolutions[method] }}
                  </label>
                }
              </fieldset>
              @if (resolution === 'EXTERNAL') {
                <label class="block">Numer potwierdzenia rozliczenia
                  <input class="sv-input mt-1" maxlength="140" aria-required="true" [disabled]="!!busy()" [(ngModel)]="reference" placeholder="Np. identyfikator przelewu" />
                </label>
              }
              <fieldset [disabled]="!!busy()">
                <legend class="mb-1 font-medium text-ink">2. Co z towarem?</legend>
                @if (canRestock) {
                  <label class="sv-choice" [class.bg-primary-soft]="disposition === 'RESTOCK'">
                    <input type="radio" name="disposition" class="sv-radio" value="RESTOCK" [(ngModel)]="disposition" />
                    Przywróć wszystkie sztuki do sprzedaży
                  </label>
                }
                <label class="sv-choice" [class.bg-primary-soft]="disposition === 'HOLD'">
                  <input type="radio" name="disposition" class="sv-radio" value="HOLD" [(ngModel)]="disposition" />
                  Przyjmij bez zmiany zapasu
                </label>
                <label class="sv-choice" [class.bg-primary-soft]="disposition === 'NO_PARCEL'">
                  <input type="radio" name="disposition" class="sv-radio" value="NO_PARCEL" [(ngModel)]="disposition" />
                  Bez odsyłania towaru
                </label>
              </fieldset>
              @if (disposition === 'RESTOCK') {
                <p class="text-warning-ink">Zapas wzrośnie o {{ count(r) }} szt. Wybierz tylko dla sprawdzonych produktów, których jeszcze nie przyjęto.</p>
              }
              <p role="status" class="rounded-control bg-canvas p-3 text-sm">
                @if (nextStep()) { {{ nextStep() }} }
                @else { Po zakończeniu klient otrzyma e-mail. {{ resolutions[resolution] }} · {{ dispositions[disposition] }}. }
              </p>
            </section>
          }
          @if (canWrite && (r.status === 'REQUESTED' || r.status === 'ACCEPTED')) {
            <div>
              <label class="sv-label" for="ret-note">{{ r.status === 'REQUESTED' ? 'Wiadomość do klienta' : 'Wiadomość przy zakończeniu (opcjonalnie)' }}</label>
              <textarea id="ret-note" [disabled]="!!busy()" class="sv-input mt-1.5 min-h-20 py-2.5" maxlength="2000" [(ngModel)]="note"
                [placeholder]="r.status === 'REQUESTED' ? 'Np. adres do odesłania paczki albo powód odrzucenia (wymagany przy odrzuceniu)' : 'Np. Zwróciliśmy 129 zł na Twój rachunek.'"></textarea>
            </div>
            @if (error(); as e) {<sv-alert tone="error">{{ e }}</sv-alert>}
          }
        </div>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="close()">Zamknij</button>
        @if (canWrite && selected()?.status === 'REQUESTED') {
          <button sv-button variant="danger" type="button" [loading]="busy() === 'reject'" [disabled]="!!busy()" (click)="decide(false)">Odrzuć</button>
          <button sv-button type="button" [loading]="busy() === 'accept'" [disabled]="!!busy()" (click)="decide(true)">Przyjmij</button>
        }
        @if (canWrite && selected()?.status === 'ACCEPTED') {
          <button sv-button type="button" [loading]="busy() === 'complete'" [disabled]="!!busy() || !!nextStep()" (click)="complete()">Zakończ zgłoszenie</button>
        }
      </ng-container>
    </sv-dialog>
  `,
})
export class ReturnsPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(ReturnsApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly labels = STATUS;
  protected readonly plural = plural;
  protected readonly canWrite = this.ctx.can('ORDERS_WRITE');
  protected readonly tabs: TabOption[] = [
    { id: 'open', label: 'Otwarte' }, { id: 'REQUESTED', label: 'Do rozpatrzenia' }, { id: 'ACCEPTED', label: 'Przyjęte' }, { id: 'COMPLETED', label: 'Zakończone' },
    { id: 'REJECTED', label: 'Odrzucone' }, { id: 'all', label: 'Wszystkie' },
  ];
  protected readonly filter = signal<Filter>('open');
  /** Empty list: what this tab is for, so every tab says something of its own. */
  protected readonly empty = computed(() => EMPTY[this.filter()] ?? EMPTY['all']);
  protected readonly page = signal(0);
  protected readonly selected = signal<ReturnRequest | null>(null);
  private readonly orders = inject(OrdersApi);
  private readonly sourceOrder = rxResource({
    params: () => {
      const id = this.selected()?.orderId;
      return id && this.ctx.can('ORDERS_READ') ? { tenant: this.ctx.tenantId(), id } : undefined;
    },
    stream: ({ params }) => this.orders.order(params.tenant, params.id),
  });
  protected readonly photos = computed(() => new Map(this.sourceOrder.value()?.items.map(item => [item.id, item.imageUrl])));
  protected readonly busy = signal<'accept' | 'reject' | 'complete' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected note = '';
  protected resolution = '';
  protected disposition = '';
  protected reference = '';
  protected readonly canRestock = this.ctx.can('PRODUCTS_WRITE');
  protected readonly returnMethods = ['OPERATOR', 'EXTERNAL'];
  protected readonly complaintMethods = [...this.returnMethods, 'REPAIR', 'EXCHANGE'];
  protected readonly resolutions: Record<string, string> = {
    OPERATOR: 'Zwrot potwierdzony przez operatora', EXTERNAL: 'Rozliczono poza panelem',
    REPAIR: 'Naprawiono produkt', EXCHANGE: 'Wymieniono produkt',
  };
  protected readonly dispositions: Record<string, string> = {
    RESTOCK: 'Przywrócono do sprzedaży', HOLD: 'Przyjęto bez zmiany zapasu', NO_PARCEL: 'Bez odsyłania towaru',
  };
  readonly sprawa = input<string>();

  constructor() {
    effect((onCleanup) => {
      const id = this.sprawa();
      if (!id) return;
      const sub = this.api.get(this.ctx.tenantId(), id).subscribe({
        next: (r) => untracked(() => this.open(r)),
        error: () => this.toast.error('Nie udało się otworzyć zgłoszenia.'),
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected async scanReturn(scan: import('../../shared/scan-code').ScanResult): Promise<void> {
    if (!scan.document) {
      const match = this.items().find(item => String(item.number) === scan.value);
      if (match) this.open(match);
      else this.toast.error('Nie ma takiego numeru na tej stronie. Sprawdź filtr lub zeskanuj QR z karty.');
      return;
    }
    const tenant = this.ctx.tenantId();
    try {
      const item = await firstValueFrom(this.api.get(tenant, scan.value));
      if (item.id === scan.value && tenant === this.ctx.tenantId()) this.open(item);
      else this.toast.error('Nie znaleziono zgłoszenia w tym sklepie.');
    } catch { this.toast.error('Nie udało się otworzyć zgłoszenia w tym sklepie.'); }
  }

  protected async printCard(r: ReturnRequest): Promise<void> {
    const win = window.open('', '_blank', 'width=800,height=850');
    if (!win) { this.toast.error('Zezwól na otwieranie okna wydruku.'); return; }
    win.opener = null;
    const doc = win.document;
    doc.documentElement.lang = 'pl';
    doc.title = 'Karta zgłoszenia ' + r.number;
    doc.body.style.cssText = 'font: 15px/1.6 system-ui; margin: 36px; color: #172f39';
    const line = (tag: string, text: string) => {
      const el = doc.createElement(tag);
      el.textContent = text;
      doc.body.appendChild(el);
    };
    line('strong', this.ctx.store()?.name ?? '');
    line('h1', (r.kind === 'COMPLAINT' ? 'Reklamacja' : 'Zwrot') + ' #' + r.number);
    line('p', 'Zamówienie #' + r.orderNumber + '   ·   ' + new Date(r.createdAt).toLocaleDateString('pl-PL'));
    line('h2', 'Produkty do sprawdzenia');
    for (const i of r.items) {
      line('p', '□   ' + i.quantity + ' × ' + i.name + (i.variantTitle ? ' · ' + i.variantTitle : '') +
        '   /   ' + formatMoney(i.lineValueMinor ?? i.quantity * i.unitPriceMinor, r.currency));
    }
    line('strong', 'Wartość produktów   ' + formatMoney(r.valueMinor, r.currency));
    line('hr', '');
    line('p', 'Data przyjęcia  __________________     Przyjął / przyjęła  __________________');
    line('p', 'Stan towaru i uwagi  __________________________________________________');
    line('p', '_____________________________________________________________________');
    line('small', 'Karta do identyfikacji zgłoszenia. Etykietę przewozową przygotuj osobno.');
    await addDocumentQr(doc, 'RETURN', r.id);
    if (!win.closed) { win.focus(); win.print(); }
  }

  protected readonly rows = rxResource({
    params: () => ({ t: this.ctx.tenantId(), f: this.filter(), p: this.page() }),
    stream: ({ params }) => this.api.list(params.t, params.f === 'all' || params.f === 'open' ? null : params.f, params.p, params.f === 'open'),
  });
  protected readonly items = computed(() => this.rows.value()?.items ?? []);

  protected setFilter(f: Filter): void {
    this.filter.set(f);
    this.page.set(0);
  }

  protected count(r: ReturnRequest): number {
    return r.items.reduce((a, i) => a + i.quantity, 0);
  }

  protected iban(v: string): string {
    return v.replace(/^PL/, 'PL ').replace(/(\d{2})(?=\d)/, '$1 ').replace(/(\d{4})(?=\d)/g, '$1 ').trim();
  }

  protected open(r: ReturnRequest): void {
    this.resolution = '';
    this.reference = '';
    this.disposition = '';
    this.note = '';
    this.error.set(null);
    this.selected.set(r);
  }

  protected close(): void {
    if (!this.busy()) this.selected.set(null);
  }

  protected async decide(accept: boolean): Promise<void> {
    const r = this.selected();
    if (!r) return;
    if (!accept && !this.note.trim()) {
      this.error.set('Napisz klientowi, dlaczego odrzucasz zgłoszenie.');
      return;
    }
    await this.run(accept ? 'accept' : 'reject', () => this.api.decide(this.ctx.tenantId(), r.id, accept, this.note.trim() || null, r.version),
      accept ? 'Przyjęto zgłoszenie — klient dostał e-mail.' : 'Odrzucono zgłoszenie — klient dostał e-mail z uzasadnieniem.');
  }

  protected nextStep(): string {
    if (!this.resolution) return 'Wybierz sposób rozliczenia zgłoszenia.';
    if (this.resolution === 'EXTERNAL' && !this.reference.trim()) return 'Wpisz numer potwierdzenia rozliczenia.';
    if (!this.disposition) return 'Wybierz, co zrobić z towarem.';
    return '';
  }

  protected async complete(): Promise<void> {
    const r = this.selected();
    if (!r || this.nextStep() || this.busy()) return;
    await this.run('complete', () => this.api.complete(this.ctx.tenantId(), r.id, this.note.trim() || null, r.version,
      this.resolution, this.disposition, this.resolution === 'EXTERNAL' ? this.reference.trim() : null), 'Zgłoszenie zakończone.');
  }

  private async run(kind: 'accept' | 'reject' | 'complete', call: () => ReturnType<ReturnsApi['decide']>, done: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(kind);
    this.error.set(null);
    try {
      const updated = await firstValueFrom(call());
      this.toast.success(done);
      this.note = '';
      this.selected.set(updated.status === 'ACCEPTED' ? updated : null);
      if (this.page() > 0 && this.items().length === 1 && this.filter() !== 'all'
          && !(this.filter() === 'open' && updated.status === 'ACCEPTED')) this.page.update((p) => p - 1);
      else this.rows.reload();
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }
}
