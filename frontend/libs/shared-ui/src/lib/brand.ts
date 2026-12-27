import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Sklepoo logo: a slightly tilted shopping bag in several shades of blue and the lowercase wordmark "sklepoo." in a heavy, tight
 * weight. `mark` = the bag alone (collapsed navigation). `tone="light"` on the night navigation, `dark` on light pages.
 */
@Component({
  selector: 'sv-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center gap-2 select-none', '[class.text-ink]': "tone() === 'dark'", '[class.text-nav-strong]': "tone() === 'light'" },
  template: `
    <span class="sr-only">Sklepoo</span>
    @if (mark()) {
      <span class="sv-logo-mark size-[24px]" aria-hidden="true"></span>
    } @else {
      <span class="inline-flex items-center gap-[7px] text-[23px] font-extrabold leading-none tracking-[-0.03em]" aria-hidden="true"><span
        class="sv-logo-mark size-[22px]"></span><span>sklepoo<span class="sv-logo-dot">.</span></span></span>
      @if (suffix()) {<span class="rounded-full bg-neon px-2 py-0.5 text-[11px] font-semibold text-on-neon">{{ suffix() }}</span>}
    }
  `,
  styles: `.sv-logo-mark { display: inline-block; flex: none; background: url('/favicon.svg?v=2') center / contain no-repeat; }
    .sv-logo-dot { color: #548ae3; }`,
})
export class LogoComponent {
  readonly suffix = input<string>();
  readonly tone = input<'dark' | 'light'>('dark');
  /** The colour tile alone (collapsed navigation). */
  readonly mark = input(false);
}
