import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Sklepo logo: the rounded colour tile (orange → pink → violet → blue) and the lowercase wordmark "sklepo." in a heavy, tight
 * weight. `mark` = the tile alone (collapsed navigation). `tone="light"` on the night navigation, `dark` on light pages.
 */
@Component({
  selector: 'sv-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center gap-2 select-none', '[class.text-ink]': "tone() === 'dark'", '[class.text-nav-strong]': "tone() === 'light'" },
  template: `
    <span class="sr-only">Sklepo</span>
    @if (mark()) {
      <span class="sv-logo-mark size-[22px]" aria-hidden="true"></span>
    } @else {
      <span class="inline-flex items-center gap-[7px] text-[23px] font-black leading-none tracking-[-0.06em]" aria-hidden="true"><span
        class="sv-logo-mark size-[18px]"></span>sklepo.</span>
      @if (suffix()) {<span class="rounded-full bg-neon px-2 py-0.5 text-[11px] font-semibold text-on-neon">{{ suffix() }}</span>}
    }
  `,
  styles: `.sv-logo-mark { display: inline-block; flex: none; border-radius: 34% 40% 36% 30%; transform: rotate(-8deg);
    background: conic-gradient(from 10deg at 45% 55%, #ff4a1c, #ff1f6e 110deg, #ff2fb0 150deg, #8b2cf5 215deg, #2f5bff 250deg, #6a35ff 320deg, #ff4a1c); }`,
})
export class LogoComponent {
  readonly suffix = input<string>();
  readonly tone = input<'dark' | 'light'>('dark');
  /** The colour tile alone (collapsed navigation). */
  readonly mark = input(false);
}
