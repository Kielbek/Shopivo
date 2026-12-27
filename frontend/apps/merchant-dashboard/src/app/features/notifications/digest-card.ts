import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ApiError, DigestFrequency, DigestsApi } from '@shopivo/api-client';
import { ButtonComponent, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

const OPTIONS: { id: DigestFrequency; label: string; hint: string }[] = [
  { id: 'OFF', label: 'Wyłączone', hint: 'Nie wysyłamy podsumowań' },
  { id: 'DAILY', label: 'Codziennie', hint: 'O 7:00, o poprzednim dniu' },
  { id: 'WEEKLY', label: 'Co tydzień', hint: 'W poniedziałek o 7:00, o ostatnich 7 dniach' },
];
const SECTIONS = { SALES: 'sprzedaż i najlepiej sprzedające się produkty', ORDERS: 'zamówienia do obsługi', STOCK: 'produkty z niskim stanem' };

/** The signed-in member's own summary e-mail for this store. Saved on change. */
@Component({
  selector: 'sv-digest-card',
  imports: [ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sv-card px-5 py-4" aria-labelledby="digest-heading">
      <div class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div class="min-w-0 max-w-md">
          <h2 id="digest-heading" class="text-[15px] font-semibold text-ink">Podsumowanie e-mailem</h2>
          @if (setting.value(); as s) {
            @if (s.sections.length) {
              <p class="mt-1 text-[13px] leading-5 text-ink-muted">{{ contents() }}. Wysyłamy na {{ s.email }}, tylko gdy jest coś do pokazania.</p>
            } @else {
              <p class="mt-1 text-[13px] leading-5 text-ink-muted">Twoja rola w sklepie nie ma dostępu do sprzedaży, zamówień ani magazynu.</p>
            }
          } @else if (setting.error()) {
            <p class="mt-1 text-[13px] text-danger-ink">Nie udało się wczytać ustawienia.</p>
          } @else {
            <p class="mt-1 text-[13px] text-ink-muted">Wczytywanie…</p>
          }
        </div>
        @if (setting.value()?.sections?.length) {
          <div class="flex flex-wrap items-center gap-2">
            <fieldset class="flex flex-wrap gap-1 rounded-[var(--radius-control)] border border-line-strong p-1" [disabled]="saving()">
              <legend class="sr-only">Jak często wysyłać podsumowanie</legend>
              @for (o of options; track o.id) {
                <label class="choice" [title]="o.hint">
                  <input type="radio" name="digest-frequency" class="sr-only" [value]="o.id" [checked]="frequency() === o.id" (change)="choose(o.id)" />
                  <span>{{ o.label }}</span>
                </label>
              }
            </fieldset>
            @if (frequency() !== 'OFF') {
              <button sv-button variant="secondary" size="sm" [loading]="testing()" (click)="sendTest()">Wyślij próbne teraz</button>
            }
          </div>
        }
      </div>
      @if (frequency() !== 'OFF' && setting.value()?.sections?.length) {
        <p class="mt-3 text-[12.5px] text-ink-muted">{{ hint() }} (czas sklepu).</p>
      }
    </section>
  `,
  styles: [`
    .choice { display: block; cursor: pointer; border-radius: calc(var(--radius-control) - 3px); padding: 5px 12px; font-size: 13px; font-weight: 500; color: var(--color-ink-soft); }
    .choice:hover { color: var(--color-ink); background: var(--color-hover); }
    .choice:has(input:checked) { color: var(--color-ink); background: var(--color-chip); }
    .choice:has(input:focus-visible) { outline: 2px solid #2e59ae; outline-offset: 1px; }
  `],
})
export class DigestCard {
  private readonly api = inject(DigestsApi);
  private readonly ctx = inject(StoreContext);
  private readonly toast = inject(ToastService);
  protected readonly options = OPTIONS;

  protected readonly setting = rxResource({
    params: () => ({ t: this.ctx.tenantId() }),
    stream: ({ params }) => this.api.get(params.t),
  });
  protected readonly frequency = computed(() => this.setting.value()?.frequency ?? 'OFF');
  protected readonly saving = signal(false);
  protected readonly testing = signal(false);

  protected readonly contents = computed(() => {
    const parts = (this.setting.value()?.sections ?? []).map((s) => SECTIONS[s]);
    const text = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} i ${parts[parts.length - 1]}` : parts.join('');
    return text.charAt(0).toUpperCase() + text.slice(1);
  });
  protected readonly hint = computed(() => OPTIONS.find((o) => o.id === this.frequency())?.hint ?? '');

  protected async choose(frequency: DigestFrequency): Promise<void> {
    const previous = this.setting.value();
    if (!previous || previous.frequency === frequency) return;
    this.saving.set(true);
    this.setting.set({ ...previous, frequency });
    try {
      this.setting.set(await firstValueFrom(this.api.set(this.ctx.tenantId(), frequency)));
      this.toast.success(frequency === 'OFF' ? 'Podsumowanie wyłączone'
        : `Włączone. Pierwsze przyjdzie ${frequency === 'DAILY' ? 'o najbliższej 7:00' : 'w najbliższy poniedziałek o 7:00'}`);
    } catch (e) {
      this.setting.set(previous);
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }

  protected async sendTest(): Promise<void> {
    const s = this.setting.value();
    if (!s) return;
    this.testing.set(true);
    try {
      await firstValueFrom(this.api.sendTest(this.ctx.tenantId(), s.frequency));
      this.toast.success(`Wysłaliśmy próbne podsumowanie na ${s.email}`);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.testing.set(false);
    }
  }
}
