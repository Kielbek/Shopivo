import { ChangeDetectionStrategy, Component, ElementRef, effect, input, output, signal, viewChild } from '@angular/core';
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
    <dialog #dialog (close)="closed.emit()" (cancel)="closed.emit()" (click)="onBackdrop($event)" autofocus [style.transform]="drag() ? 'translateY(' + drag() + 'px)' : null" tabindex="-1" [style.max-width.px]="width()"
      [class.sv-sheet]="sheet()"
      class="m-auto w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] overflow-hidden rounded-[var(--radius-card)] outline-none border border-line bg-card p-0 text-ink shadow-[var(--shadow-pop)] backdrop:bg-night/40 backdrop:backdrop-blur-[1px]"
      [attr.aria-labelledby]="titleId">
      <!-- Header and actions stay in place; only the content between them scrolls. -->
      <!-- Phones (sheet): a handle to pull the sheet down and close it. A span so the layout rules for the
           dialog's divs do not reach it. -->
      <span class="sv-sheet-handle" aria-hidden="true"
        (pointerdown)="dragStart($event)" (pointermove)="dragMove($event)" (pointerup)="dragEnd()" (pointercancel)="dragEnd()"><i></i></span>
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
      dialog.sv-sheet .sv-sheet-handle { display: flex; }
      dialog.sv-sheet[open] { animation: sv-sheet-up 0.22s ease-out; }
    }
    .sv-sheet-handle { display: none; position: absolute; inset: 0 0 auto; z-index: 1; height: 22px; justify-content: center;
      padding-top: 8px; touch-action: none; cursor: grab; }
    .sv-sheet-handle i { width: 40px; height: 4px; border-radius: 4px; background: var(--color-line-strong); }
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
  /** How far the sheet is pulled down (px) while dragging the handle. */
  protected readonly drag = signal(0);
  protected dragging = false;
  private dragFrom = 0;

  /** A click on the dimmed backdrop (the dialog element itself, outside its content) closes the dialog. */
  protected onBackdrop(event: MouseEvent): void {
    const el = this.dialog().nativeElement;
    if (event.target !== el) return;
    const r = el.getBoundingClientRect();
    const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (!inside) el.close();
  }

  protected dragStart(event: PointerEvent): void {
    this.dragging = true;
    this.dragFrom = event.clientY;
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  protected dragMove(event: PointerEvent): void {
    if (this.dragging) this.drag.set(Math.max(0, event.clientY - this.dragFrom));
  }

  /** Released past a quarter of the sheet (or 120 px): close; otherwise spring back. */
  protected dragEnd(): void {
    if (!this.dragging) return;
    this.dragging = false;
    const el = this.dialog().nativeElement;
    const far = this.drag() > Math.min(120, el.offsetHeight / 4);
    if (!far) {
      el.animate([{ transform: `translateY(${this.drag()}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
      this.drag.set(0);
      return;
    }
    el.close();
    setTimeout(() => this.drag.set(0), 260);
  }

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
