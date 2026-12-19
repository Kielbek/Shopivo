import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { LucideDynamicIcon } from '@lucide/angular';
import { IconName, icons } from './icons';

export type IllustrationName = 'shipping' | 'brands' | 'customers' | 'products' | 'orders' | 'returns' | 'reviews' | 'newsletter' | 'pages' | 'categories' | 'inventory' | 'store' | 'promotions' | 'discounts' | 'team'
  | 'orders-new' | 'orders-processing' | 'orders-shipped' | 'orders-completed' | 'orders-canceled'
  | 'returns-open' | 'returns-accepted' | 'returns-completed' | 'returns-rejected'
  | 'search' | 'products-active' | 'products-draft' | 'products-archived' | 'stock-ok' | 'reviews-pending' | 'reviews-approved' | 'reviews-rejected' | 'newsletter-confirmed' | 'newsletter-pending' | 'newsletter-unsubscribed' | 'page-published' | 'page-draft' | 'receipts' | 'audit'
  | 'redirects' | 'history' | 'messages' | 'messages-unread' | 'messages-answered' | 'messages-archived';

type Scene = 'shipping' | 'brands' | 'customers' | 'products' | 'orders' | 'returns' | 'reviews' | 'newsletter' | 'pages' | 'categories' | 'inventory' | 'store' | 'promotions' | 'discounts' | 'team' | 'search' | 'receipts' | 'audit' | 'redirects' | 'messages';
type Badge = 'check' | 'done' | 'clock' | 'cross' | 'truck' | 'pencil' | 'spark' | 'archive';

/** Each illustration is a scene; state variants (shipped, draft, rejected…) add a status badge to the same scene. */
const MAP: Record<IllustrationName, { scene: Scene; badge?: Badge; muted?: boolean }> = {
  shipping: { scene: 'shipping' },
  brands: { scene: 'brands' }, customers: { scene: 'customers' }, products: { scene: 'products' }, orders: { scene: 'orders' },
  returns: { scene: 'returns' }, reviews: { scene: 'reviews' }, newsletter: { scene: 'newsletter' }, pages: { scene: 'pages' },
  categories: { scene: 'categories' }, inventory: { scene: 'inventory' }, store: { scene: 'store' }, promotions: { scene: 'promotions' },
  discounts: { scene: 'discounts' }, team: { scene: 'team' }, search: { scene: 'search' }, receipts: { scene: 'receipts' },
  audit: { scene: 'audit' }, redirects: { scene: 'redirects' }, history: { scene: 'audit' },
  'orders-new': { scene: 'orders', badge: 'spark' },
  'orders-processing': { scene: 'orders', badge: 'clock' },
  'orders-shipped': { scene: 'orders', badge: 'truck' },
  'orders-completed': { scene: 'orders', badge: 'check' },
  'orders-canceled': { scene: 'orders', badge: 'cross', muted: true },
  'returns-open': { scene: 'returns', badge: 'clock' },
  'returns-accepted': { scene: 'returns', badge: 'done' },
  'returns-completed': { scene: 'returns', badge: 'check' },
  'returns-rejected': { scene: 'returns', badge: 'cross', muted: true },
  'products-active': { scene: 'products', badge: 'check' },
  'products-draft': { scene: 'products', badge: 'pencil' },
  'products-archived': { scene: 'products', badge: 'archive', muted: true },
  'stock-ok': { scene: 'inventory', badge: 'check' },
  'reviews-pending': { scene: 'reviews', badge: 'clock' },
  'reviews-approved': { scene: 'reviews', badge: 'check' },
  'reviews-rejected': { scene: 'reviews', badge: 'cross', muted: true },
  'newsletter-confirmed': { scene: 'newsletter', badge: 'check' },
  'newsletter-pending': { scene: 'newsletter', badge: 'clock' },
  'newsletter-unsubscribed': { scene: 'newsletter', badge: 'cross', muted: true },
  'page-published': { scene: 'pages', badge: 'check' },
  'page-draft': { scene: 'pages', badge: 'pencil' },
  messages: { scene: 'messages' },
  'messages-unread': { scene: 'messages', badge: 'spark' },
  'messages-answered': { scene: 'messages', badge: 'check' },
  'messages-archived': { scene: 'messages', badge: 'archive', muted: true },
};

