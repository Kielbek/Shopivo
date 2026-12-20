import { ChangeDetectionStrategy, Component, ElementRef, effect, input, output, viewChild } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { icons } from './icons';

/**
 * Modal on the native <dialog> element (focus trap, Esc and inert background handled by the browser).
 * Controlled through `open`; emits `closed` when dismissed.
 */
@Component({
  selector: 'sv-dialog',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog (close)="closed.emit()" (cancel)="closed.emit()" autofocus tabindex="-1" [style.max-width.px]="width()"
      [class.sv-sheet]="sheet()"
      class="m-auto w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] overflow-hidden rounded-[20px] outline-none border border-line bg-card p-0 text-ink shadow-[var(--shadow-pop)] backdrop:bg-night/40 backdrop:backdrop-blur-[1px]"
      [attr.aria-labelledby]="titleId">
      <!-- Header and actions stay in place; only the content between them scrolls. -->
      <div class="flex max-h-[calc(100dvh-2rem)] flex-col">
      <div class="flex shrink-0 items-start justify-between gap-4 px-4 sm:px-6 pb-2 pt-5">
        <h2 [id]="titleId" class="text-[16px] font-semibold">{{ heading() }}</h2>
        <button type="button" class="-mr-2 -mt-1 rounded-[8px] p-1.5 text-ink-muted hover:bg-hover hover:text-ink"
          (click)="dialog.close()" aria-label="Zamknij">
          <svg [lucideIcon]="close" [size]="18" />
        </button>
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 pb-6 text-[13px] leading-5 text-ink-soft"><ng-content /></div>
      <div class="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line bg-card px-3 sm:px-6 py-4 empty:hidden max-sm:[&_button]:max-w-full max-sm:[&_button]:whitespace-normal max-sm:[&_button]:h-auto max-sm:[&_button]:min-h-9 max-sm:[&_button]:py-1.5 max-sm:[&_button]:px-3">
        <ng-content select="[dialog-actions]" />
      </div>
      </div>
    </dialog>
  `,
  styles: `
    @media (max-width: 639.98px) {
      dialog.sv-sheet { margin: auto 0 0; width: 100%; max-width: none !important; max-height: 92dvh;
        border-radius: 20px 20px 0 0; border-bottom: 0; }
      dialog.sv-sheet > div { max-height: 92dvh; }
      dialog.sv-sheet[open] { animation: sv-sheet-up 0.22s ease-out; }
    }
    @keyframes sv-sheet-up { from { transform: translateY(24px); opacity: 0.6; } }
  `,
})
export class DialogComponent {
  private static counter = 0;
  protected readonly close = icons.close;
  readonly heading = input.required<string>();
  readonly open = input(false);
  /** Maximum width in px (default 440). */
  readonly width = input(440);
  /** On phones, a panel that slides up from the bottom of the screen instead of a centred window. */
  readonly sheet = input(false);
  readonly closed = output<void>();
  protected readonly titleId = `sv-dialog-${++DialogComponent.counter}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      if (this.open() && !el.open) {
        el.showModal();
      } else if (!this.open() && el.open) {
        el.close();
      }
    });
  }
}
