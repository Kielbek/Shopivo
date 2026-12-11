import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { AdminApi, ApiError, ContactMessage, SessionStore } from '@shopivo/api-client';
import { AlertComponent, BadgeComponent, ButtonComponent, DatePipe, EmptyStateComponent, LoadingComponent, PageHeaderComponent } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';

const TOPICS: Record<ContactMessage['topic'], string> = {
  OFFER: 'Oferta i cennik', SUPPORT: 'Pomoc techniczna', MIGRATION: 'Migracja sklepu', PARTNERSHIP: 'Współpraca', PRIVACY: 'Dane osobowe (RODO)', OTHER: 'Inny temat',
};

/** Messages from the contact form on Sklepo's website (/kontakt). */
@Component({
  selector: 'sv-admin-messages',
  imports: [PageHeaderComponent, LoadingComponent, AlertComponent, EmptyStateComponent, ButtonComponent, BadgeComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Wiadomości" description="Wiadomości z formularza kontaktowego na stronie Sklepo. Odpowiadasz z własnej skrzynki — na adres nadawcy." />
    <div class="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filtr wiadomości">
      @for (f of filters; track f.label) {
        <button sv-button size="sm" [variant]="filter() === f.value ? 'primary' : 'secondary'" [attr.aria-pressed]="filter() === f.value" (click)="setFilter(f.value)">{{ f.label }}</button>
      }
    </div>
    @if (error()) {
      <div class="mt-4"><sv-alert tone="error">{{ error() }}</sv-alert></div>
    }
    <div class="mt-4 space-y-3">
      @if (messages.isLoading() && !messages.value()) {
        <div class="sv-card"><sv-loading variant="table" [rows]="4" /></div>
      } @else if (messages.error()) {
        <sv-alert tone="error">Nie udało się wczytać wiadomości.</sv-alert>
      } @else if (!messages.value()?.items?.length) {
        <div class="sv-card"><sv-empty-state [title]="filter() === false ? 'Brak wiadomości do obsłużenia' : 'Brak wiadomości'" /></div>
      } @else {
        @for (m of messages.value()!.items; track m.id) {
          <article class="sv-card p-5">
            <header class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-[15px] font-semibold text-ink">{{ m.name }}</h2>
                  <sv-badge tone="info">{{ topic(m) }}</sv-badge>
                  @if (m.handledAt) { <sv-badge tone="success">Obsłużona</sv-badge> } @else { <sv-badge tone="warning">Nowa</sv-badge> }
                </div>
                <p class="mt-1 text-[13px] text-ink-muted">
                  <a class="sv-link" [href]="'mailto:' + m.email">{{ m.email }}</a> · {{ m.createdAt | svDate }}
                </p>
              </div>
              @if (canWrite()) {
                <button sv-button size="sm" variant="secondary" [disabled]="busy() === m.id" (click)="toggle(m)">
                  {{ m.handledAt ? 'Oznacz jako nową' : 'Oznacz jako obsłużoną' }}
                </button>
              }
            </header>
            <p class="mt-3 whitespace-pre-line break-words text-[14px] leading-relaxed text-ink">{{ m.message }}</p>
          </article>
        }
        <div class="flex items-center justify-between px-1 py-2 text-[13px] text-ink-muted">
          <span>Strona {{ page() + 1 }} z {{ messages.value()!.totalPages || 1 }}</span>
          <div class="flex gap-2">
            <button sv-button variant="secondary" size="sm" [disabled]="page() === 0" (click)="page.set(page() - 1)">Poprzednia</button>
            <button sv-button variant="secondary" size="sm" [disabled]="page() + 1 >= messages.value()!.totalPages" (click)="page.set(page() + 1)">Następna</button>
          </div>
        </div>
      }
    </div>
  `,
})
export class MessagesPage {
  private readonly api = inject(AdminApi);
  private readonly session = inject(SessionStore);
  protected readonly filters: { label: string; value: boolean | null }[] = [
    { label: 'Do obsłużenia', value: false }, { label: 'Obsłużone', value: true }, { label: 'Wszystkie', value: null },
  ];
  protected readonly filter = signal<boolean | null>(false);
  protected readonly page = signal(0);
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly canWrite = this.session.isPlatformStaff;
  protected readonly messages = rxResource({
    params: () => ({ page: this.page(), handled: this.filter() }),
    stream: ({ params }) => this.api.contactMessages(params.page, params.handled),
  });

  protected topic(m: ContactMessage): string {
    return TOPICS[m.topic] ?? m.topic;
  }

  protected setFilter(value: boolean | null): void {
    this.filter.set(value);
    this.page.set(0);
  }

  protected async toggle(m: ContactMessage): Promise<void> {
    this.busy.set(m.id);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.setContactMessageHandled(m.id, !m.handledAt));
      this.messages.reload();
    } catch (e) {
      this.error.set(ApiError.from(e).message || 'Nie udało się zapisać zmiany.');
    } finally {
      this.busy.set(null);
    }
  }
}
