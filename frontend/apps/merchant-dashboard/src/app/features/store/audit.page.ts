import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { TenantApi } from '@shopivo/api-client';
import { AuditLogEntry } from '@shopivo/shared-models';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  PagerComponent, AlertComponent, AvatarComponent, CardComponent, DatePipe, EmptyStateComponent, LoadingComponent, PageHeaderComponent, icons, rxResource } from '@shopivo/shared-ui';
import { StoreContext } from './store-context';
import { auditActionLabel } from '../../shared/audit-labels';

@Component({
  selector: 'sv-audit-page',
  imports: [AvatarComponent, PagerComponent, LucideDynamicIcon, PageHeaderComponent, LoadingComponent, AlertComponent, EmptyStateComponent, DatePipe, CardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Dziennik zdarzeń" />
    <sv-card class="mt-6" heading="Ostatnie zdarzenia" [flush]="true">
      @if (logs.isLoading() && !logs.value()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (logs.error()) {
        <div class="px-5 pb-5"><sv-alert tone="error">Nie udało się wczytać dziennika.</sv-alert></div>
      } @else if (!logs.value()?.items?.length) {
        <sv-empty-state icon="audit" illustration="audit" title="Brak zdarzeń" description="Tu zobaczysz, kto i kiedy zmienił ustawienia, produkty czy zamówienia." />
      } @else {
        <div class="overflow-x-auto px-5">
          <table class="sv-table min-w-[680px]">
            <thead><tr><th scope="col">Zdarzenie</th><th scope="col">Osoba</th><th scope="col">Data</th><th scope="col">Adres IP</th></tr></thead>
            <tbody>
              @for (entry of logs.value()!.items; track entry.id) {
                <tr>
                  <td>
                    <div class="flex items-center gap-3">
                      <span class="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-strong">
                        <svg [lucideIcon]="icons.audit" [size]="15" />
                      </span>
                      <span class="font-medium text-ink">{{ label(entry.action) }}</span>
                    </div>
                  </td>
                  <td>
                    @if (entry.actorName; as name) {
                      <span class="flex min-w-0 items-center gap-2.5">
                        <sv-avatar [name]="name" [src]="photo(entry)" size="sm" />
                        <span class="truncate text-ink">{{ name }}</span>
                      </span>
                    } @else {
                      <span class="text-ink-muted">{{ actorFallback(entry) }}</span>
                    }
                  </td>
                  <td class="whitespace-nowrap text-ink-soft">{{ entry.createdAt | svDate }}</td>
                  <td class="font-mono text-[12px] text-ink-muted">{{ entry.ipAddress ?? '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (logs.value()!.totalPages > 1) {<sv-pager [(page)]="page" [totalPages]="logs.value()!.totalPages" />}
      }
    </sv-card>
  `,
})
export class AuditPage {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(TenantApi);
  protected readonly page = signal(0);
  protected readonly icons = icons;
  protected readonly label = auditActionLabel;
  protected readonly logs = rxResource({
    params: () => ({ tenantId: this.ctx.tenantId(), page: this.page() }),
    stream: ({ params }) => this.api.auditLogs(params.tenantId, params.page),
  });

  protected photo(entry: AuditLogEntry): string | null {
    return entry.actorAvatarVersion && entry.actorUserId
      ? `/api/v1/tenants/${this.ctx.tenantId()}/members/${entry.actorUserId}/avatar?v=${entry.actorAvatarVersion}`
      : null;
  }

  protected actorFallback(entry: AuditLogEntry): string {
    switch (entry.actorType) {
      case 'PLATFORM_ADMIN': return 'Pomoc techniczna Sklepo';
      case 'SYSTEM': return 'Automatycznie';
      case 'ANONYMOUS': return 'Bez logowania';
      default: return 'Usunięte konto';
    }
  }
}
