import { ChangeDetectionStrategy, Component, afterNextRender, computed, effect, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LucideDynamicIcon } from '@lucide/angular';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiError, TenantApi } from '@shopivo/api-client';
import { StoreIndustry, StoreSettings } from '@shopivo/shared-models';
import {
  AlertComponent, ButtonComponent, FieldComponent, LoadingComponent, SelectComponent, SelectOption, ToastService,
  controlError, icons,
  HasUnsavedChanges, UnsavedBarComponent, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from './store-context';
import { IndustryPickerComponent } from './industry-picker';
import { SoldOutSettingComponent } from '../catalog/sold-out-setting';
import { industryLabels, storeIndustries } from '../catalog/industries';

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
  imports: [RouterLink, IndustryPickerComponent, SoldOutSettingComponent, ReactiveFormsModule, UnsavedBarComponent, LucideDynamicIcon, FieldComponent, SelectComponent, ButtonComponent, AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[24px] font-semibold tracking-[-0.02em] text-ink">{{ tab() === 'company' ? 'Dane firmy' : 'Ogólne' }}</h1>
        <p class="mt-1 max-w-2xl text-[13.5px] text-ink-soft">{{ tab() === 'company'
          ? 'Dane sprzedawcy wymagane przy sprzedaży na odległość. Pokazujemy je w stopce sklepu, w regulaminie i w e-mailach do klientów.'
          : 'Podstawowe informacje o sklepie, region i branża.' }}</p>
      </div>
      @if (!canEdit) {<sv-alert>Twoja rola pozwala tylko na podgląd ustawień.</sv-alert>}
    </header>

    @if (tab() === 'general') {
      <form id="settings-general" [formGroup]="general" (ngSubmit)="saveGeneral()" novalidate class="mt-6">
        @if (generalError(); as e) {<sv-alert tone="error" class="mb-5">{{ e }}</sv-alert>}

        <section class="settings-row" aria-labelledby="s-store">
          <div>
            <h2 id="s-store" class="settings-h">Sklep</h2>
            <p class="settings-p">Nazwa i e-mail widoczne dla klientów w sklepie i w wiadomościach o zamówieniach.</p>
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
              <div class="-mx-5 -mb-5 mt-5 border-t border-line">
                <a class="settings-item" [routerLink]="['/sklep', ctx.tenantId(), 'domeny']">
                  <svg [lucideIcon]="icons.domains" [size]="17" class="text-ink-soft" />
                  <span class="min-w-0 flex-1"><span class="block text-left">Adres sklepu</span>
                    <span class="block truncate text-[12.5px] text-ink-muted">{{ st.primaryHostname || st.slug }}</span></span>
                  <span class="settings-pill">Domeny</span>
                  <svg [lucideIcon]="icons.chevronRight" [size]="16" class="text-ink-muted" />
                </a>
              </div>
            }
          </div>
        </section>

        <section class="settings-row" aria-labelledby="s-region">
          <div>
            <h2 id="s-region" class="settings-h">Region i waluta</h2>
            <p class="settings-p">Język treści systemowych, waluta cen i strefa czasowa raportów oraz godzin zamówień.
              Waluty nie zmienisz po dodaniu pierwszego produktu lub zamówienia.</p>
          </div>
          <div class="sv-card grid gap-4 p-5 md:grid-cols-3">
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
        </section>
      </form>

      <section class="settings-row" aria-labelledby="s-industry">
        <div>
          <h2 id="s-industry" class="settings-h">Branża</h2>
          <p class="settings-p">Na tej podstawie podpowiadamy rozmiary i kolory wariantów, kategorie startowe i typowe paczki.
            Nie ogranicza tego, co sprzedajesz, i nie jest widoczna dla klientów.</p>
        </div>
        <div class="sv-card overflow-hidden">
          @if (!editIndustry()) {
            <button type="button" class="settings-item" [disabled]="!canEdit" (click)="startIndustry()">
              <svg [lucideIcon]="icons.tag" [size]="17" class="text-ink-soft" />
              <span class="flex-1 text-left">Branża sklepu</span>
              <span class="settings-pill">{{ industryLabel() ?? 'Nie wybrano' }}</span>
              @if (canEdit) {<svg [lucideIcon]="icons.chevronRight" [size]="16" class="text-ink-muted" />}
            </button>
          } @else {
            <div class="p-5"><sv-industry-picker [wide]="true" [(value)]="industry" /></div>
            <div class="sv-card-footer">
              <button sv-button variant="ghost" type="button" (click)="editIndustry.set(false)">Anuluj</button>
              <button sv-button type="button" [loading]="savingIndustry()" (click)="saveIndustry()">Zapisz</button>
            </div>
          }
        </div>
      </section>

      <section class="settings-row" aria-labelledby="s-soldout">
        <div>
          <h2 id="s-soldout" class="settings-h">Wyprzedane produkty</h2>
          <p class="settings-p">Produkt jest wyprzedany, gdy żaden wariant nie ma stanu i nie przyjmujesz zamówień na brak.
            Jego strona zawsze się otwiera — zmienia się tylko miejsce na listach. Zapisuje się od razu.</p>
        </div>
        <sv-sold-out-setting />
      </section>

      <sv-unsaved-bar [dirty]="canEdit && general.dirty" [saving]="savingGeneral()" (save)="saveGeneral()" (discard)="resetGeneral()" />
    } @else {
      @if (settings.isLoading() && !settings.hasValue()) {
        <div class="mt-6"><sv-loading variant="form" /></div>
      } @else if (settings.error()) {
        <sv-alert tone="error" class="mt-6">Nie udało się wczytać danych firmy.</sv-alert>
      } @else {
        <form id="settings-company" [formGroup]="company" (ngSubmit)="saveCompany()" novalidate class="mt-6">
          @if (companyError(); as e) {<sv-alert tone="error" class="mb-5">{{ e }}</sv-alert>}
          @if (missing().length) {
            <sv-alert tone="warning" class="mb-5">Do publikacji sklepu brakuje: {{ missing().join(', ') }}.</sv-alert>
          }

          <section class="settings-row" aria-labelledby="c-firm">
            <div>
              <h2 id="c-firm" class="settings-h">Firma</h2>
              <p class="settings-p">Pełna nazwa jak w CEIDG lub KRS i NIP — trafiają do regulaminu, stopki sklepu i potwierdzeń zamówień.</p>
            </div>
            <div class="sv-card grid gap-4 p-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <sv-field label="Pełna nazwa firmy" for="legalCompanyName">
                <input id="legalCompanyName" class="sv-input" formControlName="legalCompanyName" maxlength="255" autocomplete="organization"
                  placeholder="np. Pracownia Anna Nowak" />
              </sv-field>
              <sv-field label="NIP" for="taxId" [error]="companyErrors()['taxId']">
                <input id="taxId" class="sv-input" formControlName="taxId" maxlength="20" inputmode="numeric" placeholder="000-000-00-00"
                  [attr.aria-invalid]="!!companyErrors()['taxId']" />
              </sv-field>
            </div>
          </section>

          <section class="settings-row" aria-labelledby="c-address">
            <div>
              <h2 id="c-address" class="settings-h">Adres siedziby</h2>
              <p class="settings-p">Adres do korespondencji i reklamacji. Domyślnie także adres zwrotów w regulaminie.</p>
            </div>
            <div class="sv-card grid gap-4 p-5 md:grid-cols-6">
              <sv-field label="Ulica i numer" for="addressLine1" class="md:col-span-4">
                <input id="addressLine1" class="sv-input" formControlName="addressLine1" maxlength="200" autocomplete="address-line1" placeholder="ul. Kwiatowa 5" />
              </sv-field>
              <sv-field label="Lokal, piętro" for="addressLine2" [optional]="true" class="md:col-span-2">
                <input id="addressLine2" class="sv-input" formControlName="addressLine2" maxlength="200" autocomplete="address-line2" />
              </sv-field>
              <sv-field label="Kod pocztowy" for="postalCode" [error]="companyErrors()['postalCode']" class="md:col-span-2">
                <input id="postalCode" class="sv-input" formControlName="postalCode" maxlength="20" placeholder="00-000"
                  autocomplete="postal-code" [attr.aria-invalid]="!!companyErrors()['postalCode']" />
              </sv-field>
              <sv-field label="Miejscowość" for="city" class="md:col-span-2">
                <input id="city" class="sv-input" formControlName="city" maxlength="100" autocomplete="address-level2" />
              </sv-field>
              <sv-field label="Kraj" for="country" class="md:col-span-2">
                <input id="country" class="sv-input" value="Polska" disabled />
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
    .settings-row { display: block; margin-top: 1.75rem; }
    .settings-row > :first-child { margin-bottom: 0.75rem; }
    .settings-h { font-size: 14.5px; font-weight: 600; color: var(--color-ink); }
    .settings-p { margin-top: 0.15rem; font-size: 13px; line-height: 1.55; color: var(--color-ink-soft); }
  `,
})
export class SettingsPage implements HasUnsavedChanges {
  hasUnsavedChanges(): boolean {
    return this.canEdit && (this.tab() === 'company' ? this.company.dirty : this.general.dirty);
  }

  protected readonly ctx = inject(StoreContext);
  protected readonly icons = icons;
  private readonly api = inject(TenantApi);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toast = inject(ToastService);
  /** Links like „Wyprzedane w sklepie” in Magazyn open this page at a section (#s-soldout). */
  private readonly route = inject(ActivatedRoute);
  private readonly jumpToFragment = afterNextRender(() => {
    const id = this.route.snapshot.fragment;
    if (id) setTimeout(() => document.getElementById(id)?.closest('section')?.scrollIntoView({ block: 'start' }));
  });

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

  protected readonly company = this.fb.group({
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

  private readonly companyValue = toSignal(this.company.valueChanges, { initialValue: this.company.getRawValue() });
  /** Data still needed to publish the store (same rule as the publication checklist). */
  protected readonly missing = computed(() => {
    const v = { ...this.company.getRawValue(), ...this.companyValue() };
    return [
      !v.legalCompanyName?.trim() && 'pełna nazwa firmy', !v.taxId?.trim() && 'NIP', !v.addressLine1?.trim() && 'adres',
      !(v.orderEmail?.trim() || this.ctx.store()?.contactEmail) && 'e-mail',
    ].filter((x): x is string => !!x);
  });

  protected readonly settings = rxResource({
    params: () => this.ctx.tenantId(),
    stream: ({ params }) => this.api.settings(params),
  });

  constructor() {
    effect(() => {
      const store = this.ctx.store();
      if (store) this.applyStore(store);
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
    this.company.reset({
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
      const saved = await firstValueFrom(this.api.updateSettings(this.ctx.tenantId(), {
        legalCompanyName: blank(v.legalCompanyName), taxId: blank(v.taxId), addressLine1: blank(v.addressLine1),
        addressLine2: blank(v.addressLine2), postalCode: blank(v.postalCode), city: blank(v.city), countryCode: 'PL',
        phone: blank(v.phone), orderEmail: blank(v.orderEmail), pricesIncludeTax: v.pricesIncludeTax,
        version: this.settingsVersion,
      }));
      this.applySettings(saved);
      this.toast.success('Zapisano dane firmy.');
    } catch (e) {
      const error = ApiError.from(e);
      if (error.code === 'INVALID_TAX_ID') this.companyErrors.set({ taxId: error.message });
      else if (error.code === 'INVALID_POSTAL_CODE') this.companyErrors.set({ postalCode: error.message });
      else if (Object.keys(error.fieldErrors).length) this.companyErrors.set(error.fieldErrors);
      else this.companyError.set(error.message);
    } finally {
      this.savingCompany.set(false);
    }
  }
}