const BADGE: Record<Badge, { icon: IconName; bg: string }> = {
  check: { icon: 'check', bg: '#2FB37E' }, done: { icon: 'check', bg: '#2E59AE' }, clock: { icon: 'schedule', bg: '#F5A33B' },
  cross: { icon: 'close', bg: '#EF6A6A' }, truck: { icon: 'shipping', bg: '#2E59AE' }, pencil: { icon: 'pencil', bg: '#575D58' },
  spark: { icon: 'sparkles', bg: '#2E59AE' }, archive: { icon: 'box', bg: '#8A8F88' },
};

const P = '#2E59AE', PS = '#EDF3FC';

const outline = (body: string) =>
  `<g stroke="#202832" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="white">${body}</g>`;

const tag = 'M-33 34Q-33 28-28 24L-7 6Q0 0 7 6L28 24Q33 28 33 34V104Q33 112 25 112H-25Q-33 112-33 104Z';
const barcode = [3, 5, 2, 4, 2, 6, 3].map((w, i) =>
  `<rect x="${i * 7 - 23}" y="82" width="${w}" height="15" rx=".8" fill="#202832" stroke="none"/>`).join('');

const person = (x: number, y: number, scale = 1, fill = P) => `
  <g transform="translate(${x} ${y}) scale(${scale})">
    <circle cy="-12" r="13" fill="${fill}"/>
    <path d="M-25 24Q-24 6 0 6T25 24Q25 28 21 28H-21Q-25 28-25 24" fill="${fill}"/>
  </g>`;

