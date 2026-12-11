import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ApiError, OrdersApi } from '@shopivo/api-client';
import { ButtonComponent, DatePipe, DialogComponent, MoneyPipe, ToastService, formatMoney } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

const REFUND_STATUS: Record<string, string> = { PENDING: 'w toku', PROCESSING: 'w realizacji u operatora', SUCCEEDED: 'zwrócono', FAILED: 'nieudany' };

/** Parses "38,45" / "38.45" / "38" into grosze; null when it is not a positive amount with at most 2 decimals. */
export function parseAmount(text: string): number | null {
  const m = text.trim().replace(/\s|zł/g, '').replace(',', '.').match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const minor = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return minor > 0 ? minor : null;
}

/**
 * Refunds of an online payment sent through the operator (where it supports that): the past refunds, how much can still
 * go back and a dialog to refund all or part of it. Where the operator cannot do it, the reason is shown instead.
 */
@Component({
  selector: 'sv-order-refunds',
  imports: [FormsModule, ButtonComponent, DialogComponent, DatePipe, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data.value(); as r) {
      @if (r.paidMinor > 0 || r.refunds.length) {
        <div class="border-t border-line px-5 py-4 text-[13px]">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="font-medium text-ink">Zwroty{{ r.providerName ? ' przez ' + r.providerName : '' }}</p>
              <p class="text-[12.5px] text-ink-muted">Zwrócono {{ r.refundedMinor | svMoney: r.currency ?? 'PLN' }} z {{ r.paidMinor | svMoney: r.currency ?? 'PLN' }}</p>
            </div>
            @if (canWrite && r.refundable) {
              <button sv-button size="sm" variant="secondary" type="button" (click)="openDialog()">Zwróć pieniądze</button>
            }
          </div>
          @if (!r.refundable && r.unavailableReason && r.refundedMinor < r.paidMinor) {
            <p class="mt-2 text-[12.5px] text-ink-soft">{{ r.unavailableReason }}</p>
          }
          @if (r.refunds.length) {
            <ul class="mt-3 space-y-1.5" aria-label="Zwroty">
              @for (x of r.refunds; track x.id) {
                <li class="flex justify-between gap-3 text-[12.5px]">
                  <span class="text-ink-soft">{{ x.createdAt | svDate }} · {{ statusLabel(x.status) }}@if (x.error) { — {{ x.error }}}</span>
                  <span class="tabular-nums" [class]="x.status === 'FAILED' ? 'text-ink-muted line-through' : 'text-ink'">−{{ x.amountMinor | svMoney: x.currency }}</span>
                </li>
              }
            </ul>
          }
        </div>

        <sv-dialog heading="Zwróć pieniądze klientowi" [open]="open()" (closed)="open.set(false)">
          <p class="text-[13px] text-ink-soft">Zwrot trafi do klienta przez {{ r.providerName }} na kartę lub konto, z którego zapłacił. Tej operacji nie da się cofnąć.</p>
          <label class="mt-4 block text-[13px] font-medium text-ink" for="refund-amount">Kwota zwrotu (maks. {{ left() | svMoney: r.currency ?? 'PLN' }})</label>
          <input id="refund-amount" name="amount" inputmode="decimal" autocomplete="off" class="sv-input mt-1.5 w-full" [ngModel]="amount()" (ngModelChange)="amount.set($event)" />
          @if (amountError(); as e) {<p class="mt-1.5 text-[12.5px] text-danger-ink" role="alert">{{ e }}</p>}
          <ng-container dialog-actions>
            <button sv-button variant="secondary" type="button" (click)="open.set(false)">Anuluj</button>
            <button sv-button type="button" [loading]="busy()" [disabled]="!!amountError()" (click)="refund()">Zwróć {{ amountMinor() ? fmt(amountMinor()!, r.currency) : '' }}</button>
          </ng-container>
        </sv-dialog>
      }
    }
  `,
})
export class OrderRefundsComponent {
  readonly orderId = input.required<string>();
  /** Emitted after a refund, so the order (payment status, history) is reloaded. */
  readonly refunded = output<void>();
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(OrdersApi);
  private readonly toast = inject(ToastService);
  protected readonly canWrite = this.ctx.can('ORDERS_WRITE');
  protected readonly data = rxResource({
    params: () => ({ t: this.ctx.tenantId(), id: this.orderId() }),
    stream: ({ params }) => this.api.refunds(params.t, params.id),
  });
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly amount = signal('');
  protected readonly left = computed(() => { const r = this.data.value(); return r ? r.paidMinor - r.refundedMinor : 0; });
  protected readonly amountMinor = computed(() => parseAmount(this.amount()));
  protected readonly amountError = computed(() => {
    if (!this.amount().trim()) return 'Podaj kwotę.';
    const m = this.amountMinor();
    if (m === null) return 'Podaj kwotę, np. 49,99.';
    if (m > this.left()) return `Najwyżej ${formatMoney(this.left(), this.data.value()?.currency ?? 'PLN')}.`;
    return null;
  });

  protected statusLabel(s: string): string { return REFUND_STATUS[s] ?? s; }
  protected fmt(minor: number, currency: string | null): string { return formatMoney(minor, currency ?? 'PLN'); }

  protected openDialog(): void {
    this.amount.set((this.left() / 100).toFixed(2).replace('.', ','));
    this.open.set(true);
  }

  protected async refund(): Promise<void> {
    const minor = this.amountMinor();
    if (minor === null || this.amountError()) return;
    this.busy.set(true);
    try {
      this.data.set(await firstValueFrom(this.api.refund(this.ctx.tenantId(), this.orderId(), minor)));
      this.open.set(false);
      this.toast.success(`Zwrócono ${formatMoney(minor, this.data.value()?.currency ?? 'PLN')}.`);
      this.refunded.emit();
    } catch (e) {
      this.toast.error(e instanceof ApiError ? e.message : 'Nie udało się zlecić zwrotu.');
      this.data.reload();
    } finally {
      this.busy.set(false);
    }
  }
}
