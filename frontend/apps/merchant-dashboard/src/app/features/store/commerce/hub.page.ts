import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { RouterLink } from '@angular/router';
import { PreferencesApi, type StorePreferences } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, LoadingComponent, formatMoney, icons, rxResource } from '@shopivo/shared-ui';
import { StoreContext } from '../store-context';
import { ACCOUNT_LABELS, PHONE_LABELS, SOLD_OUT_LABELS, SORT_LABELS } from './commerce-ui';

type Row = { label: string; value: string; muted?: boolean };

/** Ustawienia → Sklep i zakupy: what is set today, grouped, with the way into each group. */
@Component({
  selector: 'sv-commerce-hub-page',
  imports: [LucideDynamicIcon, RouterLink, AlertComponent, ButtonComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <h1 class="text-[24px] font-semibold tracking-[-0.02em] text-ink">Sklep i zakupy</h1>
      <p class="mt-1 max-w-2xl text-[13.5px] text-ink-soft">Jak klienci przeglądają produkty, składają zamówienia, zwracają towar i oceniają zakupy.
        Zmiany działają w sklepie od razu po zapisaniu, w każdym szablonie.</p>
    </header>
    @if(ctx.can('STORE_SETTINGS_WRITE')) {
      <a class="sv-card my-4 flex items-center justify-between gap-4 p-5 text-sm" [routerLink]="['/sklep',ctx.tenantId(),'ustawienia','automatyzacje']">
        <span><b>Automatyzacje zamówień</b><span class="mt-1 block text-ink-soft">Płatności, przesyłki, przypomnienia i tagi VIP</span></span>
        <span class="sv-link">Edytuj</span>
      </a>
    }

    @if (prefs.isLoading() && !prefs.hasValue()) {
      <div class="mt-6"><sv-loading variant="form" /></div>
    } @else if (prefs.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać ustawień sklepu.</sv-alert>
    } @else {
      <div class="mt-6 grid max-w-3xl gap-5">
        @for (g of groups(); track g.path) {
          <section class="sv-card overflow-hidden" [attr.aria-labelledby]="'h-' + g.path">
            <div class="flex items-start justify-between gap-4 px-5 py-4">
              <div class="min-w-0">
                <h2 [id]="'h-' + g.path" class="text-[15px] font-semibold text-ink">{{ g.title }}</h2>
                <p class="mt-0.5 text-[13px] text-ink-muted">{{ g.description }}</p>
              </div>
              <a sv-button variant="secondary" size="sm" class="shrink-0" [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'sklep-i-zakupy', g.path]"
                [attr.aria-label]="'Edytuj: ' + g.title">Edytuj</a>
            </div>
            <dl class="divide-y divide-line border-t border-line">
              @for (r of g.rows; track r.label) {
                <div class="grid gap-0.5 px-5 py-3 text-[13.5px] sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-4">
                  <dt class="text-ink-soft">{{ r.label }}</dt>
                  <dd [class]="r.muted ? 'text-ink-muted' : 'text-ink'">{{ r.value }}</dd>
                </div>
              }
            </dl>
          </section>
        }

        <section class="mt-3" aria-labelledby="h-related">
          <h2 id="h-related" class="text-[14.5px] font-semibold text-ink">Powiązane ustawienia</h2>
          <div class="sv-card mt-3 divide-y divide-line overflow-hidden">
            @for (l of related; track l.path) {
              <a class="settings-item" [routerLink]="['/sklep', ctx.tenantId()].concat(l.path.split('/'))">
                <svg [lucideIcon]="l.icon" [size]="17" class="text-ink-soft" />
                <span class="min-w-0 flex-1"><span class="block">{{ l.label }}</span>
                  <span class="block truncate text-[12.5px] text-ink-muted">{{ l.hint }}</span></span>
                <svg [lucideIcon]="icons.chevronRight" [size]="16" class="text-ink-muted" />
              </a>
            }
          </div>
        </section>
      </div>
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
    { label: 'Waluty', hint: 'Sprzedaż w euro i innych walutach, kursy NBP', icon: icons.domains, path: 'ustawienia/waluty' },
    { label: 'Języki', hint: 'Sklep po angielsku, tłumaczenia produktów i kategorii', icon: icons.domains, path: 'ustawienia/jezyki' },
    { label: 'VAT OSS', hint: 'VAT kraju klienta w UE, próg 42 000 zł, raport kwartalny', icon: icons.company, path: 'ustawienia/vat-oss' },
    { label: 'Wysyłka i dostawa', hint: 'Metody dostawy i darmowa wysyłka', icon: icons.shipping, path: 'wysylka' },
    { label: 'Kody rabatowe', hint: 'Rabaty wpisywane w koszyku', icon: icons.discount, path: 'promocje/kody' },
    { label: 'Magazyn', hint: 'Stany i sprzedaż na brak', icon: icons.inventory, path: 'magazyn' },
  ];

  protected readonly groups = computed(() => {
    const p = this.prefs.value();
    if (!p) return [];
    const n = this.numbering.value();
    return [
      { path: 'katalog', title: 'Katalog', description: 'Kolejność produktów, wyprzedane i etykiety na kartach.', rows: this.catalogRows(p) },
      { path: 'koszyk-i-zamowienie', title: 'Koszyk i zamówienie', description: 'Warunki koszyka, pola formularza i numery zamówień.',
        rows: this.checkoutRows(p, n?.nextNumber) },
      { path: 'zwroty-i-opinie', title: 'Zwroty i opinie', description: 'Termin na zwrot i publikowanie opinii klientów.', rows: this.aftersaleRows(p) },
    ];
  });

  private catalogRows(p: StorePreferences): Row[] {
    const c = p.catalog;
    const labels = [c.newBadgeDays > 0 ? 'Nowość' : null, c.lowStockBadge > 0 ? 'Ostatnie sztuki' : null, c.saleBadge !== 'OFF' ? 'Promocja' : null]
      .filter(Boolean);
    return [
      { label: 'Domyślne sortowanie', value: SORT_LABELS[c.defaultSort] },
      { label: 'Produktów na stronie', value: `${c.pageSize}` },
      { label: 'Wyprzedane produkty', value: SOLD_OUT_LABELS[c.soldOut] },
      { label: 'Etykiety na kartach', value: labels.length ? labels.join(', ') : 'Wyłączone', muted: !labels.length },
      { label: 'Gwiazdki z ocen na kartach', value: c.cardRatings ? 'Pokazywane' : 'Ukryte', muted: !c.cardRatings },
      { label: 'Popularność produktu', value: c.soldCountMin ? `Od ${c.soldCountMin} zamówień w 30 dni` : 'Ukryta', muted: !c.soldCountMin },
      { label: 'Udostępnianie produktu', value: c.shareButtons ? 'Przyciski na stronie produktu' : 'Wyłączone', muted: !c.shareButtons },
      { label: 'Często kupowane razem', value: c.boughtTogether ? 'Na stronie produktu' : 'Wyłączone', muted: !c.boughtTogether },
      { label: 'Powiadom mnie, gdy wróci', value: c.backInStock ? 'Przy wyprzedanych produktach' : 'Wyłączone', muted: !c.backInStock },
    ];
  }

  private checkoutRows(p: StorePreferences, next: number | undefined): Row[] {
    const c = p.checkout;
    const currency = this.ctx.store()?.defaultCurrency ?? 'PLN';
    return [
      { label: 'Minimalna wartość zamówienia', value: c.minOrderMinor ? formatMoney(c.minOrderMinor, currency) : 'Brak', muted: !c.minOrderMinor },
      { label: 'Limit sztuk jednego produktu', value: c.maxQuantity ? `${c.maxQuantity} szt.` : 'Brak', muted: !c.maxQuantity },
      { label: 'Przyjmowanie zamówień', value: c.ordersPaused ? (c.ordersResumeOn ? `Przerwa, wznowienie ${c.ordersResumeOn.split('-').reverse().join('.')}` : 'Przerwa') : 'Włączone',
        muted: !!c.ordersPaused },
      { label: 'Czas wysyłki', value: c.dispatchDays == null ? 'Nie pokazywany' : c.dispatchDays === 0 ? `Tego samego dnia (do ${c.dispatchCutoff})`
        : `${c.dispatchDays} ${c.dispatchDays === 1 ? 'dzień roboczy' : c.dispatchDays < 5 ? 'dni robocze' : 'dni roboczych'}`,
        muted: c.dispatchDays == null },
      { label: 'Weryfikacja wieku', value: c.ageGate ? 'Tylko 18+' : 'Wyłączona', muted: !c.ageGate },
      { label: 'Konta klientów', value: ACCOUNT_LABELS[c.customerAccounts ?? 'OPTIONAL'] },
      { label: 'Kody rabatowe', value: c.discountField ? 'Przyjmowane' : 'Wyłączone', muted: !c.discountField },
      { label: 'Podpowiedzi w koszyku', value: c.cartSuggestions ? 'Włączone' : 'Wyłączone', muted: !c.cartSuggestions },
      { label: 'Telefon w formularzu', value: PHONE_LABELS[c.phoneField] },
      { label: 'Liścik do prezentu', value: !c.giftNote ? 'Wyłączony' : c.giftNoteFeeMinor > 0
          ? `Płatny · ${formatMoney(c.giftNoteFeeMinor, currency)}` : 'Za darmo', muted: !c.giftNote },
      { label: 'Pakowanie na prezent', value: !c.giftWrap ? 'Wyłączone' : c.giftWrapFeeMinor > 0
          ? `Płatne · ${formatMoney(c.giftWrapFeeMinor, currency)}` : 'Za darmo', muted: !c.giftWrap },
      { label: 'Zgoda na newsletter', value: c.marketingConsent ? 'W formularzu' : 'Ukryta', muted: !c.marketingConsent },
      { label: 'Następny numer zamówienia', value: next ? `${c.orderPrefix}${next}` : '—' },
    ];
  }

  private aftersaleRows(p: StorePreferences): Row[] {
    const a = p.aftersale;
    const publish = a.reviewsAutoMin === 0 ? 'Po zatwierdzeniu' : a.reviewsAutoMin === 1 ? 'Od razu' : `Od razu od ${a.reviewsAutoMin}★`;
    return [
      { label: 'Automatyczna realizacja', value: a.autoCompleteDays ? `${a.autoCompleteDays} dni po wysyłce` : 'Wyłączona', muted: !a.autoCompleteDays },
      { label: 'Termin na zwrot', value: `${a.returnDays} dni` },
      { label: 'Opinie klientów', value: a.reviewsEnabled ? 'Włączone' : 'Wyłączone', muted: !a.reviewsEnabled },
      { label: 'Publikacja opinii', value: a.reviewsEnabled ? publish : '—', muted: !a.reviewsEnabled },
      { label: 'Zaproszenie do opinii', value: !a.reviewsEnabled ? '—' : a.reviewInviteDays ? `${a.reviewInviteDays} dni po realizacji` : 'Zaraz po realizacji',
        muted: !a.reviewsEnabled },
    ];
  }
}
