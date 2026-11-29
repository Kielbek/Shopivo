import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * A colour of the template: a swatch (the browser's colour picker), the hex code to type or paste, and "Szablonu" to go
 * back to the template's own colour. An empty value means the template's colour, shown as `fallback`.
 */
@Component({
  selector: 'sv-color-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-center gap-2' },
  template: `
    <label class="relative size-9 shrink-0 cursor-pointer overflow-hidden rounded-[8px] border border-line-strong shadow-[inset_0_0_0_1px_rgba(255,255,255,0.4)]"
      [style.background]="value() || fallback() || '#ffffff'" [title]="label()">
      <input type="color" class="absolute inset-0 size-full cursor-pointer opacity-0" [attr.id]="inputId()" [attr.aria-label]="label()" [disabled]="disabled()"
        [value]="value() || fallback() || '#000000'" (input)="changed($any($event.target).value)" />
    </label>
    <input class="sv-input !h-9 w-[104px] font-mono !text-[12.5px] uppercase" maxlength="7" spellcheck="false" [disabled]="disabled()"
      [attr.aria-label]="label() + ' — kod koloru'" [value]="value()" [placeholder]="(fallback() || '').toUpperCase()"
      (change)="typed($any($event.target))" />
    @if (value()) {
      <button type="button" class="text-[12px] font-medium text-ink-soft hover:text-ink hover:underline" [disabled]="disabled()" (click)="changed('')"
        title="Wróć do koloru szablonu">Szablonu</button>
    } @else {
      <span class="text-[12px] text-ink-muted">kolor szablonu</span>
    }
  `,
})
export class ColorFieldComponent {
  readonly value = input<string>('');
  /** The template's colour shown while the value is empty. */
  readonly fallback = input<string | null>(null);
  readonly label = input('Kolor');
  readonly inputId = input<string | null>(null);
  readonly disabled = input(false);
  readonly valueChange = output<string>();

  protected changed(v: string): void {
    this.valueChange.emit(v ? v.toLowerCase() : '');
  }

  protected typed(el: HTMLInputElement): void {
    let v = el.value.trim();
    if (v && !v.startsWith('#')) v = '#' + v;
    if (!v) return this.changed('');
    if (HEX.test(v)) this.changed(v);
    else el.value = this.value();
  }
}
