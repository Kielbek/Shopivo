import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AdminApi, AdminIntegration } from '@shopivo/api-client';
import { AlertComponent, BadgeComponent, CardComponent, LoadingComponent, PageHeaderComponent, icons, rxResource } from '@shopivo/shared-ui';

/** Logos shared with the merchant panel (public/brands); integrations without one get a neutral icon. */
export const INTEGRATION_LOGOS: Record<string, string> = {
  'payments-stripe': 'stripe.svg', 'payments-tpay': 'tpay.png', 'payments-payu': 'payu.svg', 'payments-przelewy24': 'przelewy24.png',
  'shipping-inpost': 'inpost.svg', 'shipping-furgonetka': 'furgonetka.svg', 'shipping-apaczka': 'apaczka.png',
  allegro: 'allegro.svg', baselinker: 'baselinker.svg', fakturownia: 'fakturownia.svg', 'google-sign-in': 'google.png',
};

/** "Integracje": what stores connected, grouped as in the merchant panel; a row opens the list of stores. */
@Component({
  selector: 'sv-admin-integrations',
  imports: [RouterLink, LucideDynamicIcon, AlertComponent, BadgeComponent, CardComponent, LoadingComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Integracje"
      description="Usługi, które sklepy podłączyły do swoich kont: płatności, przewoźnicy, marketplace'y, faktury i API. Bez kluczy i haseł, tylko stan połączeń." />

    @if (list.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się pobrać integracji.</sv-alert>
    } @else if (list.value()) {
      @if (problems() > 0) {
        <sv-alert tone="warning" class="mt-6">Połączenia wymagające uwagi: {{ problems() }}. Szczegóły znajdziesz po otwarciu integracji.</sv-alert>
      }
      @for (g of groups(); track g.category) {
        <sv-card class="mt-6" [heading]="g.category" [flush]="true">
          <div class="overflow-x-auto px-3 sm:px-5"><table class="sv-table min-w-[620px] table-fixed">
            <colgroup><col /><col class="w-28" /><col class="w-28" /><col class="w-56" /></colgroup>
            <thead><tr><th>Integracja</th><th class="text-right">Sklepy</th><th class="text-right">Włączona</th><th>Stan</th></tr></thead>
            <tbody>
              @for (i of g.items; track i.key) {
                <tr>
                  <td>
                    <a class="flex items-center gap-3 font-medium text-ink hover:text-primary-strong hover:underline" [routerLink]="['/integracje', i.key]">
                      <span class="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-white">
                        @if (logo(i.key); as src) {<img [src]="src" alt="" class="max-h-5 max-w-6 object-contain" />}
                        @else {<svg [lucideIcon]="icons.integrations" [size]="16" class="text-ink-muted" />}
                      </span>
                      {{ i.name }}
                    </a>
                  </td>
                  <td class="text-right tabular-nums">{{ i.stores }}</td>
                  <td class="text-right tabular-nums">{{ i.active }}</td>
                  <td>
                    @if (i.problems > 0) {<sv-badge tone="warning">Wymaga uwagi: {{ i.problems }}</sv-badge>}
                    @else if (i.stores === 0) {<span class="text-ink-muted">Nikt nie podłączył</span>}
                    @else {<sv-badge tone="success">Działa</sv-badge>}
                  </td>
                </tr>
              }
            </tbody>
          </table></div>
        </sv-card>
      }
    } @else {
      <sv-loading class="mt-10" />
    }
  `,
})
export class IntegrationsPage {
  private readonly api = inject(AdminApi);
  protected readonly icons = icons;
  protected readonly list = rxResource({ stream: () => this.api.integrations() });

  protected readonly groups = computed(() => {
    const out: { category: string; items: AdminIntegration[] }[] = [];
    for (const i of this.list.value() ?? []) {
      const g = out.find((x) => x.category === i.category);
      if (g) g.items.push(i);
      else out.push({ category: i.category, items: [i] });
    }
    return out;
  });
  protected readonly problems = computed(() => (this.list.value() ?? []).reduce((n, i) => n + i.problems, 0));

  protected logo(key: string): string | null {
    return INTEGRATION_LOGOS[key] ? '/brands/' + INTEGRATION_LOGOS[key] : null;
  }
}
