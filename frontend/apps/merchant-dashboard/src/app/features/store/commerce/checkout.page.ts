import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiError, PreferencesApi, type CheckoutPreferences, type CustomerAccounts, type PhoneField } from '@shopivo/api-client';
import {
  AlertComponent, HasUnsavedChanges, LoadingComponent, SelectComponent, type SelectOption, ToastService, UnsavedBarComponent, rxResource,
} from '@shopivo/shared-ui';
import { dispatchDay } from '@shopivo/shared-models';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store-context';
import { ACCOUNT_LABELS, CommerceHeaderComponent, FieldRowComponent, PHONE_LABELS, SettingsCardComponent, SwitchRowComponent } from './commerce-ui';

interface Draft extends CheckoutPreferences {
  nextNumber: number;
}

/** Ustawienia → Sklep i zakupy → Koszyk i zamówienie: cart limits, checkout form fields and order numbers. */
@Component({
  selector: 'sv-commerce-checkout-page',
  imports: [RouterLink, CommerceHeaderComponent, SettingsCardComponent, FieldRowComponent, SwitchRowComponent, SelectComponent, UnsavedBarComponent,
    AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display:block; container: checkout / inline-size; }
    .sections { display:flex; flex-wrap:wrap; gap:4px; background:var(--color-chip); border-radius:14px; padding:4px; margin:18px 0; width:fit-content; }
    .sections button { padding:9px 17px; font-size:13px; font-weight:500; color:var(--color-ink-soft); border-radius:10px; cursor:pointer; }
    .sections button:hover { color:var(--color-ink); }
    .sections [aria-pressed=true] { color:var(--color-ink); background:var(--color-card); box-shadow:0 1px 3px #0002; }
    @container checkout (max-width:500px) {
      .sections { display:grid; grid-template-columns:repeat(2,1fr); width:100%; }
      .sections button { padding:10px 4px; }
    }
  `,
  template: `
    <sv-commerce-header title="Koszyk i zamówienie" />
    @if (!canEdit) {<sv-alert class="mt-4 block">Twoja rola pozwala tylko na podgląd tych ustawień.</sv-alert>}

    @if ((prefs.isLoading() || numbering.isLoading()) && !draft()) {
      <div class="mt-6"><sv-loading variant="form" /></div>
    } @else if ((prefs.error() || numbering.error()) && !draft()) {
      <sv-alert tone="error" class="mt-6 block">Nie udało się wczytać ustawień zamówień.</sv-alert>
    } @else if (draft(); as d) {
      <div class="sections" role="group" aria-label="Ustawienia zamówień">
        @for (label of sections; track label) {
          <button type="button" [attr.aria-pressed]="section() === label" (click)="section.set(label)">
            {{ label }}
            @if (label === 'Zamówienia' && (prefixError() || numberError())) {
              <span class="text-danger-ink"> • Błąd</span>
            }
          </button>
        }
      </div>
      <div class="grid gap-4">
        @if (section() === 'Koszyk') {
          <sv-settings-card id="k-cart" icon="cart" title="Koszyk">
            <sv-switch-row label="Minimalna wartość zamówienia" [disabled]="!canEdit"
              hint="Liczona z wartości produktów po rabatach, bez dostawy. Koszyk pokazuje, ile brakuje do minimum."
              [checked]="d.minOrderMinor !== null" (checkedChange)="patch({ minOrderMinor: $event ? 5000 : null })">
              <div class="flex items-center gap-2">
                <input id="minOrder" type="number" min="1" step="1" inputmode="decimal" class="sv-input !h-8 !w-28 !text-[13px]"
                  aria-label="Minimalna wartość zamówienia" [disabled]="!canEdit" [value]="(d.minOrderMinor ?? 0) / 100"
                  (input)="setMinOrder($any($event.target).valueAsNumber)" />
                <span class="text-[13px] text-ink-soft">{{ currency() }}</span>
              </div>
            </sv-switch-row>
            <sv-switch-row label="Limit sztuk jednego produktu" [disabled]="!canEdit"
              hint="Ogranicz liczbę sztuk tego samego produktu w jednym zamówieniu."
              [checked]="d.maxQuantity !== null" (checkedChange)="patch({ maxQuantity: $event ? 5 : null })">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[13px] text-ink-soft">Najwyżej</span>
                <input type="number" min="1" max="999" class="sv-input !h-8 !w-20 !text-[13px]" aria-label="Najwięcej sztuk jednego produktu"
                  [disabled]="!canEdit" [value]="d.maxQuantity" (input)="patch({ maxQuantity: clamp($any($event.target).valueAsNumber, 1, 999) })" />
                <span class="text-[13px] text-ink-soft">szt. w jednym zamówieniu</span>
              </div>
            </sv-switch-row>
            <sv-switch-row label="Kody rabatowe" [disabled]="!canEdit" [checked]="d.discountField" (checkedChange)="patch({ discountField: $event })"
              hint="Po wyłączeniu kody przestaną działać. Rabaty automatyczne pozostaną aktywne." />
            <sv-switch-row label="Podpowiedzi w koszyku" [disabled]="!canEdit" [checked]="d.cartSuggestions"
              (checkedChange)="patch({ cartSuggestions: $event })"
              hint="Pokaż do trzech pasujących produktów, w tym takie, które pozwolą uzyskać darmową dostawę." />
          </sv-settings-card>
          <sv-settings-card id="k-dispatch" icon="shipping" title="Czas wysyłki">
            <sv-switch-row label="Pokazuj termin wysyłki przy produkcie" [disabled]="!canEdit"
              hint="Termin uwzględnia dni robocze i polskie święta."
              [checked]="d.dispatchDays !== null" (checkedChange)="patch({ dispatchDays: $event ? 1 : null })">
              <div class="grid gap-3 sm:grid-cols-2">
                <label class="grid gap-1.5 text-[13px] text-ink-soft">Wysyłamy
                  <sv-select inputId="dispatchDays" [options]="dispatchOptions" [disabled]="!canEdit"
                    [value]="'' + (d.dispatchDays ?? 1)" (valueChange)="patch({ dispatchDays: +($event ?? 1) })" />
                </label>
                <label class="grid gap-1.5 text-[13px] text-ink-soft" for="dispatchCutoff">Zamówienia złożone do godziny
                  <input id="dispatchCutoff" type="time" step="900" class="sv-input !h-9 !w-32 !text-[13px]" [disabled]="!canEdit"
                    [value]="d.dispatchCutoff" (change)="patch({ dispatchCutoff: $any($event.target).value || '14:00' })" />
                </label>
              </div>
              <p class="mt-3 rounded-lg border border-line bg-canvas/60 px-3 py-2.5 text-[12.5px] leading-relaxed text-ink-soft">
                Gdyby klient zamawiał teraz, zobaczyłby: <strong class="font-medium text-ink">{{ dispatchExample(d) }}</strong><br />
                Po {{ d.dispatchCutoff }}, w weekendy i święta liczymy od następnego dnia roboczego. W czasie przerwy w zamówieniach termin się nie wyświetla.
              </p>
            </sv-switch-row>
          </sv-settings-card>
        }
        @if (section() === 'Formularz') {
          <sv-settings-card id="k-form" icon="list" title="Formularz zamówienia">
            <sv-field-row label="Telefon" for="phone" [hint]="d.phoneField === 'HIDDEN'
              ? 'Bez telefonu część przewoźników nie wyśle SMS-a o paczce.'
              : 'Przewoźnicy wysyłają na niego powiadomienia o paczce.'">
              <sv-select inputId="phone" [options]="phoneOptions" [disabled]="!canEdit"
                [value]="d.phoneField" (valueChange)="patch({ phoneField: $any($event) })" />
            </sv-field-row>
            <sv-switch-row label="Dane do faktury (firma i NIP)" [disabled]="!canEdit"
              hint="Klient zaznacza „Chcę fakturę na firmę” i podaje nazwę firmy oraz NIP." [checked]="d.companyField"
              (checkedChange)="patch({ companyField: $event })" />
            <sv-switch-row label="Uwagi do zamówienia" [disabled]="!canEdit"
              hint="Pole na dodatkową wiadomość, np. o godzinach dostawy." [checked]="d.noteField"
              (checkedChange)="patch({ noteField: $event })" />
            <sv-switch-row label="Liścik do prezentu" [disabled]="!canEdit" [checked]="d.giftNote" (checkedChange)="patch({ giftNote: $event })"
              hint="Wiadomość do 300 znaków. Liścik wydrukujesz razem z listą pakowania.">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[13px] text-ink-soft">Cena</span>
                <div class="w-36"><sv-select inputId="giftPrice" [options]="giftPriceOptions" [disabled]="!canEdit"
                  [value]="d.giftNoteFeeMinor > 0 ? 'PAID' : 'FREE'"
                  (valueChange)="patch({ giftNoteFeeMinor: $event === 'PAID' ? (d.giftNoteFeeMinor || 500) : 0 })" /></div>
                @if (d.giftNoteFeeMinor > 0) {
                  <input id="giftFee" type="number" min="0.01" max="10000" step="0.01" inputmode="decimal" class="sv-input !h-8 !w-24 !text-[13px]"
                    aria-label="Cena liściku" [disabled]="!canEdit" [value]="d.giftNoteFeeMinor / 100"
                    (input)="setGiftFee($any($event.target).valueAsNumber)" />
                  <span class="text-[13px] text-ink-soft">{{ currency() }} brutto</span>
                }
              </div>
              <p class="mt-2 text-[12px] text-ink-soft">
                @if (d.giftNoteFeeMinor > 0) {
                  Klient widzi cenę przy liściku. Opłata dolicza się do zamówienia tylko wtedy, gdy wpisze treść — jest też na fakturze (VAT 23%).
                } @else {
                  Klient widzi „bezpłatnie” przy liściku.
                }
              </p>
            </sv-switch-row>
            <sv-switch-row label="Pakowanie na prezent" [disabled]="!canEdit" [checked]="d.giftWrap" (checkedChange)="patch({ giftWrap: $event })"
              hint="Na liście pakowania pojawi się prośba o zapakowanie prezentu. Ceny zostaną ukryte.">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[13px] text-ink-soft">Cena</span>
                <div class="w-36"><sv-select inputId="wrapPrice" [options]="giftPriceOptions" [disabled]="!canEdit"
                  [value]="d.giftWrapFeeMinor > 0 ? 'PAID' : 'FREE'"
                  (valueChange)="patch({ giftWrapFeeMinor: $event === 'PAID' ? (d.giftWrapFeeMinor || 990) : 0 })" /></div>
                @if (d.giftWrapFeeMinor > 0) {
                  <input id="wrapFee" type="number" min="0.01" max="10000" step="0.01" inputmode="decimal" class="sv-input !h-8 !w-24 !text-[13px]"
                    aria-label="Cena pakowania na prezent" [disabled]="!canEdit" [value]="d.giftWrapFeeMinor / 100"
                    (input)="setWrapFee($any($event.target).valueAsNumber)" />
                  <span class="text-[13px] text-ink-soft">{{ currency() }} brutto</span>
                }
              </div>
              <p class="mt-2 text-[12px] text-ink-soft">
                @if (d.giftWrapFeeMinor > 0) {
                  Klient widzi cenę przy pakowaniu. Opłata dolicza się, gdy je zaznaczy — jest też na fakturze (VAT 23%).
                } @else {
                  Klient widzi „bezpłatnie” przy pakowaniu.
                }
              </p>
            </sv-switch-row>
            <sv-switch-row label="Zgoda na newsletter" [disabled]="!canEdit" [checked]="d.marketingConsent"
              (checkedChange)="patch({ marketingConsent: $event })"
              hint="Niezaznaczone pole „Chcę otrzymywać informacje o nowościach i promocjach”. Zgoda zapisuje się przy kliencie." />
          </sv-settings-card>
        }
        @if (section() === 'Klienci') {
          <sv-settings-card id="k-accounts" icon="user" title="Konta klientów">
            <sv-field-row label="Konta w sklepie" for="accounts" [hint]="accountHints[d.customerAccounts]">
              <sv-select inputId="accounts" [options]="accountOptions" [disabled]="!canEdit"
                [value]="d.customerAccounts" (valueChange)="patch({ customerAccounts: $any($event) })" />
            </sv-field-row>
          </sv-settings-card>
          <sv-settings-card id="k-age" icon="settings" title="Weryfikacja wieku">
            <sv-switch-row label="Sklep tylko dla osób pełnoletnich" [disabled]="!canEdit" [checked]="d.ageGate"
              (checkedChange)="patch({ ageGate: $event })"
              hint="Przy pierwszym wejściu klient odpowiada, czy ma ukończone 18 lat. W zamówieniu zaznacza oświadczenie o wieku — zapisujemy je w historii zamówienia.">
              <p class="rounded-lg border border-line bg-canvas/60 px-3 py-2.5 text-[12.5px] leading-relaxed text-ink-soft">
                To oświadczenie klienta, a nie sprawdzenie dokumentu. Jeśli przepisy wymagają więcej (np. sprawdzenia dowodu przy odbiorze),
                zadbaj o to sam. Zanim zaczniesz sprzedawać na odległość, sprawdź, czy przepisy na to pozwalają dla Twoich produktów.
              </p>
            </sv-switch-row>
          </sv-settings-card>
        }
        @if (section() === 'Zamówienia') {
          <sv-settings-card id="k-pause" icon="store" title="Przerwa w zamówieniach">
            <sv-switch-row label="Wstrzymaj przyjmowanie zamówień" [disabled]="!canEdit" [checked]="d.ordersPaused"
              (checkedChange)="patch({ ordersPaused: $event, ordersResumeOn: $event ? d.ordersResumeOn : null })"
              hint="Sklep będzie dostępny, ale klienci zobaczą komunikat i nie będą mogli złożyć zamówienia.">
              <div class="grid gap-3">
                <label class="block">
                  <span class="mb-1 block text-[12.5px] font-medium text-ink">Komunikat dla klientów</span>
                  <textarea class="sv-input !h-auto min-h-[72px] w-full py-2 !text-[13px]" maxlength="200" rows="2" [disabled]="!canEdit"
                    placeholder="Sklep chwilowo nie przyjmuje zamówień. Możesz przeglądać ofertę i dodawać produkty do ulubionych."
                    [value]="d.pauseMessage ?? ''" (input)="patch({ pauseMessage: $any($event.target).value || null })"></textarea>
                  <span class="mt-1 block text-right text-[11.5px] text-ink-muted">{{ (d.pauseMessage ?? '').length }}/200</span>
                </label>
                <label class="flex flex-wrap items-center gap-2">
                  <span class="text-[13px] text-ink-soft">Wznów automatycznie od</span>
                  <input type="date" class="sv-input !h-8 !w-40 !text-[13px]" [min]="tomorrow" [disabled]="!canEdit"
                    [value]="d.ordersResumeOn ?? ''" (change)="patch({ ordersResumeOn: $any($event.target).value || null })" />
                  <span class="text-[12.5px] text-ink-muted">opcjonalnie — bez daty przerwa trwa do wyłączenia</span>
                </label>
              </div>
            </sv-switch-row>
          </sv-settings-card>
          <sv-settings-card id="k-number" icon="orders" title="Numery zamówień">
            <sv-field-row label="Prefiks" for="prefix" hint="Opcjonalnie. Do 6 liter lub cyfr, na końcu może być myślnik.">
              <input id="prefix" class="sv-input uppercase" maxlength="7" placeholder="np. SK-" autocomplete="off" [disabled]="!canEdit"
                [value]="d.orderPrefix" (input)="setPrefix($any($event.target))" [attr.aria-invalid]="prefixError() ? true : null" />
              @if (prefixError(); as e) {<p class="sv-error-text mt-1.5 text-[12px]">{{ e }}</p>}
            </sv-field-row>
            <sv-field-row label="Następny numer" for="nextNumber" hint="Możesz zacząć od wyższego, np. 10001. Nie da się cofnąć do niższego.">
              <input id="nextNumber" type="number" class="sv-input" [min]="lowest()" [disabled]="!canEdit"
                [value]="d.nextNumber" (input)="patch({ nextNumber: Math.round($any($event.target).valueAsNumber || 0) })"
                [attr.aria-invalid]="numberError() ? true : null" />
              @if (numberError(); as e) {<p class="sv-error-text mt-1.5 text-[12px]">{{ e }}</p>}
            </sv-field-row>
            <p class="border-t border-line py-3 text-[13px] text-ink-soft">
              Następne zamówienie: <b class="font-semibold tabular-nums text-ink">{{ orderName() }}</b>
            </p>
          </sv-settings-card>
          <p class="text-[12.5px] text-ink-muted">
            Nieopłacone zamówienia anuluje się automatycznie według ustawień w
            <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'platnosci']">Płatnościach</a>.
          </p>
        }
      </div>

      <sv-unsaved-bar [dirty]="dirty()" [saving]="saving()" [canSave]="!prefixError() && !numberError()" (save)="save()" (discard)="reset()" />
    }
  `,
})
export class CommerceCheckoutPage implements HasUnsavedChanges {
  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected readonly Math = Math;
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(PreferencesApi);
  private readonly toast = inject(ToastService);
  protected readonly canEdit = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly phoneOptions: SelectOption[] = (['REQUIRED', 'OPTIONAL', 'HIDDEN'] as PhoneField[]).map((v) => ({ value: v, label: PHONE_LABELS[v] }));
  protected readonly giftPriceOptions: SelectOption[] = [
    { value: 'FREE', label: 'Za darmo' },
    { value: 'PAID', label: 'Płatny' },
  ];
  protected readonly accountOptions: SelectOption[] = [
    { value: 'OPTIONAL', label: ACCOUNT_LABELS.OPTIONAL, description: 'Klient kupuje jako gość albo loguje się.' },
    { value: 'REQUIRED', label: ACCOUNT_LABELS.REQUIRED, description: 'Przed zamówieniem klient się loguje lub zakłada konto.' },
    { value: 'DISABLED', label: ACCOUNT_LABELS.DISABLED, description: 'Bez logowania i rejestracji, tylko zakupy jako gość.' },
  ];
  protected readonly accountHints: Record<CustomerAccounts, string> = {
    OPTIONAL: 'Najmniej kroków do zakupu. Zalogowany klient ma uzupełnione dane.',
    REQUIRED: 'Dla sklepów hurtowych i klubowych. Wymóg konta zwykle zmniejsza liczbę zamówień.',
    DISABLED: 'Ikona konta znika ze sklepu. Klienci z kontami nie zalogują się, ich dane i zamówienia zostają.',
  };
  protected readonly dispatchOptions: SelectOption[] = [
    { value: '0', label: 'Tego samego dnia', description: 'Zamówienia do wybranej godziny wysyłasz jeszcze dziś.' },
    { value: '1', label: 'W 1 dzień roboczy' },
    { value: '2', label: 'W ciągu 2 dni roboczych' },
    { value: '3', label: 'W ciągu 3 dni roboczych' },
    { value: '5', label: 'W ciągu 5 dni roboczych' },
    { value: '7', label: 'W ciągu 7 dni roboczych' },
    { value: '10', label: 'W ciągu 10 dni roboczych', description: 'Np. produkty robione na zamówienie.' },
    { value: '14', label: 'W ciągu 14 dni roboczych', description: 'Np. produkty robione na zamówienie.' },
  ];
  /** What a customer would read right now: the same calculation as the storefront. */
  protected dispatchExample(d: Draft): string {
    return `„${dispatchDay(d.dispatchDays ?? 1, d.dispatchCutoff).text}”`;
  }
  /** Tomorrow in Poland (YYYY-MM-DD): the earliest day orders can resume by themselves. */
  protected readonly sections = ['Koszyk', 'Formularz', 'Klienci', 'Zamówienia'];
  private readonly initialSection = inject(ActivatedRoute).snapshot.queryParamMap.get('sekcja');
  protected readonly section = signal(
    this.initialSection === 'formularz' ? 'Formularz' : this.initialSection === 'klienci' ? 'Klienci' :
      this.initialSection === 'zamowienia' ? 'Zamówienia' : 'Koszyk',
  );
  protected readonly tomorrow = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(Date.now() + 86_400_000));
  protected readonly currency = computed(() => this.ctx.store()?.defaultCurrency ?? 'PLN');

  protected readonly prefs = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.preferences(params) });
  protected readonly numbering = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.orderNumbering(params) });
  private readonly saved = signal<Draft | null>(null);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly saving = signal(false);
  protected readonly lowest = signal(1);
  private readonly sync = effect(() => {
    const p = this.prefs.value();
    const n = this.numbering.value();
    if (p && n) this.load({ ...p.checkout, nextNumber: n.nextNumber }, n.lowestAllowed);
  });
  protected readonly dirty = computed(() => this.canEdit && JSON.stringify(this.draft()) !== JSON.stringify(this.saved()));
  protected readonly prefixError = computed(() => {
    const p = this.draft()?.orderPrefix ?? '';
    return /^[A-Z0-9]{0,6}-?$/.test(p) ? null : 'Użyj do 6 liter (bez polskich znaków) lub cyfr i ewentualnie myślnika na końcu.';
  });
  protected readonly numberError = computed(() => {
    const n = this.draft()?.nextNumber ?? 0;
    if (n < this.lowest()) return `Najmniejszy możliwy numer to ${this.lowest()}.`;
    return n > 999_999_999 ? 'Za duży numer.' : null;
  });
  protected readonly orderName = computed(() => `${this.draft()?.orderPrefix ?? ''}${this.draft()?.nextNumber ?? ''}`);
  private load(d: Draft, lowest: number): void {
    this.saved.set(d);
    this.draft.set({ ...d });
    this.lowest.set(lowest);
  }

  protected patch(change: Partial<Draft>): void {
    this.draft.update((d) => (d ? { ...d, ...change } : d));
  }

  protected setWrapFee(value: number): void {
    this.patch({ giftWrapFeeMinor: Number.isFinite(value) && value > 0 ? Math.min(1_000_000, Math.round(value * 100)) : 100 });
  }

  protected setGiftFee(value: number): void {
    this.patch({ giftNoteFeeMinor: Number.isFinite(value) && value > 0 ? Math.min(1_000_000, Math.round(value * 100)) : 100 });
  }

  protected setMinOrder(value: number): void {
    this.patch({ minOrderMinor: Number.isFinite(value) && value > 0 ? Math.round(value * 100) : 100 });
  }

  protected setPrefix(input: HTMLInputElement): void {
    const value = input.value.toUpperCase().replace(/\s/g, '');
    input.value = value;
    this.patch({ orderPrefix: value });
  }

  protected clamp(n: number, min: number, max: number): number {
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : min;
  }

  protected reset(): void {
    const s = this.saved();
    if (s) this.draft.set({ ...s });
  }

  protected async save(): Promise<void> {
    const d = this.draft();
    const s = this.saved();
    if (!d || !s || this.prefixError() || this.numberError()) return;
    this.saving.set(true);
    try {
      const { nextNumber, ...checkout } = d;
      const prefs = await firstValueFrom(this.api.saveCheckout(this.ctx.tenantId(), checkout));
      let numbering = { nextNumber: s.nextNumber, lowestAllowed: this.lowest() };
      if (nextNumber !== s.nextNumber) numbering = await firstValueFrom(this.api.saveOrderNumbering(this.ctx.tenantId(), nextNumber));
      this.load({ ...prefs.checkout, nextNumber: numbering.nextNumber }, numbering.lowestAllowed);
      this.toast.success('Zapisano ustawienia koszyka i zamówień.');
    } catch (e) {
      this.toast.error(e instanceof ApiError ? e.message : 'Nie udało się zapisać ustawień.');
    } finally {
      this.saving.set(false);
    }
  }
}
