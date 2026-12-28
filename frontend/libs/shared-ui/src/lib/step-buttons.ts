import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { icons } from './icons';

/**
 * Adds `delta` to a number typed in a field ("79,90", "5", ""), within [min, max]. Keeps the number of decimals the merchant
 * typed (at most 2) and writes decimals with a comma, as the rest of the panel does.
 */
export function stepValue(value: string | number | null | undefined, delta: number, min = 0, max = Number.MAX_SAFE_INTEGER): string {
  const raw = String(value ?? '').replace(/\s/g, '');
  const parsed = Number(raw.replace(',', '.'));
  const base = raw === '' || !Number.isFinite(parsed) ? 0 : parsed;
  const decimals = Math.min((raw.split(/[.,]/)[1] ?? '').length, 2);
  const next = Math.min(max, Math.max(min, base + delta));
  const text = next.toFixed(decimals);
  return decimals ? text.replace('.', ',') : text;
}

/**
 * Up/down buttons inside the right edge of a number field (the field's wrapper must be `relative`). The field keeps the
 * keyboard: the buttons are skipped by Tab, and ↑/↓ in the field do the same.
 */
@Component({
  selector: 'sv-step-buttons',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'absolute inset-y-[3px] right-[3px] flex w-[22px] flex-col overflow-hidden rounded-r-[8px] border-l border-line' },
  template: `
    <button type="button" tabindex="-1" [attr.aria-label]="'Zwiększ: ' + label()" [disabled]="disabled()" (mousedown)="$event.preventDefault()"
      (click)="step.emit(1)" class="flex flex-1 items-center justify-center text-ink-muted transition-colors hover:bg-chip hover:text-ink disabled:opacity-40">
      <svg [lucideIcon]="icons.chevronUp" [size]="12" [strokeWidth]="2.2" /></button>
    <button type="button" tabindex="-1" [attr.aria-label]="'Zmniejsz: ' + label()" [disabled]="disabled()" (mousedown)="$event.preventDefault()"
      (click)="step.emit(-1)" class="flex flex-1 items-center justify-center border-t border-line text-ink-muted transition-colors hover:bg-chip hover:text-ink disabled:opacity-40">
      <svg [lucideIcon]="icons.chevronDown" [size]="12" [strokeWidth]="2.2" /></button>
  `,
})
export class StepButtonsComponent {
  readonly label = input.required<string>();
  readonly disabled = input(false);
  readonly step = output<number>();
  protected readonly icons = icons;
}
