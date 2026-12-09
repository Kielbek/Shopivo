import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Sklepo logo: a rounded, slightly tilted tile in several shades of blue and the lowercase wordmark "sklepo." in a heavy, tight
 * weight. `mark` = the tile alone (collapsed navigation). `tone="light"` on the night navigation, `dark` on light pages.
 */
@Component({
  selector: 'sv-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center gap-2 select-none', '[class.text-ink]': "tone() === 'dark'", '[class.text-nav-strong]': "tone() === 'light'" },
  template: `
    <span class="sr-only">Sklepo</span>
    @if (mark()) {
      <span class="sv-logo-mark size-[21px]" aria-hidden="true"></span>
    } @else {
      <span class="inline-flex items-center gap-[7px] text-[23px] font-extrabold leading-none tracking-[-0.03em]" aria-hidden="true"><span
        class="sv-logo-mark size-[19px]"></span><span>sklepo<span class="sv-logo-dot">.</span></span></span>
      @if (suffix()) {<span class="rounded-full bg-neon px-2 py-0.5 text-[11px] font-semibold text-on-neon">{{ suffix() }}</span>}
    }
  `,
  styles: `.sv-logo-mark { display: inline-block; flex: none; border-radius: 34% 40% 36% 30%; transform: rotate(-8deg);
    background: conic-gradient(from 10deg at 45% 55%, #1e1b8f, #3b5bdb 110deg, #4dabf7 150deg, #2e59ae 215deg, #5b6cff 250deg, #a5c8ff 320deg, #1e1b8f); }
    .sv-logo-dot { color: #548ae3; }`,
})
export class LogoComponent {
  readonly suffix = input<string>();
  readonly tone = input<'dark' | 'light'>('dark');
  /** The colour tile alone (collapsed navigation). */
  readonly mark = input(false);
}
