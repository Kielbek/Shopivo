import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { StoreContext } from './store-context';
import { NAV } from './store-shell';

/**
 * Tabs under a page title for a section with sub-pages (Zamówienia, Produkty, Promocje, Klienci, Strony i blog): the same
 * entries as the section's sub-menu in the side navigation, so both always match. Shown only when there are two or more.
 */
@Component({
  selector: 'sv-section-tabs',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (links().length > 1) {
      <nav class="mt-4 flex gap-5 overflow-x-auto border-b border-line text-[13px]" [attr.aria-label]="label()">
        @for (l of links(); track l.label) {
          <a [routerLink]="l.link" [routerLinkActiveOptions]="{ exact: l.exact }" routerLinkActive="!border-ink !text-ink" ariaCurrentWhenActive="page"
            class="-mb-px shrink-0 whitespace-nowrap border-b-2 border-transparent pb-2.5 font-medium text-ink-muted hover:text-ink">{{ l.label }}</a>
        }
      </nav>
    }
  `,
})
export class SectionTabsComponent {
  private readonly ctx = inject(StoreContext);
  /** The section's path in the navigation (e.g. `produkty`, `tresci`). */
  readonly section = input.required<string>();

  private readonly item = computed(() => NAV.flatMap((g) => g.items).find((i) => i.path === this.section()) ?? null);
  protected readonly label = computed(() => this.item()?.label ?? '');
  protected readonly links = computed(() => (this.item()?.children ?? [])
    .filter((c) => c.path !== undefined && (!c.permission || this.ctx.can(c.permission)))
    // the section's own list page is matched exactly, so its sub-pages do not light it up
    .map((c) => ({ label: c.label, link: ['/sklep', this.ctx.tenantId(), ...c.path!.split('/')], exact: c.path === this.section() || !!c.exact })));
}