const SCENES: Record<Scene, string> = {
  newsletter: outline(`
    <path d="M57 64 113 20Q120 14 127 20L183 64V124H57Z" fill="${PS}"/>
    <rect x="76" y="30" width="88" height="82" rx="6"/>
    <path d="M90 47H117" stroke="${P}" stroke-width="7"/>
    <path d="M90 61H150M90 72H133"/>
    <path d="M57 64 120 103 183 64V120Q183 128 175 128H65Q57 128 57 120Z" fill="${P}" stroke="${P}"/>
    <path d="M62 121 106 94M178 121 134 94" stroke="white"/>`),
  brands: outline(`
    <g transform="rotate(-10 120 74)">
      <path d="M85 94 78 132 101 122 114 136 120 99M120 99 128 136 142 122 164 132 155 94" fill="${P}" stroke="${P}"/>
      <circle cx="120" cy="63" r="49"/>
      <circle cx="120" cy="63" r="40" stroke-dasharray="3 6"/>
      <path d="M120 36 127 54 146 55 131 68 136 87 120 76 103 87 109 68 94 55 113 54Z" fill="${P}" stroke="${P}"/>
    </g>`),
  categories: outline(`
    <path d="M52 119V39Q52 30 61 30H96L109 45H172Q182 45 182 55V117Z" fill="${P}" stroke="${P}"/>
    <rect x="66" y="52" width="107" height="56" rx="5" transform="rotate(-5 120 80)"/>
    <path d="M53 118 68 73Q70 67 77 67H189Q197 67 194 76L178 120Q176 126 169 126H60Q51 126 53 118Z" fill="${PS}"/>
    <path d="M84 84H114" stroke="${P}" stroke-width="6"/>`),
  team: outline(`
    ${person(81, 75, 1.12, PS)}${person(159, 75, 1.12, PS)}
    ${person(120, 74, 1.58)}
    <circle cx="162" cy="107" r="18"/>
    <path d="M154 107H170M162 99V115" stroke="${P}" stroke-width="4"/>`),
  messages: outline(`
    <path d="M102 57H174Q190 57 190 73V99Q190 115 174 115H168L170 131 145 115H102Z" fill="${P}" stroke="${P}"/>
    <path d="M71 27H141Q158 27 158 44V80Q158 97 141 97H98L71 114 74 97H71Q54 97 54 80V44Q54 27 71 27Z"/>
    <path d="M79 62H79.1M106 62H106.1M133 62H133.1" stroke="${P}" stroke-width="10"/>`),
  products: outline(`
    <g transform="translate(113 16) rotate(-23)">
      <path d="${tag}" fill="${P}" stroke="${P}"/>
      <path d="M-21 94H18M-21 84H8" stroke="#fff"/>
    </g>
    <g transform="translate(121 16) rotate(19)">
      <path d="${tag}"/>
      <circle cy="23" r="6" fill="${PS}"/>
      <path d="M-21 52H12M-21 62H0" stroke="${P}" stroke-width="4"/>
      ${barcode}
    </g>
    <path d="M113 38C86 28 90 4 108 7Q121 9 121 18" fill="none"/>`),
  orders: outline(`
    <g transform="rotate(-8 120 75)">
      <path d="M76 25Q76 16 85 16H155Q164 16 164 25V134L153 125 142 134 131 125 120 134 109 125 98 134 87 125 76 134Z"/>
      <path d="M91 37H124" stroke="${P}" stroke-width="6"/>
      <path d="M91 59H120M139 59H149M91 74H111M139 74H149M91 89H117M139 89H149"/>
      <path d="M91 106H149" stroke="${P}" stroke-dasharray="4 6"/>
    </g>`),
  customers: outline(`
    <g transform="rotate(-7 120 75)">
      <rect x="59" y="32" width="127" height="91" rx="12" fill="${P}" stroke="${P}"/>
      <rect x="52" y="24" width="127" height="91" rx="12"/>
      ${person(88, 69, .92)}
      <path d="M124 54H162M124 69H153M124 84H143"/>
    </g>`),
  returns: outline(`
    <path d="M60 79 82 53H159L181 79V126H60Z" fill="${PS}"/>
    <path d="M60 79H181M119 53V79M73 109H96"/>
    <path d="M160 66C186 12 128 13 95 33M109 14 93 34 118 42" stroke="${P}" stroke-width="8" fill="none"/>`),
  reviews: outline(`
    <path d="M74 24H166Q183 24 183 41V92Q183 109 166 109H110L79 130 82 109H74Q57 109 57 92V41Q57 24 74 24Z"/>
    <path d="M120 38 129 58 151 59 134 73 139 94 120 82 101 94 106 73 89 59 111 58Z" fill="${P}" stroke="${P}"/>`),
  pages: outline(`
    <rect x="73" y="23" width="86" height="110" rx="9" transform="rotate(-11 116 78)" fill="${P}" stroke="${P}"/>
    <path d="M91 18H142L169 45V118Q169 126 161 126H91Q83 126 83 118V26Q83 18 91 18Z"/>
    <path d="M142 18V45H169" fill="${PS}"/>
    <path d="M99 48H126" stroke="${P}" stroke-width="6"/>
    <path d="M99 68H153M99 83H153M99 98H131"/>`),
  store: outline(`
    <path d="M64 59H176V126H64Z"/>
    <path d="M70 25H170L190 61H50Z" fill="${PS}"/>
    ${[0,1,2,3,4].map(i => `<path d="M${70+i*20} 25h20L${78+i*28} 61a14 14 0 0 1-28 0Z" fill="${i%2 ? '#fff' : P}"/>`).join('')}
    <path d="M80 89H111V111H80ZM129 126V89H159V126" fill="${PS}"/>
    <path d="M54 126H186"/>`),
  shipping: outline(`
    <path d="M125 54H164L190 84V106H125Z" fill="${PS}"/>
    <path d="M147 56V84H189M52 98V34H137V106H52Z" fill="${P}" stroke="${P}"/>
    <path d="M52 106H190M66 51H98M66 63H84" stroke="white"/>
    <circle cx="82" cy="106" r="16"/><circle cx="162" cy="106" r="16"/>
    <path d="M82 106h.1M162 106h.1" stroke-width="9"/>`),
  inventory: outline(`
    <path d="M60 54 86 21H154L180 54V120Q180 128 172 128H68Q60 128 60 120Z"/>
    <path d="M112 21H128L134 54V83L120 77 106 83V54Z" fill="${P}" stroke="${P}"/>
    <path d="M60 54H180M75 103H102M75 113H93"/>`),
  promotions: outline(`
    <g transform="rotate(-12 120 72)">
      <path d="M77 79 91 128H111L97 75Z" fill="${PS}"/>
      <path d="M68 43H102L158 21V110L102 87H68Q54 87 54 73V57Q54 43 68 43Z"/>
      <path d="M102 43 158 21V110L102 87Z" fill="${P}" stroke="${P}"/>
      <path d="M175 65H194M173 45 185 36M173 85 185 94" stroke="${P}" stroke-width="5"/>
    </g>`),
  discounts: outline(`
    <g transform="rotate(-11 120 75)">
      <path d="M57 34H183Q189 34 189 42V61A14 14 0 0 0 189 89V108Q189 116 181 116H59Q51 116 51 108V89A14 14 0 0 0 51 61V42Q51 34 57 34Z" fill="${PS}"/>
      <path d="M95 34V116" stroke-dasharray="4 7"/>
      <path d="M119 96 155 54" stroke="${P}" stroke-width="6"/>
      <circle cx="121" cy="60" r="7" stroke="${P}" stroke-width="5"/>
      <circle cx="153" cy="90" r="7" stroke="${P}" stroke-width="5"/>
    </g>`),
  search: outline(`
    <path d="M130 88 168 126" fill="none" stroke="${P}" stroke-width="16"/>
    <circle cx="107" cy="65" r="45" fill="${PS}"/>
    <circle cx="107" cy="65" r="36"/>
    <path d="M83 61Q86 46 102 42" stroke="${P}" fill="none" stroke-width="4"/>`),
  receipts: outline(`
    <rect x="53" y="32" width="134" height="88" rx="13"/>
    <path d="M54 50H186V67H54Z" fill="${P}" stroke="${P}"/>
    <path d="M70 99H112M126 99H140"/>`),
  audit: outline(`
    <circle cx="125" cy="76" r="53" fill="${PS}"/>
    <path d="M125 41V76L147 90" stroke="${P}" stroke-width="7" fill="none"/>
    <path d="M47 58H82M38 76H71M48 94H82" stroke-width="5"/>`),
  redirects: outline(`
    <rect x="51" y="39" width="110" height="88" rx="11"/>
    <path d="M51 62H104M64 51h1M76 51h1"/>
    <path d="M96 99Q96 40 170 40H183M159 17 184 40 161 64" fill="none" stroke="${P}" stroke-width="9"/>`),
};

