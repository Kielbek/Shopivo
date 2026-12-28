import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminHelpdeskApi, SUPPORT_CATEGORIES, SupportStatus } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, DatePipe, EmptyStateComponent, LoadingComponent, PageHeaderComponent, PagerComponent,
  rxResource } from '@shopivo/shared-ui';

/** How a ticket's status reads from the staff's side. */
export const STAFF_STATUS: Record<SupportStatus, { label: string; tone: 'warning' | 'info' | 'neutral' }> = {
  OPEN: { label: 'Czeka na nas', tone: 'warning' },
  ANSWERED: { label: 'Czeka na sklep', tone: 'info' },
  CLOSED: { label: 'Zamknięte', tone: 'neutral' },
};

/** Support tickets from all stores; those waiting for staff come first. */
@Component({
  selector: 'sv-admin-support',
  imports: [FormsModule, RouterLink, AlertComponent, BadgeComponent, ButtonComponent, DatePipe, EmptyStateComponent, LoadingComponent,
    PageHeaderComponent, PagerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Zgłoszenia" description="Sprawy, z którymi sklepy piszą do zespołu Sklepoo z panelu sprzedawcy." />

    <div class="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex flex-wrap gap-2" role="group" aria-label="Filtr zgłoszeń">
        @for (f of filters; track f.label) {
          <button sv-button size="sm" type="button" [variant]="status() === f.value ? 'primary' : 'secondary'" [attr.aria-pressed]="status() === f.value"
            (click)="status.set(f.value); page.set(0)">{{ f.label }}@if (f.value && list.value(); as l) { <span class="ml-1 tabular-nums opacity-70">{{ l.counts[f.value] }}</span>}</button>
        }
      </div>
      <form class="flex gap-2" (ngSubmit)="query.set(q); page.set(0)">
        <input class="sv-input w-full lg:w-72" name="q" placeholder="Numer, temat, sklep lub e-mail" aria-label="Szukaj zgłoszeń" [(ngModel)]="q" />
        <button sv-button variant="secondary" type="submit">Szukaj</button>
      </form>
    </div>

    <div class="sv-card mt-4">
      @if (list.isLoading() && !list.value()) {
        <sv-loading variant="table" [rows]="5" />
      } @else if (list.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać zgłoszeń.</sv-alert></div>
      } @else if (list.value(); as l) {
        @if (l.page.items.length === 0) {
          <sv-empty-state icon="support" [title]="query() || status() ? 'Brak zgłoszeń dla tych filtrów' : 'Nie ma jeszcze zgłoszeń'" />
        } @else {
          <div class="overflow-x-auto px-3 pt-3 sm:px-5"><table class="sv-table min-w-[860px]">
            <thead><tr><th>Zgłoszenie</th><th>Sklep</th><th>Dotyczy</th><th>Stan</th><th>Ostatnia wiadomość</th></tr></thead>
            <tbody>
              @for (t of l.page.items; track t.id) {
                <tr>
                  <td>
                    <a class="font-medium text-ink hover:text-primary-strong hover:underline" [routerLink]="['/zgloszenia', t.id]">{{ t.subject }}</a>
                    <p class="text-[12px] text-ink-muted">#{{ t.number }}{{ t.authorName ? ' · ' + t.authorName : '' }}</p>
                  </td>
                  <td><a class="text-ink-soft hover:text-ink hover:underline" [routerLink]="['/sklepy', t.tenantId]">{{ t.storeName }}</a></td>
                  <td class="text-ink-soft">{{ categories[t.category] }}</td>
                  <td><sv-badge [tone]="statuses[t.status].tone">{{ statuses[t.status].label }}</sv-badge></td>
                  <td class="text-ink-soft">{{ t.lastMessageAt | svDate: 'relative' }} · {{ t.lastFromStaff ? 'zespół' : 'sklep' }}</td>
                </tr>
              }
            </tbody>
          </table></div>
          @if (l.page.totalPages > 1) {<div class="px-5 pb-4"><sv-pager [(page)]="page" [totalPages]="l.page.totalPages" /></div>}
        }
      }
    </div>
  `,
})
export class SupportPage {
  private readonly api = inject(AdminHelpdeskApi);
  protected readonly categories = SUPPORT_CATEGORIES;
  protected readonly statuses = STAFF_STATUS;
  protected readonly filters: { label: string; value: SupportStatus | null }[] = [
    { label: 'Wszystkie', value: null }, { label: 'Czekają na nas', value: 'OPEN' },
    { label: 'Czekają na sklep', value: 'ANSWERED' }, { label: 'Zamknięte', value: 'CLOSED' },
  ];
  protected readonly status = signal<SupportStatus | null>('OPEN');
  protected readonly query = signal('');
  protected readonly page = signal(0);
  protected q = '';
  protected readonly list = rxResource({
    params: () => ({ status: this.status(), q: this.query(), page: this.page() }),
    stream: ({ params }) => this.api.list(params.status, params.q, params.page),
  });
}
