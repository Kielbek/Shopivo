import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LucideDynamicIcon } from '@lucide/angular';
import { RouterLink } from '@angular/router';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiError, StoresApi, TenantApi } from '@shopivo/api-client';
import { SellerType, StoreIndustry, StoreSettings, TaxCheck, TaxCheckResult } from '@shopivo/shared-models';
import {
  AlertComponent, ButtonComponent, FieldComponent, LoadingComponent, SelectComponent, SelectOption, ToastService,
  controlError, icons,
  HasUnsavedChanges, UnsavedBarComponent, rxResource, PageHeaderComponent } from '@shopivo/shared-ui';
import { firstValueFrom, map } from 'rxjs';
import { StoreContext } from './store-context';
import { IndustryPickerComponent } from './industry-picker';
import { FaviconSettingComponent } from './favicon-setting';
import { industryLabels, storeIndustries } from '../catalog/industries';

/** EU member states (VAT numbers checkable in VIES), same list as the server. */
const EU = ['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT',
  'NL', 'PT', 'RO', 'SE', 'SI', 'SK'];
/** Countries a foreign seller can pick: the EU and the neighbours Polish shops most often deal with. */
const COUNTRY_CODES = [...EU, 'CH', 'GB', 'NO', 'UA', 'US', 'CA', 'CN', 'TR', 'IL', 'AE'];
const COUNTRIES: SelectOption[] = (() => {
  const names = new Intl.DisplayNames(['pl'], { type: 'region' });
  return COUNTRY_CODES.map((value) => ({ value, label: names.of(value) ?? value })).sort((a, b) => a.label.localeCompare(b.label, 'pl'));
})();

const LOCALES: SelectOption[] = [
  { value: 'pl-PL', label: 'Polski' },
  { value: 'en-US', label: 'Angielski' },
  { value: 'de-DE', label: 'Niemiecki' },
];
const CURRENCIES: SelectOption[] = [
  { value: 'PLN', label: 'PLN — złoty polski' },
  { value: 'EUR', label: 'EUR — euro' },
  { value: 'USD', label: 'USD — dolar amerykański' },
  { value: 'CZK', label: 'CZK — korona czeska' },
  { value: 'GBP', label: 'GBP — funt brytyjski' },
];
/** Must be valid IANA zone ids (validated by the backend). */
const TIMEZONES: SelectOption[] = [
  { value: 'Europe/Warsaw', label: 'Warszawa (CET/CEST)' },
  { value: 'Europe/Berlin', label: 'Berlin (CET/CEST)' },
  { value: 'Europe/Prague', label: 'Praga (CET/CEST)' },
  { value: 'Europe/Vienna', label: 'Wiedeń (CET/CEST)' },
  { value: 'Europe/Paris', label: 'Paryż (CET/CEST)' },
  { value: 'Europe/Amsterdam', label: 'Amsterdam (CET/CEST)' },
  { value: 'Europe/Vilnius', label: 'Wilno (EET/EEST)' },
  { value: 'Europe/Kyiv', label: 'Kijów (EET/EEST)' },
  { value: 'Europe/London', label: 'Londyn (GMT/BST)' },
  { value: 'Europe/Dublin', label: 'Dublin (GMT/IST)' },
  { value: 'UTC', label: 'UTC' },
];

