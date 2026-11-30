import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { icons } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { BrandLogoComponent } from './brand-logo';
import { INTEGRATIONS } from './integration-catalog';
import { IntegrationStatuses, STATE_PILL } from './integration-status';

/**
 * Payments and Shipping pages: which operators / carriers of this kind are connected, as a short list linking to their
 * pages in Integracje (where keys and accounts are set up — never twice in the panel).
 */
@Component({
  selector: 'sv-integrations-summary',
  imports: [RouterLink, BrandLogoComponent, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mt-7" [attr.aria-labelledby]="'sum-' + category()">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 [id]="'sum-' + category()" class="text-[14.5px] font-semibold text-ink">{{ heading() }}</h2>
          <p class="mt-0.5 max-w-2xl text-[13px] text-ink-soft">{{ description() }}</p>
        </div>
        <a class="inline-flex items-center gap-1 text-[13px] font-medium text-primary-strong hover:underline"
          [routerLink]="['/sklep', ctx.tenantId(), 'integracje']" [queryParams]="{ kategoria: query() }">Wszystkie w Integracjach<svg [lucideIcon]="icons.chevronRight" [size]="14" /></a>
      </div>
      <ul class="sv-card mt-3 divide-y divide-line overflow-hidden">
        @for (i of items(); track i.slug) {
          @let st = statuses.value()?.[i.slug];
          <li>
            <a class="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-hover" [routerLink]="['/sklep', ctx.tenantId(), 'integracje', i.slug]">
              <sv-brand-logo [brand]="i.brand" [name]="i.name" class="h-10 w-20" />
              <span class="min-w-0 flex-1">
                <span class="block text-[13.5px] font-medium text-ink">{{ i.name }}</span>
                <span class="block truncate text-[12px] text-ink-muted">{{ i.summary }}</span>
              </span>
              @if (st) {<span class="settings-pill shrink-0 whitespace-nowrap" [class]="pill[st.state]">{{ st.label }}</span>}
              <span class="hidden text-[12.5px] font-medium text-primary-strong sm:inline">{{ st?.state === 'on' || st?.state === 'set' ? 'Zarządzaj' : st?.state === 'unavailable' ? 'Szczegóły' : 'Połącz' }}</span>
              <svg [lucideIcon]="icons.chevronRight" [size]="16" class="shrink-0 text-ink-muted" />
            </a>
          </li>
        }
      </ul>
    </section>
  `,
})
export class IntegrationsSummaryComponent {
  protected readonly ctx = inject(StoreContext);
  private readonly loader = inject(IntegrationStatuses);
  protected readonly icons = icons;
  protected readonly pill = STATE_PILL;

  readonly category = input.required<'payments' | 'shipping'>();
  readonly heading = input.required<string>();
  readonly description = input.required<string>();

  protected readonly items = computed(() => INTEGRATIONS.filter((i) => i.category === this.category()));
  protected readonly query = computed(() => (this.category() === 'payments' ? 'platnosci' : 'wysylka'));
  protected readonly statuses = rxResource({
    params: () => ({ t: this.ctx.tenantId(), list: this.items() }),
    stream: ({ params }) => this.loader.load(params.t, false, params.list),
  });
}
