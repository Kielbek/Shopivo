import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '@shopivo/api-client';
import { EmptyStateComponent, LoadingComponent, ToastService, UnsavedBarComponent } from '@shopivo/shared-ui';
import { CommerceHeaderComponent, FieldRowComponent, SettingsCardComponent, SwitchRowComponent } from '../store/commerce/commerce-ui';
import { FulfilmentApi, Rules } from './fulfilment';
import { StoreContext } from '../store/store-context';

@Component({
  selector: 'sv-rules-page',
  imports: [FormsModule, RouterLink, LoadingComponent, EmptyStateComponent, UnsavedBarComponent, CommerceHeaderComponent,
    FieldRowComponent, SettingsCardComponent, SwitchRowComponent],
  template: `
    <sv-commerce-header title="Automatyzacje zamówień" />
    @if (!ctx.can('STORE_SETTINGS_WRITE')) {
      <sv-empty-state class="mt-5 rounded-[var(--radius-card)] border border-line bg-card" icon="lock" title="Brak uprawnień" description="Automatyzacje zamówień może zmieniać osoba z uprawnieniem do ustawień sklepu." />
    } @else if (rules(); as r) {
      <form class="mt-5 grid gap-4" #form="ngForm" (ngSubmit)="form.valid && save(r)">
        <sv-settings-card id="rules-flow" icon="orders" title="Status zamówienia">
          <sv-switch-row label="Przyjmuj opłacone zamówienia" [(checked)]="r.acceptPaid" [disabled]="busy()"
            hint="Po wpłacie zmień status z „Nowe” na „W realizacji”." />
          <sv-switch-row label="Potwierdzaj wysyłkę po odbiorze paczek" [(checked)]="r.shipOnScan" [disabled]="busy()"
            hint="Gdy przewoźnik odbierze wszystkie paczki, rozlicz zapas i oznacz zamówienie jako wysłane. Sam wydruk etykiety nie zmienia statusu." />
        </sv-settings-card>

        <sv-settings-card id="rules-alert" icon="shipping" title="Przypomnienia i alerty" description="Wpisz 0, aby wyłączyć wybraną regułę.">
          <sv-field-row label="Przypomnienie o przelewie" for="hours"
            hint="Wyślij klientowi jeden e-mail przed anulowaniem nieopłaconego zamówienia z przelewem tradycyjnym.">
            <div class="unit">
              <input id="hours" name="hours" type="number" class="sv-input" required min="0" max="168" pattern="[0-9]+"
                [(ngModel)]="r.reminderHours" #hours="ngModel" [readonly]="busy()" aria-describedby="hours-help" />
              <span>godz.</span>
            </div>
            <small id="hours-help" [class.invalid]="hours.invalid">{{ hours.invalid ? 'Wpisz pełne godziny od 0 do 168.' : 'Od złożenia zamówienia' }}</small>
          </sv-field-row>
          <sv-field-row label="Brak zmiany statusu przesyłki" for="days"
            hint="Dodaj przesyłkę do „Wymagają uwagi”. Na adres do powiadomień o zamówieniach wyślemy jeden alert na status.">
            <div class="unit">
              <input id="days" name="days" type="number" class="sv-input" required min="0" max="30" pattern="[0-9]+"
                [(ngModel)]="r.staleDays" #days="ngModel" [readonly]="busy()" aria-describedby="days-help" />
              <span>dni</span>
            </div>
            <small id="days-help" [class.invalid]="days.invalid">{{ days.invalid ? 'Wpisz pełne dni od 0 do 30.' : 'Od ostatniej zmiany statusu' }}</small>
          </sv-field-row>
        </sv-settings-card>

        <sv-settings-card id="rules-vip" icon="tag" title="Oznaczanie zamówień">
          <sv-field-row label="Próg dla tagu VIP" for="vip"
            hint="Dodaj tag VIP, gdy wartość zamówienia z dostawą osiągnie tę kwotę. Wpisz 0, aby wyłączyć.">
            <div class="unit">
              <input id="vip" name="vip" type="number" class="sv-input" required min="0" max="10000000" step="0.01"
                pattern="[0-9]+([.][0-9]{1,2})?" [(ngModel)]="amount" #vip="ngModel" [readonly]="busy()" aria-describedby="vip-help" />
              <span>{{ ctx.store()?.defaultCurrency }}</span>
            </div>
            <small id="vip-help" [class.invalid]="vip.invalid">{{ vip.invalid ? 'Wpisz kwotę od 0 do 10 000 000 z maksymalnie dwoma miejscami po przecinku.' : '' }}</small>
          </sv-field-row>
        </sv-settings-card>
        <a class="sv-link text-sm justify-self-start" [routerLink]="['/sklep', ctx.tenantId(), 'integracje', 'fakturownia']">Automatyczne faktury w Fakturowni</a>
        <sv-unsaved-bar [dirty]="hasUnsavedChanges()" [canSave]="!!form.valid" [saving]="busy()" (save)="form.valid && save(r)" (discard)="reset()" />
      </form>
    } @else if (error()) {
      <p class="my-4 text-danger-ink" role="alert">{{ error() }} <button class="underline" (click)="load()">Wczytaj ponownie</button></p>
    } @else {
      <sv-loading variant="form" />
    }
  `,
  styles: `
    .unit { position:relative; }
    .unit span { position:absolute; right:14px; top:50%; transform:translateY(-50%); pointer-events:none; font-size:13px; color:var(--color-ink-soft); }
    .unit input { padding-right:64px; }
    small:not(:empty) { display:block; font-size:12px; color:var(--color-ink-soft); margin-top:5px; }
    small.invalid:not(:empty) { color:var(--color-danger-ink); }
  `,
})
export class RulesPage {
  readonly ctx = inject(StoreContext);
  private readonly api = inject(FulfilmentApi);
  private readonly toast = inject(ToastService);
  private saved?: Rules;
  readonly rules = signal<Rules | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  amount = 0;

  constructor() {
    if (this.ctx.can('STORE_SETTINGS_WRITE')) void this.load();
  }

  hasUnsavedChanges(): boolean {
    const r = this.rules();
    const s = this.saved;
    return !!s && !!r && (s.acceptPaid !== r.acceptPaid || s.shipOnScan !== r.shipOnScan ||
      s.reminderHours !== r.reminderHours || s.staleDays !== r.staleDays || s.vipMinor / 100 !== this.amount);
  }

  reset(): void {
    if (!this.saved) return;
    this.amount = this.saved.vipMinor / 100;
    this.rules.set({ ...this.saved });
  }

  async load() {
    this.error.set('');
    try {
      this.saved = await firstValueFrom(this.api.rules(this.ctx.tenantId()));
      this.reset();
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    }
  }

  async save(r: Rules) {
    if (this.busy() || !this.hasUnsavedChanges()) return;
    this.busy.set(true);
    try {
      this.saved = await firstValueFrom(this.api.save(this.ctx.tenantId(), { ...r, vipMinor: Math.round(this.amount * 100) }));
      this.reset();
      this.toast.success('Zapisano reguły.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
