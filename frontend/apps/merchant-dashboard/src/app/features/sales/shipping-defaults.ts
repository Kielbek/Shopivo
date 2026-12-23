import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError, ShippingApi } from '@shopivo/api-client';
import { ShippingDefaults } from '@shopivo/shared-models';
import { AlertComponent, ButtonComponent, LoadingComponent, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { ParcelFieldsComponent, parcelError } from './parcel-fields';

/** Settings → Shipping: the default parcel and whether shipments are created by themselves once an order can be sent. */
@Component({
  selector: 'sv-shipping-defaults',
  imports: [FormsModule, AlertComponent, ButtonComponent, LoadingComponent, ParcelFieldsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mt-7" aria-labelledby="parcel-h">
      <h2 id="parcel-h" class="text-[14.5px] font-semibold text-ink">Paczki i etykiety</h2>
      <p class="mt-0.5 max-w-2xl text-[13px] text-ink-soft">Domyślna paczka wypełnia formularz przesyłki w zamówieniu. Używamy jej też,
        gdy na liście zamówień tworzysz przesyłki dla wielu zamówień naraz.</p>
      @if (form(); as f) {
        <form class="sv-card mt-3 p-5" (ngSubmit)="save()">
          <label class="flex items-start gap-2.5">
            <input type="checkbox" role="switch" class="sv-switch mt-0.5" name="auto" [disabled]="!canWrite" aria-describedby="auto-hint"
              [ngModel]="f.autoCreate" (ngModelChange)="patch({ autoCreate: $event })" />
            <span>
              <span class="block text-[13.5px] font-medium text-ink">Twórz przesyłkę automatycznie</span>
              <span id="auto-hint" class="mt-0.5 block text-[12.5px] text-ink-muted">Po opłaceniu zamówienia, a przy płatności za pobraniem od razu po złożeniu.
                Etykieta czeka w zamówieniu. Jeśli przewoźnik odrzuci paczkę, powód zobaczysz w zamówieniu.</span>
            </span>
          </label>
          <fieldset class="mt-5 border-t border-line pt-5" [disabled]="!canWrite">
            <legend class="sr-only">Domyślna paczka</legend>
            <sv-parcel-fields id="def-parcel" [value]="f" (valueChange)="form.set($event)" />
          </fieldset>
          @if (error(); as e) {<sv-alert tone="error" class="mt-4 block">{{ e }}</sv-alert>}
          @if (canWrite) {
            <div class="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <button sv-button type="submit" [disabled]="!dirty()" [loading]="saving()">Zapisz</button>
              @if (dirty()) {<button sv-button type="button" variant="secondary" (click)="discard()">Odrzuć zmiany</button>}
            </div>
          }
        </form>
      } @else if (data.error()) {
        <sv-alert tone="error" class="mt-3 block">Nie udało się wczytać ustawień paczki.</sv-alert>
      } @else {
        <div class="sv-card mt-3 p-5"><sv-loading /></div>
      }
    </section>
  `,
})
export class ShippingDefaultsComponent {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(ShippingApi);
  private readonly toast = inject(ToastService);
  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');

  protected readonly data = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.defaults(params) });
  protected readonly form = signal<ShippingDefaults | null>(null);
  private readonly saved = signal<ShippingDefaults | null>(null);
  private readonly sync = effect(() => {
    const v = this.data.value();
    if (v) untracked(() => {
      this.saved.set(v);
      this.form.set(v);
    });
  });
  readonly dirty = computed(() => !!this.form() && JSON.stringify(this.form()) !== JSON.stringify(this.saved()));
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected patch(change: Partial<ShippingDefaults>): void {
    this.form.update((f) => (f ? { ...f, ...change } : f));
  }

  protected discard(): void {
    this.form.set(this.saved());
    this.error.set(null);
  }

  protected async save(): Promise<void> {
    const f = this.form();
    if (!f) return;
    const invalid = parcelError(f);
    if (invalid) {
      this.error.set(invalid);
      return;
    }
    this.error.set(null);
    this.saving.set(true);
    try {
      const v = await firstValueFrom(this.api.saveDefaults(this.ctx.tenantId(), f));
      this.saved.set(v);
      this.form.set(v);
      this.toast.success(v.autoCreate ? 'Zapisano. Przesyłki będą tworzone automatycznie.' : 'Zapisano domyślną paczkę.');
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }
}
