import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { LucideDynamicIcon } from '@lucide/angular';
import { IconName, icons } from './icons';

export type IllustrationName = 'notifications' | 'notifications-read' | 'shipping' | 'brands' | 'customers' | 'products' | 'orders' | 'returns' | 'reviews' | 'newsletter' | 'pages' | 'categories' | 'inventory' | 'store' | 'promotions' | 'discounts' | 'gift-cards' | 'loyalty' | 'automations' | 'team'
  | 'orders-new' | 'orders-processing' | 'orders-shipped' | 'orders-completed' | 'orders-canceled'
  | 'returns-open' | 'returns-accepted' | 'returns-completed' | 'returns-rejected'
  | 'search' | 'products-active' | 'products-draft' | 'products-archived' | 'stock-ok' | 'reviews-pending' | 'reviews-approved' | 'reviews-rejected' | 'newsletter-confirmed' | 'newsletter-pending' | 'newsletter-unsubscribed' | 'page-published' | 'page-draft' | 'receipts' | 'audit'
  | 'redirects' | 'history' | 'messages' | 'messages-unread' | 'messages-answered' | 'messages-archived';

type Scene = 'notifications' | 'notifications-read' | 'shipping' | 'brands' | 'customers' | 'products' | 'orders' | 'returns' | 'reviews' | 'newsletter' | 'pages' | 'categories' | 'inventory' | 'store' | 'promotions' | 'discounts' | 'gift-cards' | 'loyalty' | 'automations' | 'team' | 'search' | 'receipts' | 'audit' | 'redirects' | 'messages';
type Badge = 'check' | 'done' | 'clock' | 'cross' | 'truck' | 'pencil' | 'spark' | 'archive';

