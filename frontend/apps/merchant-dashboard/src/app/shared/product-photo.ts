import { Component, input, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { icons } from '@shopivo/shared-ui';

@Component({
  selector: 'sv-product-photo',
  imports: [LucideDynamicIcon],
  host: { 'aria-hidden': 'true', '[style.width.px]': 'size()', '[style.height.px]': 'size()' },
  styles: `
    :host {
      display: inline-grid;
      place-items: center;
      flex: none;
      overflow: hidden;
      background: white;
      border: 1px solid var(--color-line);
      border-radius: 20%;
      color: var(--color-ink-muted);
      vertical-align: middle;
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
  `,
  template: `
    @if (src() && src() !== failed()) {
      <img [src]="src()" alt="" loading="lazy" (error)="failed.set(src())" />
    } @else {
      <svg [lucideIcon]="icons.products" [size]="size() < 40 ? 15 : 21" />
    }
  `,
})
export class ProductPhoto {
  readonly src = input<string | null>();
  readonly size = input(44);
  protected readonly failed = signal<string | null | undefined>(null);
  protected readonly icons = icons;
}
