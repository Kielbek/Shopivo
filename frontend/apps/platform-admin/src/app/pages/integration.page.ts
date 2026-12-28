import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AdminApi } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, CardComponent, DatePipe, EmptyStateComponent, LoadingComponent, icons, rxResource,
} from '@shopivo/shared-ui';
import { INTEGRATION_LOGOS } from './integrations.page';

/** One integration: the stores that connected it, those needing attention first. */
@Component({
  selector: 'sv-admin-integration',
  imports: [RouterLink, LucideDynamicIcon, AlertComponent, BadgeComponent, CardComponent, DatePipe, EmptyStateComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="inline-flex items-center gap-1 text-[13px] text-ink-soft hover:text-ink" routerLink="/integracje">← Integracje</a>

    @if (data.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się pobrać integracji.</sv-alert>
    } @else if (data.value(); as d) {
      <div class="mt-3 flex items-center gap-4">
        <span class="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
          @if (logo(); as src) {<img [src]="src" alt="" class="max-h-7 max-w-9 object-contain" />}
          @else {<svg [lucideIcon]="icons.integrations" [size]="22" class="text-ink-muted" />}
        </span>
        <div>
          <h1 class="text-[22px] font-semibold tracking-tight text-ink">{{ d.integration.name }}</h1>
          <p class="text-[13px] text-ink-soft">{{ d.integration.category }}</p>
        </div>
      </div>

      <dl class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="rounded-xl border border-line bg-surface p-4"><dt class="text-[13px] text-ink-soft">Podłączone sklepy</dt><dd class="mt-1 text-2xl font-semibold tabular-nums text-ink">{{ d.integration.stores }}</dd></div>
        <div class="rounded-xl border border-line bg-surface p-4"><dt class="text-[13px] text-ink-soft">Włączona</dt><dd class="mt-1 text-2xl font-semibold tabular-nums text-ink">{{ d.integration.active }}</dd></div>
        <div class="rounded-xl border border-line bg-surface p-4"><dt class="text-[13px] text-ink-soft">Wymaga uwagi</dt><dd class="mt-1 text-2xl font-semibold tabular-nums text-ink">{{ d.integration.problems }}</dd></div>
      </dl>

      <sv-card class="mt-6" heading="Sklepy" subheading="Najpierw te, w których coś nie działa. Klucze i hasła sklepów nie są tu pokazywane." [flush]="true">
        @if (d.stores.length === 0) {
          <sv-empty-state icon="integrations" title="Żaden sklep nie podłączył tej integracji" />
        } @else {
          <div class="overflow-x-auto px-3 sm:px-5"><table class="sv-table min-w-[760px]">
            <thead><tr><th>Sklep</th><th>Stan</th><th>Uwagi</th><th>Ostatnia aktywność</th></tr></thead>
            <tbody>
              @for (s of d.stores; track s.tenantId) {
                <tr>
                  <td>
                    <a class="font-medium text-ink hover:text-primary-strong hover:underline" [routerLink]="['/sklepy', s.tenantId]">{{ s.storeName }}</a>
                    @if (s.detail) {<p class="text-[12px] text-ink-muted">{{ s.detail }}</p>}
                  </td>
                  <td>
                    @if (s.status === 'ERROR') {<sv-badge tone="danger">Błąd</sv-badge>}
                    @else if (s.status === 'WARNING') {<sv-badge tone="warning">Wymaga uwagi</sv-badge>}
                    @else if (s.active) {<sv-badge tone="success">Włączona</sv-badge>}
                    @else {<sv-badge tone="neutral">Wyłączona</sv-badge>}
                  </td>
                  <td class="max-w-[360px] text-[13px] text-ink-soft">{{ s.message ?? '—' }}</td>
                  <td class="whitespace-nowrap text-ink-soft">{{ s.lastAt ? (s.lastAt | svDate: 'relative') : '—' }}</td>
                </tr>
              }
            </tbody>
          </table></div>
        }
      </sv-card>
    } @else {
      <sv-loading class="mt-10" />
    }
  `,
})
export class IntegrationPage {
  private readonly api = inject(AdminApi);
  readonly key = input.required<string>();
  protected readonly icons = icons;
  protected readonly data = rxResource({ params: () => this.key(), stream: ({ params }) => this.api.integration(params) });

  protected logo(): string | null {
    const f = INTEGRATION_LOGOS[this.key()];
    return f ? '/brands/' + f : null;
  }
}
