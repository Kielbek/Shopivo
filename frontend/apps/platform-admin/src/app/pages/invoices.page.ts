import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminBillingApi, ApiError, SessionStore } from '@shopivo/api-client';
import { AdminInvoiceRow, AdminInvoiceStatus } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, EmptyStateComponent, LoadingComponent, PageHeaderComponent,
  PagerComponent, SelectComponent, SelectOption, StatCardComponent, ToastService, formatMoney, formatNumber, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';

const STATUS_LABELS: Record<AdminInvoiceStatus, string> = {
  ISSUED: 'Wystawiona', PENDING: 'W trakcie', FAILED: 'Błąd', MISSING: 'Brak faktury',
};

/** VAT invoices for paid subscription charges (issued from the operator's Fakturownia account), across all stores. */
@Component({
  selector: 'sv-admin-invoices',
  imports: [FormsModule, RouterLink, AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, EmptyStateComponent,
    LoadingComponent, PageHeaderComponent, PagerComponent, SelectComponent, StatCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Faktury" description="Faktury VAT za opłacone subskrypcje, wystawiane z konta Fakturowni operatora platformy." />

    @if (list.value(); as l) {
      @if (!l.enabled) {
        <sv-alert tone="warning" class="mt-6">Fakturowanie subskrypcji jest wyłączone: na serwerze nie ustawiono konta Fakturowni
          (zmienne <code>BILLING_FAKTUROWNIA_DOMAIN</code> i <code>BILLING_FAKTUROWNIA_TOKEN</code>, zobacz
          <a routerLink="/ustawienia" class="font-medium underline">Ustawienia</a>). Płatności poniżej nie mają faktur.</sv-alert>
      }
      <div class="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <sv-stat-card label="Wystawione" icon="success" tone="green" [value]="num(l.counts.ISSUED)" caption="Z numerem z Fakturowni" />
        <sv-stat-card label="W trakcie" icon="refresh" tone="blue" [value]="num(l.counts.PENDING)" caption="Wysyłane do Fakturowni" />
        <sv-stat-card label="Błędy" icon="alert" tone="coral" [value]="num(l.counts.FAILED)" caption="Ponawiane automatycznie do 5 razy" />
        <sv-stat-card label="Bez faktury" icon="receipt" tone="orange" [value]="num(l.counts.MISSING)" caption="Opłacone, faktura jeszcze nie powstała" />
      </div>
    }

    <sv-card class="mt-4" [flush]="true">
      <form class="flex flex-col gap-3 px-5 pt-5 sm:flex-row sm:items-center" (ngSubmit)="page.set(0); query.set(queryDraft)">
        <input class="sv-input sm:max-w-xs" type="search" name="q" placeholder="Sklep, numer płatności lub faktury" aria-label="Szukaj"
          [(ngModel)]="queryDraft" />
        <sv-select class="sm:w-56" [options]="statusOptions" [value]="status()" (valueChange)="page.set(0); status.set($any($event))" ariaLabel="Status faktury" />
      </form>
      @if (list.isLoading() && !list.value()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (list.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać faktur.</sv-alert></div>
      } @else if (!list.value()?.page?.items?.length) {
        <sv-empty-state icon="receipt" title="Brak opłaconych płatności" description="Faktura pojawi się tu po opłaceniu subskrypcji przez sklep." />
      } @else {
        <div class="overflow-x-auto px-3 pt-3 sm:px-5"><table class="sv-table min-w-[860px]">
          <thead><tr>
            <th scope="col">Sklep</th><th scope="col">Płatność</th><th scope="col" class="text-right">Kwota</th>
            <th scope="col">Opłacona</th><th scope="col">Faktura</th><th scope="col"><span class="sr-only">Akcje</span></th>
          </tr></thead>
          <tbody>
            @for (r of list.value()!.page.items; track r.chargeId) {
              <tr>
                <td><a class="font-medium hover:underline" [routerLink]="['/sklepy', r.tenantId]">{{ r.storeName }}</a></td>
                <td class="whitespace-nowrap text-ink-soft">{{ r.chargeNumber }}</td>
                <td class="whitespace-nowrap text-right tabular-nums">{{ money(r) }}</td>
                <td class="whitespace-nowrap text-ink-soft">{{ r.paidAt | svDate: 'date' }}</td>
                <td class="max-w-[320px]">
                  @switch (r.status) {
                    @case ('ISSUED') {
                      @if (r.viewUrl) {<a class="font-medium hover:underline" [href]="r.viewUrl" target="_blank" rel="noopener">{{ r.number ?? 'Faktura' }}</a>}
                      @else {{{ r.number }}}
                      @if (r.pdfUrl) {<a class="ml-2 text-ink-muted hover:text-ink" [href]="r.pdfUrl" target="_blank" rel="noopener">PDF</a>}
                    }
                    @case ('FAILED') {
                      <sv-badge tone="danger">{{ labels[r.status] }}</sv-badge>
                      @if (r.error) {<p class="mt-1 truncate text-[12px] text-ink-muted" [title]="r.error">{{ r.error }}</p>}
                    }
                    @case ('PENDING') {<sv-badge tone="info">{{ labels[r.status] }}</sv-badge>}
                    @default {<span class="text-ink-muted">{{ labels[r.status] }}</span>}
                  }
                </td>
                <td class="whitespace-nowrap text-right">
                  @if (isAdmin && invoicingEnabled() && (r.status === 'FAILED' || r.status === 'MISSING')) {
                    <button sv-button variant="ghost" size="sm" type="button" [loading]="retrying() === r.chargeId" (click)="retry(r)">Wystaw ponownie</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table></div>
        <sv-pager [(page)]="page" [totalPages]="list.value()!.page.totalPages">{{ list.value()!.page.totalItems }} płatności</sv-pager>
      }
    </sv-card>
  `,
})
export class InvoicesPage {
  private readonly api = inject(AdminBillingApi);
  private readonly toast = inject(ToastService);
  protected readonly isAdmin = inject(SessionStore).isPlatformAdmin();
  protected readonly labels = STATUS_LABELS;
  protected readonly statusOptions: SelectOption[] = [
    { value: '', label: 'Wszystkie' },
    ...(Object.keys(STATUS_LABELS) as AdminInvoiceStatus[]).map((s) => ({ value: s, label: STATUS_LABELS[s] })),
  ];
  protected queryDraft = '';
  protected readonly query = signal('');
  protected readonly status = signal<AdminInvoiceStatus | ''>('');
  protected readonly page = signal(0);
  protected readonly retrying = signal<string | null>(null);
  protected readonly list = rxResource({
    params: () => ({ status: this.status(), q: this.query(), page: this.page() }),
    stream: ({ params }) => this.api.invoices(params.status, params.q, params.page),
  });

  protected invoicingEnabled(): boolean {
    return this.list.value()?.enabled ?? false;
  }

  protected num(n: number | undefined): string {
    return formatNumber(n ?? 0);
  }

  protected money(r: AdminInvoiceRow): string {
    return formatMoney(r.totalMinor, r.currency);
  }

  protected async retry(r: AdminInvoiceRow): Promise<void> {
    this.retrying.set(r.chargeId);
    try {
      await firstValueFrom(this.api.retryInvoice(r.chargeId));
      this.toast.success(`Ponowiono wystawienie faktury do płatności ${r.chargeNumber}.`);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.retrying.set(null);
      this.list.reload();
    }
  }
}
