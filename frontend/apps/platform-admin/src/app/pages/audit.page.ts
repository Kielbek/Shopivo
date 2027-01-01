import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApi, ApiError, SessionStore } from '@shopivo/api-client';
import {
  PagerComponent, AlertComponent, ButtonComponent, CardComponent, DatePipe, EmptyStateComponent, LoadingComponent,
  PageHeaderComponent, SelectComponent, SelectOption, ToastService, rxResource, ConfirmService } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';

const PERIODS: { value: number | null; label: string }[] = [
  { value: null, label: 'Bez limitu' },
  { value: 12, label: '12 miesięcy' },
  { value: 24, label: '2 lata' },
  { value: 36, label: '3 lata' },
  { value: 60, label: '5 lat' },
  { value: 120, label: '10 lat' },
];

const ACTORS: Record<string, string> = {
  USER: 'Użytkownik', PLATFORM_ADMIN: 'Zespół platformy', SYSTEM: 'System', ANONYMOUS: 'Niezalogowany',
};

/** Readable names of logged objects; unknown types are shown as recorded. */
const TARGETS: Record<string, string> = {
  user: 'Użytkownik', store: 'Sklep', platform: 'Platforma', plan: 'Plan', coupon: 'Kupon', stripe: 'Stripe',
  payment_provider: 'Operator płatności', login_provider: 'Logowanie przez Google', subscription_charge: 'Płatność za subskrypcję',
  support_ticket: 'Zgłoszenie', template: 'Motyw', api_key: 'Klucz API',
};

