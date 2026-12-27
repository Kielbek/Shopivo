import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '@shopivo/api-client';
import { ButtonComponent, ToastService } from '@shopivo/shared-ui';
import { FulfilmentApi, Rules } from './fulfilment';
import { StoreContext } from '../store/store-context';

@Component({
  selector: 'sv-rules-page',
  imports: [FormsModule, RouterLink, ButtonComponent],
  styles: `
    label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 18px;
      padding: 20px;
      font-size: 14px;
      font-weight: 550;
    }
    small {
      display: block;
      max-width: 52ch;
      margin-top: 5px;
      line-height: 1.55;
      font-size: 13px;
      font-weight: 400;
      color: var(--color-ink-soft);
    }
    input[type='number'] {
      width: 104px;
      flex-shrink: 0;
    }
    input[type='checkbox'] {
      appearance: none;
      flex: none;
      width: 38px;
      height: 22px;
      border-radius: 20px;
      background: #d2d5da;
      cursor: pointer;
    }
    input:checked {
      background: #121314;
    }
    input[type='checkbox']:before {
      content: '';
      display: block;
      width: 16px;
      height: 16px;
      margin: 3px;
      border-radius: 50%;
      background: white;
    }
    input:checked:before {
      transform: translateX(16px);
    }
    @media (max-width: 500px) {
      label {
        padding: 16px;
        flex-wrap: wrap;
      }
      label:has(input[type='checkbox']) {
        flex-wrap: nowrap;
      }
    }
  `,
  template: ` <main class="mx-auto max-w-[780px] pb-8">
    <a [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'sklep-i-zakupy']" class="sv-link text-sm">Sklep i zakupy</a>
    <h1 class="mt-4 text-2xl font-semibold tracking-tight">Automatyzacje zamówień</h1>
    <p class="mt-2 text-sm text-ink-soft">Wybierz czynności, które sklep wykona w tle. Wpisz 0, żeby wyłączyć regułę liczbową.</p>
    @if (error()) {
      <p class="my-4 text-danger-ink" role="alert">{{ error() }} <button (click)="load()">Wczytaj ponownie</button></p>
    }
    @if (rules(); as r) {
      <form #form="ngForm" (ngSubmit)="save(r)">
        <section class="sv-card mt-6 divide-y divide-line">
          <label
            ><span>Przyjmuj opłacone zamówienia<small>Po nowej wpłacie zmień status z „Nowe” na „W realizacji”.</small></span
            ><input type="checkbox" name="accept" [(ngModel)]="r.acceptPaid"
          /></label>
          <label
            ><span
              >Potwierdzaj wysyłkę po odbiorze<small
                >Gdy przewoźnik odbierze wszystkie paczki zamówienia w realizacji, rozlicz zapas i oznacz zamówienie jako wysłane.
                Sam wydruk etykiety nie zmienia statusu.</small
              ></span
            ><input type="checkbox" name="scan" [(ngModel)]="r.shipOnScan"
          /></label>
          <label
            ><span
              >Przypomnij o przelewie po ilu godzinach?<small
                >Jeden e-mail dla nowych zakupów w sklepie z tradycyjnym przelewem, przed terminem anulowania. Maksymalnie 168
                godzin.</small
              ></span
            ><input class="sv-input" type="number" required min="0" max="168" name="hours" [(ngModel)]="r.reminderHours"
          /></label>
          <label
            ><span
              >Brak zmiany statusu przesyłki przez ile dni?<small
                >Dodaj do kolejki „Wymagają uwagi”. Jeśli sklep ma e-mail do zamówień, wyślij jedno ostrzeżenie na status. Maksymalnie 30 dni.</small
              ></span
            ><input class="sv-input" type="number" required min="0" max="30" name="stale" [(ngModel)]="r.staleDays"
          /></label>
          <label
            ><span
              >Tag VIP od kwoty w {{ ctx.store()?.defaultCurrency
              }}<small>Oznacz nowe zamówienia o tej lub wyższej wartości, razem z dostawą.</small></span
            ><input class="sv-input" type="number" min="0" max="10000000" step="0.01" required name="amount" [(ngModel)]="amount"
          /></label>
        </section>
        <div class="mt-5 flex flex-wrap items-center justify-between gap-4">
          <a class="sv-link text-sm" [routerLink]="['/sklep', ctx.tenantId(), 'integracje', 'fakturownia']"
            >Automatyczne faktury w Fakturowni</a
          >
          <button sv-button type="submit" [loading]="busy()" [disabled]="!!form.invalid">Zapisz reguły</button>
        </div>
      </form>
    }
  </main>`,
})
export class RulesPage {
  readonly ctx = inject(StoreContext);
  private api = inject(FulfilmentApi);
  private toast = inject(ToastService);
  rules = signal<Rules | null>(null);
  error = signal('');
  busy = signal(false);
  amount = 0;
  constructor() {
    void this.load();
  }
  async load() {
    this.error.set('');
    try {
      const r = await firstValueFrom(this.api.rules(this.ctx.tenantId()));
      this.amount = r.vipMinor / 100;
      this.rules.set(r);
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    }
  }
  async save(r: Rules) {
    if (this.busy()) return;
    if (!Number.isInteger(r.staleDays) || !Number.isInteger(r.reminderHours)) {
      this.error.set('Podaj pełne godziny i dni.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      this.rules.set(await firstValueFrom(this.api.save(this.ctx.tenantId(), { ...r, vipMinor: Math.round(this.amount * 100) })));
      this.toast.success('Zapisano reguły.');
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
