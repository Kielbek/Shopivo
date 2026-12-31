import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApi, AdminModerationApi, ApiError, SessionStore } from '@shopivo/api-client';
import { AdminTenantRow, TenantStatus } from '@shopivo/shared-models';
import {
  PagerComponent, plural,
  AlertComponent, BadgeComponent, ButtonComponent, DatePipe, DialogComponent, EmptyStateComponent, LoadingComponent,
  PageHeaderComponent, SelectComponent, SelectOption, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'sv-admin-tenants',
  imports: [PagerComponent, FormsModule, RouterLink, PageHeaderComponent, LoadingComponent, AlertComponent, BadgeComponent, ButtonComponent, DatePipe,
    DialogComponent, EmptyStateComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Sklepy" description="Zarządzaj sklepami na platformie, ich dostępem i statusem." />
    <form class="mt-6 flex flex-wrap gap-2" (ngSubmit)="search()">
      <label for="q" class="sr-only">Szukaj</label>
      <input id="q" name="q" type="search" class="sv-input max-w-xs bg-card" placeholder="Nazwa sklepu" [(ngModel)]="queryDraft" />
      <sv-select class="w-[200px]" ariaLabel="Status sklepu" [options]="statusOptions" [value]="status() ?? ''"
        (valueChange)="status.set($any($event) || null); page.set(0)" />
      <button sv-button variant="secondary" type="submit">Szukaj</button>
    </form>
    @if (message(); as m) {<sv-alert [tone]="m.tone" class="mt-4">{{ m.text }}</sv-alert>}
    <div class="sv-card mt-4 overflow-hidden">
      @if (rows.isLoading() && !rows.value()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (rows.error()) {
        <div class="p-4"><sv-alert tone="error">Nie udało się wczytać listy sklepów.</sv-alert><button sv-button variant="secondary" class="mt-3" (click)="rows.reload()">Spróbuj ponownie</button></div>
      } @else if (!rows.value()?.items?.length) {
        <sv-empty-state icon="search" title="Brak sklepów spełniających kryteria" description="Zmień nazwę lub status albo wyczyść filtry.">@if (query() || status()) {<button sv-button variant="secondary" (click)="queryDraft = ''; query.set(''); status.set(null); page.set(0)">Wyczyść filtry</button>}</sv-empty-state>
      } @else {
        <div class="overflow-x-auto px-3 pt-3 sm:px-5"><table class="sv-table sv-table--cards min-w-[720px]">
          <thead><tr><th scope="col">Sklep</th><th scope="col">Właściciel</th><th scope="col">Status</th><th scope="col">Utworzono</th><th scope="col"><span class="sr-only">Akcje</span></th></tr></thead>
          <tbody>
            @for (row of rows.value()!.items; track row.tenant.id) {
              <tr>
                <td data-card="full">
                  <a class="font-medium hover:underline" [routerLink]="['/sklepy', row.tenant.id]">{{ row.tenant.name }}</a>
                  <p class="text-ink-muted">{{ row.store?.primaryHostname ?? '—' }}</p>
                </td>
                <td data-label="Właściciel">{{ row.owner?.email ?? '—' }}</td>
                <td>
                  @if (row.tenant.status === 'ACTIVE') {<sv-badge tone="success">Aktywny</sv-badge>}
                  @else if (row.tenant.status === 'SUSPENDED') {
                    <sv-badge tone="danger">Zawieszony</sv-badge>
                    <p class="mt-1 max-w-[220px] truncate text-[12px] text-ink-muted" [title]="row.tenant.suspendedReason ?? ''">{{ row.tenant.suspendedReason }}</p>
                  } @else {<sv-badge>Zamknięty</sv-badge>}
                </td>
                <td data-label="Utworzono" class="whitespace-nowrap text-ink-soft">{{ row.tenant.createdAt | svDate: 'date' }}</td>
                <td class="text-right" data-card="full">
                  @if (session.isPlatformAdmin()) {
                    @if (row.tenant.status === 'ACTIVE') {
                      <button sv-button variant="ghost" size="sm" (click)="toSuspend.set(row)">Zawieś</button>
                    } @else if (row.tenant.status === 'SUSPENDED') {
                      <button sv-button variant="ghost" size="sm" (click)="reactivate(row)">Przywróć</button>
                    }
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
        </div>
        <sv-pager [(page)]="page" [totalPages]="rows.value()!.totalPages">{{ plural(rows.value()!.totalItems, 'sklep', 'sklepy', 'sklepów') }}</sv-pager>
      }
    </div>

    <sv-dialog heading="Zawiesić sklep?" [open]="!!toSuspend()" (closed)="toSuspend.set(null)">
      Zespół sklepu „{{ toSuspend()?.tenant?.name }}” straci dostęp do panelu. Podaj powód — trafi do historii moderacji i dziennika zdarzeń.
      <label for="reason" class="sv-label mt-4">Powód</label>
      <textarea id="reason" class="sv-input mt-1.5" rows="3" maxlength="500" [(ngModel)]="reason"></textarea>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" (click)="toSuspend.set(null)">Anuluj</button>
        <button sv-button variant="danger" [disabled]="!reason.trim()" [loading]="busy()" (click)="suspend()">Zawieś sklep</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class TenantsPage {
  protected readonly plural = plural;
  private readonly api = inject(AdminApi);
  private readonly moderation = inject(AdminModerationApi);
  protected readonly session = inject(SessionStore);
  protected readonly statusOptions: SelectOption[] = [
    { value: '', label: 'Wszystkie statusy' },
    { value: 'ACTIVE', label: 'Aktywne' },
    { value: 'SUSPENDED', label: 'Zawieszone' },
  ];
  protected queryDraft = '';
  protected reason = '';
  protected readonly query = signal('');
  protected readonly status = signal<TenantStatus | null>(null);
  protected readonly page = signal(0);
  protected readonly busy = signal(false);
  protected readonly toSuspend = signal<AdminTenantRow | null>(null);
  protected readonly message = signal<{ tone: 'success' | 'error'; text: string } | null>(null);

  protected readonly rows = rxResource({
    params: () => ({ q: this.query(), status: this.status(), page: this.page() }),
    stream: ({ params }) => this.api.tenants(params.q, params.status, params.page),
  });

  protected search(): void {
    this.page.set(0);
    this.query.set(this.queryDraft);
  }

  async suspend(): Promise<void> {
    const row = this.toSuspend();
    if (!row) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.moderation.decide(row.tenant.id, 'SUSPENDED', this.reason.trim()));
      this.message.set({ tone: 'success', text: `Zawieszono sklep „${row.tenant.name}”.` });
      this.toSuspend.set(null);
      this.reason = '';
      this.rows.reload();
    } catch (e) {
      this.message.set({ tone: 'error', text: ApiError.from(e).message });
    } finally {
      this.busy.set(false);
    }
  }

  async reactivate(row: AdminTenantRow): Promise<void> {
    try {
      await firstValueFrom(this.api.reactivateTenant(row.tenant.id));
      this.message.set({ tone: 'success', text: `Przywrócono sklep „${row.tenant.name}”.` });
      this.rows.reload();
    } catch (e) {
      this.message.set({ tone: 'error', text: ApiError.from(e).message });
    }
  }
}