const FRAME = (body: string, muted: boolean) =>
  `<svg viewBox="0 0 240 150" width="100%" height="100%" focusable="false" xmlns="http://www.w3.org/2000/svg">` +
  `<g${muted ? ' opacity=".6"' : ''}>${body}</g></svg>`;

/** The SVG markup of an illustration's scene (without the status badge). */
export const illustrationSvg = (name: IllustrationName): string => FRAME(SCENES[MAP[name].scene], !!MAP[name].muted);

/**
 * Static SVG only. Status variants add a badge to the base illustration.
 * Decorative only — hidden from assistive technology.
 */
@Component({
  selector: 'sv-illustration',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block h-[104px] w-[166px] max-w-full', 'aria-hidden': 'true' },
  template: `
    <div class="size-full" [innerHTML]="svg()"></div>
    @if (badge(); as b) {
      <span class="absolute bottom-[4px] right-[27px] flex size-[26px] items-center justify-center rounded-full text-white ring-[3px] ring-card"
        [style.background]="b.bg">
        <svg [lucideIcon]="ICONS[b.icon]" [size]="13" [strokeWidth]="2.4" />
      </span>
    }
  `,
})
export class IllustrationComponent {
  protected readonly ICONS = icons;
  private readonly sanitizer = inject(DomSanitizer);
  readonly name = input.required<IllustrationName>();
  protected readonly spec = computed(() => MAP[this.name()]);
  protected readonly svg = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(illustrationSvg(this.name())));
  protected readonly badge = computed(() => { const b = this.spec().badge; return b ? BADGE[b] : null; });
}
