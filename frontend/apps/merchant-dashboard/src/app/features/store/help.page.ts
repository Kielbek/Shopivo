import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiError, HelpdeskApi, SUPPORT_CATEGORIES, SupportCategory, SupportStatus } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, DatePipe, DialogComponent, IllustrationComponent, LoadingComponent, PageHeaderComponent,
  PagerComponent, SelectComponent, SelectOption, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from './store-context';

/** How a ticket's status reads from the store's side. */
export const STORE_STATUS: Record<SupportStatus, { label: string; tone: 'info' | 'success' | 'neutral' }> = {
  OPEN: { label: 'Czeka na odpowiedź', tone: 'info' },
  ANSWERED: { label: 'Nowa odpowiedź', tone: 'success' },
  CLOSED: { label: 'Zamknięte', tone: 'neutral' },
};

/** "Zgłoszenia": the store's conversations with the Sklepoo team. */
@Component({
  selector: 'sv-help-page',
  imports: [FormsModule, RouterLink, AlertComponent, BadgeComponent, ButtonComponent, DatePipe, DialogComponent, IllustrationComponent,
    LoadingComponent, PageHeaderComponent, PagerComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Zgłoszenia" description="Napisz do zespołu Sklepoo. Odpowiedź pojawi się tutaj, a powiadomienie przyjdzie na Twój e-mail. Poradniki znajdziesz w Centrum pomocy.">
      <button sv-button type="button" (click)="openNew()">Nowe zgłoszenie</button>
    </sv-page-header>

    <div class="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filtr zgłoszeń">
      @for (f of filters; track f.label) {
        <button sv-button size="sm" type="button" [variant]="status() === f.value ? 'primary' : 'secondary'" [attr.aria-pressed]="status() === f.value"
          (click)="status.set(f.value); page.set(0)">{{ f.label }}</button>
      }
    </div>

    <div class="sv-card mt-4">
      @if (tickets.isLoading() && !tickets.value()) {
        <sv-loading variant="table" [rows]="4" />
      } @else if (tickets.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać zgłoszeń.</sv-alert></div>
      } @else if (tickets.value(); as p) {
        @if (p.items.length === 0) {
          <div class="px-6 py-12 text-center">
            <sv-illustration class="mx-auto" name="messages" />
            <p class="mt-4 font-medium text-ink">{{ status() ? 'Brak zgłoszeń w tym widoku' : 'Nie masz jeszcze zgłoszeń' }}</p>
            <p class="mx-auto mt-1 max-w-md text-[13.5px] text-ink-soft">Masz pytanie o plan, płatności albo coś nie działa w sklepie? Opisz sprawę, a zespół Sklepoo odpowie w zgłoszeniu.</p>
          </div>
        } @else {
          <div class="overflow-x-auto px-3 pt-3 sm:px-5"><table class="sv-table min-w-[640px]">
            <thead><tr><th>Zgłoszenie</th><th>Dotyczy</th><th>Stan</th><th>Ostatnia wiadomość</th></tr></thead>
            <tbody>
              @for (t of p.items; track t.id) {
                <tr>
                  <td>
                    <a class="font-medium text-ink hover:text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'pomoc', t.id]">{{ t.subject }}</a>
                    <p class="text-[12px] text-ink-muted">#{{ t.number }}{{ t.authorName ? ' · ' + t.authorName : '' }}</p>
                  </td>
                  <td class="text-ink-soft">{{ categories[t.category] }}</td>
                  <td><sv-badge [tone]="statuses[t.status].tone">{{ statuses[t.status].label }}</sv-badge></td>
                  <td class="text-ink-soft">{{ t.lastMessageAt | svDate: 'relative' }}</td>
                </tr>
              }
            </tbody>
          </table></div>
          @if (p.totalPages > 1) {<div class="px-5 pb-4"><sv-pager [(page)]="page" [totalPages]="p.totalPages" /></div>}
        }
      }
    </div>

    <sv-dialog heading="Nowe zgłoszenie" [open]="newOpen()" (closed)="newOpen.set(false)" [width]="560">
      <form id="ticket-new" class="grid gap-4" (ngSubmit)="create()">
        <div><label for="ticket-subject" class="sv-label">Temat</label>
          <input id="ticket-subject" name="subject" class="sv-input mt-1.5" maxlength="160" required [(ngModel)]="subject" placeholder="Np. Nie widzę faktury za grudzień" /></div>
        <div><label for="ticket-category" class="sv-label">Czego dotyczy</label>
          <sv-select class="mt-1.5 block" inputId="ticket-category" placeholder="Wybierz" [options]="categoryOptions" [value]="category()" (valueChange)="category.set($any($event))" /></div>
        <div><label for="ticket-body" class="sv-label">Opis</label>
          <textarea id="ticket-body" name="body" class="sv-input mt-1.5 min-h-[140px] !py-2.5 leading-6" maxlength="5000" rows="6" required [(ngModel)]="body"
            placeholder="Co się dzieje, gdzie w panelu i od kiedy. Przy zamówieniu podaj jego numer."></textarea>
          <p class="mt-1.5 text-[12px] text-ink-muted">Nie wpisuj haseł ani pełnych numerów kart. Zespół Sklepoo nigdy o nie nie prosi.</p></div>
      </form>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="newOpen.set(false)">Anuluj</button>
        <button sv-button type="submit" form="ticket-new" [disabled]="!canSend()" [loading]="busy()">Wyślij</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class HelpPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(HelpdeskApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly categories = SUPPORT_CATEGORIES;
  protected readonly statuses = STORE_STATUS;
  protected readonly categoryOptions: SelectOption[] = Object.entries(SUPPORT_CATEGORIES).map(([value, label]) => ({ value, label }));
  protected readonly filters: { label: string; value: SupportStatus | null }[] = [
    { label: 'Wszystkie', value: null }, { label: 'Czekają na odpowiedź', value: 'OPEN' },
    { label: 'Z odpowiedzią', value: 'ANSWERED' }, { label: 'Zamknięte', value: 'CLOSED' },
  ];
  protected readonly status = signal<SupportStatus | null>(null);
  protected readonly page = signal(0);
  protected readonly tickets = rxResource({
    params: () => ({ t: this.ctx.tenantId(), status: this.status(), page: this.page() }),
    stream: ({ params }) => this.api.list(params.t, params.status, params.page),
  });

  protected readonly newOpen = signal(false);
  protected readonly busy = signal(false);
  protected readonly category = signal<SupportCategory | null>(null);
  protected subject = '';
  protected body = '';

  protected canSend(): boolean {
    return this.subject.trim().length >= 3 && this.body.trim().length >= 10 && !!this.category();
  }

  protected openNew(): void {
    this.subject = '';
    this.body = '';
    this.category.set(null);
    this.newOpen.set(true);
  }

  protected async create(): Promise<void> {
    if (!this.canSend() || this.busy()) return;
    this.busy.set(true);
    try {
      const t = await firstValueFrom(this.api.create(this.ctx.tenantId(), { subject: this.subject, category: this.category()!, body: this.body }));
      this.newOpen.set(false);
      this.toast.success(`Wysłano zgłoszenie #${t.number}.`);
      void this.router.navigate(['/sklep', this.ctx.tenantId(), 'pomoc', t.id]);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
