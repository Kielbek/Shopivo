import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { RouterLink } from '@angular/router';
import { ApiError, PreferencesApi, type CheckoutPreferences, type PhoneField } from '@shopivo/api-client';
import { AlertComponent, HasUnsavedChanges, LoadingComponent, ToastService, UnsavedBarComponent, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store-context';
import { COMMERCE_STYLES, CommerceHeaderComponent, PHONE_LABELS, SegmentedComponent, SwitchRowComponent } from './commerce-ui';

interface Draft extends CheckoutPreferences {
  nextNumber: number;
}

/** Ustawienia → Sklep i zakupy → Koszyk i zamówienie: cart limits, checkout form fields and order numbers. */
@Component({
  selector: 'sv-commerce-checkout-page',
  imports: [LucideDynamicIcon, RouterLink, CommerceHeaderComponent, SegmentedComponent, SwitchRowComponent, UnsavedBarComponent, AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-commerce-header title="Koszyk i zamówienie"
      description="Warunki koszyka, pola formularza zamówienia i wygląd numerów zamówień." />
    @if (!canEdit) {<sv-alert class="mt-4">Twoja rola pozwala tylko na podgląd tych ustawień.</sv-alert>}

    @if ((prefs.isLoading() || numbering.isLoading()) && !draft()) {
      <div class="mt-6"><sv-loading variant="form" /></div>
    } @else if ((prefs.error() || numbering.error()) && !draft()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać ustawień zamówień.</sv-alert>
    } @else if (draft(); as d) {
      <section class="settings-row" aria-labelledby="k-cart">
        <div>
          <h2 id="k-cart" class="settings-h">Koszyk</h2>
          <p class="settings-p">Kiedy klient może złożyć zamówienie. Koszyk na bieżąco pokazuje, ile brakuje do minimum.</p>
        </div>
        <div class="sv-card overflow-hidden">
          <sv-switch-row label="Minimalna wartość zamówienia" [disabled]="!canEdit"
            hint="Liczona z wartości produktów po rabatach, bez kosztu dostawy."
            [checked]="d.minOrderMinor !== null" (checkedChange)="patch({ minOrderMinor: $event ? 5000 : null })">
            <div class="flex items-center gap-2">
              <input id="minOrder" type="number" min="1" step="1" inputmode="decimal" class="sv-input !w-32" aria-label="Minimalna wartość zamówienia"
                [disabled]="!canEdit" [value]="(d.minOrderMinor ?? 0) / 100" (input)="setMinOrder($any($event.target).valueAsNumber)" />
              <span class="text-[13px] text-ink-soft">{{ currency() }}</span>
            </div>
            <p class="mt-2 text-[12px] text-ink-muted">Do tej kwoty przycisk przejścia do kasy jest nieaktywny, a koszyk podaje brakującą kwotę.</p>
          </sv-switch-row>
          <sv-switch-row label="Limit sztuk jednego produktu" [disabled]="!canEdit"
            hint="Przydatne przy premierach i produktach limitowanych — jeden klient nie wykupi całego zapasu."
            [checked]="d.maxQuantity !== null" (checkedChange)="patch({ maxQuantity: $event ? 5 : null })">
            <div class="flex items-center gap-2">
              <span class="text-[13px] text-ink-soft">Najwyżej</span>
              <input type="number" min="1" max="999" class="sv-input !w-20" aria-label="Najwięcej sztuk jednego produktu"
                [disabled]="!canEdit" [value]="d.maxQuantity" (input)="patch({ maxQuantity: clamp($any($event.target).valueAsNumber, 1, 999) })" />
              <span class="text-[13px] text-ink-soft">szt. w jednym zamówieniu</span>
            </div>
          </sv-switch-row>
        </div>
      </section>

      <section class="settings-row" aria-labelledby="k-form">
        <div>
          <h2 id="k-form" class="settings-h">Formularz zamówienia</h2>
          <p class="settings-p">Mniej pól to szybsze zakupy. Imię, nazwisko, e-mail i adres dostawy są zawsze wymagane.</p>
        </div>
        <div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_15rem]">
          <div class="sv-card overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div class="min-w-0">
                <p class="text-[13.5px] font-medium text-ink">Telefon</p>
                <p class="mt-0.5 text-[12.5px] text-ink-muted">Kurierzy i paczkomaty wysyłają na niego powiadomienia.</p>
              </div>
              <sv-segmented name="phone" ariaLabel="Pole telefonu" [options]="phoneOptions" [disabled]="!canEdit"
                [value]="d.phoneField" (valueChange)="patch({ phoneField: $event })" />
            </div>
            <sv-switch-row label="Dane do faktury (firma i NIP)" [disabled]="!canEdit"
              hint="Klient zaznacza „Chcę fakturę na firmę” i podaje nazwę firmy oraz NIP." [checked]="d.companyField"
              (checkedChange)="patch({ companyField: $event })" />
            <sv-switch-row label="Uwagi do zamówienia" [disabled]="!canEdit"
              hint="Pole na dodatkową wiadomość, np. o godzinach dostawy lub dedykacji." [checked]="d.noteField"
              (checkedChange)="patch({ noteField: $event })" />
            @if (d.phoneField === 'HIDDEN') {
              <p class="flex gap-2 border-t border-line bg-[#FFF8EB] px-5 py-3 text-[12.5px] text-[#7A4A00]">
                <svg [lucideIcon]="icons.alert" [size]="15" class="mt-0.5 shrink-0" />
                Bez telefonu część przewoźników nie wyśle SMS-a o paczce. Sprawdź wymagania w ustawieniach wysyłki.
              </p>
            }
          </div>

          <figure class="sv-card h-max p-4" aria-label="Podgląd formularza">
            <figcaption class="flex items-center justify-between text-[12px] font-medium text-ink-muted">Pola w formularzu
              <svg [lucideIcon]="icons.eye" [size]="14" /></figcaption>
            <ul class="mt-3 space-y-1.5 text-[12.5px]">
              @for (f of formPreview(); track f.label) {
                <li class="flex items-center justify-between gap-2 rounded-[7px] border border-line px-2.5 py-1.5"
                  [class.opacity-45]="!f.on" [class.border-dashed]="!f.on">
                  <span [class.line-through]="!f.on" class="text-ink">{{ f.label }}</span>
                  <span class="text-[11px] text-ink-muted">{{ f.on ? (f.required ? 'wymagane' : 'opcjonalne') : 'ukryte' }}</span>
                </li>
              }
            </ul>
          </figure>
        </div>
      </section>

      <section class="settings-row" aria-labelledby="k-number">
        <div>
          <h2 id="k-number" class="settings-h">Numery zamówień</h2>
          <p class="settings-p">Numer widzi klient w e-mailach i na koncie, a Ty na liście zamówień. Numery zawsze rosną i nigdy się nie powtarzają.</p>
        </div>
        <div class="sv-card overflow-hidden">
          <div class="grid gap-4 p-5 sm:grid-cols-2">
            <div>
              <label for="prefix" class="sv-label">Prefiks <span class="font-normal text-ink-muted">(opcjonalnie)</span></label>
              <input id="prefix" class="sv-input mt-1.5 uppercase" maxlength="7" placeholder="np. SK-" autocomplete="off" [disabled]="!canEdit"
                [value]="d.orderPrefix" (input)="setPrefix($any($event.target))" [attr.aria-invalid]="prefixError() ? true : null" />
              <p class="mt-1.5 text-[12px]" [class]="prefixError() ? 'sv-error-text' : 'sv-hint-text'">
                {{ prefixError() ?? 'Do 6 liter lub cyfr, na końcu może być myślnik.' }}</p>
            </div>
            <div>
              <label for="nextNumber" class="sv-label">Następny numer</label>
              <input id="nextNumber" type="number" class="sv-input mt-1.5" [min]="lowest()" [disabled]="!canEdit"
                [value]="d.nextNumber" (input)="patch({ nextNumber: Math.round($any($event.target).valueAsNumber || 0) })"
                [attr.aria-invalid]="numberError() ? true : null" />
              <p class="mt-1.5 text-[12px]" [class]="numberError() ? 'sv-error-text' : 'sv-hint-text'">
                {{ numberError() ?? 'Możesz zacząć od wyższego numeru, np. 10001. Nie da się cofnąć do niższego.' }}</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-3 border-t border-line bg-canvas/60 px-5 py-3.5">
            <span class="text-[12.5px] text-ink-muted">Tak zobaczy to klient:</span>
            <span class="inline-flex items-center gap-2 rounded-[8px] border border-line bg-white px-3 py-1.5 text-[13px] text-ink">
              <svg [lucideIcon]="icons.mail" [size]="14" class="text-ink-muted" />
              Potwierdzenie zamówienia nr <b class="font-semibold tabular-nums">{{ orderName() }}</b>
            </span>
          </div>
        </div>
        <p class="col-start-2 mt-3 text-[12.5px] text-ink-muted">
          Nieopłacone zamówienia anuluje się automatycznie według ustawień w
          <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'platnosci']">Płatnościach</a>.
        </p>
      </section>

      <sv-unsaved-bar [dirty]="dirty()" [saving]="saving()" [canSave]="!prefixError() && !numberError()" (save)="save()" (discard)="reset()" />
    }
  `,
  styles: COMMERCE_STYLES,
})
export class CommerceCheckoutPage implements HasUnsavedChanges {
  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected readonly Math = Math;
  protected readonly ctx = inject(StoreContext);
  protected readonly icons = icons;
  private readonly api = inject(PreferencesApi);
  private readonly toast = inject(ToastService);
  protected readonly canEdit = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly phoneOptions = (['REQUIRED', 'OPTIONAL', 'HIDDEN'] as PhoneField[]).map((v) => ({ value: v, label: PHONE_LABELS[v] }));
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
  protected readonly formPreview = computed(() => {
    const d = this.draft();
    if (!d) return [];
    return [
      { label: 'Imię i nazwisko', on: true, required: true },
      { label: 'E-mail', on: true, required: true },
      { label: 'Telefon', on: d.phoneField !== 'HIDDEN', required: d.phoneField === 'REQUIRED' },
      { label: 'Adres dostawy', on: true, required: true },
      { label: 'Firma i NIP', on: d.companyField, required: false },
      { label: 'Uwagi', on: d.noteField, required: false },
    ];
  });

  private load(d: Draft, lowest: number): void {
    this.saved.set(d);
    this.draft.set({ ...d });
    this.lowest.set(lowest);
  }

  protected patch(change: Partial<Draft>): void {
    this.draft.update((d) => (d ? { ...d, ...change } : d));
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