/** Each illustration is a scene; state variants (shipped, draft, rejected…) add a status badge to the same scene. */
const MAP: Record<IllustrationName, { scene: Scene; badge?: Badge; muted?: boolean }> = {
  notifications: { scene: 'notifications' },
  'notifications-read': { scene: 'notifications-read' },
  shipping: { scene: 'shipping' },
  brands: { scene: 'brands' }, customers: { scene: 'customers' }, products: { scene: 'products' }, orders: { scene: 'orders' },
  returns: { scene: 'returns' }, reviews: { scene: 'reviews' }, newsletter: { scene: 'newsletter' }, pages: { scene: 'pages' },
  categories: { scene: 'categories' }, inventory: { scene: 'inventory' }, store: { scene: 'store' }, promotions: { scene: 'promotions' },
  discounts: { scene: 'discounts' }, 'gift-cards': { scene: 'gift-cards' }, loyalty: { scene: 'loyalty' },
  automations: { scene: 'automations' }, team: { scene: 'team' }, search: { scene: 'search' }, receipts: { scene: 'receipts' },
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

// All shapes are local artwork on the same 240 × 150 canvas.
const blue = '#2e59ae', sky = '#6896d8', navy = '#193f7c', pale = '#deeafb';
const ink = '#39424c', grey = '#cdd2d7', mist = '#eef0f2', white = '#fff';
const amber = '#e9a546', rust = '#cd7f28', coral = '#df7864', teal = '#428e94';
const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const dot = (x: number, y: number, r: number, fill: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const path = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
const line = (d: string, stroke: string, width = 4) =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const at = (transform: string, body: string) => `<g transform="${transform}">${body}</g>`;
const shadow = (body: string) => `<g style="filter:drop-shadow(1px 2px 3px #25354b29)">${body}</g>`;
const backdrop = dot(120, 81, 65, mist);
const paper = (x: number, y: number, w: number, h: number) => shadow(rect(x, y, w, h, white, 3));
const textRows = (x: number, y: number, w: number, color = grey) =>
  rect(x, y, w, 4, color, 2) + rect(x, y + 9, w * .72, 4, color, 2);
const avatar = (x: number, y: number, color: string) =>
  at(`translate(${x} ${y})`, dot(0, -5, 5, color) + path('M-9 9V6Q0-3 9 6V9Q9 11 7 11H-7Q-9 11-9 9', color));
const star = path('M0-12 3.6-4 12-3 6 3 7 11 0 7-7 11-6 3-12-3-3.6-4Z', amber);

// Timed campaigns: a highlighted date range and a clock.
const campaignCalendar = backdrop +
  at('rotate(-6 111 75)', shadow(rect(56, 27, 109, 97, white, 8)) +
    path('M56 52V35Q56 27 64 27H157Q165 27 165 35V52Z', blue) +
    [78, 143].map(x => dot(x, 37, 5, navy) + rect(x - 3, 19, 6, 20, ink, 3)).join('') +
    [66, 85, 104].map(y => [74, 92, 110, 128, 146].map(x => rect(x - 5, y - 4, 10, 8, grey, 2)).join('')).join('') +
    rect(83, 77, 54, 16, '#ffe4ad', 8) + [92, 110, 128].map(x => dot(x, 85, 4, rust)).join('')) +
  shadow(dot(158, 104, 32, navy)) + dot(158, 103, 30, blue) + dot(158, 103, 24, white) +
  line('M158 86V103L170 110', navy, 4) + dot(158, 103, 3.5, amber);

// Die-cut voucher with a detachable barcode strip.
const ticket = 'M55 43H185Q191 43 191 49V71A10 10 0 0 0 191 91V113Q191 119 185 119H55Q49 119 49 113V91A10 10 0 0 0 49 71V49Q49 43 55 43Z';
const discountCoupon = backdrop +
  at('translate(-4 -10) rotate(10 120 81)', path(ticket, '#a8c5ef') + rect(65, 53, 56, 5, pale, 2)) +
  at('rotate(-9 120 81)', shadow(path(ticket, white)) +
    path('M55 43H143V119H55Q49 119 49 113V91A10 10 0 0 0 49 71V49Q49 43 55 43Z', blue) +
    line('M84 97 113 65', white, 5) +
    dot(86, 69, 8, white) + dot(86, 69, 3.5, blue) + dot(111, 93, 8, white) + dot(111, 93, 3.5, blue) +
    [49, 59, 69, 79, 89, 99, 109].map(y => rect(142, y, 2, 5, pale, 1)).join('') +
    [155, 159, 165, 168, 173, 177].map((x, i) => rect(x, 58, [2, 4, 1, 3, 2, 1][i], 39, ink)).join('') +
    rect(155, 102, 23, 4, grey, 2));

// A ribbon around a prepaid card, with the magnetic stripe of a second card behind it.
const giftCards = backdrop +
  at('rotate(10 125 71)', shadow(rect(62, 29, 131, 79, white, 8)) + rect(62, 41, 131, 14, navy)) +
  at('rotate(-9 115 83)', shadow(rect(47, 43, 136, 81, blue, 8)) +
    rect(47, 70, 136, 12, amber) + rect(80, 43, 13, 81, amber) +
    line('M87 75C46 72 64 34 87 75C106 34 130 72 87 75Z', amber, 6) +
    path('M87 76L65 95 76 94 78 103 87 80 101 101 102 92 112 92Z', rust) +
    dot(87, 76, 8, amber) + rect(132, 98, 36, 5, white, 2) + rect(146, 108, 22, 4, pale, 2));

// A partially stamped rewards card and a point token.
const loyaltyPoints = backdrop +
  at('rotate(-8 111 75)', shadow(rect(44, 34, 135, 85, white, 8)) +
    path('M44 59V42Q44 34 52 34H171Q179 34 179 42V59Z', blue) +
    rect(56, 44, 50, 5, white, 2) + rect(144, 44, 23, 5, pale, 2) +
    [65, 95, 125, 155].map((x, i) => dot(x, 76, 12, pale) + at(`translate(${x} 76) scale(.74)`, star) +
      dot(x, 103, 12, i ? mist : pale) + (i ? '' : at(`translate(${x} 103) scale(.74)`, star))).join('')) +
  at('rotate(12 171 105)', shadow(dot(171, 108, 28, rust)) + dot(171, 105, 28, amber) +
    dot(171, 105, 22, white) + at('translate(171 105) scale(1.48)', star));

// One trigger branches into two order actions.
const automationFlow = backdrop +
  line('M94 76H117V46Q117 40 123 40H152M117 76V106Q117 112 123 112H152', sky, 5) +
  dot(117, 76, 8, navy) + dot(117, 76, 3, white) +
  at('rotate(-8 68 76)', shadow(rect(36, 44, 64, 64, blue, 12)) +
    path('M76 51L48 81H65L59 101L88 69H71Z', amber)) +
  at('rotate(6 169 40)', shadow(rect(143, 17, 52, 46, white, 8)) +
    rect(153, 29, 32, 22, sky, 3) + line('M154 31L169 42L184 31', white, 3)) +
  at('rotate(-6 169 112)', shadow(rect(143, 89, 52, 46, white, 8)) +
    dot(169, 112, 15, teal) + line('M161 112L167 118L177 106', white));

const customerCard = (color: string, light: string) => shadow(rect(0, 0, 107, 68, white, 5)) +
  rect(0, 0, 107, 12, color, 3) + rect(0, 7, 107, 5, color) +
  dot(25, 39, 17, light) + avatar(25, 39, color) + rect(51, 26, 29, 5, ink, 2) + textRows(51, 38, 45);
const contacts = backdrop + at('translate(95 8) rotate(11)', customerCard(teal, '#ddf2ef')) +
  at('translate(39 71) rotate(-10)', customerCard(blue, pale));

const productCard = backdrop +
  at('translate(101 11) rotate(11)', shadow(rect(0,0,86,111,sky,5)) + rect(7,7,72,72,pale,3)) +
  at('translate(64 20) rotate(-6 44 55)', paper(0,0,91,114) +
    rect(7,7,77,69,'#f3f0e9',3) +
    line('M34 38V30C34 15 57 15 57 30V38',navy,4) +
    path('M24 33H67L72 64H19Z',navy) +
    path('M24 33H67V44Q45 57 24 44Z',blue) + rect(42,45,7,8,amber,1) +
    rect(10,85,54,5,ink,2) + rect(10,97,30,5,grey,2)) +
  dot(161,110,18,blue) + line('M153 110H169M161 102V118',white,3);

const parcel = (x: number, y: number, scale = 1) => at(`translate(${x} ${y}) scale(${scale})`,
  path('M0 16 38 0 76 16 38 33Z', '#f3d09d') + path('M0 16 38 33V75L0 57Z', '#dfa962') +
  path('M38 33 76 16V57L38 75Z', '#bb7b42') +
  path('M14 10 25 5 63 22 52 27Z', '#fff0cf') + path('M52 27 63 22V37L52 42Z', '#edc586') +
  path('M6 38 25 46V58L6 50Z', white) + line('M10 44 20 48', ink, 2));
// Two clipped staff passes with individual portraits.
const staffPass = (color: string, portrait: string) =>
  shadow(rect(-34, -42, 68, 91, white, 7)) +
  path('M-34-22V-35Q-34-42-27-42H27Q34-42 34-35V-22Z', color) +
  rect(-10, -35, 20, 6, navy, 3) + rect(-6, -52, 12, 21, ink, 4) + dot(0, -46, 2, grey) +
  portrait + rect(-19, 28, 38, 4, color, 2) + rect(-12, 36, 24, 3, grey, 1.5);
const teamPasses = backdrop +
  at('translate(89 70) rotate(-13)', staffPass(teal,
    dot(0, 1, 21, '#dff1ed') + path('M-16 14Q-14 3 0 3T16 14Q0 30-16 14', teal) +
    dot(0, -4, 10, '#c4825a') + path('M-10-4C-17-10-7-19-2-15 5-20 15-12 10-3L6-8Q0-5-7-8L-10-4', ink))) +
  at('translate(145 81) rotate(10)', staffPass(blue,
    dot(0, 1, 21, pale) + path('M-14 12-12-5C-10-21 10-21 12-5L14 12Z', navy) +
    path('M-16 14Q-14 3 0 3T16 14Q0 30-16 14', amber) +
    dot(0, -3, 9, '#f2b88e') + path('M-10-4Q-9-15 0-15T10-3Q4-4 0-10-3-5-10-4', navy))) +
  dot(171, 111, 18, white) + dot(171, 111, 15, blue) + line('M164 111H178M171 104V118', white, 3.5);

// The folded envelope frames a miniature newsletter and its outgoing paper plane.
const newsletterLetter = backdrop +
  path('M58 67 114 25Q120 20 126 25L182 67V122H58Z', navy) +
  at('rotate(-6 119 70)', shadow(rect(76, 20, 88, 98, white, 5)) +
    rect(87, 32, 39, 6, blue, 3) + rect(87, 47, 30, 25, pale, 3) +
    dot(108, 54, 4, amber) + path('M87 69 98 57 107 66 111 62 117 69V72H87Z', sky) +
    textRows(124, 49, 29) + rect(124, 67, 25, 4, grey, 2) + rect(87, 80, 57, 4, grey, 2)) +
  path('M58 67 120 104 182 67V123Q182 130 175 130H65Q58 130 58 123Z', sky) +
  path('M59 127 113 91Q120 86 127 91L181 127Q179 130 175 130H65Q61 130 59 127', blue) +
  at('translate(152 12)', path('M0 22 51 3 34 44 20 31 10 39 12 28Z', amber) +
    path('M10 39 12 28 51 3 20 31Z', rust) + path('M0 22 51 3 12 28Z', '#ffcf74'));
const folder = (x: number, y: number, color: string) => at(`translate(${x} ${y})`,
  path('M0 40V4Q0 0 4 0H19L26 7H51V40Z', navy) + rect(5, 10, 42, 24, white, 2) +
  path('M0 40 6 16H57L51 40Z', color));
const notificationCard = (y: number, color: string) =>
  shadow(rect(88, y, 108, 38, white, 7)) + dot(107, y + 19, 9, color) +
  rect(124, y + 12, 48, 5, ink, 2.5) + rect(124, y + 23, 60, 4, grey, 2);

const SCENES: Record<Scene, string> = {
  notifications: backdrop +
    at('rotate(8 142 68)', notificationCard(22, amber) + notificationCard(67, pale) +
      line('M101 86l4 4 8-9', blue, 3)) +
    at('rotate(-13 92 87)', shadow(
      dot(92, 48, 9, navy) + dot(92, 115, 13, amber) +
      path('M49 105C49 99 60 97 60 80V76A32 32 0 0 1 124 76V80C124 97 135 99 135 105Z', blue) +
      line('M69 77Q69 61 85 55', sky, 5) + rect(47, 103, 90, 12, navy, 6))) +
    line('M42 67Q41 55 48 45M32 59Q32 51 36 44', amber, 4),
  'notifications-read': backdrop +
    at('rotate(-7 113 83)', shadow(rect(44, 37, 135, 89, blue, 9)) +
      path('M46 123 105 75Q112 69 119 75L177 123Q175 126 170 126H53Q48 126 46 123', navy) +
      path('M44 47Q44 37 54 37H169Q179 37 179 47L119 92Q112 97 105 92Z', sky) +
      line('M50 46 106 87Q112 91 118 87L173 46', pale, 3)) +
    shadow(dot(174, 101, 28, white)) + dot(174, 101, 23, blue) +
    line('M162 101l8 8 16-17', white, 6),
  products: productCard,
  orders: backdrop + at('translate(117 12) rotate(10)', paper(0,0,66,95) + rect(10,12,24,5,blue,2) + textRows(10,26,44) + textRows(10,44,36)) + parcel(48,39,1.35),
  customers: contacts,
  discounts: discountCoupon,
  'gift-cards': giftCards,
  loyalty: loyaltyPoints,
  automations: automationFlow,
  newsletter: newsletterLetter,
  brands: backdrop +
    at('rotate(-10 76 63)', paper(39, 29, 74, 65) +
      path('M49 78 73 43 84 59 92 50 105 78Z', blue) + dot(94, 43, 6, amber)) +
    at('rotate(9 157 55)', shadow(rect(123, 20, 66, 66, navy, 6)) +
      [0, 60, 120].map(a => at(`rotate(${a} 156 53)`, rect(149, 31, 14, 44, white, 7))).join('') + dot(156, 53, 6, navy)) +
    shadow(rect(86, 76, 67, 60, white, 6)) +
    path('M100 108Q131 111 136 89Q146 125 100 122Z', teal) + path('M100 103Q101 87 125 90Q122 104 100 103', '#85bfb6'),
  categories: backdrop + line('M120 43V76M78 92V76H162V92', '#a8b7c8',3) +
    folder(92,12,blue) + folder(47,89,teal) + folder(133,89,amber),
  team: teamPasses,
  messages: backdrop + shadow(rect(45,28,110,60,white,12)) + path('M60 83V102L83 83Z',white) +
    avatar(65,57,teal) + textRows(83,51,54) + rect(99,76,92,47,blue,11) +
    path('M154 119 177 137V119Z',blue) + [128,145,162].map(x => dot(x,99,4,white)).join(''),
  reviews: backdrop + at('rotate(-8 120 76)', paper(54,34,132,88) +
    [76,98,120,142,164].map(x => at(`translate(${x} 59) scale(.8)`,star)).join('') +
    avatar(79,94,blue) + textRows(98,86,69)),
  inventory: backdrop +
    rect(54, 18, 8, 118, ink, 2) + rect(178, 18, 8, 118, ink, 2) +
    rect(46, 70, 148, 7, navy, 2) + rect(46, 122, 148, 7, navy, 2) +
    rect(69, 30, 55, 40, '#eab675', 2) + rect(90, 30, 13, 17, '#ffdda9') + rect(76, 54, 20, 9, white, 1) +
    rect(130, 41, 41, 29, teal, 2) + rect(142, 49, 17, 5, white, 2) +
    rect(69, 90, 42, 32, sky, 2) + rect(80, 98, 19, 5, white, 2) +
    rect(117, 81, 54, 41, blue, 2) + rect(137, 81, 13, 16, sky) + rect(124, 106, 20, 9, white, 1),
  returns: backdrop + parcel(68,42,1.31) + line('M181 74Q196 12 95 26',blue,9) +
    path('M69 29 103 4 108 46Z',blue),
  shipping: backdrop + rect(48,41,95,65,blue,5) + path('M143 61H169L195 88V106H143Z',sky) +
    path('M153 68H166L183 86H153Z',white) + rect(54,101,142,8,navy,2) +
    [79,165].map(x => dot(x,108,16,ink) + dot(x,108,7,grey)).join('') +
    line('M35 61H81M25 73H65M43 85H73', '#aac5ed',5),
  store: backdrop + paper(65,43,110,84) + rect(79,77,34,33,pale) + rect(130,77,30,50,navy) +
    dot(136,102,2,white) + path('M82 106 108 80H100L82 98Z',white) +
    [0,1,2,3,4].map(i => path(`M${70+i*20} 23h20L${78+i*28} 55a14 14 0 0 1-28 0Z`, i % 2 ? '#f5deb6' : blue)).join('') +
    rect(69,18,102,7,navy,2) + rect(58,126,124,5,grey,1),
  pages: backdrop + at('rotate(10 125 70)',rect(84,19,88,108,blue,4)) +
    at('rotate(-6 110 75)',paper(64,15,93,110) + rect(75,28,47,5,blue,2) +
      rect(75,42,71,39,pale,2) + dot(126,54,7,amber) + path('M75 81 96 53 114 72 127 62 146 81Z',teal) +
      textRows(75,93,69)),
  redirects: backdrop + paper(43,27,104,75) + rect(43,27,104,14,ink,2) +
    [53,60,67].map(x => dot(x,34,2,white)).join('') + rect(55,51,27,30,pale) + textRows(89,56,46) +
    paper(105,71,93,61) + rect(105,71,93,12,sky,2) + textRows(143,98,43) +
    line('M63 91V111H124',blue,7) + path('M116 95 137 111 116 127Z',blue),
  receipts: backdrop + at('rotate(-12 105 63)',paper(65,13,74,113) + textRows(76,28,51) + textRows(76,53,46)) +
    at('rotate(7 143 96)',rect(86,61,110,69,blue,7) + rect(86,73,110,14,navy) +
      rect(97,97,18,14,amber,3) + rect(126,107,53,4,pale,2)),
  promotions: campaignCalendar,
  audit: backdrop + paper(61,24,97,103) + rect(74,38,47,5,blue,2) +
    [59,78,97].map(y => dot(77,y,4,teal) + rect(87,y-2,55,4,grey,2)).join('') +
    dot(157,98,37,blue) + dot(157,98,29,white) + line('M157 79V98L172 108',ink,4) + dot(157,98,4,coral),
  search: backdrop + paper(58,24,112,96) +
    [37,65,93].map(y => rect(69,y,18,16,pale,2) + textRows(94,y+1,60)).join('') +
    line('M163 99 190 128',navy,14) + dot(142,78,36,blue) + dot(142,78,28,'#edf6ff') +
    textRows(123,71,39,sky) + line('M128 62Q132 57 142 57',white,4),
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
  host: { class: 'relative block h-[136px] w-[218px]] max-w-full', 'aria-hidden': 'true' },
  template: `
    <div class="size-full" [innerHTML]="svg()"></div>
    @if (badge(); as b) {
      <span class="absolute bottom-[8px] right-[38px] flex size-[26px] items-center justify-center rounded-full text-white ring-[3px] ring-card"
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
