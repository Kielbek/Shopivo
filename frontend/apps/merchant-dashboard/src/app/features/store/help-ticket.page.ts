import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiError, HelpdeskApi, SUPPORT_CATEGORIES } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, ConfirmService, DatePipe, LoadingComponent, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { STORE_STATUS } from './help.page';
import { StoreContext } from './store-context';

/** One support ticket: the conversation with the Sklepoo team, a reply box and closing. */
@Component({
  selector: 'sv-help-ticket-page',
  imports: [FormsModule, RouterLink, AlertComponent, BadgeComponent, ButtonComponent, DatePipe, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="inline-flex items-center gap-1 text-[13px] text-ink-soft hover:text-ink" [routerLink]="['/sklep', ctx.tenantId(), 'pomoc']">← Wszystkie zgłoszenia</a>
    @if (ticket.error()) {
      <sv-alert tone="error" class="mt-4 block">Nie znaleziono zgłoszenia.</sv-alert>
    } @else if (ticket.value(); as t) {
      <div class="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div class="min-w-0">
          <h1 class="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink">{{ t.subject }}</h1>
          <p class="mt-1 text-[13px] text-ink-soft">#{{ t.number }} · {{ categories[t.category] }} · założone {{ t.createdAt | svDate: 'datetime' }}</p>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <sv-badge [tone]="statuses[t.status].tone">{{ statuses[t.status].label }}</sv-badge>
          @if (t.status !== 'CLOSED') {<button sv-button variant="secondary" size="sm" type="button" [loading]="closing()" (click)="close()">Zamknij zgłoszenie</button>}
        </div>
      </div>

      <ol class="mt-6 grid max-w-3xl gap-3">
        @for (m of t.messages; track m.id) {
          <li class="sv-card p-4 sm:p-5" [class.!border-primary-soft]="m.fromStaff">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <p class="text-[13px] font-medium text-ink">{{ m.fromStaff ? (m.authorName ? m.authorName + ' · zespół Sklepoo' : 'Zespół Sklepoo') : (m.authorName ?? 'Ty') }}</p>
              <time class="text-[12px] text-ink-muted">{{ m.createdAt | svDate: 'datetime' }}</time>
            </div>
            <p class="mt-2 whitespace-pre-line text-[13.5px] leading-6 text-ink">{{ m.body }}</p>
          </li>
        }
      </ol>

      <form class="sv-card mt-4 max-w-3xl p-4 sm:p-5" (ngSubmit)="send()">
        <label for="ticket-reply" class="sv-label">{{ t.status === 'CLOSED' ? 'Napisz, aby otworzyć zgłoszenie ponownie' : 'Odpowiedz' }}</label>
        <textarea id="ticket-reply" name="reply" class="sv-input mt-1.5 min-h-[110px] !py-2.5 leading-6" maxlength="5000" rows="4" [(ngModel)]="reply"></textarea>
        <div class="mt-3 flex justify-end"><button sv-button type="submit" [disabled]="reply.trim().length < 2" [loading]="sending()">Wyślij</button></div>
      </form>
    } @else {
      <sv-loading class="mt-6 block" variant="detail" [rows]="4" />
    }
  `,
})
export class HelpTicketPage {
  readonly id = input.required<string>();
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(HelpdeskApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  protected readonly categories = SUPPORT_CATEGORIES;
  protected readonly statuses = STORE_STATUS;
  protected readonly ticket = rxResource({
    params: () => ({ t: this.ctx.tenantId(), id: this.id() }),
    stream: ({ params }) => this.api.get(params.t, params.id),
  });
  protected readonly sending = signal(false);
  protected readonly closing = signal(false);
  protected reply = '';

  protected async send(): Promise<void> {
    if (this.reply.trim().length < 2 || this.sending()) return;
    this.sending.set(true);
    try {
      this.ticket.set(await firstValueFrom(this.api.reply(this.ctx.tenantId(), this.id(), this.reply)));
      this.reply = '';
      this.toast.success('Wysłano wiadomość.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.sending.set(false);
    }
  }

  protected async close(): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Zamknąć zgłoszenie?', message: 'Zamknij, gdy sprawa jest rozwiązana. Jeśli wróci, wystarczy napisać w tym zgłoszeniu.', confirmLabel: 'Zamknij' }))) return;
    this.closing.set(true);
    try {
      this.ticket.set(await firstValueFrom(this.api.close(this.ctx.tenantId(), this.id())));
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.closing.set(false);
    }
  }
}
