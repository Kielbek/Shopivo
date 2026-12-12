import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { AdminApi } from '@shopivo/api-client';
import {
  PagerComponent, AlertComponent, DatePipe, EmptyStateComponent, LoadingComponent, PageHeaderComponent } from '@shopivo/shared-ui';

@Component({
  selector: 'sv-admin-audit',
  imports: [PagerComponent, PageHeaderComponent, LoadingComponent, AlertComponent, EmptyStateComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Dziennik zdarzeń" />
    <div class="sv-card mt-6 overflow-hidden">
      @if (logs.isLoading() && !logs.value()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (logs.error()) {
        <div class="p-4"><sv-alert tone="error">Nie udało się wczytać dziennika.</sv-alert></div>
      } @else if (!logs.value()?.items?.length) {
        <sv-empty-state title="Brak zdarzeń" />
      } @else {
        <div class="overflow-x-auto px-3 pt-3 sm:px-5"><table class="sv-table min-w-[720px]">
          <thead><tr><th scope="col">Data</th><th scope="col">Zdarzenie</th><th scope="col">Aktor</th><th scope="col">Obiekt</th><th scope="col">IP</th><th scope="col">Szczegóły</th></tr></thead>
          <tbody>
            @for (e of logs.value()!.items; track e.id) {
              <tr>
                <td class="whitespace-nowrap text-ink-soft">{{ e.createdAt | svDate }}</td>
                <td class="font-mono text-[12px]">{{ e.action }}</td>
                <td class="text-[12px]">{{ e.actorType }}<br /><span class="font-mono text-ink-muted">{{ e.actorUserId?.slice(0, 8) ?? '' }}</span></td>
                <td class="text-[12px]">{{ e.targetType ?? '—' }}<br /><span class="font-mono text-ink-muted">{{ e.targetId?.slice(0, 8) ?? '' }}</span></td>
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
  protected readonly page = signal(0);
  protected readonly logs = rxResource({
    params: () => this.page(),
    stream: ({ params }) => this.api.auditLogs(params),
  });
}