@Component({
  selector: 'sv-settings-page',
  imports: [PageHeaderComponent, DatePipe, RouterLink, IndustryPickerComponent, FaviconSettingComponent, ReactiveFormsModule, UnsavedBarComponent, LucideDynamicIcon, FieldComponent, SelectComponent, ButtonComponent, AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header [title]="tab() === 'company' ? 'Dane firmy' : 'Ustawienia sklepu'" description="{{ tab() === 'company' ? 'Kto sprzedaje: forma działalności, numer podatkowy i adres firmy.' : 'Nazwa, kontakt, język, waluta i adres sklepu.' }}" class="mb-6">
      @if (tab() === 'general' && shopUrl() && ctx.store()?.status === 'PUBLISHED') {
        <a sv-button size="sm" [href]="shopUrl()" target="_blank" rel="noopener">
          Otwórz sklep <svg [lucideIcon]="icons.external" [size]="15" />
        </a>
      }
    </sv-page-header>
    @if (!canEdit) {<sv-alert>Twoja rola pozwala tylko na podgląd ustawień.</sv-alert>}

    @if (tab() === 'general') {
      <div class="layout">
        <div class="min-w-0">
          <form id="settings-general" [formGroup]="general" (ngSubmit)="saveGeneral()" novalidate>
            @if (generalError(); as e) {<sv-alert tone="error" class="mb-5">{{ e }}</sv-alert>}

            <section class="settings-row" aria-labelledby="s-store">
              <div>
                <h2 id="s-store" class="settings-h">Profil sklepu</h2>
                <p class="settings-p">Te dane zobaczą klienci sklepu.</p>
              </div>
              <div class="sv-card p-5">
                <div class="grid gap-4 md:grid-cols-2">
                  <sv-field label="Nazwa sklepu" for="name" [error]="err(general.controls.name)">
                    <input id="name" class="sv-input" formControlName="name" maxlength="150" [attr.aria-invalid]="!!err(general.controls.name)" />
                  </sv-field>
                  <sv-field label="E-mail kontaktowy" for="contactEmail" [error]="err(general.controls.contactEmail)">
                    <input id="contactEmail" type="email" class="sv-input" formControlName="contactEmail" placeholder="kontakt@twojsklep.pl" />
                  </sv-field>
                </div>
                @if (ctx.store(); as st) {
                  <div class="mt-5 border-t border-line pt-4">
                    <a class="flex items-center gap-3 text-sm text-ink hover:text-blue-700" [routerLink]="['/sklep', ctx.tenantId(), 'domeny']">
                      <svg [lucideIcon]="icons.domains" [size]="17" class="text-ink-soft" />
                      <span class="min-w-0 flex-1"><span class="block text-left">Adres sklepu</span>
                        <span class="block truncate text-[12.5px] text-ink-muted">{{ st.primaryHostname || st.slug }}</span></span>
                      <span class="text-[13px] font-medium">Domeny</span>
                      <svg [lucideIcon]="icons.chevronRight" [size]="16" class="text-ink-muted" />
                    </a>
                  </div>
                }
              </div>
            </section>

            <section class="settings-row" aria-labelledby="s-region">
              <div>
                <h2 id="s-region" class="settings-h">Region i waluta</h2>
              </div>
              <div class="sv-card region grid gap-4">
                <sv-field label="Język" for="defaultLocale">
                  <sv-select inputId="defaultLocale" formControlName="defaultLocale" [options]="locales" ariaLabel="Język sklepu" />
                </sv-field>
                <sv-field label="Waluta" for="defaultCurrency">
                  <sv-select inputId="defaultCurrency" formControlName="defaultCurrency" [options]="currencies" ariaLabel="Waluta" />
                </sv-field>
                <sv-field label="Strefa czasowa" for="timezone">
                  <sv-select inputId="timezone" formControlName="timezone" [options]="timezones" ariaLabel="Strefa czasowa" />
                </sv-field>
              </div>
              <p class="settings-p mt-4">Po dodaniu pierwszego produktu lub zamówienia nie zmienisz już waluty.</p>
            </section>
          </form>

          <section class="settings-row" aria-labelledby="s-industry">
            <div>
              <h2 id="s-industry" class="settings-h">Branża</h2>
              <p class="settings-p">Dopasowuje podpowiedzi kategorii, wariantów i paczek.</p>
            </div>
            @if (!editIndustry()) {
              <div class="flex items-center gap-3 text-sm">
                <svg [lucideIcon]="icons.tag" [size]="18" class="shrink-0 text-ink-soft" />
                <span class="flex-1 font-medium">{{ industryLabel() ?? 'Nie wybrano' }}</span>
                @if (canEdit) {
                  <button sv-button variant="secondary" size="sm" type="button" (click)="startIndustry()">Zmień</button>
                }
              </div>
            } @else {
                <sv-industry-picker [(value)]="industry" />
                <div class="flex justify-end gap-2 mt-4">
                  <button sv-button variant="ghost" type="button" [disabled]="savingIndustry()" (click)="editIndustry.set(false)">Anuluj</button>
                  <button sv-button type="button" [loading]="savingIndustry()" (click)="saveIndustry()">Zapisz branżę</button>
                </div>
              }
          </section>
        </div>
        <aside class="min-w-0">
          <sv-favicon-setting [storeName]="previewName()" />
          <a class="settings-row shortcut" [routerLink]="['/sklep',ctx.tenantId(),'ustawienia','firma']">
            <svg [lucideIcon]="icons.company" [size]="20" />
            <span class="flex-1"><strong class="block text-sm font-medium">Dane firmy</strong>
              <span class="settings-p">Sprzedawca, adres i podatki</span></span>
            <svg [lucideIcon]="icons.chevronRight" [size]="16" />
          </a>
        </aside>
      </div>
      <sv-unsaved-bar [dirty]="canEdit && general.dirty" [saving]="savingGeneral()" (save)="saveGeneral()" (discard)="resetGeneral()" />
    } @else {
      @if (settings.isLoading() && !settings.hasValue()) {
        <div class="mt-6"><sv-loading variant="form" /></div>
      } @else if (settings.error()) {
        <sv-alert tone="error" class="mt-6">Nie udało się wczytać danych firmy.</sv-alert>
      } @else {
        <form id="settings-company" [formGroup]="company" (ngSubmit)="saveCompany()" novalidate>
          @if (companyError(); as e) {<sv-alert tone="error" class="mb-5">{{ e }}</sv-alert>}
          @if (missing().length) {
            <sv-alert tone="warning" class="mb-5">{{ ctx.store()?.status === 'PUBLISHED' ? 'Uzupełnij dane sprzedawcy' : 'Do publikacji sklepu brakuje' }}: {{ missing().join(', ') }}.</sv-alert>
          }

          <section class="settings-row" aria-labelledby="c-seller">
            <div>
              <h2 id="c-seller" class="settings-h">Kto sprzedaje?</h2>
              <p class="settings-p">Od tego zależy, jakie dane pokażemy klientom w stopce, regulaminie i potwierdzeniach zamówień.</p>
            </div>
            <div class="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-labelledby="c-seller">
              @for (o of sellerOptions; track o.value) {
                <label class="seller-card" [class.is-on]="sellerType() === o.value">
                  <input type="radio" class="sr-only" formControlName="sellerType" [value]="o.value" />
                  <span class="flex items-start justify-between gap-3">
                    <span class="seller-ico"><svg [lucideIcon]="o.icon" [size]="18" aria-hidden="true"></svg></span>
                    <span class="seller-radio" aria-hidden="true"></span>
                  </span>
                  <span class="mt-3 block text-[14px] font-semibold text-ink">{{ o.label }}</span>
                  <span class="mt-1 block text-[12.5px] leading-snug text-ink-muted">{{ o.hint }}</span>
                </label>
              }
            </div>
          </section>

          <section class="settings-row" aria-labelledby="c-firm">
            <div>
              <h2 id="c-firm" class="settings-h">{{ sellerType() === 'PRIVATE' ? 'Sprzedawca' : 'Firma' }}</h2>
              <p class="settings-p">
                @switch (sellerType()) {
                  @case ('PRIVATE') { Imię i nazwisko osoby, która sprzedaje. NIP nie jest potrzebny — nie pokażemy go klientom. }
                  @case ('BUSINESS_FOREIGN') { Nazwa firmy i numer podatkowy (VAT) z kraju rejestracji. Numer z UE sprawdzisz w systemie VIES. }
                  @default { Pełna nazwa jak w CEIDG lub KRS i NIP. NIP sprawdzisz w wykazie podatników VAT Ministerstwa Finansów. }
                }
              </p>
            </div>
            <div class="sv-card grid gap-4 p-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <sv-field [label]="sellerType() === 'PRIVATE' ? 'Imię i nazwisko' : 'Pełna nazwa firmy'" for="legalCompanyName">
                <input id="legalCompanyName" class="sv-input" formControlName="legalCompanyName" maxlength="255"
                  [attr.autocomplete]="sellerType() === 'PRIVATE' ? 'name' : 'organization'"
                  [placeholder]="sellerType() === 'PRIVATE' ? 'np. Anna Nowak' : 'np. Pracownia Anna Nowak'" />
              </sv-field>
              @if (sellerType() !== 'PRIVATE') {
                <sv-field [label]="sellerType() === 'BUSINESS_PL' ? 'NIP' : 'Numer VAT / podatkowy'" for="taxId" [error]="companyErrors()['taxId']">
                  <input id="taxId" class="sv-input" formControlName="taxId" maxlength="20"
                    [attr.inputmode]="sellerType() === 'BUSINESS_PL' ? 'numeric' : null"
                    [placeholder]="sellerType() === 'BUSINESS_PL' ? '000-000-00-00' : 'np. DE123456789'"
                    [attr.aria-invalid]="!!companyErrors()['taxId']" />
                </sv-field>
                <div class="md:col-span-2">
                  @if (canVerify()) {
                    <div class="flex flex-wrap items-center gap-3">
                      <button type="button" sv-button variant="secondary" size="sm" [loading]="checking()" [disabled]="!canEdit || !companyValue().taxId?.trim()"
                        (click)="checkTax()">
                        <svg [lucideIcon]="icons.shieldCheck" [size]="14" aria-hidden="true"></svg>
                        {{ sellerType() === 'BUSINESS_PL' ? 'Sprawdź w wykazie VAT' : 'Sprawdź w VIES' }}
                      </button>
                      @if (!shownCheck()) {
                        <span class="text-[12.5px] text-ink-muted">
                          {{ sellerType() === 'BUSINESS_PL' ? 'Wykaz podatników VAT (Biała lista) Ministerstwa Finansów.' : 'System VIES Komisji Europejskiej.' }}
                        </span>
                      }
                    </div>
                  } @else if (sellerType() === 'BUSINESS_FOREIGN' && companyValue().countryCode) {
                    <p class="text-[12.5px] text-ink-muted">Numery spoza UE nie mają publicznego rejestru, który moglibyśmy sprawdzić — wpisz numer z dokumentów rejestrowych.</p>
                  }
                  @if (checkError(); as e) {<p class="sv-error-text mt-2" role="alert">{{ e }}</p>}
                  @if (shownCheck(); as c) {
                    <div class="tax-result mt-3" [class.is-ok]="c.found" role="status">
                      <svg [lucideIcon]="c.found ? icons.success : icons.info" [size]="16" class="mt-0.5 shrink-0" aria-hidden="true"></svg>
                      <div class="min-w-0 text-[13px] leading-relaxed">
                        @if (c.found) {
                          <p class="font-medium text-ink">
                            {{ c.source === 'MF' ? 'Numer jest w wykazie podatników VAT' : 'Numer VAT jest aktywny w VIES' }}@if (c.status) {<span class="font-normal text-ink-muted"> · status: {{ c.status }}</span>}
                          </p>
                          @if (c.name) {<p class="truncate text-ink-soft">{{ c.name }}</p>}
                          @if (c.address) {<p class="text-ink-muted">{{ c.address }}</p>}
                          @if (fill(); as f) {
                            <button type="button" class="mt-1.5 text-[12.5px] font-medium text-primary-strong hover:underline" (click)="applyRegistry(f)" [disabled]="!canEdit">
                              {{ f.addressLine1 ? 'Uzupełnij nazwę i adres z rejestru' : 'Uzupełnij nazwę z rejestru' }}
                            </button>
                          }
                        } @else if (c.source === 'MF') {
                          <p class="font-medium text-ink">Nie ma tego NIP-u w wykazie podatników VAT</p>
                          <p class="text-ink-muted">To normalne, jeśli jesteś zwolniony z VAT. Jeśli jesteś czynnym podatnikiem VAT — sprawdź cyfry.</p>
                        } @else {
                          <p class="font-medium text-ink">VIES nie potwierdza tego numeru</p>
                          <p class="text-ink-muted">Numer może być nieaktywny dla transakcji w UE albo zawierać błąd. Sprawdź go w dokumentach firmy.</p>
                        }
                        <p class="mt-1 text-[11.5px] text-ink-muted">Sprawdzono {{ c.checkedAt | date: 'd.MM.yyyy, HH:mm' }}</p>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          </section>

          <section class="settings-row" aria-labelledby="c-address">
            <div>
              <h2 id="c-address" class="settings-h">{{ sellerType() === 'PRIVATE' ? 'Adres' : 'Adres siedziby' }}</h2>
              <p class="settings-p">Adres do korespondencji i reklamacji. Domyślnie także adres zwrotów w regulaminie.</p>
            </div>
            <div class="sv-card grid gap-4 p-5 md:grid-cols-6">
              <sv-field label="Ulica i numer" for="addressLine1" class="md:col-span-4">
                <input id="addressLine1" class="sv-input" formControlName="addressLine1" maxlength="200" autocomplete="address-line1"
                  [placeholder]="sellerType() === 'BUSINESS_FOREIGN' ? '' : 'ul. Kwiatowa 5'" />
              </sv-field>
              <sv-field label="Lokal, piętro" for="addressLine2" [optional]="true" class="md:col-span-2">
                <input id="addressLine2" class="sv-input" formControlName="addressLine2" maxlength="200" autocomplete="address-line2" />
              </sv-field>
              <sv-field label="Kod pocztowy" for="postalCode" [error]="companyErrors()['postalCode']" class="md:col-span-2">
                <input id="postalCode" class="sv-input" formControlName="postalCode" maxlength="20"
                  [placeholder]="sellerType() === 'BUSINESS_FOREIGN' ? '' : '00-000'"
                  autocomplete="postal-code" [attr.aria-invalid]="!!companyErrors()['postalCode']" />
              </sv-field>
              <sv-field label="Miejscowość" for="city" class="md:col-span-2">
                <input id="city" class="sv-input" formControlName="city" maxlength="100" autocomplete="address-level2" />
              </sv-field>
              <sv-field label="Kraj" for="countryCode" class="md:col-span-2" [error]="companyErrors()['countryCode']">
                @if (sellerType() === 'BUSINESS_FOREIGN') {
                  <sv-select inputId="countryCode" formControlName="countryCode" [options]="countries" ariaLabel="Kraj rejestracji firmy"
                    placeholder="Wybierz kraj" />
                } @else {
                  <input id="countryCode" class="sv-input" value="Polska" disabled />
                }
              </sv-field>
            </div>
          </section>

          <section class="settings-row" aria-labelledby="c-contact">
            <div>
              <h2 id="c-contact" class="settings-h">Kontakt</h2>
              <p class="settings-p">Telefon pokazujemy klientom. Na e-mail do powiadomień wysyłamy informacje o nowych zamówieniach i zwrotach.</p>
            </div>
            <div class="sv-card grid gap-4 p-5 md:grid-cols-2">
              <sv-field label="Telefon" for="phone" [error]="companyErrors()['phone']">
                <input id="phone" type="tel" class="sv-input" formControlName="phone" maxlength="30" autocomplete="tel" placeholder="+48 600 100 200" />
              </sv-field>
              <sv-field label="E-mail do powiadomień o zamówieniach" for="orderEmail"
                [error]="companyErrors()['orderEmail'] ?? err(company.controls.orderEmail)">
                <input id="orderEmail" type="email" class="sv-input" formControlName="orderEmail" placeholder="zamowienia@twojafirma.pl" />
              </sv-field>
            </div>
          </section>

          <section class="settings-row" aria-labelledby="c-tax">
            <div>
              <h2 id="c-tax" class="settings-h">Ceny i podatki</h2>
              <p class="settings-p">Określa, jak wpisujesz ceny produktów. Klient zawsze widzi ceny brutto.</p>
            </div>
            <div class="sv-card p-5">
              <label class="flex items-center justify-between gap-4">
                <span>
                  <span class="block text-[14px] font-medium text-ink">Ceny zawierają VAT</span>
                  <span class="block text-[12.5px] text-ink-muted">Wprowadzasz ceny brutto. Wyłącz, jeśli wolisz podawać ceny netto.</span>
                </span>
                <input type="checkbox" role="switch" formControlName="pricesIncludeTax" class="sv-switch" />
              </label>
            </div>
          </section>
        </form>
        <sv-unsaved-bar [dirty]="canEdit && company.dirty" [saving]="savingCompany()" (save)="saveCompany()" (discard)="resetCompany()" />
      }
    }

  `,
  styles: `
    :host { display:block; container: settings / inline-size; }
    .layout { display:grid; gap:18px; grid-template-columns:minmax(0,1fr) 308px; }
    .settings-row { background:var(--color-card); border:1px solid var(--color-line); border-radius:17px;
      padding:21px; box-shadow:0 1px 2px rgb(0 0 0 / 4%); }
    .settings-row + .settings-row, form + .settings-row, .shortcut { margin-top:18px; }
    .shortcut { display:flex; gap:12px; align-items:center; }
    .shortcut:hover { border-color:var(--color-line-strong); }
    .settings-row > div:first-child { margin-bottom:17px; }
    .settings-row > .sv-card { padding:0; border:none; box-shadow:none; background:none; }
    .settings-h { font-size:16px; font-weight:600; letter-spacing:-.02em; color:var(--color-ink); }
    .settings-p { font-size:13px; line-height:1.55; color:var(--color-ink-soft); }
    h2 + .settings-p { margin-top:3px; }
    .region { grid-template-columns:repeat(2,minmax(0,1fr)); }
    .region > :last-child { grid-column:1/-1; }
    @container settings (max-width:780px) {
      .layout { grid-template-columns:minmax(0,1fr); }
    }
    @container settings (max-width:590px) {
      .settings-row { padding:16px; }
      .settings-row .grid { grid-template-columns:minmax(0,1fr); }
      .settings-row .grid > * { grid-column:1/-1; }
    }
    .seller-card { display: block; cursor: pointer; border-radius: 14px; border: 1px solid var(--color-line); background: var(--color-card);
      padding: 1rem; transition: border-color .15s, box-shadow .15s; }
    .seller-card:hover { border-color: var(--color-line-strong); }
    .seller-card.is-on { border-color: var(--color-ink); box-shadow: inset 0 0 0 1px var(--color-ink); }
    .seller-card:has(input:focus-visible) { outline: 2px solid var(--color-primary-ring); outline-offset: 2px; }
    .seller-card:has(input:disabled) { cursor: default; opacity: .7; }
    .seller-ico { display: inline-grid; place-items: center; width: 38px; height: 38px; border-radius: 999px;
      background: var(--color-canvas); color: var(--color-ink-soft); transition: background .15s, color .15s; }
    .seller-card.is-on .seller-ico { background: var(--color-ink); color: var(--color-card); }
    .seller-radio { box-sizing: border-box; width: 18px; height: 18px; flex: none; border-radius: 999px; border: 1.5px solid var(--color-line-strong); background: var(--color-card); }
    .seller-card.is-on .seller-radio { border: 5px solid var(--color-ink); }
    .tax-result { display: flex; gap: 0.6rem; border-radius: 10px; padding: 0.7rem 0.85rem; background: var(--color-canvas); color: var(--color-ink-muted); }
    .tax-result.is-ok { background: var(--color-success-soft); }
    .tax-result.is-ok > svg { color: var(--color-success); }
  `,
})
export class SettingsPage implements HasUnsavedChanges {
  hasUnsavedChanges(): boolean {
    return this.canEdit && (this.tab() === 'company' ? this.company.dirty :
      this.general.dirty || (this.editIndustry() && this.industry().join() !== storeIndustries(this.ctx.store()).join()));
  }

  protected readonly ctx = inject(StoreContext);
  protected readonly icons = icons;
  private readonly api = inject(TenantApi);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toast = inject(ToastService);

  private readonly storesApi = inject(StoresApi);
  private readonly config = rxResource({ stream: () => this.storesApi.config() });
  protected readonly shopUrl = computed(() => {
    const host = this.ctx.store()?.primaryHostname;
    return host ? (this.config.value()?.storefrontUrlTemplate ?? 'https://{host}').replace('{host}', host) : null;
  });
  private generalTenant = '';
  protected readonly locales = LOCALES;
  protected readonly currencies = CURRENCIES;
  protected readonly timezones = TIMEZONES;
  protected readonly canEdit = this.ctx.can('STORE_SETTINGS_WRITE');

  protected readonly savingGeneral = signal(false);
  protected readonly editIndustry = signal(false);
  protected readonly savingIndustry = signal(false);
  protected readonly industry = signal<StoreIndustry[]>([]);
  protected industryLabel(): string | null {
    return industryLabels(storeIndustries(this.ctx.store())) || null;
  }

  protected startIndustry(): void {
    this.industry.set([...storeIndustries(this.ctx.store())]);
    this.editIndustry.set(true);
  }

  protected async saveIndustry(): Promise<void> {
    if (!this.canEdit || this.savingIndustry()) return;
    this.savingIndustry.set(true);
    try {
      this.ctx.updateStore(await firstValueFrom(this.api.setIndustries(this.ctx.tenantId(), this.industry())));
      this.editIndustry.set(false);
      this.toast.success('Zapisano branżę sklepu.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.savingIndustry.set(false);
    }
  }
  protected readonly savingCompany = signal(false);
  /** Route data: `company` for /ustawienia/firma (each section has its own address in the settings navigation). */
  readonly sekcja = input<string>();
  protected readonly tab = computed(() => (this.sekcja() === 'company' ? 'company' : 'general'));
  protected readonly generalError = signal<string | null>(null);
  protected readonly companyError = signal<string | null>(null);
  private lastSettings: StoreSettings | null = null;
  protected readonly companyErrors = signal<Record<string, string>>({});
  private settingsVersion = 0;

  protected readonly general = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    contactEmail: ['', [Validators.email]],
    defaultLocale: ['pl-PL'],
    defaultCurrency: ['PLN'],
    timezone: ['Europe/Warsaw'],
  });

  protected readonly sellerOptions = [
    { value: 'PRIVATE' as SellerType, label: 'Osoba prywatna', icon: icons.user,
      hint: 'Sprzedajesz bez zarejestrowanej działalności. Bez NIP-u.' },
    { value: 'BUSINESS_PL' as SellerType, label: 'Firma w Polsce', icon: icons.company,
      hint: 'Działalność w CEIDG lub spółka w KRS. Podajesz NIP.' },
    { value: 'BUSINESS_FOREIGN' as SellerType, label: 'Firma z zagranicy', icon: icons.domains,
      hint: 'Firma zarejestrowana poza Polską. Podajesz numer VAT.' },
  ];
  protected readonly previewName = toSignal(this.general.controls.name.valueChanges, { initialValue: '' });
  protected readonly countries = COUNTRIES;

  protected readonly company = this.fb.group({
    sellerType: ['BUSINESS_PL' as SellerType],
    countryCode: ['PL'],
    legalCompanyName: [''],
    taxId: [''],
    addressLine1: [''],
    addressLine2: [''],
    postalCode: [''],
    city: [''],
    phone: [''],
    orderEmail: ['', Validators.email],
    pricesIncludeTax: [true],
  });

  // Raw value: a read-only (disabled) form still shows the right seller type
  protected readonly companyValue = toSignal(this.company.valueChanges.pipe(map(() => this.company.getRawValue())),
    { initialValue: this.company.getRawValue() });
  protected readonly sellerType = computed(() => this.companyValue().sellerType ?? 'BUSINESS_PL');
  /** Data still needed to publish the store (same rule as the server's publish readiness). */
  protected readonly missing = computed(() => {
    const v = { ...this.company.getRawValue(), ...this.companyValue() };
    const type = v.sellerType;
    return [
      !v.legalCompanyName?.trim() && (type === 'PRIVATE' ? 'imię i nazwisko' : 'pełna nazwa firmy'),
      type === 'BUSINESS_PL' && !v.taxId?.trim() && 'NIP',
      type === 'BUSINESS_FOREIGN' && !v.taxId?.trim() && 'numer podatkowy',
      type === 'BUSINESS_FOREIGN' && !v.countryCode && 'kraj',
      !v.addressLine1?.trim() && 'adres',
      !(v.orderEmail?.trim() || this.ctx.store()?.contactEmail) && 'e-mail',
    ].filter((x): x is string => !!x);
  });

  /** Registers: the MF list for Polish NIPs, VIES for EU VAT numbers; nothing public elsewhere. */
  protected readonly canVerify = computed(() => {
    const v = this.companyValue();
    return v.sellerType === 'BUSINESS_PL' || (v.sellerType === 'BUSINESS_FOREIGN' && EU.includes(v.countryCode ?? ''));
  });
  protected readonly checking = signal(false);
  protected readonly checkError = signal<string | null>(null);
  /** Check made in this session for the number in the field (number and country it was made for). */
  private readonly lastCheck = signal<{ result: TaxCheckResult; typed: string; country: string } | null>(null);
  private readonly savedCheck = signal<{ check: TaxCheck; taxId: string; country: string; type: SellerType } | null>(null);
  private digits(v: string | null | undefined): string {
    return (v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }
  /** The check shown under the field — only while it matches the number and country currently typed. */
  protected readonly shownCheck = computed<TaxCheck | null>(() => {
    const v = this.companyValue();
    if (v.sellerType === 'PRIVATE') return null;
    const country = v.sellerType === 'BUSINESS_PL' ? 'PL' : v.countryCode ?? '';
    const last = this.lastCheck();
    if (last && last.country === country && last.typed === this.digits(v.taxId)) return last.result.check;
    const saved = this.savedCheck();
    if (saved && saved.type === v.sellerType && saved.country === country && this.digits(saved.taxId) === this.digits(v.taxId)
        && this.company.pristine) return saved.check;
    return null;
  });
  /** Name and address from the register, offered when they differ from the form (Polish register only gives a full address). */
  protected readonly fill = computed<TaxCheckResult | null>(() => {
    const last = this.lastCheck();
    const shown = this.shownCheck();
    if (!last || !shown || last.result.check !== shown || !shown.found) return null;
    const r = last.result;
    const v = this.companyValue();
    const differs = (r.check.name && r.check.name !== v.legalCompanyName) || (r.addressLine1 && r.addressLine1 !== v.addressLine1)
      || (r.postalCode && r.postalCode !== v.postalCode) || (r.city && r.city !== v.city);
    return differs ? r : null;
  });

  protected async checkTax(): Promise<void> {
    const v = this.company.getRawValue();
    const country = v.sellerType === 'BUSINESS_PL' ? 'PL' : v.countryCode;
    if (!country || !v.taxId.trim()) return;
    this.checking.set(true);
    this.checkError.set(null);
    this.companyErrors.update((e) => ({ ...e, taxId: '' }));
    try {
      const result = await firstValueFrom(this.api.checkTaxNumber(this.ctx.tenantId(), country, v.taxId.trim()));
      this.lastCheck.set({ result, typed: this.digits(v.taxId), country });
    } catch (e) {
      const error = ApiError.from(e);
      if (error.code === 'INVALID_TAX_ID') this.companyErrors.update((x) => ({ ...x, taxId: error.message }));
      else this.checkError.set(error.status === 429 && error.code !== 'TAX_REGISTRY_LIMIT'
        ? 'Sprawdzasz numer zbyt często. Spróbuj ponownie za godzinę.' : error.message);
    } finally {
      this.checking.set(false);
    }
  }

  protected applyRegistry(r: TaxCheckResult): void {
    const patch: Record<string, string> = {};
    if (r.check.name) patch['legalCompanyName'] = r.check.name;
    if (r.addressLine1) {
      patch['addressLine1'] = r.addressLine1;
      patch['addressLine2'] = '';
    }
    if (r.postalCode) patch['postalCode'] = r.postalCode;
    if (r.city) patch['city'] = r.city;
    this.company.patchValue(patch);
    this.company.markAsDirty();
  }

  protected readonly settings = rxResource({
    params: () => this.ctx.tenantId(),
    stream: ({ params }) => this.api.settings(params),
  });

  constructor() {
    effect(() => {
      const store = this.ctx.store();
      if (store && (this.generalTenant !== store.tenantId || !this.general.dirty)) {
        this.generalTenant = store.tenantId;
        this.applyStore(store);
      }
    });
    effect(() => {
      const s = this.settings.value();
      if (s) this.applySettings(s);
    });
    if (!this.canEdit) {
      this.general.disable();
      this.company.disable();
    }
  }

  protected err(control: Parameters<typeof controlError>[0]): string | null {
    return controlError(control);
  }

  protected resetGeneral(): void {
    const store = this.ctx.store();
    if (store) this.applyStore(store);
  }

  protected resetCompany(): void {
    if (this.lastSettings) this.applySettings(this.lastSettings);
  }

  private applyStore(store: import('@shopivo/shared-models').Store): void {
    this.general.reset({
      name: store.name,
      contactEmail: store.contactEmail ?? '',
      defaultLocale: store.defaultLocale,
      defaultCurrency: store.defaultCurrency,
      timezone: store.timezone,
    });
  }

  private applySettings(s: StoreSettings): void {
    this.lastSettings = s;
    this.settingsVersion = s.version;
    const type = s.sellerType ?? 'BUSINESS_PL';
    this.savedCheck.set(s.taxCheck && s.taxId ? { check: s.taxCheck, taxId: s.taxId, country: s.countryCode, type } : null);
    this.company.reset({
      sellerType: type,
      countryCode: type === 'BUSINESS_FOREIGN' && s.countryCode !== 'PL' ? s.countryCode : '',
      legalCompanyName: s.legalCompanyName ?? '',
      taxId: s.taxId ?? '',
      addressLine1: s.addressLine1 ?? '',
      addressLine2: s.addressLine2 ?? '',
      postalCode: s.postalCode ?? '',
      city: s.city ?? '',
      phone: s.phone ?? '',
      orderEmail: s.orderEmail ?? '',
      pricesIncludeTax: s.pricesIncludeTax,
    });
  }

  async saveGeneral(): Promise<void> {
    const store = this.ctx.store();
    if (!store) return;
    if (this.general.invalid) {
      this.general.markAllAsTouched();
      return;
    }
    this.savingGeneral.set(true);
    this.generalError.set(null);
    const v = this.general.getRawValue();
    try {
      const updated = await firstValueFrom(this.api.updateStore(store.tenantId, {
        ...v, name: v.name.trim(), contactEmail: v.contactEmail.trim() || null, version: store.version,
      }));
      this.ctx.updateStore(updated);
      this.applyStore(updated);
      this.toast.success('Zapisano informacje o sklepie.');
    } catch (e) {
      this.generalError.set(ApiError.from(e).message);
    } finally {
      this.savingGeneral.set(false);
    }
  }

  async saveCompany(): Promise<void> {
    if (this.company.invalid) {
      this.company.markAllAsTouched();
      return;
    }
    this.savingCompany.set(true);
    this.companyError.set(null);
    this.companyErrors.set({});
    const v = this.company.getRawValue();
    const blank = (s: string) => (s.trim() ? s.trim() : null);
    try {
      const foreign = v.sellerType === 'BUSINESS_FOREIGN';
      const saved = await firstValueFrom(this.api.updateSettings(this.ctx.tenantId(), {
        sellerType: v.sellerType, legalCompanyName: blank(v.legalCompanyName),
        taxId: v.sellerType === 'PRIVATE' ? null : blank(v.taxId), addressLine1: blank(v.addressLine1),
        addressLine2: blank(v.addressLine2), postalCode: blank(v.postalCode), city: blank(v.city), countryCode: foreign ? v.countryCode : 'PL',
        phone: blank(v.phone), orderEmail: blank(v.orderEmail), pricesIncludeTax: v.pricesIncludeTax,
        version: this.settingsVersion,
      }));
      this.applySettings(saved);
      this.toast.success(v.sellerType === 'PRIVATE' ? 'Zapisano dane sprzedawcy.' : 'Zapisano dane firmy.');
    } catch (e) {
      const error = ApiError.from(e);
      if (error.code === 'INVALID_TAX_ID') this.companyErrors.set({ taxId: error.message });
      else if (error.code === 'INVALID_POSTAL_CODE') this.companyErrors.set({ postalCode: error.message });
      else if (error.code === 'INVALID_COUNTRY') this.companyErrors.set({ countryCode: error.message });
      else if (Object.keys(error.fieldErrors).length) this.companyErrors.set(error.fieldErrors);
      else this.companyError.set(error.message);
    } finally {
      this.savingCompany.set(false);
    }
  }
}
