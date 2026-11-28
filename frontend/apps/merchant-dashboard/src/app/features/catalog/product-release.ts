import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Drop of a product as edited here: Polish local date and time (what the merchant means), and the mode before it. */
export interface ReleaseDraft { on: boolean; date: string; time: string; preview: boolean; }

const ZONE = 'Europe/Warsaw';
const parts = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const LABEL = new Intl.DateTimeFormat('pl-PL', { timeZone: ZONE, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/** An instant → Polish local "YYYY-MM-DD" and "HH:mm". */
export function toWarsaw(iso: string | Date): { date: string; time: string } {
  const p = Object.fromEntries(parts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { date: `${p['year']}-${p['month']}-${p['day']}`, time: `${p['hour']}:${p['minute']}` };
}

/** Polish local date and time → the instant (summer time included). */
export function fromWarsaw(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const naive = Date.UTC(y, mo - 1, d, h, mi);
  const offset = (at: number) => {
    const w = toWarsaw(new Date(at));
    const [wy, wmo, wd] = w.date.split('-').map(Number);
    const [wh, wmi] = w.time.split(':').map(Number);
    return Date.UTC(wy, wmo - 1, wd, wh, wmi) - at;
  };
  let utc = naive - offset(naive);
  utc = naive - offset(utc);
  return new Date(utc);
}

/** "za 3 dni i 4 godz." / "za 25 min" */
export function timeLeft(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), min = m % 60;
  if (d > 0) return `za ${d} ${d === 1 ? 'dzień' : 'dni'}${h ? ` i ${h} godz.` : ''}`;
  if (h > 0) return `za ${h} godz.${min ? ` ${min} min` : ''}`;
  return `za ${min} min`;
}

/**
 * "Premiera (drop)": the product goes on sale at a set moment. Off by default; switching it on unfolds the date, quick
 * picks and what customers see before the release. The server enforces the time, so a countdown can't be bypassed.
 */
@Component({
  selector: 'sv-product-release',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="flex cursor-pointer items-start gap-3">
      <input type="checkbox" role="switch" class="sv-switch mt-0.5" name="release-on" [disabled]="disabled()"
        [ngModel]="value().on" (ngModelChange)="toggle($event)" />
      <span>
        <span class="block text-[13.5px] font-semibold text-ink">Zaplanuj premierę</span>
        <span class="block text-[12.5px] leading-snug text-ink-soft">Sprzedaż ruszy o wybranej godzinie. Wcześniej nikt nie kupi produktu — pilnuje tego serwer, nie tylko licznik.</span>
      </span>
    </label>

    @if (value().on) {
      <div class="mt-4 space-y-4 border-t border-line pt-4">
        <div class="grid grid-cols-[1fr_auto] gap-2">
          <label class="grid gap-1 text-[12px] font-medium text-ink-soft" for="r-date">Dzień
            <input id="r-date" name="release-date" type="date" class="sv-input" [min]="today" [disabled]="disabled()"
              [ngModel]="value().date" (ngModelChange)="patch({ date: $event })" /></label>
          <label class="grid gap-1 text-[12px] font-medium text-ink-soft" for="r-time">Godzina
            <input id="r-time" name="release-time" type="time" class="sv-input w-[7.5rem]" step="300" [disabled]="disabled()"
              [ngModel]="value().time" (ngModelChange)="patch({ time: $event })" /></label>
        </div>
        <div class="flex flex-wrap gap-1.5" role="group" aria-label="Szybki wybór">
          @for (q of quick; track q.label) {
            <button type="button" class="rounded-full border border-line px-2.5 py-1 text-[12px] font-medium text-ink-soft hover:border-ink hover:text-ink disabled:opacity-50"
              [disabled]="disabled()" (click)="pick(q.at())">{{ q.label }}</button>
          }
        </div>

        <fieldset class="space-y-2">
          <legend class="mb-1.5 text-[12px] font-medium text-ink-soft">Przed premierą</legend>
          @for (m of modes; track m.preview) {
            <label class="flex cursor-pointer gap-3 rounded-[10px] border p-3 transition-colors"
              [class]="value().preview === m.preview ? 'border-ink bg-canvas' : 'border-line hover:border-ink-muted'">
              <input type="radio" name="release-mode" class="mt-0.5" [value]="m.preview" [disabled]="disabled()"
                [ngModel]="value().preview" (ngModelChange)="patch({ preview: m.preview })" />
              <span><span class="block text-[13px] font-semibold text-ink">{{ m.title }}</span>
                <span class="block text-[12px] leading-snug text-ink-soft">{{ m.text }}</span></span>
            </label>
          }
        </fieldset>

        @if (when(); as w) {
          <p class="rounded-[10px] px-3 py-2.5 text-[12.5px] leading-snug" [class]="w.past ? 'bg-warning-soft text-warning-ink' : 'bg-success-soft text-success-ink'" role="status">
            @if (w.past) {Ta godzina już minęła{{ w.saved ? ' — produkt jest w sprzedaży.' : '. Wybierz późniejszą.' }}}
            @else {Sprzedaż ruszy <b>{{ w.label }}</b> (czas polski) — {{ w.left }}.}
          </p>
        } @else {
          <p class="text-[12.5px] text-danger-ink" role="alert">Wybierz dzień i godzinę premiery.</p>
        }
        @if (status() !== 'ACTIVE') {
          <p class="text-[12px] leading-snug text-ink-soft">Ustaw status „Aktywny” — premiera dotyczy produktów w sprzedaży. Licznik i zapowiedź pojawią się po zapisaniu.</p>
        }
      </div>
    }
  `,
})
export class ProductReleaseComponent {
  readonly value = model.required<ReleaseDraft>();
  readonly status = input<string>('DRAFT');
  readonly disabled = input(false);
  /** Release time as saved on the server (a past one may stay). */
  readonly saved = input<string | null>(null);

  private readonly now = signal(Date.now());
  protected readonly today = toWarsaw(new Date()).date;

  protected readonly modes = [
    { preview: true, title: 'Zapowiedź z odliczaniem', text: 'Produkt jest widoczny w sklepie z licznikiem do premiery. Przycisk „Do koszyka” pojawi się o czasie.' },
    { preview: false, title: 'Ukryty do premiery', text: 'Produktu nie ma w sklepie ani w wyszukiwarce — pojawi się dokładnie o czasie premiery.' },
  ];

  protected readonly quick = [
    { label: 'Jutro 20:00', at: () => this.dayAt(1, '20:00') },
    { label: 'Piątek 20:00', at: () => this.weekday(5, '20:00') },
    { label: 'Sobota 10:00', at: () => this.weekday(6, '10:00') },
    { label: 'Za tydzień', at: () => this.dayAt(7, toWarsaw(new Date()).time) },
  ];

  protected readonly when = computed(() => {
    const v = this.value();
    const at = fromWarsaw(v.date, v.time);
    if (!at) return null;
    const ms = at.getTime() - this.now();
    const savedAt = this.saved();
    return { label: LABEL.format(at), left: timeLeft(ms), past: ms <= 0, saved: !!savedAt && new Date(savedAt).getTime() === at.getTime() };
  });

  protected toggle(on: boolean): void {
    const v = this.value();
    this.now.set(Date.now());
    // First switch-on suggests tomorrow 20:00 — the usual drop hour
    if (on && !v.date) this.value.set({ ...v, on, ...this.dayAt(1, '20:00') });
    else this.value.set({ ...v, on });
  }

  protected patch(p: Partial<ReleaseDraft>): void {
    this.now.set(Date.now());
    this.value.set({ ...this.value(), ...p });
  }

  protected pick(at: { date: string; time: string }): void {
    this.patch(at);
  }

  private dayAt(days: number, time: string): { date: string; time: string } {
    const d = new Date(Date.now() + days * 86_400_000);
    return { date: toWarsaw(d).date, time };
  }

  /** The next given weekday (1 = Monday … 6 = Saturday, 0 = Sunday) at a time; today if that time is still ahead. */
  private weekday(day: number, time: string): { date: string; time: string } {
    for (let i = 0; i < 8; i++) {
      const d = new Date(Date.now() + i * 86_400_000);
      const w = toWarsaw(d).date;
      const dow = new Date(w + 'T12:00:00Z').getUTCDay();
      const at = fromWarsaw(w, time);
      if (dow === day && at && at.getTime() > Date.now()) return { date: w, time };
    }
    return this.dayAt(7, time);
  }
}
