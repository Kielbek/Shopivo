import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Sklepo logo: two interlocking rounded tiles (pink and violet) and the lowercase wordmark "sklepo." in a heavy, tight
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
  styles: `.sv-logo-mark { display: inline-block; flex: none; background: url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 40 40%22%3E%3Cdefs%3E%3ClinearGradient id=%22a%22 x1=%2213%22 y1=%220%22 x2=%2240%22 y2=%2228%22 gradientUnits=%22userSpaceOnUse%22%3E%3Cstop offset=%220%22 stop-color=%22%23f514c4%22/%3E%3Cstop offset=%22.55%22 stop-color=%22%23fb2c9c%22/%3E%3Cstop offset=%221%22 stop-color=%22%23ff4a66%22/%3E%3C/linearGradient%3E%3ClinearGradient id=%22b%22 x1=%220%22 y1=%2240%22 x2=%2227%22 y2=%2212%22 gradientUnits=%22userSpaceOnUse%22%3E%3Cstop offset=%220%22 stop-color=%22%236a28fa%22/%3E%3Cstop offset=%22.6%22 stop-color=%22%238a3bfa%22/%3E%3Cstop offset=%221%22 stop-color=%22%23b74ff8%22/%3E%3C/linearGradient%3E%3Cmask id=%22p%22%3E%3Crect width=%2240%22 height=%2240%22 fill=%22%23fff%22/%3E%3Crect x=%22-20%22 y=%2214%22 width=%2247%22 height=%2240%22 rx=%224.5%22 fill=%22%23000%22/%3E%3C/mask%3E%3Cmask id=%22v%22%3E%3Crect width=%2240%22 height=%2240%22 fill=%22%23fff%22/%3E%3Crect x=%2212.5%22 y=%22-20%22 width=%2240%22 height=%2245%22 rx=%224.5%22 fill=%22%23000%22/%3E%3C/mask%3E%3C/defs%3E%3Crect x=%2213%22 y=%220%22 width=%2227%22 height=%2228%22 rx=%228%22 fill=%22url%28%23a%29%22 mask=%22url%28%23p%29%22/%3E%3Crect x=%220%22 y=%2212%22 width=%2227%22 height=%2228%22 rx=%228%22 fill=%22url%28%23b%29%22 mask=%22url%28%23v%29%22/%3E%3C/svg%3E") center / contain no-repeat; }
    .sv-logo-dot { color: #9617ee; }`,
})
export class LogoComponent {
  readonly suffix = input<string>();
  readonly tone = input<'dark' | 'light'>('dark');
  /** The colour tile alone (collapsed navigation). */
  readonly mark = input(false);
}
