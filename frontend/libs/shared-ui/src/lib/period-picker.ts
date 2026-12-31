import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { icons } from './icons';

export type PeriodCompare = 'previous' | 'year' | 'none';

/** A period of calendar days (Polish time, "YYYY-MM-DD", both ends included) and what it is compared with. */
export interface PeriodValue {
  from: string;
  to: string;
  compare: PeriodCompare;
  /** Preset the period came from (kept relative, e.g. "last 30 days" moves with the calendar). */
  preset?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parse = (s: string) => new Date(s + 'T00:00:00Z');
export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
};
export const daysBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000) + 1;

/** Today in Poland. */
export function todayPl(now = new Date(), timeZone = 'Europe/Warsaw'): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return `${p['year']}-${p['month']}-${p['day']}`;
}

export interface PeriodPreset { id: string; label: string; range: (today: string) => { from: string; to: string } }

export const PERIOD_PRESETS: PeriodPreset[] = [
  { id: 'today', label: 'Dziś', range: (t) => ({ from: t, to: t }) },
  { id: 'yesterday', label: 'Wczoraj', range: (t) => ({ from: addDays(t, -1), to: addDays(t, -1) }) },
  { id: '7d', label: 'Ostatnie 7 dni', range: (t) => ({ from: addDays(t, -6), to: t }) },
  { id: '30d', label: 'Ostatnie 30 dni', range: (t) => ({ from: addDays(t, -29), to: t }) },
  { id: '90d', label: 'Ostatnie 90 dni', range: (t) => ({ from: addDays(t, -89), to: t }) },
  { id: 'month', label: 'Ten miesiąc', range: (t) => ({ from: t.slice(0, 8) + '01', to: t }) },
  { id: 'last-month', label: 'Poprzedni miesiąc', range: (t) => {
    const first = t.slice(0, 8) + '01';
    const end = addDays(first, -1);
    return { from: end.slice(0, 8) + '01', to: end };
  } },
  { id: 'year', label: 'Ten rok', range: (t) => ({ from: t.slice(0, 4) + '-01-01', to: t }) },
  { id: 'last-year', label: 'Poprzedni rok', range: (t) => {
    const y = Number(t.slice(0, 4)) - 1;
    return { from: `${y}-01-01`, to: `${y}-12-31` };
  } },
];

/** The period a value is compared with: the same number of days right before, or the same dates a year earlier. */
export function comparePeriod(v: PeriodValue): { from: string; to: string } | null {
  if (v.compare === 'none') return null;
  if (v.compare === 'year') {
    const back = (s: string) => {
      const d = parse(s);
      d.setUTCFullYear(d.getUTCFullYear() - 1);
      return toIso(d);
    };
    return { from: back(v.from), to: back(v.to) };
  }
  const n = daysBetween(v.from, v.to);
  return { from: addDays(v.from, -n), to: addDays(v.from, -1) };
}

/** A preset value moved to today (presets stay relative between visits). */
export function refreshPeriod(v: PeriodValue, today = todayPl()): PeriodValue {
  const p = PERIOD_PRESETS.find((x) => x.id === v.preset);
  return p ? { ...v, ...p.range(today) } : v;
}

const SHORT = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const LONG = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const MONTH = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', month: 'long', year: 'numeric' });

/** "1 lis – 29 lis 2026", "29 lis 2026", "28 gru 2025 – 3 sty 2026". */
export function periodLabel(from: string, to: string): string {
  if (from === to) return LONG.format(parse(from));
  return from.slice(0, 4) === to.slice(0, 4) ? `${SHORT.format(parse(from))} – ${LONG.format(parse(to))}` : `${LONG.format(parse(from))} – ${LONG.format(parse(to))}`;
}

const MAX_DAYS = 731;

/**
 * Period picker of reports: ready ranges (today, last 30 days, last month…), any range picked on a calendar or typed,
 * and the comparison (previous period, the same dates a year earlier, none). Applies on "Zastosuj".
 */
