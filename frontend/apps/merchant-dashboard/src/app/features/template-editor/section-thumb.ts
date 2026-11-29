import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, signal } from '@angular/core';
import { SafeResourceUrl } from '@angular/platform-browser';

const WIDTH = 1280;

/**
 * A section of the template as a tile: the picture prepared with the template (instant), or — when there is none — the
 * section rendered live by the store at desktop width, shrunk to the tile. Inert: it cannot be clicked or focused.
 */
@Component({
  selector: 'sv-section-thumb',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden bg-canvas', '[style.height.px]': 'height()' },
  template: `
    @if (!loaded()) {<span class="sv-shimmer absolute inset-0"></span>}
    @if (image() && !imageFailed()) {
      <img [src]="image()" alt="" class="absolute inset-0 size-full object-cover object-top transition-opacity" [class.opacity-0]="!loaded()"
        (load)="loaded.set(true)" (error)="imageFailed.set(true)" />
    } @else {
    <iframe [src]="src()" title="" aria-hidden="true" tabindex="-1" loading="lazy" scrolling="no" (load)="loaded.set(true)"
      class="pointer-events-none absolute left-0 top-0 origin-top-left border-0 bg-white transition-opacity" [class.opacity-0]="!loaded()"
      [style.width.px]="width" [style.height.px]="frameHeight()" [style.transform]="'scale(' + scale() + ')'"></iframe>
    }
  `,
})
export class SectionThumbComponent {
  /** The section rendered live by the store (fallback when the template has no prepared picture). */
  readonly src = input.required<SafeResourceUrl>();
  /** Prepared picture shipped with the template (WebP, demo content): shown at once, no rendering. */
  readonly image = input<string | null>(null);
  protected readonly imageFailed = signal(false);
  /** Height of the tile as a share of its width. */
  readonly ratio = input(0.56);
  protected readonly width = WIDTH;
  protected readonly loaded = signal(false);
  protected readonly scale = signal(0.25);
  protected readonly height = signal(160);
  protected readonly frameHeight = signal(WIDTH * 0.56);

  constructor() {
    const el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const ro = new ResizeObserver(([e]) => {
      const w = e.contentRect.width;
      if (!w) return;
      this.scale.set(w / WIDTH);
      this.height.set(Math.round(w * this.ratio()));
      this.frameHeight.set(Math.round(WIDTH * this.ratio()));
    });
    ro.observe(el);
    inject(DestroyRef).onDestroy(() => ro.disconnect());
  }
}
