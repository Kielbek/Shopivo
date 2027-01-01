import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, GiftCard, GiftCardDetail, GiftCardStatus, GiftCardTransactionKind, GiftCardsApi, IssuedGiftCard } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, BadgeTone, ButtonComponent, DialogComponent, EmptyStateComponent, FieldComponent, LoadingComponent, PageHeaderComponent,
  ToastService, formatDate, formatMoney, icons, parseMoney, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { DiscountPrintDialog } from './discount-print';
import { StoreContext } from '../store/store-context';
import { DiscountTabsComponent } from './discount-helpers';
import { PlanLock } from '../store/plan-lock';

export const GIFT_CARD_STATUS: Record<GiftCardStatus, { label: string; tone: BadgeTone }> = {
  ACTIVE: { label: 'Aktywna', tone: 'success' }, USED: { label: 'Wykorzystana', tone: 'neutral' },
  EXPIRED: { label: 'Wygasła', tone: 'neutral' }, DISABLED: { label: 'Wyłączona', tone: 'warning' },
};

export const GIFT_CARD_TX: Record<GiftCardTransactionKind, string> = {
  ISSUED: 'Wydanie karty', REDEEMED: 'Płatność za zamówienie', REFUNDED: 'Zwrot z anulowanego zamówienia', ADJUSTED: 'Korekta salda',
};

/** "AB12" → "···· AB12" (the rest of the code is never shown again). */
export function maskedCode(last4: string): string {
  return '···· ' + last4;
}

/** A correction typed as "-20" or "+15,50" in złoty → minor units; null when it is not a non-zero amount. */
export function parseDelta(text: string): number | null {
  const t = text.trim().replace(/\s/g, '');
  const sign = t.startsWith('-') || t.startsWith('−') ? -1 : 1;
  const v = parseMoney(t.replace(/^[+\-−]/, ''));
  return v == null || v === 0 ? null : sign * v;
}