@Component({
  selector: 'sv-period-picker',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative inline-block', '(document:pointerdown)': 'outside($event)', '(document:keydown.escape)': 'open.set(false)' },
  template: `
    <button type="button" class="flex h-9 max-w-full items-center gap-2 rounded-full border border-field-line bg-card px-4 text-left text-[13.5px] shadow-[0_1px_0_rgba(15,18,16,0.05)] transition-colors hover:border-field-hover hover:bg-hover"
      [attr.aria-expanded]="open()" aria-haspopup="dialog" (click)="toggle()"
      [attr.title]="compareRange() ? 'Porównanie z: ' + label(compareRange()!.from, compareRange()!.to) : null">
      <svg [lucideIcon]="icons.calendar" [size]="15" class="shrink-0 text-ink-soft" />
      <span class="truncate font-medium text-ink">{{ presetLabel() ?? label(value().from, value().to) }}</span>
      @if (compareRange(); as c) {<span class="sr-only">, porównanie z: {{ label(c.from, c.to) }}</span>}
      <svg [lucideIcon]="icons.chevronDown" [size]="15" class="shrink-0 text-ink-muted" />
    </button>

    @if (open()) {
      <div class="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-[var(--radius-card)] bg-card shadow-[var(--shadow-pop)] sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-11 sm:w-[640px] sm:max-w-[calc(100vw-32px)] sm:rounded-[12]"
        role="dialog" aria-label="Wybierz okres">
        <div class="grid sm:grid-cols-[180px_minmax(0,1fr)]">
          <ul class="flex gap-1 overflow-x-auto border-b border-line p-2 sm:block sm:space-y-0.5 sm:border-b-0 sm:border-r" aria-label="Gotowe okresy">
            @for (p of presets; track p.id) {
              <li class="shrink-0"><button type="button" class="w-full whitespace-nowrap rounded-[8px] px-3 py-1.5 text-left text-[13px]"
                [class]="draft().preset === p.id ? 'bg-ink font-medium text-card' : 'text-ink-soft hover:bg-hover hover:text-ink'" (click)="pickPreset(p)">{{ p.label }}</button></li>
            }
          </ul>
          <div class="p-4">
            <div class="grid grid-cols-2 gap-2">
              <label class="grid gap-1 text-[12px] font-medium text-ink-soft">Od
                <input type="date" class="sv-input !h-9" [max]="today" [value]="draft().from" (change)="typed('from', $any($event.target).value)" /></label>
              <label class="grid gap-1 text-[12px] font-medium text-ink-soft">Do
                <input type="date" class="sv-input !h-9" [max]="today" [value]="draft().to" (change)="typed('to', $any($event.target).value)" /></label>
            </div>

            <div class="mt-3 flex items-center justify-between">
              <button type="button" class="grid size-8 place-items-center rounded-[8px] text-ink-soft hover:bg-hover" aria-label="Poprzedni miesiąc" (click)="shift(-1)">
                <svg [lucideIcon]="icons.chevronLeft" [size]="16" /></button>
              <span class="text-[13px] font-semibold capitalize text-ink">{{ monthLabel() }}</span>
              <button type="button" class="grid size-8 place-items-center rounded-[8px] text-ink-soft hover:bg-hover disabled:opacity-30" aria-label="Następny miesiąc"
                [disabled]="month() >= today.slice(0, 7)" (click)="shift(1)"><svg [lucideIcon]="icons.chevronRight" [size]="16" /></button>
            </div>
            <div class="mt-1 grid grid-cols-7 text-center text-[11px] font-medium text-ink-muted" aria-hidden="true">
              @for (d of weekdays; track d) {<span class="py-1">{{ d }}</span>}
            </div>
            <div class="grid grid-cols-7" role="grid" [attr.aria-label]="monthLabel()">
              @for (c of cells(); track $index) {
                @if (c) {
                  @let inRange = c >= draft().from && c <= (picking() ? draft().from : draft().to);
                  @let edge = c === draft().from || (!picking() && c === draft().to);
                  <button type="button" class="relative h-9 text-[13px] tabular-nums disabled:text-ink-muted/40"
                    [class]="edge ? 'rounded-[8px] bg-ink font-semibold text-card' : inRange ? 'bg-canvas text-ink' : 'rounded-[8px] text-ink hover:bg-hover'"
                    [disabled]="c > today" [attr.aria-pressed]="edge" (click)="pickDay(c)">{{ +c.slice(8) }}</button>
                } @else {<span></span>}
              }
            </div>
            <p class="mt-2 text-[12px] text-ink-muted" aria-live="polite">{{ picking() ? 'Wybierz dzień końca okresu.' : daysText() }}</p>

            <fieldset class="mt-4 border-t border-line pt-3">
              <legend class="mb-2 pt-3 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-muted">Porównaj z</legend>
              <div class="grid gap-1">
                @for (o of compares; track o.id) {
                  <label class="flex cursor-pointer items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-[13px] hover:bg-hover">
                    <input type="radio" name="sv-compare" class="accent-[var(--color-ink)]" [checked]="draft().compare === o.id" (change)="setCompare(o.id)" />
                    <span class="flex-1 text-ink">{{ o.label }}</span>
                    @if (o.id !== 'none') {<span class="text-[12px] tabular-nums text-ink-muted">{{ compareText(o.id) }}</span>}
                  </label>
                }
              </div>
            </fieldset>
            @if (error(); as e) {<p class="mt-2 text-[12px] text-danger-ink" role="alert">{{ e }}</p>}
            <div class="mt-4 flex justify-end gap-2">
              <button type="button" class="h-9 rounded-[10px] px-4 text-[13px] font-medium text-ink-soft hover:bg-hover" (click)="open.set(false)">Anuluj</button>
              <button type="button" class="h-9 rounded-[10px] bg-ink px-4 text-[13px] font-semibold text-card hover:bg-ink/90 disabled:opacity-50" [disabled]="picking()" (click)="apply()">Zastosuj</button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class PeriodPickerComponent {
  readonly value = input.required<PeriodValue>();
  readonly valueChange = output<PeriodValue>();

  protected readonly icons = icons;
  protected readonly presets = PERIOD_PRESETS;
  readonly timeZone = input('Europe/Warsaw');
  protected get today(): string { return todayPl(new Date(), this.timeZone()); }
  protected readonly weekdays = ['pn', 'wt', 'śr', 'cz', 'pt', 'so', 'nd'];
  protected readonly compares: { id: PeriodCompare; label: string }[] = [
    { id: 'previous', label: 'Poprzedni okres' }, { id: 'year', label: 'Ten sam okres rok wcześniej' }, { id: 'none', label: 'Bez porównania' },
  ];
  protected readonly open = signal(false);
  protected readonly draft = signal<PeriodValue>({ from: '', to: '', compare: 'previous' });
  /** The first day is picked, waiting for the last one. */
  protected readonly picking = signal(false);
  protected readonly month = signal('');
  protected readonly error = signal<string | null>(null);
  private readonly host = inject(ElementRef<HTMLElement>);

  protected readonly presetLabel = computed(() => PERIOD_PRESETS.find((p) => p.id === this.value().preset)?.label ?? null);
  protected readonly compareRange = computed(() => comparePeriod(this.value()));
  protected readonly monthLabel = computed(() => (this.month() ? MONTH.format(parse(this.month() + '-01')) : ''));
  protected readonly cells = computed(() => {
    const m = this.month();
    if (!m) return [];
    const first = parse(m + '-01');
    const lead = (first.getUTCDay() + 6) % 7;
    const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return [...Array<string | null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${m}-${pad(i + 1)}`)];
  });
  protected readonly daysText = computed(() => {
    const n = daysBetween(this.draft().from, this.draft().to);
    return n === 1 ? '1 dzień' : `${n} dni`;
  });

  protected label(from: string, to: string): string {
    return periodLabel(from, to);
  }

  protected compareText(c: PeriodCompare): string {
    const r = comparePeriod({ ...this.draft(), compare: c });
    return r ? periodLabel(r.from, r.to) : '';
  }

  protected toggle(): void {
    if (this.open()) {
      this.open.set(false);
      return;
    }
    this.draft.set({ ...this.value() });
    this.month.set(this.value().to.slice(0, 7));
    this.picking.set(false);
    this.error.set(null);
    this.open.set(true);
  }

  protected outside(e: PointerEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.open.set(false);
  }

  protected pickPreset(p: PeriodPreset): void {
    const r = p.range(this.today);
    this.draft.update((d) => ({ ...d, ...r, preset: p.id }));
    this.month.set(r.to.slice(0, 7));
    this.picking.set(false);
    this.error.set(null);
  }

  protected pickDay(day: string): void {
    this.error.set(null);
    if (!this.picking()) {
      this.draft.update((d) => ({ ...d, from: day, to: day, preset: undefined }));
      this.picking.set(true);
      return;
    }
    const from = this.draft().from;
    this.draft.update((d) => ({ ...d, from: day < from ? day : from, to: day < from ? from : day, preset: undefined }));
    this.picking.set(false);
  }

  protected typed(which: 'from' | 'to', v: string): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
    this.picking.set(false);
    this.draft.update((d) => ({ ...d, [which]: v, preset: undefined }));
    this.month.set(v.slice(0, 7));
  }

  protected setCompare(c: PeriodCompare): void {
    this.draft.update((d) => ({ ...d, compare: c }));
  }

  protected shift(n: number): void {
    const d = parse(this.month() + '-01');
    d.setUTCMonth(d.getUTCMonth() + n);
    this.month.set(toIso(d).slice(0, 7));
  }

  protected apply(): void {
    const d = this.draft();
    if (!d.from || !d.to || d.to < d.from) {
      this.error.set('Wybierz początek i koniec okresu.');
      return;
    }
    if (d.to > this.today) {
      this.error.set('Okres nie może kończyć się w przyszłości.');
      return;
    }
    if (daysBetween(d.from, d.to) > MAX_DAYS) {
      this.error.set('Okres może mieć najwyżej dwa lata.');
      return;
    }
    this.valueChange.emit(d);
    this.open.set(false);
  }
}
