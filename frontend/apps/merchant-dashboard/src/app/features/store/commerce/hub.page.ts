import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { RouterLink } from '@angular/router';
import { PreferencesApi, type StorePreferences } from '@shopivo/api-client';
import { AlertComponent, LoadingComponent, formatMoney, icons, rxResource } from '@shopivo/shared-ui';
import { StoreContext } from '../store-context';
import { PHONE_LABELS, SOLD_OUT_LABELS, SORT_LABELS } from './commerce-ui';

type Row = { label: string; value: string; muted?: boolean };

/** Ustawienia → Sklep i zakupy: what is set today, grouped, with the way into each group. */
@Component({
  selector: 'sv-commerce-hub-page',
  imports: [LucideDynamicIcon, RouterLink, AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <h1 class="text-[24px] font-semibold tracking-[-0.02em] text-ink">Sklep i zakupy</h1>
      <p class="mt-1 max-w-2xl text-[13.5px] text-ink-soft">Jak klienci przeglądają produkty, składają zamówienia, zwracają towar i oceniają zakupy.
        Zmiany działają w sklepie od razu po zapisaniu, w każdym szablonie.</p>
    </header>

    @if (prefs.isLoading() && !prefs.hasValue()) {
      <div class="mt-6"><sv-loading variant="form" /></div>
    } @else if (prefs.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać ustawień sklepu.</sv-alert>
    } @else {
      <div class="mt-6 grid gap-4 lg:grid-cols-3">
        @for (g of groups(); track g.path) {
          <a class="group sv-card flex flex-col overflow-hidden outline-none transition-shadow hover:shadow-[0_0_0_1px_var(--color-line-strong),var(--shadow-card)] focus-visible:ring-2 focus-visible:ring-primary-ring"
            [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'sklep-i-zakupy', g.path]">
            <div class="flex items-start gap-3 p-5 pb-4">
              <span class="grid size-10 shrink-0 place-items-center rounded-[10px] bg-primary-soft text-primary-strong">
                <svg [lucideIcon]="g.icon" [size]="19" />
              </span>
              <div class="min-w-0">
                <h2 class="text-[15px] font-semibold text-ink">{{ g.title }}</h2>
                <p class="mt-0.5 text-[12.5px] leading-snug text-ink-muted">{{ g.description }}</p>
              </div>
            </div>
            <dl class="flex-1 divide-y divide-line border-t border-line">
              @for (r of g.rows; track r.label) {
                <div class="flex items-baseline justify-between gap-3 px-5 py-2.5 text-[13px]">
                  <dt class="text-ink-soft">{{ r.label }}</dt>
                  <dd class="text-right font-medium" [class]="r.muted ? 'text-ink-muted' : 'text-ink'">{{ r.value }}</dd>
                </div>
              }
            </dl>
            <span class="flex items-center justify-between border-t border-line px-5 py-3 text-[13px] font-medium text-primary-strong">
              Zmień ustawienia
              <svg [lucideIcon]="icons.arrowRight" [size]="15" class="transition-transform group-hover:translate-x-0.5" />
            </span>
          </a>
        }
      </div>

      <section class="mt-8" aria-labelledby="h-related">
        <h2 id="h-related" class="text-[14.5px] font-semibold text-ink">Powiązane ustawienia</h2>
        <div class="sv-card mt-3 grid overflow-hidden sm:grid-cols-2">
          @for (l of related; track l.path) {
            <a class="settings-item sm:[&:nth-child(odd)]:border-r sm:[&:nth-child(odd)]:border-line" [routerLink]="['/sklep', ctx.tenantId(), l.path]">
              <svg [lucideIcon]="l.icon" [size]="17" class="text-ink-soft" />
              <span class="min-w-0 flex-1"><span class="block">{{ l.label }}</span>
                <span class="block truncate text-[12.5px] text-ink-muted">{{ l.hint }}</span></span>
              <svg [lucideIcon]="icons.chevronRight" [size]="16" class="text-ink-muted" />
            </a>
          }
        </div>
      </section>
    }
  `,
})
export class CommerceHubPage {
  protected readonly ctx = inject(StoreContext);
  protected readonly icons = icons;
  private readonly api = inject(PreferencesApi);
  protected readonly prefs = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.preferences(params) });
  protected readonly numbering = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.orderNumbering(params) });

  protected readonly related = [
    { label: 'Płatności', hint: 'Metody płatności i anulowanie nieopłaconych', icon: icons.payments, path: 'platnosci' },
    { label: 'Wysyłka i dostawa', hint: 'Metody dostawy i darmowa wysyłka', icon: icons.shipping, path: 'wysylka' },
    { label: 'Kody rabatowe', hint: 'Rabaty wpisywane w koszyku', icon: icons.discount, path: 'promocje/kody' },
    { label: 'Magazyn', hint: 'Stany i sprzedaż na brak', icon: icons.inventory, path: 'magazyn' },
  ];

  protected readonly groups = computed(() => {
    const p = this.prefs.value();
    if (!p) return [];
    const n = this.numbering.value();
    return [
      { path: 'katalog', icon: icons.products, title: 'Katalog', description: 'Kolejność produktów, wyprzedane i etykiety na kartach.', rows: this.catalogRows(p) },
      { path: 'koszyk-i-zamowienie', icon: icons.cart, title: 'Koszyk i zamówienie', description: 'Warunki koszyka, pola formularza i numery zamówień.',
        rows: this.checkoutRows(p, n?.nextNumber) },
      { path: 'zwroty-i-opinie', icon: icons.star, title: 'Zwroty i opinie', description: 'Termin na zwrot i publikowanie opinii klientów.', rows: this.aftersaleRows(p) },
    ];
  });

  private catalogRows(p: StorePreferences): Row[] {
    const c = p.catalog;
    const labels = [c.newBadgeDays > 0 ? 'Nowość' : null, c.lowStockBadge > 0 ? 'Ostatnie sztuki' : null, c.saleBadge !== 'OFF' ? 'Promocja' : null]
      .filter(Boolean);
    return [
      { label: 'Sortowanie', value: SORT_LABELS[c.defaultSort] },
      { label: 'Na stronie', value: `${c.pageSize} produktów` },
      { label: 'Wyprzedane', value: SOLD_OUT_LABELS[c.soldOut] },
      { label: 'Etykiety', value: labels.length ? labels.join(', ') : 'Wyłączone', muted: !labels.length },
    ];
  }

  private checkoutRows(p: StorePreferences, next: number | undefined): Row[] {
    const c = p.checkout;
    const currency = this.ctx.store()?.defaultCurrency ?? 'PLN';
    return [
      { label: 'Minimalna wartość', value: c.minOrderMinor ? formatMoney(c.minOrderMinor, currency) : 'Brak', muted: !c.minOrderMinor },
      { label: 'Limit sztuk', value: c.maxQuantity ? `${c.maxQuantity} szt. produktu` : 'Brak', muted: !c.maxQuantity },
      { label: 'Telefon', value: PHONE_LABELS[c.phoneField] },
      { label: 'Następny numer', value: next ? `${c.orderPrefix}${next}` : '—' },
    ];
  }

  private aftersaleRows(p: StorePreferences): Row[] {
    const a = p.aftersale;
    const publish = a.reviewsAutoMin === 0 ? 'Po zatwierdzeniu' : a.reviewsAutoMin === 1 ? 'Od razu' : `Od razu od ${a.reviewsAutoMin}★`;
    return [
      { label: 'Termin na zwrot', value: `${a.returnDays} dni` },
      { label: 'Opinie', value: a.reviewsEnabled ? 'Włączone' : 'Wyłączone', muted: !a.reviewsEnabled },
      { label: 'Publikacja opinii', value: a.reviewsEnabled ? publish : '—', muted: !a.reviewsEnabled },
    ];
  }
}
