import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ApiError, InvoicingApi } from '@shopivo/api-client';
import { ButtonComponent, DatePipe, ToastService } from '@shopivo/shared-ui';
import { BrandLogoComponent } from './brand-logo';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

/**
 * The order's invoice from the merchant's invoicing account (Fakturownia): its number with links to the invoice and the
 * PDF, the reason when issuing failed, or "Wystaw fakturę". Without an account: where to connect one.
 */
@Component({
  selector: 'sv-order-invoice',
  imports: [RouterLink, BrandLogoComponent, ButtonComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sv-card p-5" aria-label="Faktura w Fakturowni">
      <h2 class="flex items-center justify-between gap-2 text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-muted">Faktura
        <sv-brand-logo brand="fakturownia" name="Fakturownia" class="h-7 w-20" /></h2>
      <div class="mt-3 text-[13px]">
      @if (account.value(); as a) {
        @if (!a.connected) {
          <p class="text-[12.5px] text-ink-soft">Połącz Fakturownię, a faktury będą się wystawiać same po opłaceniu zamówienia.
            <a class="font-medium text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'integracje', 'fakturownia']">Integracje</a></p>
        } @else if (invoice.value(); as inv) {
          @if (inv.status === 'ISSUED') {
            <p class="text-[13.5px] font-semibold text-ink">{{ inv.number }}</p>
            <p class="text-[12px] text-ink-muted">Wystawiona {{ inv.createdAt | svDate }}</p>
            <p class="mt-2 flex gap-3 text-[12.5px]">
              @if (inv.viewUrl) {<a class="font-medium text-primary-strong hover:underline" [href]="inv.viewUrl" target="_blank" rel="noopener">Podgląd ↗</a>}
              @if (inv.pdfUrl) {<a class="font-medium text-primary-strong hover:underline" [href]="inv.pdfUrl" target="_blank" rel="noopener">PDF ↗</a>}
            </p>
          } @else {
            <p class="rounded-[8px] bg-danger-soft px-3 py-2 text-[12.5px] text-danger-ink">Nie udało się wystawić faktury: {{ inv.error }}</p>
            @if (canWrite && !canceled()) {<button sv-button size="sm" variant="secondary" class="mt-2" [loading]="busy()" (click)="issue()">Spróbuj ponownie</button>}
          }
        } @else if (!invoice.isLoading()) {
          <p class="text-[12.5px] text-ink-soft">{{ a.mode === 'AUTO' ? 'Faktura wystawi się sama po opłaceniu zamówienia' + (a.scope === 'COMPANY' ? ' (jeśli klient prosił o fakturę).' : '.') : 'Faktury wystawiasz ręcznie.' }}</p>
          @if (canWrite && !canceled()) {<button sv-button size="sm" variant="secondary" class="mt-2" [loading]="busy()" (click)="issue()">Wystaw fakturę teraz</button>}
        }
      }
      </div>
    </section>
  `,
})
export class OrderInvoiceComponent {
  readonly orderId = input.required<string>();
  readonly canceled = input(false);
  /** When the order was paid: an automatic invoice follows a moment later. */
  readonly paidAt = input<string | null>(null);
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(InvoicingApi);
  private readonly toast = inject(ToastService);
  protected readonly canWrite = this.ctx.can('ORDERS_WRITE');
  protected readonly account = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.get(params) });
  protected readonly invoice = rxResource({
    params: () => (this.account.value()?.connected ? { t: this.ctx.tenantId(), id: this.orderId() } : undefined),
    stream: ({ params }) => this.api.invoice(params!.t, params!.id),
  });
  protected readonly busy = signal(false);

  constructor() {
    // Just marked as paid: the automatic invoice is issued in the background — look again shortly
    effect(() => {
      const paid = this.paidAt();
      untracked(() => {
        if (paid && this.account.value()?.mode === 'AUTO' && !this.invoice.value()) setTimeout(() => this.invoice.reload(), 3000);
      });
    });
  }

  protected async issue(): Promise<void> {
    this.busy.set(true);
    try {
      const inv = await firstValueFrom(this.api.issue(this.ctx.tenantId(), this.orderId()));
      this.invoice.set(inv);
      if (inv.status === 'ISSUED') this.toast.success(`Wystawiono fakturę ${inv.number}.`);
      else this.toast.error(inv.error ?? 'Nie udało się wystawić faktury.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
