import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Inline busy indicator — a small shimmering bar instead of a spinning circle (the product uses skeletons, not spinners).
 * Kept for places that need an inline "working" mark next to text.
 */
@Component({
  selector: 'sv-spinner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status', class: 'inline-flex items-center' },
  template: `
    <span class="sv-shimmer block rounded-full" [class]="size() === 'sm' ? 'h-2 w-6' : 'h-2.5 w-10'" aria-hidden="true"></span>
    <span class="sr-only">{{ label() }}</span>
  `,
})
export class SpinnerComponent {
  readonly size = input<'sm' | 'md'>('md');
  readonly label = input('Ładowanie…');
}

export type LoadingVariant = 'list' | 'table' | 'form' | 'cards' | 'detail' | 'page' | 'text';

/**
 * Loading state for pages and cards: shimmering skeletons shaped like the content that is coming (rows, a table, a
 * form, cards or a whole page). The label is announced to screen readers only.
 */
@Component({
  selector: 'sv-loading',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', role: 'status', 'aria-live': 'polite', '[attr.aria-busy]': 'true', '[class.sv-skeleton-in]': "variant() !== 'page'" },
  template: `
    <span class="sr-only">{{ label() }}</span>
    <div aria-hidden="true">
      @switch (variant()) {
        @case ('table') {
          <!-- Mirrors .sv-table: a soft header band, then 52 px rows with a thumbnail, text columns and a status pill. -->
          <div class="px-5 py-4">
            <div class="flex items-center gap-6 rounded-[var(--radius-control)] bg-canvas px-4 py-3">
              <span class="h-2.5 w-9 shrink-0"></span>
              @for (c of cols; track $index) {<span class="sv-shimmer h-2.5 flex-1 rounded-[4px] opacity-70" [style.max-width.px]="c * 0.6"></span>}
            </div>
            @for (r of rowsArr(); track $index) {
              <div class="flex items-center gap-6 border-b border-line px-4 py-2.5 last:border-b-0">
                <span class="sv-shimmer size-9 shrink-0 rounded-[8px]"></span>
                <span class="flex-1 space-y-1.5" [style.max-width.px]="cols[0] + 40">
                  <span class="sv-shimmer block h-3 rounded-[4px]" [style.width.%]="88 - ($index * 17) % 35"></span>
                  <span class="sv-shimmer block h-2.5 rounded-[4px] opacity-70" [style.width.%]="46 - ($index * 11) % 20"></span>
                </span>
                @for (c of cols.slice(1, 3); track $index) {<span class="sv-shimmer h-3 flex-1 rounded-[4px]" [style.max-width.px]="c - ($index * 13) % 30"></span>}
                <span class="sv-shimmer h-5 w-16 shrink-0 rounded-full opacity-80"></span>
              </div>
            }
          </div>
        }
        @case ('form') {
          <div class="grid gap-5 p-5 md:grid-cols-2">
            @for (r of rowsArr(); track $index) {
              <div [class.md:col-span-2]="$index === 0">
                <span class="sv-shimmer block h-3 w-28 rounded-[4px]"></span>
                <span class="sv-shimmer mt-2.5 block h-10 rounded-[10px]"></span>
              </div>
            }
          </div>
        }
        @case ('cards') {
          <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            @for (r of rowsArr(); track $index) {
              <div class="sv-card flex items-center gap-4 p-5">
                <span class="sv-shimmer size-12 shrink-0 rounded-full"></span>
                <span class="flex-1 space-y-2.5"><span class="sv-shimmer block h-3 w-2/3 rounded-[4px]"></span><span class="sv-shimmer block h-5 w-1/2 rounded-[4px]"></span></span>
              </div>
            }
          </div>
        }
        @case ('detail') {
          <div class="space-y-5">
            <div class="flex items-center gap-3"><span class="sv-shimmer size-9 rounded-[10px]"></span><span class="sv-shimmer h-6 w-64 rounded-[6px]"></span></div>
            <div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
              <div class="space-y-4">
                <div class="sv-card space-y-3 p-5">@for (r of rowsArr(); track $index) {<span class="sv-shimmer block h-3.5 rounded-[4px]" [style.width.%]="92 - ($index * 13) % 35"></span>}</div>
                <div class="sv-card space-y-3 p-5"><span class="sv-shimmer block h-4 w-40 rounded-[4px]"></span><span class="sv-shimmer block h-28 rounded-[10px]"></span></div>
              </div>
              <div class="space-y-4">
                @for (c of [0, 1]; track c) {
                  <div class="sv-card space-y-3 p-5"><span class="sv-shimmer block h-4 w-24 rounded-[4px]"></span><span class="sv-shimmer block h-10 rounded-[10px]"></span><span class="sv-shimmer block h-3 w-3/4 rounded-[4px]"></span></div>
                }
              </div>
            </div>
          </div>
        }
        @case ('page') {
          <!-- The app shell as it will appear: dark navigation column and the white rounded work area. -->
          <div class="flex min-h-dvh bg-card lg:h-dvh lg:min-h-0 lg:overflow-hidden lg:[background:var(--nav-bg)]">
            <div class="hidden w-[252px] shrink-0 flex-col gap-2 px-5 pt-5 lg:flex">
              <span class="sv-shimmer-dark block h-7 w-28 rounded-[8px]"></span>
              <span class="sv-shimmer-dark mt-6 block h-9 rounded-full"></span>
              <span class="sv-shimmer-dark mt-6 block h-7 w-4/5 rounded-[8px]"></span>
              <span class="sv-shimmer-dark mt-5 block h-2.5 w-16 rounded-[4px]"></span>
              @for (w of [70, 62, 78, 58]; track $index) {<span class="sv-shimmer-dark mt-2 block h-7 rounded-[8px]" [style.width.%]="w"></span>}
              <span class="sv-shimmer-dark mt-5 block h-2.5 w-24 rounded-[4px]"></span>
              @for (w of [66, 60]; track $index) {<span class="sv-shimmer-dark mt-2 block h-7 rounded-[8px]" [style.width.%]="w"></span>}
            </div>
            <div class="min-w-0 flex-1 bg-card px-4 py-6 sm:px-6 lg:my-2.5 lg:mr-2.5 lg:rounded-[var(--radius-card)] lg:px-10 lg:py-9">
              <div class="mx-auto max-w-[1360px]">
                <span class="sv-shimmer block h-6 w-52 rounded-[6px]"></span>
                <span class="sv-shimmer mt-3 block h-3.5 w-80 max-w-full rounded-[4px]"></span>
                <div class="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  @for (c of [0, 1, 2, 3]; track c) {<div class="sv-card px-5 py-4"><span class="sv-shimmer block h-3 w-24 rounded-[4px]"></span><span class="sv-shimmer mt-3 block h-6 w-28 rounded-[6px]"></span></div>}
                </div>
                <div class="sv-card mt-5 space-y-3 p-5">
                  <span class="sv-shimmer block h-4 w-40 rounded-[4px]"></span>
                  <span class="sv-shimmer block h-52 rounded-[12px] opacity-60"></span>
                </div>
              </div>
            </div>
          </div>
        }
        @case ('text') {
          <div class="space-y-2.5 py-2">@for (r of rowsArr(); track $index) {<span class="sv-shimmer block h-3.5 rounded-[4px]" [style.width.%]="95 - ($index * 17) % 40"></span>}</div>
        }
        @default {
          <ul class="px-5 py-2">
            @for (r of rowsArr(); track $index) {
              <li class="flex items-center gap-3 border-b border-line py-3 last:border-b-0">
                <span class="sv-shimmer size-10 shrink-0 rounded-[10px]"></span>
                <span class="flex-1 space-y-2"><span class="sv-shimmer block h-3.5 rounded-[4px]" [style.width.%]="60 - ($index * 9) % 25"></span><span class="sv-shimmer block h-3 rounded-[4px]" [style.width.%]="35 - ($index * 7) % 15"></span></span>
                <span class="sv-shimmer h-3.5 w-16 rounded-[4px]"></span>
              </li>
            }
          </ul>
        }
      }
    </div>
  `,
})
export class LoadingComponent {
  readonly label = input('Ładowanie…');
  readonly variant = input<LoadingVariant>('list');
  readonly rows = input(4);
  protected readonly cols = [140, 90, 70, 110];
  protected readonly rowsArr = computed(() => Array.from({ length: this.rows() }));
}

/** Shimmering placeholder block (skeleton). */
@Component({
  selector: 'sv-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sv-shimmer block rounded-[6px]', 'aria-hidden': 'true' },
  template: ``,
})
export class SkeletonComponent {}