@Component({
  selector: 'sv-admin-audit',
  imports: [FormsModule, RouterLink, SelectComponent, PagerComponent, PageHeaderComponent, LoadingComponent, AlertComponent, EmptyStateComponent, DatePipe,
    CardComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Dziennik zdarzeń" description="Logowania, zmiany ustawień i decyzje zespołu platformy: kto, kiedy i skąd." />

    <sv-card class="mt-6 block" heading="Okres przechowywania"
      subheading="Starsze wpisy są usuwane co noc. Usunięcie samo trafia do dziennika z liczbą wpisów.">
      @if (retention.error()) {
        <sv-alert tone="error">Nie udało się wczytać ustawienia.</sv-alert>
      } @else if (retention.value(); as r) {
        <form class="flex flex-wrap items-end gap-3" (ngSubmit)="saveRetention()">
          <div>
            <label class="sv-label" for="retention-months">Przechowuj wpisy</label>
            <sv-select class="block w-48" inputId="retention-months" [options]="periodOptions" [disabled]="!isAdmin"
              [value]="selected() === null ? '' : String(selected())" (valueChange)="selected.set($event ? +$event : null)" />
          </div>
          @if (isAdmin) {
            <button sv-button type="submit" size="sm" variant="secondary" [disabled]="!changed()" [loading]="saving()">Zapisz</button>
          }
        </form>
        <p class="mt-3 text-[13px] text-ink-soft">
          @if (r.oldestEntryAt) {Najstarszy wpis: {{ r.oldestEntryAt | svDate }}. }
          @if (r.months === null) {
            Wpisy nie są usuwane.
          } @else if (r.toRemove > 0) {
            Przy najbliższym czyszczeniu zostanie usuniętych {{ r.toRemove }} wpisów.
          } @else {
            Żaden wpis nie jest starszy niż ustawiony okres.
          }
        </p>
        @if (!isAdmin) {<p class="mt-2 text-[13px] text-ink-muted">Zmienić może tylko administrator platformy.</p>}
      }
    </sv-card>

    <div class="sv-card mt-4 overflow-hidden">
      @if (logs.isLoading() && !logs.value()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (logs.error()) {
        <div class="p-4"><sv-alert tone="error">Nie udało się wczytać dziennika.</sv-alert></div>
      } @else if (!logs.value()?.items?.length) {
        <sv-empty-state icon="history" title="Brak zdarzeń" description="Wpisy pojawiają się przy logowaniach i zmianach na platformie." />
      } @else {
        <div class="overflow-x-auto px-3 pt-3 sm:px-5"><table class="sv-table min-w-[720px]">
          <thead><tr><th scope="col">Data</th><th scope="col">Zdarzenie</th><th scope="col">Aktor</th><th scope="col">Obiekt</th><th scope="col">IP</th><th scope="col">Szczegóły</th></tr></thead>
          <tbody>
            @for (e of logs.value()!.items; track e.id) {
              <tr>
                <td class="whitespace-nowrap text-ink-soft">{{ e.createdAt | svDate }}</td>
                <td class="font-mono text-[12px]">{{ e.action }}</td>
                <td class="text-[12px]">
                  @if (e.actorUserId) {
                    <a class="text-ink hover:text-primary-strong hover:underline" [routerLink]="['/uzytkownicy', e.actorUserId]">{{ actorLabel(e.actorType) }}</a>
                    <span class="block font-mono text-ink-muted">{{ e.actorUserId.slice(0, 8) }}</span>
                  } @else {
                    {{ actorLabel(e.actorType) }}
                  }
                </td>
                <td class="text-[12px]">
                  @if (targetLink(e.targetType, e.targetId); as link) {
                    <a class="text-ink hover:text-primary-strong hover:underline" [routerLink]="link">{{ targetLabel(e.targetType) }}</a>
                  } @else {
                    {{ targetLabel(e.targetType) }}
                  }
                  @if (e.targetId) {<span class="block font-mono text-ink-muted">{{ e.targetId.slice(0, 8) }}</span>}
                </td>
                <td class="font-mono text-[12px] text-ink-muted">{{ e.ipAddress ?? '—' }}</td>
                <td class="max-w-[260px] truncate font-mono text-[12px] text-ink-muted" [title]="e.metadata">{{ e.metadata === '{}' ? '' : e.metadata }}</td>
              </tr>
            }
          </tbody>
        </table>
        </div>
        @if (logs.value()!.totalPages > 1) {<sv-pager [(page)]="page" [totalPages]="logs.value()!.totalPages" />}
      }
    </div>
  `,
})
export class AdminAuditPage {
  private readonly api = inject(AdminApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  protected readonly isAdmin = inject(SessionStore).user()?.platformRole === 'PLATFORM_ADMIN';
  protected readonly periodOptions: SelectOption[] = PERIODS.map((p) => ({ value: p.value === null ? '' : String(p.value), label: p.label }));
  protected readonly String = String;

  protected actorLabel(type: string): string {
    return ACTORS[type] ?? type;
  }

  protected targetLabel(type: string | null): string {
    return type ? (TARGETS[type] ?? type) : '—';
  }

  /** Objects with their own page in this panel. */
  protected targetLink(type: string | null, id: string | null): string[] | null {
    if (!id) return null;
    if (type === 'user') return ['/uzytkownicy', id];
    if (type === 'store') return ['/sklepy', id];
    if (type === 'support_ticket') return ['/zgloszenia', id];
    return null;
  }
  protected readonly retention = rxResource({ stream: () => this.api.auditRetention() });
  protected readonly saving = signal(false);
  protected readonly selected = signal<number | null>(null);
  protected readonly changed = computed(() => this.retention.value() !== undefined && this.selected() !== this.retention.value()!.months);

  constructor() {
    effect(() => {
      const r = this.retention.value();
      if (r) this.selected.set(r.months);
    });
  }

  protected async saveRetention(): Promise<void> {
    const months = this.selected();
    if (months !== null && !(await this.confirm.ask({ title: 'Skrócić okres przechowywania?', message: `Wpisy starsze niż ${PERIODS.find((p) => p.value === months)!.label} zostaną trwale usunięte przy najbliższym czyszczeniu.`, confirmLabel: 'Zapisz', danger: true }))) return;
    this.saving.set(true);
    try {
      const saved = await firstValueFrom(this.api.saveAuditRetention(months));
      this.retention.set(saved);
      this.toast.success('Zapisano okres przechowywania.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }
  protected readonly page = signal(0);
  protected readonly logs = rxResource({
    params: () => this.page(),
    stream: ({ params }) => this.api.auditLogs(params),
  });
}
