import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ShippingDefaults } from '@shopivo/shared-models';
import { FieldComponent, SelectComponent, SelectOption } from '@shopivo/shared-ui';

export const LOCKER_SIZES: SelectOption[] = [
  { value: 'small', label: 'A — mała (8 × 38 × 64 cm)' },
  { value: 'medium', label: 'B — średnia (19 × 38 × 64 cm)' },
  { value: 'large', label: 'C — duża (41 × 38 × 64 cm)' },
];
export const SENDING_OPTIONS: SelectOption[] = [
  { value: 'PARCEL_LOCKER', label: 'Nadam w paczkomacie' },
  { value: 'COURIER_PICKUP', label: 'Odbiór przez kuriera' },
];

/** What is wrong with a parcel before it goes to the server (same limits as the backend); null when fine. */
export function parcelError(p: ShippingDefaults): string | null {
  if (!(p.weightGrams >= 1 && p.weightGrams <= 30_000)) return 'Podaj wagę paczki (do 30 kg).';
  if ([p.lengthMm, p.widthMm, p.heightMm].some((d) => !(d >= 10 && d <= 3000))) return 'Podaj wymiary paczki: od 1 do 300 cm.';
  return null;
}

function num(v: string): number {
  const n = Number(String(v).replace(',', '.').trim());
  return Number.isFinite(n) ? n : 0;
}

/** The parcel: locker size for parcel-locker orders, weight and dimensions for courier ones, how it is handed over. */
@Component({
  selector: 'sv-parcel-fields',
  imports: [FormsModule, FieldComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-4 sm:grid-cols-2">
      <sv-field label="Paczkomat: gabaryt" [for]="id() + '-tpl'" hint="Dla zamówień z dostawą do paczkomatu">
        <sv-select [inputId]="id() + '-tpl'" ariaLabel="Gabaryt paczki do paczkomatu" [options]="sizes"
          [ngModelOptions]="{ standalone: true }" [ngModel]="value().lockerTemplate" (ngModelChange)="patch({ lockerTemplate: $event })" />
      </sv-field>
      <sv-field label="Nadanie" [for]="id() + '-send'">
        <sv-select [inputId]="id() + '-send'" ariaLabel="Sposób nadania" [options]="sending"
          [ngModelOptions]="{ standalone: true }" [ngModel]="value().sendingMethod" (ngModelChange)="patch({ sendingMethod: $event })" />
      </sv-field>
      <sv-field label="Kurier: waga (kg)" [for]="id() + '-w'" hint="Dla zamówień z dostawą kurierem">
        <input [id]="id() + '-w'" [name]="id() + '-w'" class="sv-input" inputmode="decimal" data-decimals="3"
          [value]="fmt(value().weightGrams / 1000)" (change)="patch({ weightGrams: round(num($any($event.target).value) * 1000) })" />
      </sv-field>
      <div class="grid grid-cols-3 gap-2">
        <sv-field label="Dł. (cm)" [for]="id() + '-l'"><input [id]="id() + '-l'" [name]="id() + '-l'" class="sv-input" inputmode="decimal" data-decimals="1"
          [value]="fmt(value().lengthMm / 10)" (change)="patch({ lengthMm: round(num($any($event.target).value) * 10) })" /></sv-field>
        <sv-field label="Szer. (cm)" [for]="id() + '-wd'"><input [id]="id() + '-wd'" [name]="id() + '-wd'" class="sv-input" inputmode="decimal" data-decimals="1"
          [value]="fmt(value().widthMm / 10)" (change)="patch({ widthMm: round(num($any($event.target).value) * 10) })" /></sv-field>
        <sv-field label="Wys. (cm)" [for]="id() + '-h'"><input [id]="id() + '-h'" [name]="id() + '-h'" class="sv-input" inputmode="decimal" data-decimals="1"
          [value]="fmt(value().heightMm / 10)" (change)="patch({ heightMm: round(num($any($event.target).value) * 10) })" /></sv-field>
      </div>
    </div>
  `,
})
export class ParcelFieldsComponent {
  readonly value = model.required<ShippingDefaults>();
  /** Prefix of the field ids (two forms on one page must not share ids). */
  readonly id = input('parcel');
  protected readonly sizes = LOCKER_SIZES;
  protected readonly sending = SENDING_OPTIONS;
  protected readonly num = num;
  protected readonly round = Math.round;
  protected fmt(n: number): string {
    return String(Math.round(n * 1000) / 1000).replace('.', ',');
  }

  protected patch(change: Partial<ShippingDefaults>): void {
    this.value.update((v) => ({ ...v, ...change }));
  }
}
