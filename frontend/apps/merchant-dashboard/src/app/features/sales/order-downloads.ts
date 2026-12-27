import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { ApiError, DownloadsApi } from '@shopivo/api-client';
import { ButtonComponent, DatePipe, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { fileSize } from '../catalog/product-files';
import { StoreContext } from '../store/store-context';

/**
 * Files of the order's digital products: whether the link went out, until when it works and how many times each file was
 * downloaded, with "Wyślij nowy link" (new link, counts from zero, another 30 days). Hidden for orders without files.
 */
@Component({
  selector: 'sv-order-downloads',
  imports: [ButtonComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data.value(); as d) {
      <section class="sv-card p-5" aria-label="Pliki do pobrania">
        <h2 class="text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-muted">Pliki do pobrania</h2>
        <p class="mt-2 text-[12.5px] text-ink-soft">
          @if (!d.sentAt) {
            {{ paid() ? 'Link wysyłamy zaraz po opłaceniu.' : 'Link wyślemy klientowi po opłaceniu zamówienia.' }}
          } @else if (d.expired) {
            Link wygasł {{ d.expiresAt | svDate: 'date' }}.
          } @else {
            Link wysłany {{ d.sentAt | svDate }}, działa do {{ d.expiresAt | svDate: 'date' }}.
          }
        </p>
        <ul class="mt-3 space-y-2">
          @for (f of d.files; track f.id) {
            <li class="flex items-start justify-between gap-3 text-[13px]">
              <span class="min-w-0"><span class="block truncate font-medium text-ink">{{ f.name }}</span>
                <span class="text-[12px] text-ink-muted">{{ size(f.sizeBytes) }}</span></span>
              @if (d.sentAt) {
                <span class="shrink-0 tabular-nums" [class.text-ink-muted]="f.downloads < d.limit" [class.text-danger-ink]="f.downloads >= d.limit">
                  {{ f.downloads }}/{{ d.limit }} pobrań</span>
              }
            </li>
          }
        </ul>
        @if (canWrite && paid() && !canceled()) {
          <button sv-button size="sm" variant="secondary" class="mt-3" [loading]="busy()" (click)="resend()">
            {{ d.sentAt ? 'Wyślij nowy link' : 'Wyślij link' }}</button>
          @if (d.sentAt) {<p class="mt-1.5 text-[12px] text-ink-muted">Poprzedni link przestanie działać, a licznik pobrań zacznie się od zera.</p>}
        }
      </section>
    }
  `,
})
export class OrderDownloadsComponent {
  readonly orderId = input.required<string>();
  readonly paid = input(false);
  readonly canceled = input(false);
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(DownloadsApi);
  private readonly toast = inject(ToastService);
  protected readonly canWrite = this.ctx.can('ORDERS_WRITE');
  protected readonly busy = signal(false);
  protected readonly data = rxResource({
    params: () => ({ t: this.ctx.tenantId(), id: this.orderId(), paid: this.paid() }),
    stream: ({ params }) => this.api.delivery(params.t, params.id),
  });
  protected size = fileSize;

  constructor() {
    // Just marked as paid: the link goes out in the background — look again shortly
    effect(() => {
      const d = this.data.value();
      if (d && !d.sentAt && this.paid() && !this.canceled()) untracked(() => setTimeout(() => this.data.reload(), 2500));
    });
  }

  protected async resend(): Promise<void> {
    this.busy.set(true);
    try {
      this.data.set(await firstValueFrom(this.api.resend(this.ctx.tenantId(), this.orderId())));
      this.toast.success('Wysłaliśmy klientowi link do pobrania plików.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
