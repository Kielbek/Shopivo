import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, OrdersApi, ShippingApi } from '@shopivo/api-client';
import { SHIPPING_TYPE_LABELS, ShippingMethod, ShippingType } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DialogComponent, EmptyStateComponent, FieldComponent, LoadingComponent,
  IconName, MoneyPipe, PageHeaderComponent, SelectComponent, SelectOption, ToastService, icons, moneyInput, parseMoney, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { ShowInStoreComponent } from '../storefront/show-in-store';
import { IntegrationsSummaryComponent } from './integrations-summary';
import { ShippingDefaultsComponent } from './shipping-defaults';

interface Form { id: string | null; name: string; description: string; type: ShippingType; price: string; free: boolean; active: boolean; version: number; carrier: string;
  /** abroad: the method also (or only) delivers outside Poland, to the ticked countries. */
  abroad: boolean; countries: string[]; }

@Component({
  selector: 'sv-shipping-page',
  imports: [ShippingDefaultsComponent, EmptyStateComponent, FormsModule, RouterLink, IntegrationsSummaryComponent, LucideDynamicIcon, PageHeaderComponent, ButtonComponent, AlertComponent,
    LoadingComponent, DialogComponent, FieldComponent, SelectComponent, MoneyPipe, ShowInStoreComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Wysyłka i dostawa" description="Przewoźnicy i sposoby dostawy, które klient widzi przy zamówieniu." />
    <sv-integrations-summary category="shipping" heading="Przewoźnicy"
      description="Konta kurierów — etykiety i śledzenie w zamówieniu. Połączysz je i wybierzesz kurierów w Integracjach; zaznaczeni pojawią się niżej jako sposoby dostawy." />

    <section class="mt-7" aria-labelledby="ship-methods">
      <div class="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 id="ship-methods" class="text-[14.5px] font-semibold text-ink">Sposoby dostawy</h2>
          <p class="mt-0.5 text-[13px] text-ink-soft">Ceny brutto. Kurierzy zaznaczeni w Integracjach pojawiają się tu sami; możesz też dodać własny sposób, np. odbiór osobisty.</p>
        </div>
        @if (canWrite && methods.value()?.length) {<button sv-button variant="tonal" size="sm" (click)="open(null)"><svg [lucideIcon]="icons.plus" />Dodaj</button>}
      </div>
      @if (methods.isLoading() && !methods.value()) {
        <div class="sv-card"><sv-loading variant="list" /></div>
      } @else if (methods.error()) {
        <sv-alert tone="error">Nie udało się wczytać metod dostawy.</sv-alert>
      } @else if (!methods.value()?.length) {
        <sv-empty-state class="sv-card" illustration="shipping" title="Brak sposobów dostawy"
          description="Klienci potrzebują sposobu dostawy, żeby zamówić produkty fizyczne. Może to być kurier, paczkomat lub odbiór osobisty.">
          @if (canWrite) {<button sv-button variant="tonal" size="sm" (click)="open(null)"><svg [lucideIcon]="icons.plus" />Sposób dostawy</button>}
        </sv-empty-state>
      } @else {
        <ul class="sv-card overflow-hidden">
          @for (m of methods.value(); track m.id) {
            <li class="settings-item">
              <svg [lucideIcon]="icons.shipping" [size]="17" class="shrink-0 text-ink-soft" />
              <div class="min-w-0 flex-1">
                <p class="font-medium text-ink">{{ m.name }}</p>
                <p class="truncate text-[12px] text-ink-muted">{{ typeLabels[m.type] }}@if (countriesLabel(m); as where) { · {{ where }}}@if (m.carrier) { · {{ carrierName(m.carrier) }}}@if (m.freeFromMinor !== null) { · darmowa od {{ m.freeFromMinor | svMoney }}}@if (m.description) { · {{ m.description }}}</p>
              </div>
              <span class="text-[13px] font-medium tabular-nums text-ink">{{ m.priceMinor === 0 ? 'Bezpłatna' : (m.priceMinor | svMoney) }}</span>
              <span class="settings-pill" [class.!bg-success-soft]="m.active" [class.!text-success-ink]="m.active">{{ m.active ? 'Włączona' : 'Wyłączona' }}</span>
              @if (canWrite) {
                <span class="flex gap-0.5">
                  <button sv-button variant="ghost" size="icon" [attr.aria-label]="'Edytuj ' + m.name" (click)="open(m)"><svg [lucideIcon]="icons.pencil" /></button>
                  <button sv-button variant="ghost" size="icon" [attr.aria-label]="'Usuń ' + m.name" (click)="remove(m)"><svg [lucideIcon]="icons.trash" /></button>
                </span>
              }
            </li>
          }
        </ul>
      }
    </section>

    <!-- One free-shipping rule for the store: threshold + the methods it covers -->
    @if (methods.value()?.length) {
      <section class="mt-7" aria-labelledby="free-h">
        <h2 id="free-h" class="text-[14.5px] font-semibold text-ink">Darmowa dostawa</h2>
        <p class="mt-0.5 max-w-2xl text-[13px] text-ink-soft">Jeden próg dla całego sklepu. Klient widzi go w koszyku („brakuje Ci 23 zł do darmowej dostawy”),
          a pasek w sklepie pokazuje się sam. Darmową dostawę na czas promocji lub z kodem ustawisz w
          <a class="font-medium text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'promocje', 'kody']">Rabatach</a>.</p>
        <form class="sv-card mt-3 p-5" (ngSubmit)="saveFree()">
          <label class="flex items-center gap-2.5 text-[13.5px] font-medium text-ink">
            <input type="checkbox" role="switch" class="sv-switch" name="free-on" [disabled]="!canWrite" [ngModel]="free.on" (ngModelChange)="free.on = $event; freeDirty.set(true)" />
            Darmowa dostawa od kwoty zamówienia
          </label>
          @if (free.on) {
            <div class="mt-4 grid gap-5 md:grid-cols-[200px_minmax(0,1fr)]">
              <sv-field label="Od kwoty (brutto)" for="free-from">
                <div class="relative"><input id="free-from" name="free-from" class="sv-input pr-9" inputmode="decimal" placeholder="np. 200,00" [disabled]="!canWrite"
                  [ngModel]="free.from" (ngModelChange)="free.from = $event; freeDirty.set(true)" />
                  <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-ink-muted">zł</span></div>
              </sv-field>
              <fieldset>
                <legend class="text-[13px] font-medium text-ink">Dotyczy sposobów dostawy</legend>
                <ul class="mt-2 grid gap-1.5 sm:grid-cols-2">
                  @for (m of methods.value(); track m.id) {
                    <li><label class="flex items-center gap-2.5 rounded-[10px] border border-line px-3 py-2 text-[13px] text-ink" [class.opacity-60]="!m.active">
                      <input type="checkbox" class="sv-checkbox" [name]="'free-' + m.id" [disabled]="!canWrite" [ngModel]="free.ids.has(m.id)" (ngModelChange)="toggleFree(m.id, $event)" />
                      <span class="min-w-0 flex-1 truncate">{{ m.name }}</span>
                      <span class="shrink-0 text-[12px] text-ink-muted">{{ m.priceMinor === 0 ? 'bezpłatna' : (m.priceMinor | svMoney) }}{{ m.active ? '' : ' · wyłączona' }}</span>
                    </label></li>
                  }
                </ul>
              </fieldset>
            </div>
          }
          @if (freeError(); as e) {<sv-alert tone="error" class="mt-4">{{ e }}</sv-alert>}
          @if (canWrite) {
            <div class="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <button sv-button type="submit" [disabled]="!freeDirty()" [loading]="freeSaving()">Zapisz darmową dostawę</button>
            @if (freeDirty()) {<button sv-button type="button" variant="secondary" (click)="discardFree()">Odrzuć zmiany</button>}
              @if (!freeDirty() && freeFrom() !== null) {<span class="text-[12.5px] text-ink-muted">Teraz: darmowa od {{ freeFrom()! | svMoney }}.</span>}
            </div>
          }
        </form>
        @if (freeFrom() !== null) {
          <sv-show-in-store class="mt-4" kind="FREE_SHIPPING" [offer]="offerBar()" />
        }
      </section>
    }

    <!-- Default parcel and automatic shipments: only once a delivery method is linked to a carrier -->
    @if (hasCarrierMethod()) {<sv-shipping-defaults />}

    <sv-dialog [heading]="form()?.id ? 'Edytuj sposób dostawy' : 'Nowy sposób dostawy'" [width]="600" [open]="!!form()" (closed)="form.set(null)">
      @if (form(); as f) {
        <form id="ship-form" class="grid gap-6 pb-1" (ngSubmit)="save()">
          @if (error(); as e) {<sv-alert tone="error">{{ e }}</sv-alert>}
          <fieldset>
            <legend class="text-[13px] font-medium text-ink">Rodzaj dostawy</legend>
            <div class="mt-2 grid gap-2 sm:grid-cols-2">
              @for (t of typeOptions; track t.value) {
                <label class="flex cursor-pointer items-start gap-3 rounded-[10px] border px-3 py-2.5 transition-colors"
                  [class]="f.type === t.value ? 'border-primary bg-primary-soft shadow-[0_0_0_1px_#2e59ae]' : 'border-line hover:border-line-strong'">
                  <input type="radio" class="sr-only" name="type" [value]="t.value" [(ngModel)]="f.type" />
                  <span class="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[8px] border bg-card"
                    [class]="f.type === t.value ? 'border-primary-ring text-primary' : 'border-line text-ink-soft'">
                    <svg [lucideIcon]="icons[typeIcons[t.value]]" [size]="16" /></span>
                  <span class="min-w-0">
                    <span class="block text-[13.5px] font-medium text-ink">{{ t.label }}</span>
                    <span class="block text-[12px] leading-[1.45] text-ink-muted">{{ typeHints[t.value] }}</span>
                  </span>
                </label>
              }
            </div>
          </fieldset>

          <div class="grid gap-4">
            <p class="text-[13px] font-medium text-ink">Co zobaczy klient</p>
            <sv-field label="Nazwa" for="s-name" hint="Pokazujemy ją w koszyku, w zamówieniu i w e-mailach.">
              <input id="s-name" name="name" class="sv-input" maxlength="100" [placeholder]="namePlaceholder(f.type)" [(ngModel)]="f.name" /></sv-field>
            <div class="grid gap-4 sm:grid-cols-2">
              <sv-field label="Cena (brutto)" for="s-price" hint="Wpisz 0, aby dostawa była bezpłatna.">
                <div class="relative"><input id="s-price" name="price" class="sv-input pr-9 tabular-nums" inputmode="decimal" placeholder="0,00" [(ngModel)]="f.price" />
                  <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-ink-muted">zł</span></div>
              </sv-field>
              <sv-field label="Czas dostawy" for="s-desc" [optional]="true" hint="Wyświetlany obok nazwy.">
                <input id="s-desc" name="desc" class="sv-input" maxlength="300" placeholder="np. 1–2 dni robocze" [(ngModel)]="f.description" /></sv-field>
            </div>
          </div>

          @if (f.type === 'COURIER' || f.type === 'PARCEL_LOCKER') {
            @if (carrierOptions(f.type).length > 1) {
              <sv-field label="Przewoźnik" for="s-carrier" hint="Z przewoźnikiem utworzysz przesyłkę i etykietę prosto z zamówienia.">
                <sv-select inputId="s-carrier" name="carrier" [options]="carrierOptions(f.type)" [(ngModel)]="f.carrier" ariaLabel="Przewoźnik" />
              </sv-field>
            } @else {
              <div class="flex items-start gap-3 rounded-[10px] border border-line px-3.5 py-3">
                <svg [lucideIcon]="icons.integrations" [size]="16" class="mt-0.5 shrink-0 text-ink-muted" />
                <p class="flex-1 text-[12.5px] leading-5 text-ink-soft">Bez połączonego przewoźnika numer przesyłki wpiszesz ręcznie. Połącz konto kurierskie, aby tworzyć etykiety i śledzić paczki prosto z zamówienia.</p>
                <a class="shrink-0 text-[12.5px] font-medium text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'integracje']" [queryParams]="{ kategoria: 'wysylka' }" (click)="form.set(null)">Połącz</a>
              </div>
            }
          }

          @if (abroadAllowed(f.type)) {
            <div class="overflow-hidden rounded-[10px] border border-line">
              <label class="flex cursor-pointer items-center gap-3 px-3.5 py-3">
                <span class="min-w-0 flex-1"><span class="block text-[13px] font-medium text-ink">Wysyłka za granicę</span>
                  <span class="block text-[12px] text-ink-muted">{{ f.abroad ? 'Klient wybierze kraj w kasie i zobaczy tylko dostępne sposoby dostawy.' : 'Tylko na adresy w Polsce.' }}</span></span>
                <input type="checkbox" role="switch" class="sv-switch" name="abroad" [(ngModel)]="f.abroad" />
              </label>
              @if (f.abroad) {
                <fieldset class="border-t border-line px-3.5 py-3">
                  <div class="flex items-center justify-between gap-3">
                    <legend class="text-[13px] font-medium text-ink">Kraje dostawy</legend>
                    <button type="button" class="text-[12.5px] font-medium text-primary-strong hover:underline" (click)="toggleAllCountries(f)">
                      {{ f.countries.length === countryList().length ? 'Odznacz wszystkie' : 'Zaznacz wszystkie' }}</button>
                  </div>
                  <div class="mt-2.5 grid max-h-56 gap-x-4 gap-y-2 overflow-y-auto sm:grid-cols-3">
                    @for (c of countryList(); track c.code) {
                      <label class="flex cursor-pointer items-center gap-2 text-[13px] text-ink">
                        <input type="checkbox" class="sv-checkbox" [name]="'country-' + c.code" [ngModel]="f.countries.includes(c.code)" (ngModelChange)="toggleCountry(f, c.code, $event)" />{{ c.name }}</label>
                    }
                  </div>
                  <p class="mt-3 text-[12px] leading-[1.5] text-ink-muted">Cena jest taka sama dla każdego zaznaczonego kraju — jeśli za granicę wysyłasz drożej, dodaj osobny sposób dostawy.
                    VAT od sprzedaży do klientów w innych krajach UE ustawisz w <a class="font-medium text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'vat-oss']" (click)="form.set(null)">VAT OSS</a>.</p>
                </fieldset>
              }
            </div>
          }

          <div class="overflow-hidden rounded-[10px] border border-line">
            <label class="flex cursor-pointer items-center gap-3 px-3.5 py-3">
              <span class="min-w-0 flex-1"><span class="block text-[13px] font-medium text-ink">Dostępna przy zamówieniu</span>
                <span class="block text-[12px] text-ink-muted">Wyłączoną zachowasz na później — klienci jej nie zobaczą.</span></span>
              <input type="checkbox" role="switch" class="sv-switch" name="active" [(ngModel)]="f.active" />
            </label>
            <div class="border-t border-line px-3.5 py-3">
              @if (freeFrom() !== null) {
                <label class="flex cursor-pointer items-center gap-3">
                  <span class="min-w-0 flex-1"><span class="block text-[13px] font-medium text-ink">Darmowa od {{ freeFrom()! | svMoney }}</span>
                    <span class="block text-[12px] text-ink-muted">Próg darmowej dostawy ustawiony dla całego sklepu.</span></span>
                  <input type="checkbox" role="switch" class="sv-switch" name="free" [(ngModel)]="f.free" />
                </label>
              } @else {
                <p class="text-[13px] font-medium text-ink">Darmowa dostawa</p>
                <p class="mt-0.5 text-[12px] text-ink-muted">Próg kwoty ustawisz raz dla całego sklepu, w sekcji „Darmowa dostawa” na tej stronie.</p>
              }
            </div>
          </div>
        </form>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="form.set(null)">Anuluj</button>
        <button sv-button type="submit" form="ship-form" [loading]="saving()">{{ form()?.id ? 'Zapisz zmiany' : 'Dodaj sposób dostawy' }}</button>
      </ng-container>
    </sv-dialog>

  `,
})
export class ShippingPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(OrdersApi);
  private readonly shipping = inject(ShippingApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly typeLabels = SHIPPING_TYPE_LABELS;
  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly typeOptions: SelectOption[] = (['COURIER', 'PARCEL_LOCKER', 'POST', 'PICKUP'] as ShippingType[])
    .map((t) => ({ value: t, label: SHIPPING_TYPE_LABELS[t] }));
  protected readonly methods = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.shippingMethods(params) });
  /** The store's "darmowa dostawa od …": the lowest threshold of the active methods (as the store computes it). */
  protected readonly freeFrom = computed(() => {
    const t = (this.methods.value() ?? []).filter((m) => m.active && m.freeFromMinor !== null).map((m) => m.freeFromMinor!);
    return t.length ? Math.min(...t) : null;
  });
  constructor() {
    effect(() => {
      const list = this.methods.value();
      if (list) untracked(() => {
        if (!this.freeDirty()) this.resetFree(list);
        else this.free.ids = new Set([...this.free.ids].filter((id) => list.some((m) => m.id === id)));
      });
    });
  }

  /** Set once a threshold was just saved: ask whether to show the bar in the store. */
  protected readonly offerBar = signal(false);
  protected readonly form = signal<Form | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Carrier accounts are managed in Settings → Integrations; here only to link a method with an enabled carrier. */
  protected readonly carrierData = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.shipping.carriers(params) });

  /** Single carriers by id; aggregators per ticked service ("apaczka:21" → "DPD Classic (Apaczka)"). */
  private linkable(type: ShippingType | null): { id: string; name: string }[] {
    const d = this.carrierData.value();
    const out: { id: string; name: string }[] = [];
    for (const c of d?.carriers ?? []) {
      const acc = d?.accounts.find((a) => a.carrierId === c.id);
      if (c.aggregator) {
        for (const s of acc?.services ?? []) if (!type || s.types.includes(type)) out.push({ id: `${c.id}:${s.id}`, name: `${s.name} (${c.name})` });
      } else if (acc?.enabled && (!type || c.services.includes(type))) {
        out.push({ id: c.id, name: c.name });
      }
    }
    return out;
  }

  protected carrierOptions(type: ShippingType): SelectOption[] {
    const enabled = this.linkable(type);
    const current = this.form()?.carrier;
    const opts: SelectOption[] = [{ value: '', label: 'Bez integracji' }, ...enabled.map((c) => ({ value: c.id, label: c.name }))];
    if (current && !enabled.some((c) => c.id === current)) opts.push({ value: current, label: this.carrierName(current) + ' (wyłączony)' });
    return opts;
  }

  protected carrierName(id: string): string {
    return this.linkable(null).find((c) => c.id === id)?.name ?? this.carrierData.value()?.carriers.find((c) => c.id === id.split(':')[0])?.name ?? id;
  }

  /** Countries a method can deliver to (Poland first, then the EU by Polish name), as the server lists them. */
  private readonly countries = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.shippingCountries(params) });
  protected readonly countryList = computed(() => this.countries.value() ?? [{ code: 'PL', name: 'Polska' }]);

  /** Couriers and the post deliver abroad; parcel lockers and pickup in the shop stay in Poland. */
  protected abroadAllowed(type: ShippingType): boolean {
    return type === 'COURIER' || type === 'POST';
  }

  /** Where a method delivers, when not only Poland: up to three names, otherwise how many countries. */
  protected countriesLabel(m: ShippingMethod): string | null {
    const list = m.countries ?? ['PL'];
    if (list.length === 1 && list[0] === 'PL') return null;
    if (list.length <= 3) {
      const names = new Map(this.countryList().map((c) => [c.code, c.name]));
      return list.map((c) => names.get(c) ?? c).join(', ');
    }
    const n = list.length;
    return `${n} ${n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'kraje' : 'krajów'}`;
  }

  protected toggleCountry(f: Form, code: string, on: boolean): void {
    const set = new Set(f.countries);
    if (on) set.add(code); else set.delete(code);
    f.countries = this.countryList().map((c) => c.code).filter((c) => set.has(c));
  }

  protected toggleAllCountries(f: Form): void {
    f.countries = f.countries.length === this.countryList().length ? [] : this.countryList().map((c) => c.code);
  }

  private initialForm = '';
  private readonly parcelDefaults = viewChild(ShippingDefaultsComponent);
  protected readonly hasCarrierMethod = computed(() => !!this.methods.value()?.some((m) => !!m.carrier));
  hasUnsavedChanges(): boolean {
    return this.freeDirty() || !!this.parcelDefaults()?.dirty() || (!!this.form() && this.initialForm !== JSON.stringify(this.form()));
  }

  protected open(m: ShippingMethod | null): void {
    this.error.set(null);
    // a new method joins the store's free-shipping rule by default
    this.form.set(m ? { id: m.id, name: m.name, description: m.description ?? '', type: m.type, price: moneyInput(m.priceMinor),
      free: m.freeFromMinor !== null, active: m.active, version: m.version, carrier: m.carrier ?? '',
      abroad: (m.countries ?? ['PL']).some((c) => c !== 'PL'), countries: [...(m.countries ?? ['PL'])] }
      : { id: null, name: '', description: '', type: 'COURIER', price: '', free: true, active: true, version: 0, carrier: '', abroad: false, countries: ['PL'] });
    this.initialForm = JSON.stringify(this.form());
  }

  protected async save(): Promise<void> {
    const f = this.form();
    if (!f) return;
    const price = parseMoney(f.price);
    const free = f.free ? this.freeFrom() : null;
    if (!f.name.trim()) {
      this.error.set('Podaj nazwę, którą klient zobaczy przy wyborze dostawy.');
      return;
    }
    if (price === undefined || price === null) {
      this.error.set('Podaj prawidłową cenę, np. 14,99 (0 = bezpłatna).');
      return;
    }
    const countries = this.abroadAllowed(f.type) && f.abroad ? f.countries : ['PL'];
    if (!countries.length) {
      this.error.set('Zaznacz co najmniej jeden kraj dostawy.');
      return;
    }
    this.saving.set(true);
    const input = { name: f.name.trim(), description: f.description.trim() || null, type: f.type, priceMinor: price, freeFromMinor: free,
      active: f.active, position: null, version: f.version,
      carrier: (f.type === 'COURIER' || f.type === 'PARCEL_LOCKER') && f.carrier ? f.carrier : null, countries };
    try {
      await firstValueFrom(f.id ? this.api.updateShipping(this.ctx.tenantId(), f.id, input) : this.api.createShipping(this.ctx.tenantId(), input));
      this.toast.success('Zapisano sposób dostawy.');
      this.form.set(null);
      this.methods.reload();
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }

  protected readonly typeHints: Record<string, string> = {
    COURIER: 'Doręczenie pod wskazany adres.', PARCEL_LOCKER: 'Odbiór z automatu lub punktu odbioru.',
    POST: 'Przesyłka pocztowa lub list polecony.', PICKUP: 'Klient odbiera zamówienie w Twoim punkcie.',
  };
  protected readonly typeIcons: Record<string, IconName> = { COURIER: 'shipping', PARCEL_LOCKER: 'inventory', POST: 'mail', PICKUP: 'store' };

  protected namePlaceholder(t: ShippingType): string {
    return { COURIER: 'np. Kurier DPD', PARCEL_LOCKER: 'np. Paczkomat InPost', POST: 'np. Poczta Polska — list polecony', PICKUP: 'np. Odbiór w sklepie, ul. Długa 1' }[t as string] ?? '';
  }

  /** Free-shipping form: on/off, the threshold and the methods it covers (from the methods' saved thresholds). */
  protected free = { on: false, from: '', ids: new Set<string>() };
  protected readonly freeDirty = signal(false);
  protected readonly freeSaving = signal(false);
  protected readonly freeError = signal<string | null>(null);

  protected discardFree(): void { this.resetFree(this.methods.value() ?? []); }

  private resetFree(list: ShippingMethod[]): void {
    const withRule = list.filter((m) => m.freeFromMinor !== null);
    const from = withRule.length ? Math.min(...withRule.map((m) => m.freeFromMinor!)) : null;
    // nothing chosen yet: offer all paid methods (pickup is free anyway)
    const ids = withRule.length ? withRule.map((m) => m.id) : list.filter((m) => m.priceMinor > 0 && m.type !== 'PICKUP').map((m) => m.id);
    this.free = { on: from !== null, from: moneyInput(from), ids: new Set(ids) };
    this.freeDirty.set(false);
  }

  protected toggleFree(id: string, on: boolean): void {
    const ids = new Set(this.free.ids);
    if (on) ids.add(id); else ids.delete(id);
    this.free = { ...this.free, ids };
    this.freeDirty.set(true);
  }

  protected async saveFree(): Promise<void> {
    const from = this.free.on ? parseMoney(this.free.from) : null;
    if (this.free.on && (from === undefined || from === null || from <= 0)) {
      this.freeError.set('Podaj kwotę, od której dostawa jest darmowa, np. 200,00.');
      return;
    }
    if (this.free.on && !this.free.ids.size) {
      this.freeError.set('Zaznacz co najmniej jeden sposób dostawy.');
      return;
    }
    this.freeError.set(null);
    this.freeSaving.set(true);
    try {
      await firstValueFrom(this.api.setFreeShipping(this.ctx.tenantId(), { fromMinor: from ?? null, methodIds: this.free.on ? [...this.free.ids] : [] }));
      this.toast.success(from ? 'Zapisano darmową dostawę.' : 'Wyłączono darmową dostawę.');
      this.freeDirty.set(false);
      if (from) this.offerBar.set(true);
      this.methods.reload();
    } catch (e) {
      this.freeError.set(ApiError.from(e).message);
    } finally {
      this.freeSaving.set(false);
    }
  }

  protected async remove(m: ShippingMethod): Promise<void> {
    try {
      await firstValueFrom(this.api.deleteShipping(this.ctx.tenantId(), m.id));
      this.toast.success(`Usunięto: ${m.name}.`);
      this.methods.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }
}
