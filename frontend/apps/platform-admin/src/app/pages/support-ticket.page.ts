import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminHelpdeskApi, ApiError, SUPPORT_CATEGORIES } from '@shopivo/api-client';
import { AlertComponent, BadgeComponent, ButtonComponent, DatePipe, LoadingComponent, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { STAFF_STATUS } from './support.page';

/** One support ticket for staff: the conversation, an answer (e-mailed to the author) and closing or reopening. */
@Component({
  selector: 'sv-admin-support-ticket',
  imports: [FormsModule, RouterLink, AlertComponent, BadgeComponent, ButtonComponent, DatePipe, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="inline-flex items-center gap-1 text-[13px] text-ink-soft hover:text-ink" routerLink="/zgloszenia">← Zgłoszenia</a>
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
          <button sv-button variant="secondary" size="sm" type="button" [loading]="closing()" (click)="setClosed(t.status !== 'CLOSED')">
            {{ t.status === 'CLOSED' ? 'Otwórz ponownie' : 'Zamknij' }}</button>
        </div>
      </div>

      <div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <ol class="grid gap-3">
            @for (m of t.messages; track m.id) {
              <li class="sv-card p-4 sm:p-5" [class.bg-hover]="m.fromStaff">
                <div class="flex flex-wrap items-baseline justify-between gap-2">
                  <p class="text-[13px] font-medium text-ink">{{ m.authorName ?? (m.fromStaff ? 'Zespół' : 'Sklep') }}{{ m.fromStaff ? ' · zespół Sklepoo' : '' }}</p>
                  <time class="text-[12px] text-ink-muted">{{ m.createdAt | svDate: 'datetime' }}</time>
                </div>
                <p class="mt-2 whitespace-pre-line text-[13.5px] leading-6 text-ink">{{ m.body }}</p>
              </li>
            }
          </ol>
          <form class="sv-card mt-4 p-4 sm:p-5" (ngSubmit)="send()">
            <label for="staff-reply" class="sv-label">Odpowiedź</label>
            <textarea id="staff-reply" name="reply" class="sv-input mt-1.5 min-h-[120px] !py-2.5 leading-6" maxlength="5000" rows="5" [(ngModel)]="reply"></textarea>
            <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p class="text-[12px] text-ink-muted">Sklep zobaczy Twoje imię. Autor zgłoszenia dostanie e-mail z linkiem do panelu.</p>
              <button sv-button type="submit" [disabled]="reply.trim().length < 2" [loading]="sending()">Wyślij odpowiedź</button>
            </div>
          </form>
        </div>
        <aside class="sv-card h-fit p-4 sm:p-5 text-[13px]">
          <p class="sv-label">Sklep</p>
          <a class="mt-1 block font-medium text-ink hover:underline" [routerLink]="['/sklepy', t.tenantId]">{{ t.storeName }}</a>
          <p class="sv-label mt-4">Autor</p>
          <p class="mt-1 text-ink">{{ t.authorName ?? 'Konto usunięte' }}</p>
          @if (t.authorEmail) {<p class="text-ink-soft break-all">{{ t.authorEmail }}</p>}
          @if (t.closedAt) {<p class="sv-label mt-4">Zamknięte</p><p class="mt-1 text-ink-soft">{{ t.closedAt | svDate: 'datetime' }}</p>}
        </aside>
      </div>
    } @else {
      <sv-loading class="mt-6 block" variant="detail" [rows]="4" />
    }
  `,
})
export class SupportTicketPage {
  readonly id = input.required<string>();
  private readonly api = inject(AdminHelpdeskApi);
  private readonly toast = inject(ToastService);
  protected readonly categories = SUPPORT_CATEGORIES;
  protected readonly statuses = STAFF_STATUS;
  protected readonly ticket = rxResource({ params: () => this.id(), stream: ({ params }) => this.api.get(params) });
  protected readonly sending = signal(false);
  protected readonly closing = signal(false);
  protected reply = '';

  protected async send(): Promise<void> {
    if (this.reply.trim().length < 2 || this.sending()) return;
    this.sending.set(true);
    try {
      this.ticket.set(await firstValueFrom(this.api.reply(this.id(), this.reply)));
      this.reply = '';
      this.toast.success('Wysłano odpowiedź.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.sending.set(false);
    }
  }

  protected async setClosed(closed: boolean): Promise<void> {
    this.closing.set(true);
    try {
      this.ticket.set(await firstValueFrom(this.api.setClosed(this.id(), closed)));
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.closing.set(false);
    }
  }
}
