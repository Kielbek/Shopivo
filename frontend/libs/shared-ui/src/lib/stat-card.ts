import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { IconName, icons } from './icons';

export type StatTone = 'coral' | 'violet' | 'orange' | 'blue' | 'green';

/** Vivid icon tiles: saturated icon on a soft tint of the same hue (green, yellow, red, blue, amber). */
const TONES: Record<StatTone, { bg: string; fg: string }> = {
  coral: { bg: '#FEE2E2', fg: '#DC2626' },
  violet: { bg: '#FFEDD5', fg: '#EA580C' },
  orange: { bg: '#FEF3C7', fg: '#CA8A04' },
  blue: { bg: '#DBEAFE', fg: '#2563EB' },
  green: { bg: '#DCFCE7', fg: '#16A34A' },
};

/**
 * Compact KPI card: label with a coloured icon tile, large value and optional change vs. previous period.
 * `tone` colours only the icon tile, so the number stays the focus.
 * `value === null` renders an explicit "no data" state instead of a made-up number.
 */
@Component({
  selector: 'sv-stat-card',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sv-card flex flex-col gap-2 p-4 sm:px-5 sm:py-4' },
  template: `
    <div class="flex items-center justify-between gap-3">
      <p class="truncate text-[13px] font-medium text-ink-soft">{{ label() }}</p>
      <span class="flex size-8 shrink-0 items-center justify-center rounded-[9px]" [style.background]="color().bg" [style.color]="color().fg">
        <svg [lucideIcon]="ICONS[icon()]" [size]="16" [strokeWidth]="2" />
      </span>
    </div>
    <div class="min-w-0">
      @if (loading()) {
        <span class="sv-shimmer mt-1.5 block h-5 w-20 rounded-[5px]" aria-hidden="true"></span><span class="sr-only">Wczytywanie…</span>
      } @else if (value() !== null) {
        <p class="mt-0.5 truncate text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink tabular-nums">{{ value() }}</p>
      } @else {
        <p class="mt-0.5 text-[24px] font-semibold leading-tight text-[#C2C6BF]" aria-label="Brak danych">—</p>
      }
      @if (loading()) {
        <span class="sv-shimmer mt-2 block h-3 w-28 rounded-[4px]" aria-hidden="true"></span>
      } @else if (change() !== null && change() !== undefined) {
        <p class="mt-1 flex items-center gap-1 text-[12px]">
          <span class="inline-flex items-center font-medium" [class.text-success-ink]="change()! >= 0" [class.text-danger-ink]="change()! < 0">
            <svg [lucideIcon]="change()! >= 0 ? ICONS.arrowUp : ICONS.arrowDown" [size]="14" />
            {{ formattedChange() }}
          </span>
          @if (comparison()) {<span class="text-ink-muted">{{ comparison() }}</span>}
        </p>
      } @else if (caption()) {
        <p class="mt-1 truncate text-[12px] text-ink-muted">{{ caption() }}</p>
      }
    </div>
  `,
})
export class StatCardComponent {
  protected readonly ICONS = icons;
  readonly label = input.required<string>();
  readonly value = input.required<string | null>();
  /** Shows a shimmering placeholder instead of the value. */
  readonly loading = input(false);
  readonly icon = input.required<IconName>();
  readonly tone = input<StatTone>('blue');
  /** Percentage change vs. previous period, e.g. 12.5 or -3. */
  readonly change = input<number | null>();
  readonly comparison = input<string>();
  readonly caption = input<string>();

  protected readonly color = computed(() => TONES[this.tone()]);
  protected readonly formattedChange = computed(() => {
    const c = this.change() ?? 0;
    return `${c >= 0 ? '+' : ''}${c.toLocaleString('pl-PL', { maximumFractionDigits: 1 })}%`;
  });
}