/** Gift cards: a quiet table (code end, status, balance, recipient); issuing shows the full code once. */
@Component({
  selector: 'sv-gift-cards-page',
  imports: [DiscountPrintDialog, FormsModule, PlanLock, RouterLink, LucideDynamicIcon, PageHeaderComponent, BadgeComponent, ButtonComponent, AlertComponent, LoadingComponent,
    EmptyStateComponent, DialogComponent, FieldComponent, DiscountTabsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Karty podarunkowe" description="Karty z saldem, które klienci wykorzystują w kasie zamiast kodu rabatowego.">
      @if (canWrite) {<button sv-button type="button" (click)="startIssue()">Wydaj kartę</button>}
    </sv-page-header>
    <sv-discount-tabs />
    <sv-plan-lock feature="marketing.tools" />

    <div class="mt-6 flex flex-wrap items-center gap-2">
      <input class="sv-input w-full max-w-xs" type="search" placeholder="Szukaj: 4 ostatnie znaki, e-mail, imię" aria-label="Szukaj kart"
        [ngModel]="query()" (ngModelChange)="query.set($event)" />
      <select class="sv-input w-44" aria-label="Status" [ngModel]="statusFilter()" (ngModelChange)="statusFilter.set($event || null)">
        <option [ngValue]="null">Wszystkie</option>
        @for (s of statuses; track s) {<option [ngValue]="s">{{ status[s].label }}</option>}
      </select>
    </div>

    @if (list.isLoading() && !list.value()) {
      <sv-loading class="mt-4" variant="table" [rows]="4" />
    } @else if (list.error()) {
      <sv-alert tone="error" class="mt-4">Nie udało się wczytać kart podarunkowych.</sv-alert>
    } @else if (!list.value()?.length) {
      <div class="mt-4 rounded-[12px] border border-line bg-card">
        @if (query() || statusFilter()) {
          <sv-empty-state icon="search" illustration="search" title="Brak wyników" description="Żadna karta nie pasuje do wyszukiwania lub filtra — zmień je albo wyczyść." />
        } @else {
          <sv-empty-state icon="gift" illustration="gift-cards" title="Nie masz jeszcze kart podarunkowych"
            description="Karta to kod z saldem. Klient wpisuje go w kasie zamiast kodu rabatowego; jeśli zamówienie jest tańsze, reszta zostaje na karcie.">
            @if (canWrite) {<button sv-button type="button" class="mt-4" (click)="startIssue()">Wydaj kartę</button>}
          </sv-empty-state>
        }
      </div>
    } @else {
      <div class="mt-4 overflow-x-auto rounded-[12px] border border-line bg-card">
        <table class="w-full min-w-[720px] text-left text-[13px]">
          <thead class="border-b border-line bg-canvas/60 text-[12px] text-ink-muted">
            <tr><th scope="col" class="px-4 py-2.5 font-medium">Kod</th><th scope="col" class="px-4 py-2.5 font-medium">Status</th>
              <th scope="col" class="px-4 py-2.5 text-right font-medium">Saldo</th><th scope="col" class="px-4 py-2.5 font-medium">Odbiorca</th>
              <th scope="col" class="px-4 py-2.5 font-medium">Wydana</th></tr>
          </thead>
          <tbody>
            @for (c of list.value(); track c.id) {
              <tr class="cursor-pointer border-b border-line last:border-0 hover:bg-hover" (click)="openCard(c)" data-gift-card-row>
                <td class="px-4 py-3"><button type="button" class="font-mono font-medium text-ink hover:underline" (click)="$event.stopPropagation(); openCard(c)">{{ masked(c.last4) }}</button></td>
                <td class="px-4 py-3"><sv-badge [tone]="status[c.status].tone">{{ status[c.status].label }}</sv-badge></td>
                <td class="px-4 py-3 text-right tabular-nums text-ink">{{ money(c.balanceMinor) }}<span class="text-ink-muted"> / {{ money(c.initialMinor) }}</span></td>
                <td class="px-4 py-3 text-ink-soft">{{ c.recipientName || c.recipientEmail || '—' }}</td>
                <td class="px-4 py-3 text-ink-soft">{{ date(c.createdAt) }}@if (c.orderNumber) {<span class="text-ink-muted"> · zamówienie {{ c.orderNumber }}</span>}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    <!-- Issue -->
    <sv-dialog heading="Wydaj kartę podarunkową" [width]="520" [open]="issuing()" (closed)="issuing.set(false)">
      <form class="grid gap-4" (ngSubmit)="issue()" id="gc-issue-form">
        <sv-field label="Wartość" for="gc-amount" hint="Od 1 zł do 20 000 zł.">
          <div class="relative"><input id="gc-amount" name="amount" class="sv-input pr-9 tabular-nums" inputmode="decimal" [ngModel]="amount()" (ngModelChange)="amount.set($event)" />
            <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted">zł</span></div>
        </sv-field>
        <sv-field label="Imię odbiorcy" for="gc-name" [optional]="true">
          <input id="gc-name" name="name" class="sv-input" maxlength="100" [ngModel]="name()" (ngModelChange)="name.set($event)" />
        </sv-field>
        <fieldset>
          <legend class="sv-label mb-1.5">Jak przekażesz kartę</legend>
          <div class="grid gap-2 sm:grid-cols-3">
            @for (o of deliveries; track o.id) {
              <label class="flex cursor-pointer items-start gap-2.5 rounded-[10px] border p-3 transition-colors"
                [class]="delivery() === o.id ? 'border-ink bg-canvas' : 'border-line hover:border-field-hover'">
                <input type="radio" name="delivery" class="mt-0.5 accent-[var(--color-ink)]" [value]="o.id" [ngModel]="delivery()" (ngModelChange)="delivery.set($event); issueError.set(null)" />
                <span><span class="flex items-center gap-1.5 font-medium text-ink"><svg [lucideIcon]="o.icon" [size]="15" />{{ o.label }}</span>
                  <span class="mt-0.5 block text-[12px] leading-snug text-ink-muted">{{ o.hint }}</span></span>
              </label>
            }
          </div>
        </fieldset>
        @if (delivery() === 'EMAIL') {
          <sv-field label="E-mail odbiorcy" for="gc-email" hint="Wyślemy na niego kod karty z nazwą sklepu.">
            <input id="gc-email" name="email" type="email" class="sv-input" maxlength="320" [ngModel]="email()" (ngModelChange)="email.set($event)" />
          </sv-field>
        }
        <sv-field [label]="delivery() === 'PRINT' ? 'Wiadomość na karcie' : delivery() === 'EMAIL' ? 'Wiadomość w e-mailu' : 'Wiadomość'" for="gc-message" [optional]="true"
          [hint]="delivery() === 'PRINT' ? 'Na karcie zmieści się do 160 znaków. Bez wiadomości wpiszemy krótką instrukcję.' : undefined">
          <textarea id="gc-message" name="message" class="sv-input min-h-[72px]" maxlength="500" [ngModel]="message()" (ngModelChange)="message.set($event)"></textarea>
        </sv-field>
        <sv-field label="Ważna do" for="gc-expiry" [optional]="true" hint="Bez daty karta nie wygasa. Termin ważności ustal zgodnie z regulaminem sklepu.">
          <input id="gc-expiry" name="expiry" type="date" class="sv-input w-48" [min]="today" [ngModel]="expiresOn()" (ngModelChange)="expiresOn.set($event)" />
        </sv-field>
        @if (issueError()) {<sv-alert tone="error">{{ issueError() }}</sv-alert>}
      </form>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="issuing.set(false)">Anuluj</button>
        <button sv-button type="submit" form="gc-issue-form" [loading]="busy()">{{ delivery() === 'EMAIL' ? 'Wydaj i wyślij' : delivery() === 'PRINT' ? 'Wydaj i drukuj' : 'Wydaj kartę' }}</button>
      </ng-container>
    </sv-dialog>

    <!-- The code, once -->
    <sv-dialog heading="Karta wydana" [width]="480" [open]="!!issued()" (closed)="closeIssued()">
      @if (issued(); as i) {
        <p>Kod karty o wartości {{ money(i.card.initialMinor) }}. Zapisz go lub skopiuj teraz — później zobaczysz tylko 4 ostatnie znaki.</p>
        <div class="mt-4 flex items-center justify-between gap-3 rounded-[10px] border border-line bg-canvas px-4 py-3">
          <code class="font-mono text-[18px] font-semibold tracking-wider text-ink" data-gift-card-code>{{ i.code }}</code>
          <button sv-button size="sm" variant="secondary" type="button" (click)="copy(i.code)">@if (copied() === i.code) {<svg [lucideIcon]="icons.check" [size]="14" />Skopiowano} @else {<svg [lucideIcon]="icons.copy" [size]="14" />Kopiuj}</button>
        </div>
        @if (i.card.sentAt) {<p class="mt-3 text-ink-muted">Wysłaliśmy kod na adres {{ i.card.recipientEmail }}.</p>}
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="printing.set(true)"><svg [lucideIcon]="icons.printer" />Drukuj kartę</button>
        <button sv-button type="button" (click)="closeIssued()">Gotowe</button>
      </ng-container>
    </sv-dialog>
    <sv-discount-print [gift]="issued()" [open]="printing() && !!issued()" (closed)="printing.set(false)" />

    <!-- Detail -->
    <sv-dialog [heading]="detail() ? 'Karta ' + masked(detail()!.card.last4) : 'Karta podarunkowa'" [width]="600" [open]="!!detail()" (closed)="detail.set(null)">
      @if (detail(); as d) {
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <p class="text-[22px] font-semibold tabular-nums text-ink" data-gift-card-balance>{{ money(d.card.balanceMinor) }}</p>
          <sv-badge [tone]="status[d.card.status].tone">{{ status[d.card.status].label }}</sv-badge>
        </div>
        <p class="text-ink-muted">z {{ money(d.card.initialMinor) }} · {{ d.card.expiresAt ? 'ważna do ' + lastDay(d.card.expiresAt) : 'bez terminu ważności' }}</p>
        <dl class="mt-4 grid grid-cols-[140px_1fr] gap-y-1.5">
          <dt class="text-ink-muted">Odbiorca</dt><dd>{{ d.card.recipientName || '—' }}@if (d.card.recipientEmail) {<span class="text-ink-muted"> · {{ d.card.recipientEmail }}</span>}</dd>
          <dt class="text-ink-muted">Źródło</dt>
          <dd>@if (d.card.orderId) {Kupiona w zamówieniu <a class="text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', d.card.orderId]">{{ d.card.orderNumber }}</a>} @else {Wydana w panelu}</dd>
          <dt class="text-ink-muted">Wysłana</dt><dd>{{ d.card.sentAt ? date(d.card.sentAt) : 'nie' }}</dd>
          @if (d.card.message) {<dt class="text-ink-muted">Wiadomość</dt><dd class="whitespace-pre-line">{{ d.card.message }}</dd>}
        </dl>

        <h3 class="mt-6 text-[13px] font-semibold text-ink">Historia</h3>
        <ul class="mt-2 divide-y divide-line rounded-[10px] border border-line" data-gift-card-history>
          @for (t of d.transactions; track $index) {
            <li class="flex items-start justify-between gap-3 px-3 py-2.5">
              <div class="min-w-0">
                <p class="text-ink">{{ tx[t.kind] }}@if (t.orderNumber) { · <a class="text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', t.orderId]">zamówienie {{ t.orderNumber }}</a>}</p>
                <p class="text-[12px] text-ink-muted">{{ date(t.createdAt) }}{{ t.actorName ? ' · ' + t.actorName : '' }}{{ t.note ? ' · ' + t.note : '' }}</p>
              </div>
              <span class="shrink-0 tabular-nums" [class.text-ink]="t.amountMinor > 0" [class.text-ink-soft]="t.amountMinor < 0">{{ t.amountMinor > 0 ? '+' : '−' }}{{ money(abs(t.amountMinor)) }}</span>
            </li>
          }
        </ul>

        @if (canWrite) {
          <h3 class="mt-6 text-[13px] font-semibold text-ink">Korekta salda</h3>
          <form class="mt-2 flex flex-wrap items-start gap-2" (ngSubmit)="adjust()">
            <input class="sv-input w-32 tabular-nums" name="delta" inputmode="decimal" placeholder="np. -20" aria-label="Zmiana salda w zł" [ngModel]="delta()" (ngModelChange)="delta.set($event)" />
            <input class="sv-input min-w-0 flex-1" name="note" maxlength="300" placeholder="Powód (widoczny w historii)" aria-label="Powód korekty" [ngModel]="note()" (ngModelChange)="note.set($event)" />
            <button sv-button variant="secondary" type="submit" [loading]="busy()">Zapisz</button>
          </form>
          <p class="mt-1.5 text-[12px] text-ink-muted">Kwota ze znakiem minus zmniejsza saldo, bez znaku — zwiększa. Np. po zwrocie towaru kupionego kartą.</p>

          <h3 class="mt-6 text-[13px] font-semibold text-ink">Ważność i wysyłka</h3>
          <div class="mt-2 flex flex-wrap items-center gap-2">
            <input type="date" class="sv-input w-44" aria-label="Ważna do" [min]="today" [ngModel]="expiryEdit()" (ngModelChange)="expiryEdit.set($event)" />
            <button sv-button size="sm" variant="secondary" type="button" [loading]="busy()" (click)="saveExpiry()">{{ expiryEdit() ? 'Zmień termin' : 'Bez terminu' }}</button>
          </div>
          <div class="mt-2 flex flex-wrap items-center gap-2">
            <input type="email" class="sv-input min-w-0 flex-1" aria-label="Adres e-mail do wysyłki" placeholder="E-mail" maxlength="320" [ngModel]="sendTo()" (ngModelChange)="sendTo.set($event)" />
            <button sv-button size="sm" variant="secondary" type="button" [loading]="busy()" (click)="send()">Wyślij kod e-mailem</button>
          </div>
        }
      }
      <ng-container dialog-actions>
        @if (canWrite && detail(); as d) {
          <button sv-button variant="secondary" type="button" class="mr-auto" [loading]="busy()" (click)="toggle(d)">{{ d.card.status === 'DISABLED' ? 'Włącz kartę' : 'Wyłącz kartę' }}</button>
        }
        <button sv-button type="button" (click)="detail.set(null)">Zamknij</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class GiftCardsPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(GiftCardsApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly status = GIFT_CARD_STATUS;
  protected readonly tx = GIFT_CARD_TX;
  protected readonly statuses: GiftCardStatus[] = ['ACTIVE', 'USED', 'EXPIRED', 'DISABLED'];
  protected readonly canWrite = this.ctx.can('ORDERS_WRITE');
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly masked = maskedCode;
  protected readonly abs = Math.abs;

  protected readonly query = signal('');
  protected readonly statusFilter = signal<GiftCardStatus | null>(null);
  private readonly params = computed(() => ({ t: this.ctx.tenantId(), q: this.query().trim(), s: this.statusFilter() }));
  protected readonly list = rxResource({ params: () => this.params(), stream: ({ params }) => this.api.list(params.t, params.q, params.s) });

  protected readonly busy = signal(false);
  protected readonly issuing = signal(false);
  protected readonly amount = signal('');
  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly message = signal('');
  protected readonly expiresOn = signal('');
  protected readonly issueError = signal<string | null>(null);
  protected readonly issued = signal<IssuedGiftCard | null>(null);
  /** The printable card of the card just issued (only now is its whole code known). */
  protected readonly printing = signal(false);
  /** How the card reaches the recipient: e-mail, a printed card, or only the code (copied by the merchant). */
  protected readonly delivery = signal<'EMAIL' | 'PRINT' | 'CODE'>('EMAIL');
  protected readonly deliveries = [
    { id: 'EMAIL' as const, label: 'E-mail', hint: 'Wyślemy kod z nazwą sklepu.', icon: icons.mail },
    { id: 'PRINT' as const, label: 'Wydruk', hint: 'Karta z logo do wręczenia lub do paczki.', icon: icons.printer },
    { id: 'CODE' as const, label: 'Sam kod', hint: 'Skopiujesz go i przekażesz sam.', icon: icons.copy },
  ];

  protected readonly detail = signal<GiftCardDetail | null>(null);
  protected readonly delta = signal('');
  protected readonly note = signal('');
  protected readonly expiryEdit = signal('');
  protected readonly sendTo = signal('');

  protected money(minor: number): string {
    return formatMoney(minor);
  }

  protected date(iso: string): string {
    return formatDate(iso, 'date');
  }

  /** expiresAt is the start of the day after the last valid day (store time). */
  protected lastDay(iso: string): string {
    return formatDate(new Date(new Date(iso).getTime() - 1), 'date');
  }

  protected startIssue(): void {
    this.amount.set('');
    this.name.set('');
    this.email.set('');
    this.message.set('');
    this.expiresOn.set('');
    this.issueError.set(null);
    let last: string | null = null;
    try { last = localStorage.getItem('sv-gift-delivery'); } catch { /* storage unavailable */ }
    this.delivery.set(last === 'PRINT' || last === 'CODE' ? last : 'EMAIL');
    this.issuing.set(true);
  }

  protected async issue(): Promise<void> {
    const amount = parseMoney(this.amount());
    if (amount == null || amount <= 0) {
      this.issueError.set('Podaj wartość karty, np. 100.');
      return;
    }
    const email = this.delivery() === 'EMAIL' ? this.email().trim() : '';
    if (this.delivery() === 'EMAIL' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.issueError.set('Podaj e-mail odbiorcy albo wybierz wydruk lub sam kod.');
      return;
    }
    try { localStorage.setItem('sv-gift-delivery', this.delivery()); } catch { /* storage unavailable */ }
    this.busy.set(true);
    this.issueError.set(null);
    try {
      const r = await firstValueFrom(this.api.issue(this.ctx.tenantId(), { amountMinor: amount, recipientEmail: email || null,
        recipientName: this.name().trim() || null, message: this.message().trim() || null, expiresOn: this.expiresOn() || null, send: !!email }));
      this.issuing.set(false);
      this.issued.set(r);
      if (this.delivery() === 'PRINT') this.printing.set(true);
      this.list.reload();
    } catch (e) {
      this.issueError.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected closeIssued(): void {
    this.issued.set(null);
  }

  /** What was just copied: its button shows a tick and "Skopiowano" for a moment. */
  protected readonly copied = signal<string | null>(null);
  private copiedTimer?: ReturnType<typeof setTimeout>;

  private flashCopied(key: string): void {
    clearTimeout(this.copiedTimer);
    this.copied.set(key);
    this.copiedTimer = setTimeout(() => this.copied.set(null), 2000);
  }

  protected async copy(code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      this.flashCopied(code);
    } catch {
      this.toast.error('Nie udało się skopiować kodu.');
    }
  }

  protected async openCard(c: GiftCard): Promise<void> {
    try {
      this.show(await firstValueFrom(this.api.get(this.ctx.tenantId(), c.id)));
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }

  private show(d: GiftCardDetail): void {
    this.detail.set(d);
    this.delta.set('');
    this.note.set('');
    this.expiryEdit.set(d.card.expiresAt ? new Date(new Date(d.card.expiresAt).getTime() - 1).toISOString().slice(0, 10) : '');
    this.sendTo.set(d.card.recipientEmail ?? '');
  }

  private async run(call: (t: string, id: string) => Promise<GiftCardDetail>, done: string): Promise<void> {
    const d = this.detail();
    if (!d) return;
    this.busy.set(true);
    try {
      this.show(await call(this.ctx.tenantId(), d.card.id));
      this.toast.success(done);
      this.list.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected adjust(): Promise<void> {
    const delta = parseDelta(this.delta());
    if (delta == null) {
      this.toast.error('Podaj kwotę zmiany, np. -20 albo 15.');
      return Promise.resolve();
    }
    return this.run((t, id) => firstValueFrom(this.api.adjust(t, id, delta, this.note().trim())), 'Saldo zmienione.');
  }

  protected toggle(d: GiftCardDetail): Promise<void> {
    const off = d.card.status !== 'DISABLED';
    return this.run((t, id) => firstValueFrom(this.api.setDisabled(t, id, off)), off ? 'Karta wyłączona.' : 'Karta włączona.');
  }

  protected saveExpiry(): Promise<void> {
    return this.run((t, id) => firstValueFrom(this.api.setExpiry(t, id, this.expiryEdit() || null)), 'Termin ważności zapisany.');
  }

  protected send(): Promise<void> {
    return this.run((t, id) => firstValueFrom(this.api.send(t, id, this.sendTo().trim() || null)), 'Kod karty wysłany.');
  }
}
