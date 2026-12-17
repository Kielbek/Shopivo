import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'tonal' | 'danger' | 'ghost' | 'soft';

const BASE =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[8px] font-semibold ' +
  'transition-[background-color,border-color,color,box-shadow] duration-150 focus-visible:outline-2 ' +
  'focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0';

const VARIANTS: Record<ButtonVariant, string> = {
  /** Default action: night fill. */
  primary: 'bg-primary-strong text-white shadow-[0_1px_2px_rgba(31,48,74,0.14)] hover:bg-primary-deep focus-visible:outline-primary disabled:bg-[#E0E5EC] disabled:text-[#64748B] disabled:opacity-100 disabled:shadow-none',
  /** The one key action of a screen (publish, create): neon fill, night text. */
  accent: 'bg-neon text-on-neon shadow-[inset_0_-1px_0_rgba(15,18,16,0.12)] hover:bg-neon-deep focus-visible:outline-night disabled:bg-[#E0E5EC] disabled:text-[#64748B] disabled:opacity-100 disabled:shadow-none',
  secondary: 'border border-[#CBD3DF] bg-card text-ink shadow-[0_1px_0_rgba(15,18,16,0.05)] hover:bg-hover hover:border-[#A1AEC1]',
  /** Small in-section action (grey pill), e.g. „Dodaj” next to a section title. */
  tonal: 'bg-[#E8EDF4] text-ink hover:bg-[#DCE5F0]',
  soft: 'bg-primary-soft text-primary-strong hover:bg-primary-ring',
  danger: 'bg-danger-ink text-white hover:bg-[#9E262B] focus-visible:outline-danger-ink',
  ghost: 'text-ink-soft hover:bg-hover hover:text-ink',
};

const SIZES = {
  sm: 'h-9 px-3 text-[13px]',
  md: 'h-10 px-4 text-[13.5px]',
  lg: 'h-11 px-5 text-[14px]',
  icon: 'size-10 p-0',
};

/** `<button sv-button variant="primary" [loading]="saving()">Zapisz</button>` */
@Component({
  selector: 'button[sv-button], a[sv-button]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'classes()',
    '[attr.aria-busy]': 'loading() || null',
    '[class.sv-btn-busy]': 'loading()',
    '[attr.disabled]': 'loading() || disabled() ? "" : null',
  },
  template: `<ng-content />@if (loading()) {<span class="sr-only">Proszę czekać…</span>}`,
})
export class ButtonComponent {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<keyof typeof SIZES>('md');
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly block = input(false);

  protected readonly classes = computed(
    () => `${BASE} ${VARIANTS[this.variant()]} ${SIZES[this.size()]} ${this.block() ? 'w-full' : ''}`,
  );
}
