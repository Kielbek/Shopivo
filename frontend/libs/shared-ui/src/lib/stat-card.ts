import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { IconName, icons } from './icons';

export type StatTone = 'coral' | 'violet' | 'orange' | 'blue' | 'green';

/**
 * Compact KPI card: quiet label, large value and optional change vs. previous period.
 * `icon` and `tone` are kept for API compatibility but no longer rendered — the number is the focus.
 * `value === null` renders an explicit "no data" state instead of a made-up number.
 */
@Component({
  selector: 'sv-stat-card',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sv-card flex flex-col gap-0.5 px-4 py-3.5 sm:px-5' },
  template: `
    <p class="[overflow-wrap:anywhere] text-[12.5px] font-medium text-ink-muted">{{ label() }}</p>
    <div class="min-w-0">
      @if (loading()) {
        <span class="sv-shimmer mt-1.5 block h-5 w-20 max-w-full rounded-[5px]" aria-hidden="true"></span><span class="sr-only">Wczytywanie…</span>
      } @else if (value() !== null) {
        <p class="mt-0.5 [overflow-wrap:anywhere] text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink tabular-nums">{{ value() }}</p>
      } @else {
        <p class="mt-0.5 text-[22px] font-semibold leading-tight text-[#C2C6BF]" aria-label="Brak danych">—</p>
      }
      @if (loading()) {
        <span class="sv-shimmer mt-2 block h-3 w-28 max-w-full rounded-[4px]" aria-hidden="true"></span>
      } @else if (change() !== null && change() !== undefined) {
        <p class="mt-1 flex items-center gap-1 text-[12px]">
          <span class="inline-flex items-center font-medium" [class.text-success-ink]="change()! >= 0" [class.text-danger-ink]="change()! < 0">
            <svg [lucideIcon]="change()! >= 0 ? ICONS.arrowUp : ICONS.arrowDown" [size]="14" />
            {{ formattedChange() }}
          </span>
          @if (comparison()) {<span class="text-ink-muted">{{ comparison() }}</span>}
        </p>
      } @else if (caption()) {
        <p class="mt-1 [overflow-wrap:anywhere] text-[12px] text-ink-muted">{{ caption() }}</p>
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

  protected readonly formattedChange = computed(() => {
    const c = this.change() ?? 0;
    return `${c >= 0 ? '+' : ''}${c.toLocaleString('pl-PL', { maximumFractionDigits: 1 })}%`;
  });
}
