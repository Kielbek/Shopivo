import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { icons } from './icons';

let nextId = 0;

/**
 * A small "?" button that explains a term (e.g. SEO). Opens on hover, keyboard focus or tap; Escape closes it.
 * The text is linked with aria-describedby, so screen readers announce it with the button.
 */
@Component({
  selector: 'sv-info-tip',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Closed bubbles are display:none, so they never widen the page; aria-describedby still reads the hidden text.
  host: { class: 'relative inline-flex align-middle', '(mouseenter)': 'show()', '(mouseleave)': 'hide()', '(document:keydown.escape)': 'hide()' },
  template: `
    <button type="button" class="inline-flex size-5 items-center justify-center rounded-full text-ink-muted transition-colors hover:text-primary
      focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
      [attr.aria-label]="label()" [attr.aria-describedby]="id" [attr.aria-expanded]="open()"
      (focus)="show()" (blur)="hide()" (click)="toggle()">
      <svg [lucideIcon]="icons.question" [size]="15" />
    </button>
    <span role="tooltip" [id]="id"
      class="absolute top-full z-50 mt-1.5 w-[min(300px,calc(100vw-32px))] rounded-[10px] bg-ink px-3 py-2.5 text-left text-[12px] font-normal leading-[18px]
        text-white shadow-lg"
      [class.hidden]="!open()" [style.left.px]="offset()">
      @if (title()) {<span class="mb-1 block font-semibold">{{ title() }}</span>}
      {{ text() }}
    </span>
  `,
})
export class InfoTipComponent {
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly icons = icons;
  protected readonly id = `sv-tip-${++nextId}`;
  readonly text = input.required<string>();
  readonly title = input<string>();
  readonly label = input('Wyjaśnienie');
  protected readonly open = signal(false);
  /** Horizontal shift of the bubble so it always stays 16 px inside the viewport (phones included). */
  protected readonly offset = signal(0);

  protected show(): void {
    const rect = this.host.nativeElement.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 32);
    this.offset.set(Math.min(0, window.innerWidth - 16 - width - rect.left));
    if (!this.open()) this.openedAt = Date.now();
    this.open.set(true);
  }

  private openedAt = 0;

  /** A tap focuses the button (which opens the tip) and then clicks it — that click must not close it again. */
  protected toggle(): void {
    if (this.open() && Date.now() - this.openedAt > 400) this.hide();
    else this.show();
  }

  protected hide(): void {
    this.open.set(false);
  }
}
