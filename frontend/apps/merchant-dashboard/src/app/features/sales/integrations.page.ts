import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { EmptyStateComponent, PageHeaderComponent, TabOption, TabsComponent, icons, rxResource } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { BrandLogoComponent } from './brand-logo';
import { CATEGORY_LABELS, CATEGORY_ORDER, INTEGRATIONS, IntegrationCategory, IntegrationDef } from './integration-catalog';
import { IntegrationStatus, IntegrationStatuses, STATE_PILL, TRACKING_KEYS } from './integration-status';

/**
 * Integrations catalogue: every service the store can connect, as tiles with their logo and status, filtered by category
 * or searched. Each tile opens the integration's own page.
 */
@Component({
  selector: 'sv-integrations-page',
  imports: [EmptyStateComponent, PageHeaderComponent, TabsComponent, BrandLogoComponent, RouterLink, FormsModule, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Integracje" description="Płatności, kurierzy, marketplace'y, księgowość i marketing — dane dostępowe przechowujemy zaszyfrowane." />

    @if (active().length) {
      <section class="mt-6" aria-labelledby="active-h">
        <h2 id="active-h" class="text-[14.5px] font-semibold text-ink">Działające w Twoim sklepie <span class="font-normal text-ink-muted">· {{ active().length }}</span></h2>
        <ul class="mt-3 flex flex-wrap gap-2">
          @for (i of active(); track i.slug) {
            <li><a [routerLink]="linkOf(i)" class="flex items-center gap-2.5 rounded-[12px] border border-line bg-card py-1.5 pl-1.5 pr-3.5 text-[13px] font-medium text-ink transition-colors hover:border-ink/30">
              <sv-brand-logo [brand]="i.brand" [name]="i.name" class="h-8 w-14" />{{ i.name }}
              <span class="size-2 rounded-full bg-success" aria-label="Włączone"></span></a></li>
          }
        </ul>
      </section>
    }

    <div class="mt-7 flex flex-col gap-3">
      <sv-tabs label="Kategoria integracji" [tabs]="tabs()" [active]="category()" (activeChange)="category.set($event)" />
      <div class="relative sm:max-w-sm">
        <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
        <input class="sv-input pl-9" type="search" placeholder="Szukaj integracji…" aria-label="Szukaj integracji" [ngModel]="query()" (ngModelChange)="query.set($event)" />
      </div>
    </div>

    <div role="tabpanel" [id]="'panel-' + category()" [attr.aria-labelledby]="'tab-' + category()">
      @for (g of groups(); track g.category) {
        <section class="mt-6" [attr.aria-labelledby]="'cat-' + g.category">
          <h2 [id]="'cat-' + g.category" class="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-muted">{{ labels[g.category] }}</h2>
          <ul class="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            @for (i of g.items; track i.slug) {
              @let st = status(i);
              <li>
                <a [routerLink]="linkOf(i)" class="sv-card group flex h-full flex-col p-5 transition-shadow hover:shadow-[0_6px_24px_-12px_rgba(20,24,18,0.25)] focus-visible:outline-2">
                  <div class="flex min-w-0 flex-wrap items-start justify-between gap-2">
                    <sv-brand-logo [brand]="i.brand" [name]="i.name" class="h-12 w-28" />
                    @if (st) {<span class="settings-pill max-w-full truncate" [class]="pill[st.state]" [title]="st.label">{{ st.label }}</span>}
                    @else if (statuses.isLoading()) {<span class="h-5 w-20 animate-pulse rounded-full bg-canvas" aria-hidden="true"></span>}
                  </div>
                  <h3 class="mt-4 text-[14.5px] font-semibold text-ink">{{ i.name }}</h3>
                  <p class="mt-1 text-[12.5px] leading-5 text-ink-soft">{{ i.summary }}</p>
                  <p class="mt-auto flex items-center gap-1 pt-4 text-[12.5px] font-medium text-primary-strong">
                    {{ action(i, st) }}<svg [lucideIcon]="icons.chevronRight" [size]="14" class="transition-transform group-hover:translate-x-0.5" /></p>
                </a>
              </li>
            }
          </ul>
        </section>
      } @empty {
        <sv-empty-state class="sv-card mt-6" illustration="search" title="Brak pasujących integracji"
          description="Zmień kategorię lub wyszukiwaną frazę." />
      }
    </div>

    <section class="mt-8" aria-labelledby="own-h">
      <h2 id="own-h" class="text-[14.5px] font-semibold text-ink">Własne integracje</h2>
      <a [routerLink]="['/sklep', ctx.tenantId(), 'integracje', 'api-i-webhooki']" data-developer-link
        class="sv-card group mt-3 flex items-center justify-between gap-4 p-5 transition-shadow hover:shadow-[0_6px_24px_-12px_rgba(20,24,18,0.25)]">
        <div class="min-w-0">
          <h3 class="text-[14.5px] font-semibold text-ink">API i webhooki</h3>
          <p class="mt-1 text-[12.5px] leading-5 text-ink-soft">Klucze do API sklepu dla własnego programu lub ERP i podpisane powiadomienia o zamówieniach na Twój serwer.</p>
        </div>
        <svg [lucideIcon]="icons.chevronRight" [size]="16" class="shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5" />
      </a>
    </section>
  `,
})
export class IntegrationsPage {
  protected readonly ctx = inject(StoreContext);
  private readonly loader = inject(IntegrationStatuses);
  protected readonly icons = icons;
  protected readonly labels = CATEGORY_LABELS;
  protected readonly pill = STATE_PILL;
  protected readonly category = signal<string>('all');
  protected readonly query = signal('');
  /** `?kategoria=platnosci|wysylka|…` — opens the catalogue on one category (links from Payments, Shipping). */
  readonly kategoria = input<string>();

  constructor() {
    effect(() => {
      const c = Object.entries(QUERY_CATEGORY).find(([k]) => k === this.kategoria())?.[1];
      if (c) this.category.set(c);
    });
  }

  protected readonly statuses = rxResource({
    params: () => ({ t: this.ctx.tenantId(), published: this.ctx.store()?.status === 'PUBLISHED' }),
    stream: ({ params }) => this.loader.load(params.t, params.published, INTEGRATIONS),
  });

  protected readonly tabs = computed<TabOption[]>(() => [
    { id: 'all', label: 'Wszystkie' },
    ...CATEGORY_ORDER.map((c) => ({ id: c, label: TAB_LABELS[c] })),
  ]);

  protected readonly active = computed(() => INTEGRATIONS.filter((i) => i.category !== 'marketing' && this.status(i)?.state === 'on'));

  protected readonly groups = computed(() => {
    const q = normalize(this.query());
    const cat = this.category();
    const list = INTEGRATIONS.filter((i) => (cat === 'all' || i.category === cat)
      && (!q || normalize(`${i.name} ${i.summary} ${CATEGORY_LABELS[i.category]}`).includes(q)));
    return CATEGORY_ORDER.map((c) => ({ category: c as IntegrationCategory, items: list.filter((i) => i.category === c) })).filter((g) => g.items.length);
  });

  protected status(i: IntegrationDef): IntegrationStatus | null {
    return this.statuses.value()?.[i.slug] ?? null;
  }

  protected linkOf(i: IntegrationDef): unknown[] {
    return ['/sklep', this.ctx.tenantId(), 'integracje', i.slug];
  }

  protected action(i: IntegrationDef, st: IntegrationStatus | null): string {
    if (i.slug in TRACKING_KEYS) return st?.state === 'on' ? 'Zarządzaj' : 'Połącz';
    if (i.category === 'marketing') return 'Pokaż link do pliku';
    if (st?.state === 'unavailable') return 'Szczegóły';
    if (st?.state === 'on' || st?.state === 'set') return 'Zarządzaj';
    return 'Połącz';
  }
}

const QUERY_CATEGORY: Record<string, IntegrationCategory> = {
  platnosci: 'payments', wysylka: 'shipping', marketplace: 'marketplaces', ksiegowosc: 'accounting', marketing: 'marketing', klienci: 'customers',
};

const TAB_LABELS: Record<IntegrationCategory, string> = { ...CATEGORY_LABELS, marketing: 'Marketing' };

function normalize(s: string): string {
  return s.toLocaleLowerCase('pl').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').trim();
}
