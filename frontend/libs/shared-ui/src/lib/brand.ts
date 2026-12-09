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
      <span class="sv-logo-mark size-[26px]" aria-hidden="true"></span>
    } @else {
      <span class="inline-flex items-center gap-[7px] text-[23px] font-extrabold leading-none tracking-[-0.03em]" aria-hidden="true"><span
        class="sv-logo-mark size-[25px]"></span><span>sklepo<span class="sv-logo-dot">.</span></span></span>
      @if (suffix()) {<span class="rounded-full bg-neon px-2 py-0.5 text-[11px] font-semibold text-on-neon">{{ suffix() }}</span>}
    }
  `,
  styles: `.sv-logo-mark { display: inline-block; flex: none; background: url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 40 40%22%3E%3Cdefs%3E%3ClinearGradient id=%22a%22 x1=%226%22 y1=%2234%22 x2=%2234%22 y2=%226%22 gradientUnits=%22userSpaceOnUse%22%3E%3Cstop offset=%220%22 stop-color=%22%231b3478%22/%3E%3Cstop offset=%22.5%22 stop-color=%22%232e59ae%22/%3E%3Cstop offset=%221%22 stop-color=%22%233f7fe0%22/%3E%3C/linearGradient%3E%3CradialGradient id=%22b%22 cx=%2230%22 cy=%229%22 r=%2215%22 gradientUnits=%22userSpaceOnUse%22%3E%3Cstop offset=%220%22 stop-color=%22%235fd0ff%22/%3E%3Cstop offset=%221%22 stop-color=%22%235fd0ff%22 stop-opacity=%220%22/%3E%3C/radialGradient%3E%3CradialGradient id=%22c%22 cx=%229%22 cy=%2211%22 r=%2214%22 gradientUnits=%22userSpaceOnUse%22%3E%3Cstop offset=%220%22 stop-color=%22%239cc2ff%22/%3E%3Cstop offset=%221%22 stop-color=%22%239cc2ff%22 stop-opacity=%220%22/%3E%3C/radialGradient%3E%3CradialGradient id=%22e%22 cx=%2228%22 cy=%2231%22 r=%2213%22 gradientUnits=%22userSpaceOnUse%22%3E%3Cstop offset=%220%22 stop-color=%22%23548ae3%22/%3E%3Cstop offset=%221%22 stop-color=%22%23548ae3%22 stop-opacity=%220%22/%3E%3C/radialGradient%3E%3CradialGradient id=%22f%22 cx=%229%22 cy=%2233%22 r=%2212%22 gradientUnits=%22userSpaceOnUse%22%3E%3Cstop offset=%220%22 stop-color=%22%2314265c%22/%3E%3Cstop offset=%221%22 stop-color=%22%2314265c%22 stop-opacity=%220%22/%3E%3C/radialGradient%3E%3C/defs%3E%3Cg transform=%22rotate(-8 20 20)%22%3E%3Cpath d=%22M15.20 5.0H23.00A12.00 12.00 0 0 1 35.0 17.00V24.20A10.80 10.80 0 0 1 24.20 35.0H14.00A9.00 9.00 0 0 1 5.0 26.00V15.20A10.20 10.20 0 0 1 15.20 5.0Z%22 fill=%22url(%23a)%22/%3E%3Cpath d=%22M15.20 5.0H23.00A12.00 12.00 0 0 1 35.0 17.00V24.20A10.80 10.80 0 0 1 24.20 35.0H14.00A9.00 9.00 0 0 1 5.0 26.00V15.20A10.20 10.20 0 0 1 15.20 5.0Z%22 fill=%22url(%23e)%22/%3E%3Cpath d=%22M15.20 5.0H23.00A12.00 12.00 0 0 1 35.0 17.00V24.20A10.80 10.80 0 0 1 24.20 35.0H14.00A9.00 9.00 0 0 1 5.0 26.00V15.20A10.20 10.20 0 0 1 15.20 5.0Z%22 fill=%22url(%23b)%22/%3E%3Cpath d=%22M15.20 5.0H23.00A12.00 12.00 0 0 1 35.0 17.00V24.20A10.80 10.80 0 0 1 24.20 35.0H14.00A9.00 9.00 0 0 1 5.0 26.00V15.20A10.20 10.20 0 0 1 15.20 5.0Z%22 fill=%22url(%23c)%22/%3E%3Cpath d=%22M15.20 5.0H23.00A12.00 12.00 0 0 1 35.0 17.00V24.20A10.80 10.80 0 0 1 24.20 35.0H14.00A9.00 9.00 0 0 1 5.0 26.00V15.20A10.20 10.20 0 0 1 15.20 5.0Z%22 fill=%22url(%23f)%22/%3E%3C/g%3E%3C/svg%3E") center / contain no-repeat; }
    .sv-logo-dot { color: #548ae3; }`,
})
export class LogoComponent {
  readonly suffix = input<string>();
  readonly tone = input<'dark' | 'light'>('dark');
  /** The colour tile alone (collapsed navigation). */
  readonly mark = input(false);
}
