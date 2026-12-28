import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AdminApi } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, LoadingComponent, PageHeaderComponent,
  formatNumber, rxResource } from '@shopivo/shared-ui';
import { SystemLevel } from '@shopivo/shared-models';

@Component({
  selector: 'sv-admin-system-status',
  imports: [AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, LoadingComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Stan systemu" description="Czy baza danych i Redis odpowiadają oraz jak radzą sobie zadania w tle.">
      <button sv-button type="button" variant="secondary" [loading]="report.isLoading()" (click)="report.reload()">Odśwież</button>
    </sv-page-header>

    @if (report.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się pobrać stanu systemu.</sv-alert>
    } @else if (report.value(); as r) {
      <sv-alert [tone]="r.overall === 'OK' ? 'success' : r.overall === 'WARN' ? 'warning' : 'error'" class="mt-6">
        {{ summary[r.overall] }} Sprawdzono {{ r.checkedAt | svDate: 'datetime' }}, serwer działa od {{ uptime(r.uptimeSeconds) }}.
      </sv-alert>

      <sv-card class="mt-6" heading="Usługi" [flush]="true">
        <ul class="divide-y divide-line">
          @for (s of r.services; track s.key) {
            <li class="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p class="font-medium text-ink">{{ s.label }}</p>
                <p class="text-sm text-ink-soft">{{ s.detail ?? (s.latencyMs !== null ? 'Odpowiedź w ' + s.latencyMs + ' ms' : '') }}</p>
              </div>
              <sv-badge [tone]="tone[s.level]">{{ levels[s.level] }}</sv-badge>
            </li>
          }
        </ul>
      </sv-card>

      <sv-card class="mt-6" heading="Zadania w tle" subheading="Ostrzeżenie pojawia się, gdy coś czeka dłużej niż godzinę albo w ostatniej dobie były błędy." [flush]="true">
        <div class="overflow-x-auto px-3 sm:px-5"><table class="sv-table min-w-[640px]">
          <thead><tr><th>Kolejka</th><th class="text-right">Czeka</th><th>Najstarsze</th><th class="text-right">Błędy (24 h)</th><th>Stan</th></tr></thead>
          <tbody>
            @for (q of r.queues; track q.key) {
              <tr>
                <td class="font-medium text-ink">{{ q.label }}</td>
                <td class="text-right tabular-nums">{{ num(q.pending) }}</td>
                <td class="text-ink-soft">{{ q.oldestPending ? (q.oldestPending | svDate: 'datetime') : '—' }}</td>
                <td class="text-right tabular-nums" [class.text-danger]="q.failed24h > 0">{{ num(q.failed24h) }}</td>
                <td><sv-badge [tone]="tone[q.level]">{{ levels[q.level] }}</sv-badge></td>
              </tr>
            }
          </tbody>
        </table></div>
      </sv-card>
    } @else {
      <sv-loading class="mt-6" />
    }
  `,
})
export class SystemStatusPage {
  private readonly api = inject(AdminApi);
  protected readonly report = rxResource({ stream: () => this.api.systemStatus() });
  protected readonly levels: Record<SystemLevel, string> = { OK: 'Działa', WARN: 'Uwaga', DOWN: 'Nie działa' };
  protected readonly tone: Record<SystemLevel, 'success' | 'warning' | 'danger'> = { OK: 'success', WARN: 'warning', DOWN: 'danger' };
  protected readonly summary: Record<SystemLevel, string> = {
    OK: 'Wszystko działa.',
    WARN: 'Część zadań czeka zbyt długo albo kończy się błędem.',
    DOWN: 'Jedna z usług nie odpowiada.',
  };
  protected readonly num = formatNumber;

  protected uptime(seconds: number): string {
    const d = Math.floor(seconds / 86400), h = Math.floor((seconds % 86400) / 3600), m = Math.floor((seconds % 3600) / 60);
    return d > 0 ? `${d} d ${h} h` : h > 0 ? `${h} h ${m} min` : `${m} min`;
  }
}
