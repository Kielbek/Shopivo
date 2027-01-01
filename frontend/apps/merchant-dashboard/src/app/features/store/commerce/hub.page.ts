import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { RouterLink } from '@angular/router';
import { PreferencesApi, type StorePreferences } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, LoadingComponent, formatMoney, icons, rxResource, PageHeaderComponent } from '@shopivo/shared-ui';
import { StoreContext } from '../store-context';
import { ACCOUNT_LABELS, PHONE_LABELS, SOLD_OUT_LABELS, SORT_LABELS } from './commerce-ui';

import { FulfilmentApi, type Rules } from '../../sales/fulfilment';

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l').trim();
}

type Row = { label: string; value: string; muted?: boolean; paused?: boolean; section?: string };

/** Ustawienia → Sklep i zakupy: what is set today, grouped, with the way into each group. */
@Component({
  selector: 'sv-commerce-hub-page',
  imports: [PageHeaderComponent, LucideDynamicIcon, RouterLink, AlertComponent, ButtonComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Sklep i zakupy" description="Jak klienci przeglądają produkty, kupują i zwracają towar." class="mb-6">
      <label class="search">
        <svg [lucideIcon]="icons.search" [size]="17" />
        <input type="search" aria-label="Szukaj w ustawieniach zakupów" placeholder="Szukaj w ustawieniach" #search
          [value]="query()" (input)="query.set(search.value)" />
      </label>
    </sv-page-header>
    @if (prefs.isLoading() && !prefs.hasValue()) {
      <sv-loading variant="form" />
    } @else if (prefs.error()) {
      <sv-alert tone="error">Nie udało się wczytać ustawień sklepu.
        <button class="underline" (click)="prefs.reload()">Spróbuj ponownie</button>
      </sv-alert>
    } @else {
      <div class="cards">
        @for (g of visible(); track g.path) {
          <section class="sv-card group-card" [attr.aria-labelledby]="'h-' + g.path">
            <h2 [id]="'h-' + g.path">
              <a class="heading" [routerLink]="g.path === 'automatyzacje' ? '../automatyzacje' : g.path"
                [queryParams]="g.section ? { sekcja: g.section } : null">
                <span class="symbol"><svg [lucideIcon]="g.icon" [size]="20" /></span>
                {{ g.title }}
                <span class="action"><svg [lucideIcon]="canEdit() ? icons.pencil : icons.chevronRight" [size]="16" />
                  <span class="sr-only">{{ canEdit() ? 'Edytuj' : 'Zobacz' }}</span>
                </span>
              </a>
            </h2>
            @if (g.path === 'automatyzacje' && rules.error()) {
              <p class="p-5 text-sm">Nie udało się pobrać reguł.
                <button class="underline" (click)="rules.reload()">Ponów</button></p>
            } @else if (!g.rows.length) {
              <p class="p-5 text-sm">Wczytywanie reguł…</p>
            } @else {
              <dl [id]="'rows-' + g.path">
                @for (r of g.display; track r.label) {
                  <div class="pair">
                    <dt>{{ r.label }}</dt>
                    <dd [class.muted]="r.muted" [class.paused]="r.paused">{{ r.value }}</dd>
                  </div>
                }
              </dl>
              @if (!term() && g.rows.length > 3) {
                <button class="expand" [attr.aria-expanded]="g.open" [attr.aria-controls]="'rows-' + g.path"
                  (click)="toggle(g.path)">
                  {{ g.open ? 'Zwiń' : 'Pokaż wszystkie (' + g.rows.length + ')' }}
                  <span class="sr-only">{{ g.title }}</span>
                  <svg [lucideIcon]="g.open ? icons.chevronUp : icons.chevronDown" [size]="15" />
                </button>
              }
            }
          </section>
        }
      </div>
      @if (links().length) {
        <section aria-labelledby="related">
          <h2 id="related" class="mt-6 mb-3">Powiązane ustawienia</h2>
          <div class="sv-card links">
            @for (l of links(); track l.path) {
              <a class="heading" [routerLink]="['/sklep', ctx.tenantId()].concat(l.path.split('/'))">
                <svg [lucideIcon]="l.icon" [size]="19" />
                <span class="flex-1">{{ l.label }}<small>{{ l.hint }}</small></span>
                <svg [lucideIcon]="icons.chevronRight" [size]="15" />
              </a>
            }
          </div>
        </section>
      } @else if (!visible().length) {
        <div class="sv-card text-center p-8" role="status">
          <h2>Nie znaleziono ustawień</h2>
          <p class="my-3 text-sm text-ink-soft">Spróbuj wpisać „zwrot”, „telefon” lub „wysyłka”.</p>
          <button sv-button variant="secondary" size="sm" (click)="query.set(''); search.focus()">Wyczyść wyszukiwanie</button>
        </div>
      }
    }
  `,
  styles: `
    :host { display:block; container: hub / inline-size; color:var(--color-ink); }
    header, .heading, .symbol, .action, .search, .expand { display:flex; align-items:center; }
    header { flex-wrap:wrap; justify-content:space-between; gap:14px; margin-bottom:22px; }
    .search { gap:9px; border-radius:12px; background:var(--color-card); border:1px solid var(--color-line-strong);
      padding:0 12px; color:var(--color-ink-soft); width:260px; max-width:100%; }
    .search:focus-within { outline:2px solid #3466cf; outline-offset:2px; }
    input { outline:none; height:38px; min-width:0; flex:1; font-size:13px; color:var(--color-ink); }
    .cards, .links { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; align-items:start; }
    .group-card, .links { overflow:hidden; }
    h2 { font-size:16px; font-weight:600; letter-spacing:-.02em; }
    .heading { padding:18px 20px; gap:12px; }
    .heading:hover, .expand:hover { background:var(--color-canvas); }
    .heading:focus-visible, .expand:focus-visible { outline:2px solid #3466cf; outline-offset:-3px; }
    .symbol, .action { justify-content:center; flex-shrink:0; }
    .symbol { width:36px; height:36px; border-radius:10px; background:var(--color-primary-soft); color:var(--color-primary); }
    .action { margin-left:auto; width:31px; height:31px; border:1px solid var(--color-line); border-radius:50%; }
    dl { margin:0 20px; }
    .pair { display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:42px;
      border-top:1px solid var(--color-line); padding:9px 0; font-size:13px; }
    dt, small, .muted { color:var(--color-ink-soft); }
    dd { font-weight:500; text-align:right; max-width:53%; overflow-wrap:anywhere; }
    .paused { color:var(--color-warning-ink); }
    .expand { width:100%; justify-content:center; gap:6px; border-top:1px solid var(--color-line);
      min-height:43px; font-size:13px; font-weight:500; cursor:pointer; }
    .links { gap:1px; background:var(--color-line); align-items:stretch; }
    .links a { background:var(--color-card); font-size:14px; font-weight:500; }
    .links a:last-child:nth-child(odd), .group-card:only-child { grid-column:1/-1; }
    .links a:hover { background:var(--color-canvas); }
    small { display:block; margin-top:2px; font-size:13px; font-weight:400; }
    @container hub (max-width:730px) {
      .cards, .links { grid-template-columns:minmax(0,1fr); }
      .search { width:100%; }
      .heading { padding:15px; gap:9px; }
      dl { margin:0 15px; }
      input { font-size:16px; }
    }
    @container hub (max-width:330px) {
      .pair { flex-direction:column; align-items:start; gap:3px; }
      dd { max-width:100%; text-align:left; }
    }
  `,
})
export class CommerceHubPage {
  protected readonly ctx = inject(StoreContext);
  protected readonly icons = icons;
  private readonly api = inject(PreferencesApi);
  protected readonly prefs = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.preferences(params) });
  protected readonly numbering = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.orderNumbering(params) });

  protected readonly canEdit = computed(() => this.ctx.can('STORE_SETTINGS_WRITE'));
  private readonly fulfilment = inject(FulfilmentApi);
  protected readonly rules = rxResource({
    params: () => this.canEdit() ? this.ctx.tenantId() : undefined,
    stream: ({ params }) => this.fulfilment.rules(params),
  });
  protected readonly query = signal('');
  protected readonly term = computed(() => normalize(this.query()));
  private readonly expanded = signal<string[]>([]);

  protected toggle(path: string): void {
    this.expanded.update(paths => paths.includes(path) ? paths.filter(p => p !== path) : [...paths, path]);
  }

  private readonly related = [
    { label: 'Waluty', hint: 'Sprzedaż w euro i innych walutach, kursy NBP', icon: icons.domains, path: 'ustawienia/waluty' },
    { label: 'VAT OSS', hint: 'VAT kraju klienta w UE, próg 42 000 zł, raport kwartalny', icon: icons.company, path: 'ustawienia/vat-oss' },
    { label: 'Języki', hint: 'Języki szablonu, katalog i treści sklepu', icon: icons.domains, path: 'ustawienia/jezyki' },
    { label: 'Płatności', hint: 'Metody płatności i anulowanie zamówień', icon: icons.payments, path: 'platnosci' },
    { label: 'Wysyłka i dostawa', hint: 'Metody dostawy i darmowa wysyłka', icon: icons.shipping, path: 'wysylka' },
    { label: 'Kody rabatowe', hint: 'Rabaty wpisywane w koszyku', icon: icons.discount, path: 'promocje/kody' },
    { label: 'Magazyn', hint: 'Stany i dostępność produktów', icon: icons.inventory, path: 'magazyn' },
  ];

  protected readonly links = computed(() => this.related.filter(l =>
    (this.ctx.can('PRODUCTS_READ') || l.path.startsWith('ustawienia/') || l.path === 'platnosci' || l.path === 'wysylka') &&
    normalize(l.label + ' ' + l.hint).includes(this.term())));

  protected readonly visible = computed(() => {
    const p = this.prefs.value();
    if (!p) return [];
    const next = this.numbering.hasValue() ? this.numbering.value().nextNumber : undefined;
    const groups = [
      { path: 'katalog', title: 'Katalog produktów', icon: icons.products, rows: this.catalogRows(p) },
      { path: 'koszyk-i-zamowienie', title: 'Koszyk i zamówienie', icon: icons.cart, rows: this.checkoutRows(p, next) },
      { path: 'zwroty-i-opinie', title: 'Zwroty i opinie', icon: icons.returns, rows: this.aftersaleRows(p) },
    ];
    if (this.canEdit()) {
      groups.push({ path: 'automatyzacje', title: 'Automatyzacje zamówień', icon: icons.settings,
        rows: this.rules.hasValue() ? this.ruleRows(this.rules.value()) : [] });
    }
    const term = this.term();
    return groups.flatMap(g => {
      const open = this.expanded().includes(g.path);
      const match = normalize(g.title).includes(term);
      const display = term
        ? g.rows.filter(r => match || normalize(r.label + ' ' + r.value).includes(term))
        : open ? g.rows : g.rows.slice(0, 3);
      const section = term && display.every(row => row.section === display[0]?.section) ? display[0]?.section : undefined;
      return match || display.length ? [{ ...g, open, display, section }] : [];
    });
  });

  private ruleRows(r: Rules): Row[] {
    const currency = this.ctx.store()?.defaultCurrency ?? 'PLN';
    return [
      { label: 'Przyjęcie po wpłacie', value: r.acceptPaid ? 'Automatyczne' : 'Ręczne' },
      { label: 'Potwierdzenie wysyłki', value: r.shipOnScan ? 'Po odbiorze paczek' : 'Ręczne' },
      { label: 'Przypomnienie o przelewie', value: r.reminderHours ? 'Po ' + r.reminderHours + ' godz.' : 'Wyłączone', muted: !r.reminderHours },
      { label: 'Alert o braku zmian statusu przesyłki', value: r.staleDays ? 'Po ' + r.staleDays + ' dn.' : 'Wyłączony', muted: !r.staleDays },
      { label: 'Tag VIP', value: r.vipMinor ? 'Od ' + formatMoney(r.vipMinor, currency) : 'Wyłączony', muted: !r.vipMinor },
    ];
  }

  private catalogRows(p: StorePreferences): Row[] {
    const c = p.catalog;
    const labels = [c.newBadgeDays > 0 ? 'Nowość' : null, c.lowStockBadge > 0 ? 'Ostatnie sztuki' : null, c.saleBadge !== 'OFF' ? 'Promocja' : null]
      .filter(Boolean);
    return [
      { label: 'Domyślne sortowanie', value: SORT_LABELS[c.defaultSort] },
      { label: 'Produktów na stronie', value: `${c.pageSize}` },
      { label: 'Powiadom mnie, gdy wróci', value: c.backInStock ? 'Przy wyprzedanych produktach' : 'Wyłączone', muted: !c.backInStock },
      { label: 'Wyprzedane produkty', value: SOLD_OUT_LABELS[c.soldOut] },
      { label: 'Etykiety na kartach', value: labels.length ? labels.join(', ') : 'Wyłączone', muted: !labels.length },
      { label: 'Gwiazdki z ocen na kartach', value: c.cardRatings ? 'Pokazywane' : 'Ukryte', muted: !c.cardRatings },
      { label: 'Popularność produktu', value: c.soldCountMin ? `Od ${c.soldCountMin} zamówień w 30 dni` : 'Ukryta', muted: !c.soldCountMin },
      { label: 'Udostępnianie produktu', value: c.shareButtons ? 'Przyciski na stronie produktu' : 'Wyłączone', muted: !c.shareButtons },
      { label: 'Często kupowane razem', value: c.boughtTogether ? 'Na stronie produktu' : 'Wyłączone', muted: !c.boughtTogether },
    ];
  }

  private checkoutRows(p: StorePreferences, next: number | undefined): Row[] {
    const c = p.checkout;
    const currency = this.ctx.store()?.defaultCurrency ?? 'PLN';
    return [
      { section: 'zamowienia', label: 'Przyjmowanie zamówień', value: c.ordersPaused ? (c.ordersResumeOn ? `Przerwa, wznowienie ${c.ordersResumeOn.split('-').reverse().join('.')}` : 'Przerwa') : 'Włączone',
        paused: !!c.ordersPaused },
      { label: 'Czas wysyłki', value: c.dispatchDays == null ? 'Ukryty' : c.dispatchDays === 0 ? `Tego samego dnia (do ${c.dispatchCutoff})`
        : `${c.dispatchDays} ${c.dispatchDays === 1 ? 'dzień roboczy' : c.dispatchDays < 5 ? 'dni robocze' : 'dni roboczych'}`,
        muted: c.dispatchDays == null },
      { label: 'Minimalna kwota zamówienia', value: c.minOrderMinor ? formatMoney(c.minOrderMinor, currency) : 'Brak', muted: !c.minOrderMinor },
      { label: 'Limit sztuk jednego produktu', value: c.maxQuantity ? `${c.maxQuantity} szt.` : 'Brak', muted: !c.maxQuantity },
      { section: 'klienci', label: 'Weryfikacja wieku', value: c.ageGate ? 'Tylko 18+' : 'Wyłączona', muted: !c.ageGate },
      { section: 'klienci', label: 'Konta klientów', value: ACCOUNT_LABELS[c.customerAccounts ?? 'OPTIONAL'] },
      { label: 'Kody rabatowe', value: c.discountField ? 'Przyjmowane' : 'Wyłączone', muted: !c.discountField },
      { label: 'Podpowiedzi w koszyku', value: c.cartSuggestions ? 'Włączone' : 'Wyłączone', muted: !c.cartSuggestions },
      { section: 'formularz', label: 'Telefon w formularzu', value: PHONE_LABELS[c.phoneField] },
      { section: 'formularz', label: 'Dane do faktury i NIP', value: c.companyField ? 'W formularzu' : 'Ukryte', muted: !c.companyField },
      { section: 'formularz', label: 'Uwagi do zamówienia', value: c.noteField ? 'W formularzu' : 'Ukryte', muted: !c.noteField },
      { section: 'formularz', label: 'Liścik do prezentu', value: !c.giftNote ? 'Wyłączony' : c.giftNoteFeeMinor > 0
          ? `Płatny · ${formatMoney(c.giftNoteFeeMinor, currency)}` : 'Za darmo', muted: !c.giftNote },
      { section: 'formularz', label: 'Pakowanie na prezent', value: !c.giftWrap ? 'Wyłączone' : c.giftWrapFeeMinor > 0
          ? `Płatne · ${formatMoney(c.giftWrapFeeMinor, currency)}` : 'Za darmo', muted: !c.giftWrap },
      { section: 'formularz', label: 'Zgoda na newsletter', value: c.marketingConsent ? 'W formularzu' : 'Ukryta', muted: !c.marketingConsent },
      { section: 'zamowienia', label: 'Następny numer zamówienia', value: next ? `${c.orderPrefix}${next}` : '—' },
    ];
  }

  private aftersaleRows(p: StorePreferences): Row[] {
    const a = p.aftersale;
    const publish = a.reviewsAutoMin === 0 ? 'Treść po zatwierdzeniu' : a.reviewsAutoMin === 1 ? 'Od razu' : `Treść od razu od ${a.reviewsAutoMin}★`;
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
