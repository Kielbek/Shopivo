import { CameraScan } from '../../shared/camera-scan';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiError, LoyaltyApi, LoyaltyKind, LoyaltyMember, LoyaltyMemberDetail, LoyaltySettings } from '@shopivo/api-client';
import {
  AlertComponent, ButtonComponent, DialogComponent, EmptyStateComponent, FieldComponent, LoadingComponent, PageHeaderComponent, ToastService,
  formatDate, formatMoney, parseMoney, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { DiscountTabsComponent } from './discount-helpers';
import { PlanLock } from '../store/plan-lock';

export const LOYALTY_KIND: Record<LoyaltyKind, string> = {
  IN_STORE: 'Zakup stacjonarny', EARNED: 'Za zamówienie', REVOKED: 'Zmiana lub anulowanie zamówienia', REDEEMED: 'Wymiana na kod rabatowy', ADJUSTED: 'Korekta sklepu',
};

/** What comes back to the customer as a share of what they spend on products: 1 pt/zł, 100 pts = 5 zł → 5%. */
export function returnRate(s: Pick<LoyaltySettings, 'pointsPerZloty' | 'pointsPerReward' | 'rewardMinor'>): number {
  if (!s.pointsPerZloty || !s.pointsPerReward) return 0;
  const spendZloty = s.pointsPerReward / s.pointsPerZloty;
  return Math.round((s.rewardMinor / 100 / spendZloty) * 1000) / 10;
}

/** A correction typed as "-50" or "+20" points; null when it is not a non-zero whole number. */
export function parsePoints(text: string): number | null {
  const t = text.trim().replace(/\s/g, '').replace('−', '-');
  if (!/^[+-]?\d{1,7}$/.test(t)) return null;
  const n = Number(t);
  return n === 0 ? null : n;
}

/** Loyalty programme: the rule in one card (with what it means for the customer) and the customers who have points. */
@Component({
  selector: 'sv-loyalty-page',
  imports: [CameraScan, FormsModule, RouterLink, PlanLock, PageHeaderComponent, ButtonComponent, AlertComponent, LoadingComponent, EmptyStateComponent,
    DialogComponent, FieldComponent, DiscountTabsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Program lojalnościowy" description="Punkty za zamówienia, które klienci wymieniają na rabat w swoim koncie." />
    <sv-discount-tabs />
    <sv-plan-lock feature="marketing.tools" />

    @if (settings.isLoading() && !settings.value()) {
      <sv-loading class="mt-6" [rows]="4" />
    } @else if (settings.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać ustawień programu.</sv-alert>
    } @else {
      <form class="mt-6 rounded-[12px] border border-line bg-card p-5" (ngSubmit)="save()" aria-labelledby="loyalty-heading">
        <div class="flex items-start justify-between gap-4">
          <div>
            <h2 id="loyalty-heading" class="text-[15px] font-semibold text-ink">Program lojalnościowy</h2>
            <p class="mt-0.5 max-w-2xl text-[13px] text-ink-soft">Klienci z kontem w sklepie dostają punkty za opłacone zamówienia i wymieniają je
              w swoim koncie na jednorazowy kod rabatowy. Liczy się wartość produktów po rabatach, bez dostawy i kart podarunkowych.</p>
          </div>
          <input type="checkbox" role="switch" class="sv-switch mt-0.5 shrink-0" name="enabled" aria-label="Program włączony" data-loyalty-enabled
            [disabled]="!canEdit" [ngModel]="enabled()" (ngModelChange)="enabled.set($event)" />
        </div>

        <div class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <sv-field label="Punkty za 1 zł" for="lp-rate" hint="Od 1 do 100.">
            <input id="lp-rate" name="rate" type="number" min="1" max="100" class="sv-input tabular-nums" [disabled]="!canEdit"
              [ngModel]="perZloty()" (ngModelChange)="perZloty.set(+$event)" />
          </sv-field>
          <sv-field label="Nagroda za" for="lp-points" hint="Tyle punktów daje jedną nagrodę.">
            <div class="relative"><input id="lp-points" name="points" type="number" min="10" max="100000" class="sv-input pr-11 tabular-nums" [disabled]="!canEdit"
              [ngModel]="perReward()" (ngModelChange)="perReward.set(+$event)" /><span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted">pkt</span></div>
          </sv-field>
          <sv-field label="Wartość nagrody" for="lp-reward" hint="Rabat kwotowy na zamówienie, od 1 do 1000 zł.">
            <div class="relative"><input id="lp-reward" name="reward" inputmode="decimal" class="sv-input pr-9 tabular-nums" [disabled]="!canEdit"
              [ngModel]="reward()" (ngModelChange)="reward.set($event)" /><span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted">zł</span></div>
          </sv-field>
          <sv-field label="Punkty dostępne po" for="lp-days" hint="Dni od opłacenia, np. na czas zwrotu. 0 — od razu.">
            <div class="relative"><input id="lp-days" name="days" type="number" min="0" max="60" class="sv-input pr-11 tabular-nums" [disabled]="!canEdit"
              [ngModel]="pendingDays()" (ngModelChange)="pendingDays.set(+$event)" /><span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted">dni</span></div>
          </sv-field>
        </div>

        <label class="mt-5 flex items-center justify-between gap-4 rounded-xl border border-line p-4">
          <span><strong class="block text-sm">Sprzedaż stacjonarna</strong>
            <span class="text-[13px] text-ink-soft">Pokaż kartę QR na koncie klienta. Zakupy przy kasie i online mają wspólne saldo i zasady naliczania.</span>
          </span>
          <input type="checkbox" class="sv-switch shrink-0" role="switch" name="inStore" [disabled]="!canEdit"
            [ngModel]="inStore()" (ngModelChange)="inStore.set($event)" />
        </label>
        @if (example(); as e) {
          <p class="mt-4 text-[13px] text-ink-soft" data-loyalty-example>Zakupy za {{ e.spend }} dają {{ e.points }} pkt, czyli {{ e.reward }} rabatu.
            Do klienta wraca {{ e.rate }} wartości produktów.</p>
        }
        <p class="mt-2 text-[13px] text-ink-muted">Kod działa tylko dla adresu e-mail klienta, raz i bez terminu ważności. W koszyku może być jeden kod,
          więc kodu za punkty nie połączysz z innym kodem rabatowym. Anulowanie zamówienia odbiera punkty. Zwrot towaru ich nie odbiera — zrób wtedy korektę niżej.</p>
        @if (error()) {<sv-alert tone="error" class="mt-4">{{ error() }}</sv-alert>}
        @if (canEdit) {
          <div class="mt-5 flex justify-end"><button sv-button type="submit" [loading]="busy()">Zapisz</button></div>
        }
      </form>
    }

    <div class="mt-7 flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-[15px] font-semibold text-ink">Klienci z punktami</h2>
      @if (atRegister()) {
        <sv-camera-scan kind="loyalty" title="Skanuj kartę klienta" label="Skanuj kartę klienta" (scanned)="scan($event.value)" />
      }
    </div>
    <input class="sv-input mt-3 w-full max-w-xs" type="search" placeholder="Szukaj: e-mail, imię i nazwisko" aria-label="Szukaj klientów"
      [ngModel]="query()" (ngModelChange)="query.set($event)" />
    @if (members.isLoading() && !members.value()) {
      <sv-loading class="mt-4" variant="table" [rows]="3" />
    } @else if (members.error()) {
      <sv-alert tone="error" class="mt-4">Nie udało się wczytać listy klientów.</sv-alert>
    } @else if (!members.value()?.length) {
      <div class="mt-4 rounded-[12px] border border-line bg-card">
        @if (query()) {
          <sv-empty-state icon="search" illustration="search" title="Brak wyników" description="Nikt nie pasuje do wyszukiwania — zmień je albo wyczyść." />
        } @else {
          <sv-empty-state icon="star" illustration="loyalty" title="Nikt jeszcze nie ma punktów" description="Klient pojawi się na liście po pierwszym naliczeniu punktów." />
        }
      </div>
    } @else {
      <div class="mt-4 overflow-x-auto rounded-[12px] border border-line bg-card">
        <table class="w-full min-w-[640px] text-left text-[13px]">
          <thead class="border-b border-line bg-canvas/60 text-[12px] text-ink-muted">
            <tr><th scope="col" class="px-4 py-2.5 font-medium">Klient</th><th scope="col" class="px-4 py-2.5 text-right font-medium">Do wykorzystania</th>
              <th scope="col" class="px-4 py-2.5 text-right font-medium">Oczekujące</th><th scope="col" class="px-4 py-2.5 font-medium">Ostatnia zmiana</th></tr>
          </thead>
          <tbody>
            @for (m of members.value(); track m.accountId) {
              <tr class="cursor-pointer border-b border-line last:border-0 hover:bg-hover" (click)="open(m)" data-loyalty-row>
                <td class="px-4 py-3"><button type="button" class="font-medium text-ink hover:underline" (click)="$event.stopPropagation(); open(m)">{{ m.name || m.email }}</button>
                  <p class="text-[12px] text-ink-muted">{{ m.email }}</p></td>
                <td class="px-4 py-3 text-right tabular-nums text-ink">{{ m.balance }} pkt</td>
                <td class="px-4 py-3 text-right tabular-nums text-ink-soft">{{ m.pending ? m.pending + ' pkt' : '—' }}</td>
                <td class="px-4 py-3 text-ink-soft">{{ m.lastActivity ? date(m.lastActivity) : '—' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    <sv-dialog [heading]="detail()?.member?.name || detail()?.member?.email || 'Klient'" [width]="580" [open]="!!detail()" (closed)="detail.set(null)">
      @if (detail(); as d) {
        <p class="text-ink-muted">{{ d.member.email }}</p>
        <div class="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-canvas p-4">
          <div><p class="text-[12px] text-ink-muted">Do wykorzystania</p><p class="text-[22px] font-semibold tabular-nums text-ink" data-loyalty-balance>{{ d.member.balance }} pkt</p></div>
          <div><p class="text-[12px] text-ink-muted">Oczekujące</p><p class="text-[22px] font-semibold tabular-nums text-ink-soft">{{ d.member.pending }} pkt</p></div>
        </div>
        @if (atRegister() && canAdjust) {
          <div class="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1 text-[13px] font-medium">
            <button type="button" class="rounded-lg py-2" [class.bg-card]="selling()" [attr.aria-pressed]="selling()" (click)="selling.set(true)">Zakup przy kasie</button>
            <button type="button" class="rounded-lg py-2" [class.bg-card]="!selling()" [attr.aria-pressed]="!selling()" (click)="selling.set(false)">Korekta punktów</button>
          </div>
        }
        @if (selling() && atRegister() && canAdjust) {
          <form class="mt-4 grid gap-4 text-[13px]" (ngSubmit)="recordSale()">
            <div class="grid gap-3 sm:grid-cols-2">
              <label>Wartość produktów (zł)<input class="sv-input mt-1 w-full" name="amount" inputmode="decimal" placeholder="0,00"
                [ngModel]="amount()" (ngModelChange)="amount.set($event)" /></label>
              <label>Numer paragonu<input class="sv-input mt-1 w-full" name="receipt" maxlength="64" placeholder="np. K1/2026/154"
                [ngModel]="receipt()" (ngModelChange)="receipt.set($event)" /></label>
            </div>
            <p class="text-ink-muted">Wpisz kwotę po rabatach, bez kart podarunkowych. Numer musi być unikalny w sklepie. Uwzględnij kasę i datę, jeśli numeracja się powtarza.</p>
            <div aria-live="polite" class="flex items-center justify-between rounded-xl bg-canvas p-4">
              <span>{{ settings.value()?.pendingDays ? 'Dostępne po ' + settings.value()?.pendingDays + ' dniach' : 'Dostępne od razu' }}</span>
              <strong class="text-lg text-primary-strong">+{{ salePoints() }} pkt</strong>
            </div>
            <button sv-button type="submit" [loading]="busy()" [disabled]="!salePoints() || !receipt().trim()">Potwierdź naliczenie</button>
          </form>
        } @else {
        @if (canAdjust) {
          <h3 class="mt-6 text-[13px] font-semibold text-ink">Korekta punktów</h3>
          <form class="mt-3 grid gap-3" (ngSubmit)="adjust()">
            <label>Zmiana punktów<input class="sv-input mt-1 w-full tabular-nums" name="delta" inputmode="text" placeholder="np. -50" aria-label="Zmiana punktów" [ngModel]="delta()" (ngModelChange)="delta.set($event)" /></label>
            <label>Powód widoczny dla klienta<input class="sv-input mt-1 w-full" name="note" maxlength="300" placeholder="Powód (widzi go klient)" aria-label="Powód korekty" [ngModel]="note()" (ngModelChange)="note.set($event)" /></label>
            <button sv-button variant="secondary" type="submit" [loading]="busy()">Zapisz</button>
          </form>
          <p class="mt-1.5 text-[12px] text-ink-muted">Liczba ze znakiem minus odejmuje punkty, bez znaku — dodaje. Korekta jest dostępna od razu.</p>
        }
        }
        <h3 class="mt-6 text-[13px] font-semibold text-ink">Historia</h3>
        @if (d.transactions.length) {
          <ul class="mt-2 max-h-64 overflow-y-auto divide-y divide-line rounded-[10px] border border-line" data-loyalty-history>
            @for (t of d.transactions; track $index) {
              <li class="flex items-start justify-between gap-3 px-3 py-2.5">
                <div class="min-w-0">
                  <p class="text-ink">{{ kind[t.kind] }}@if (t.orderNumber) { · <a class="text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', t.orderId]">zamówienie {{ t.orderNumber }}</a>}@if (t.code) { · <span class="font-mono">{{ t.code }}</span>}</p>
                  <p class="text-[12px] text-ink-muted">{{ date(t.createdAt) }}{{ t.actorName ? ' · ' + t.actorName : '' }}{{ t.note ? ' · ' + t.note : '' }}{{ pendingNow(t.availableAt) ? ' · dostępne od ' + date(t.availableAt) : '' }}</p>
                </div>
                <span class="shrink-0 tabular-nums" [class.text-ink]="t.points > 0" [class.text-ink-soft]="t.points < 0">{{ t.points > 0 ? '+' : '−' }}{{ abs(t.points) }}</span>
              </li>
            }
          </ul>
        } @else {
          <p class="mt-2 text-ink-muted">Brak zmian.</p>
        }
      }
      <ng-container dialog-actions>
        <button sv-button type="button" (click)="detail.set(null)">Zamknij</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class LoyaltyPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(LoyaltyApi);
  private readonly toast = inject(ToastService);
  protected readonly kind = LOYALTY_KIND;
  protected readonly canEdit = this.ctx.can('MARKETING_WRITE');
  protected readonly canAdjust = this.ctx.can('CUSTOMERS_WRITE');
  protected readonly abs = Math.abs;

  protected readonly settings = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.settings(params) });
  protected readonly inStore = signal(false);
  protected readonly atRegister = computed(() => this.settings.value()?.enabled && this.settings.value()?.inStore);
  protected readonly selling = signal(false);
  protected readonly amount = signal('');
  protected readonly receipt = signal('');
  protected readonly salePoints = computed(() => {
    const minor = parseMoney(this.amount()) ?? 0;
    return minor >= 100 && minor <= 100_000_000 ? Math.floor(minor / 100) * (this.settings.value()?.pointsPerZloty ?? 0) : 0;
  });
  protected readonly enabled = signal(false);
  protected readonly perZloty = signal(1);
  protected readonly perReward = signal(100);
  protected readonly reward = signal('5');
  protected readonly pendingDays = signal(14);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly query = signal('');
  protected readonly members = rxResource({ params: () => ({ t: this.ctx.tenantId(), q: this.query().trim() }), stream: ({ params }) => this.api.members(params.t, params.q) });
  protected readonly detail = signal<LoyaltyMemberDetail | null>(null);
  protected readonly delta = signal('');
  protected readonly note = signal('');

  /** "Zakupy za 100 zł dają 100 pkt, czyli 5 zł rabatu" for the current numbers. */
  protected readonly example = computed(() => {
    const rewardMinor = parseMoney(this.reward());
    const s = { pointsPerZloty: this.perZloty(), pointsPerReward: this.perReward(), rewardMinor: rewardMinor ?? 0 };
    if (!s.pointsPerZloty || !s.pointsPerReward || !rewardMinor) return null;
    const spend = Math.ceil(s.pointsPerReward / s.pointsPerZloty) * 100;
    const rate = returnRate(s);
    return { spend: formatMoney(spend), points: s.pointsPerReward, reward: formatMoney(rewardMinor), rate: rate.toLocaleString('pl-PL') + '%' };
  });

  constructor() {
    effect(() => {
      const s = this.settings.value();
      if (!s) return;
      this.enabled.set(s.enabled);
      this.inStore.set(!!s.inStore);
      this.perZloty.set(s.pointsPerZloty);
      this.perReward.set(s.pointsPerReward);
      this.reward.set(formatMoney(s.rewardMinor).replace(/\s?zł$/, ''));
      this.pendingDays.set(s.pendingDays);
    });
  }

  protected date(iso: string): string {
    return formatDate(iso, 'date');
  }

  protected pendingNow(iso: string): boolean {
    return new Date(iso).getTime() > Date.now();
  }

  protected async save(): Promise<void> {
    const rewardMinor = parseMoney(this.reward());
    if (rewardMinor == null) {
      this.error.set('Podaj wartość nagrody, np. 5.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const saved = await firstValueFrom(this.api.saveSettings(this.ctx.tenantId(), { enabled: this.enabled(), inStore: this.inStore(), pointsPerZloty: this.perZloty(),
        pointsPerReward: this.perReward(), rewardMinor, pendingDays: this.pendingDays() }));
      this.settings.set(saved);
      this.toast.success(saved.enabled ? 'Program lojalnościowy jest włączony.' : 'Zapisano ustawienia programu.');
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async recordSale(): Promise<void> {
    const d = this.detail();
    const minor = parseMoney(this.amount());
    if (!d || !minor || !this.salePoints() || this.busy() || !this.atRegister() || !this.canAdjust) return;
    this.busy.set(true);
    try {
      const updated = await firstValueFrom(this.api.sale(this.ctx.tenantId(), d.member.accountId, minor, this.receipt().trim(), this.salePoints()));
      if (this.detail() === d) {
        this.detail.set(updated);
        this.amount.set('');
        this.receipt.set('');
      }
      this.members.reload();
      this.toast.success('Przyznano punkty za zakup stacjonarny.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected scan(card: string) {
    return this.showMember(this.api.card(this.ctx.tenantId(), card), this.canAdjust);
  }

  protected open(m: LoyaltyMember) {
    return this.showMember(this.api.member(this.ctx.tenantId(), m.accountId), false);
  }

  private async showMember(request: ReturnType<LoyaltyApi['member']>, selling: boolean): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      this.detail.set(await firstValueFrom(request));
      this.selling.set(selling);
      this.amount.set('');
      this.receipt.set('');
      this.delta.set('');
      this.note.set('');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async adjust(): Promise<void> {
    const d = this.detail();
    const points = parsePoints(this.delta());
    if (!d) return;
    if (points == null) {
      this.toast.error('Podaj liczbę punktów, np. -50 albo 20.');
      return;
    }
    this.busy.set(true);
    try {
      this.detail.set(await firstValueFrom(this.api.adjust(this.ctx.tenantId(), d.member.accountId, points, this.note().trim())));
      this.delta.set('');
      this.note.set('');
      this.toast.success('Punkty zmienione.');
      this.members.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
