import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { LucideDynamicIcon } from '@lucide/angular';
import { IconName, icons } from './icons';

export type IllustrationName = 'brands' | 'customers' | 'products' | 'orders' | 'returns' | 'reviews' | 'newsletter' | 'pages' | 'categories' | 'inventory' | 'store' | 'promotions' | 'discounts' | 'team'
  | 'orders-new' | 'orders-processing' | 'orders-shipped' | 'orders-completed' | 'orders-canceled'
  | 'returns-open' | 'returns-accepted' | 'returns-completed' | 'returns-rejected'
  | 'search' | 'products-active' | 'products-draft' | 'products-archived' | 'stock-ok' | 'reviews-pending' | 'reviews-approved' | 'reviews-rejected' | 'newsletter-confirmed' | 'newsletter-pending' | 'newsletter-unsubscribed' | 'page-published' | 'page-draft' | 'receipts' | 'audit'
  | 'redirects' | 'history' | 'messages' | 'messages-unread' | 'messages-answered' | 'messages-archived';

type Scene = 'brands' | 'customers' | 'products' | 'orders' | 'returns' | 'reviews' | 'newsletter' | 'pages' | 'categories' | 'inventory' | 'store' | 'promotions' | 'discounts' | 'team' | 'search' | 'receipts' | 'audit' | 'redirects' | 'messages';
type Badge = 'check' | 'done' | 'clock' | 'cross' | 'truck' | 'pencil' | 'spark' | 'archive';

/** Each illustration is a scene; state variants (shipped, draft, rejected…) add a status badge to the same scene. */
const MAP: Record<IllustrationName, { scene: Scene; badge?: Badge; muted?: boolean }> = {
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

// Palette: the panel's own tokens — ink, quiet greys and the brand blue as the only accent.
const P = '#2E59AE', PD = '#24478C', PS = '#EDF3FC', PR = '#D6E4F8', K = '#161916', S = '#EEF0EC', S2 = '#DFE2DC', LN = '#E3E6E0', F = '#F7F8F6';

const bar = (x: number, y: number, w: number, h = 5, c = S2, o = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${c}"${o < 1 ? ` opacity="${o}"` : ''}/>`;
const card = (x: number, y: number, w: number, h: number, r = 9) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#fff" stroke="${LN}" filter="url(#svl-sh)"/>`;
const tile = (x: number, y: number, w: number, h: number, c = F, r = 6) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
const avatar = (cx: number, cy: number, r: number, bg = PS, fg = P) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${bg}"/><circle cx="${cx}" cy="${cy - r * 0.22}" r="${r * 0.36}" fill="${fg}"/>` +
  `<path d="M${cx - r * 0.62} ${cy + r * 0.72}a${r * 0.62} ${r * 0.5} 0 0 1 ${r * 1.24} 0z" fill="${fg}"/>`;
const star = (cx: number, cy: number, r: number, c: string) => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    return `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`;
  });
  return `<polygon points="${pts.join(' ')}" fill="${c}" stroke="${c}" stroke-width="1" stroke-linejoin="round"/>`;
};
const browser = (x: number, y: number, w: number, h: number) =>
  card(x, y, w, h, 10) + `<line x1="${x}" y1="${y + 15}" x2="${x + w}" y2="${y + 15}" stroke="${LN}"/>` +
  [0, 8, 16].map((d) => `<circle cx="${x + 10 + d}" cy="${y + 7.5}" r="2.3" fill="${S2}"/>`).join('') +
  tile(x + 40, y + 4, w - 80, 7, S, 3.5);
const cube = (cx: number, cy: number, s: number, top: string, left: string, right: string) =>
  `<path d="M${cx} ${cy - s}l${s} ${s / 2}-${s} ${s / 2}-${s}-${s / 2}z" fill="${top}"/>` +
  `<path d="M${cx - s} ${cy - s / 2}l${s} ${s / 2}v${s * 1.1}l-${s}-${s / 2}z" fill="${left}"/>` +
  `<path d="M${cx} ${cy}l${s}-${s / 2}v${s * 1.1}l-${s} ${s / 2}z" fill="${right}"/>`;
const listRows = (x: number, y: number, w: number, n: number, gap = 24) =>
  Array.from({ length: n }, (_, i) => {
    const yy = y + i * gap;
    return tile(x, yy, 16, 16, S, 4) + bar(x + 22, yy + 2, w * 0.38, 4.5, S2) + bar(x + 22, yy + 10, w * 0.24, 3.5, S) +
      `<rect x="${x + w - 30}" y="${yy + 3}" width="30" height="10" rx="5" fill="${PS}"/>` + bar(x + w - 24, yy + 6.5, 18, 3, P, 0.55) +
      (i < n - 1 ? `<line x1="${x}" y1="${yy + gap - 4}" x2="${x + w}" y2="${yy + gap - 4}" stroke="${S}"/>` : '');
  }).join('');
const percent = (cx: number, cy: number, r: number) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${P}"/>` +
  `<circle cx="${cx - r * 0.33}" cy="${cy - r * 0.33}" r="${r * 0.18}" fill="none" stroke="#fff" stroke-width="1.9"/>` +
  `<circle cx="${cx + r * 0.33}" cy="${cy + r * 0.33}" r="${r * 0.18}" fill="none" stroke="#fff" stroke-width="1.9"/>` +
  `<line x1="${cx + r * 0.38}" y1="${cy - r * 0.42}" x2="${cx - r * 0.38}" y2="${cy + r * 0.42}" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/>`;

const SCENES: Record<Scene, string> = {
  messages:
    card(30, 22, 116, 106, 10) + bar(40, 32, 38, 5, K, 0.85) + bar(118, 32.5, 18, 4) +
    [46, 72, 98].map((y, i) => `<rect x="36" y="${y}" width="104" height="22" rx="6" fill="${i === 0 ? PS : '#fff'}"/>` +
      avatar(47, y + 11, 7, i === 0 ? PR : S, i === 0 ? P : S2) + bar(58, y + 6, 40, 4, i === 0 ? K : S2, i === 0 ? 0.8 : 1) + bar(58, y + 13, 56, 3.5, S) +
      (i === 0 ? `<circle cx="132" cy="${y + 8}" r="3" fill="${P}"/>` : '')).join('') +
    `<path d="M126 58h74a10 10 0 0 1 10 10v34a10 10 0 0 1-10 10h-48l-14 12v-12h-12a10 10 0 0 1-10-10V68a10 10 0 0 1 10-10z" fill="#fff" stroke="${LN}" stroke-linejoin="round" filter="url(#svl-sh)"/>` +
    bar(130, 70, 58, 4.5, K, 0.8) + bar(130, 80, 70, 3.5) + bar(130, 88, 50, 3.5, S) + bar(130, 96, 62, 3.5, S) +
    `<rect x="168" y="24" width="36" height="26" rx="5" fill="${P}"/><path d="M170 27l16 12 16-12" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  products:
    `<g transform="rotate(-7 74 82)" opacity=".75">${card(40, 36, 70, 88)}${tile(47, 43, 56, 44, S)}${bar(47, 95, 36)}${bar(47, 104, 22, 4, S)}</g>` +
    card(98, 20, 94, 112, 10) + tile(105, 27, 80, 58, PS, 7) + cube(145, 56, 17, PR, P, PD) +
    bar(105, 94, 52, 5, K, 0.85) + bar(105, 104, 32, 4) +
    `<rect x="155" y="111" width="30" height="14" rx="7" fill="${P}"/>` + bar(161, 116.5, 18, 3, '#fff'),
  orders:
    card(34, 24, 132, 104) + bar(44, 35, 42, 5, K, 0.85) + bar(138, 35, 18, 5) + listRows(44, 50, 112, 3) +
    card(148, 66, 62, 54) + bar(156, 75, 26, 4) + bar(156, 84, 36, 7, K, 0.85) +
    [10, 16, 12, 20, 26].map((hh, i) => `<rect x="${156 + i * 9}" y="${112 - hh}" width="6" height="${hh}" rx="2" fill="${i === 4 ? P : PR}"/>`).join(''),
  customers:
    `<g opacity=".7">${card(30, 46, 40, 40, 20)}${avatar(50, 66, 12, S, S2)}${card(172, 70, 40, 40, 20)}${avatar(192, 90, 12, S, S2)}</g>` +
    card(64, 20, 112, 110, 10) + avatar(120, 46, 16) + bar(94, 70, 52, 5, K, 0.85) + bar(102, 80, 36, 4) +
    [74, 106, 138].map((x) => `<rect x="${x}" y="94" width="28" height="24" rx="5" fill="${F}" stroke="${LN}"/>` + bar(x + 6, 101, 12, 3.5, S2) + bar(x + 6, 108, 16, 4, K, 0.7)).join(''),
  returns:
    `<g filter="url(#svl-sh)">${cube(120, 66, 42, '#FBFBFA', '#F1F2EF', '#E6E8E3')}</g>` +
    `<path d="M120 24l42 21-42 21-42-21z M78 45v46.2l42 21 42-21V45" fill="none" stroke="${LN}" stroke-linejoin="round"/><line x1="120" y1="66" x2="120" y2="112" stroke="${LN}"/>` +
    `<path d="M99 34.5l42 21v9l-42-21z" fill="${PR}"/>` +
    `<path d="M178 88c-6 28-42 42-86 32" fill="none" stroke="${P}" stroke-width="3" stroke-linecap="round"/><path d="M99 111l-9 9 12 4" fill="none" stroke="${P}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  reviews:
    `<g opacity=".55">${card(62, 16, 116, 70)}</g>` + card(44, 30, 152, 84, 10) + avatar(64, 50, 10) + bar(81, 44, 44, 5, K, 0.85) + bar(81, 54, 26, 3.5) +
    [0, 1, 2, 3, 4].map((i) => star(60 + i * 14, 74, 5.5, i < 4 ? K : S2)).join('') +
    bar(54, 88, 120, 3.5, S) + bar(54, 96, 84, 3.5, S) +
    card(156, 96, 54, 26, 13) + star(170, 109, 6, P) + bar(181, 107, 20, 4),
  newsletter:
    card(74, 22, 92, 74, 8) + tile(82, 30, 76, 16, PS, 4) + bar(88, 36, 32, 4, P, 0.6) + bar(82, 54, 70, 3.5) + bar(82, 62, 56, 3.5, S) + bar(82, 70, 64, 3.5, S) +
    `<path d="M54 70l66 34 66-34v54a6 6 0 0 1-6 6H60a6 6 0 0 1-6-6z" fill="#fff" stroke="${LN}" stroke-linejoin="round" filter="url(#svl-sh)"/>` +
    `<path d="M57 128l50-32M183 128l-50-32" stroke="${LN}"/><circle cx="178" cy="64" r="11" fill="none" stroke="${PR}" stroke-width="2"/><circle cx="178" cy="64" r="6.5" fill="${P}"/>`,
  pages:
    browser(34, 20, 172, 112) + tile(44, 44, 152, 38, PS, 6) + bar(56, 52, 64, 6, P, 0.85) + bar(56, 63, 42, 4, PR) +
    `<rect x="56" y="71" width="26" height="6" rx="3" fill="${P}"/>` +
    `<rect x="44" y="90" width="72" height="32" rx="5" fill="${F}" stroke="${LN}"/><rect x="124" y="90" width="72" height="32" rx="5" fill="${F}" stroke="${LN}"/>` +
    bar(52, 98, 40, 4) + bar(52, 106, 52, 3.5, S) + bar(132, 98, 40, 4) + bar(132, 106, 52, 3.5, S),
  store:
    browser(34, 20, 172, 112) + bar(44, 44, 26, 5, K, 0.85) + bar(146, 44.5, 14, 4) + bar(166, 44.5, 14, 4) +
    `<circle cx="192" cy="46.5" r="4" fill="${PS}" stroke="${PR}"/>` +
    [44, 96, 148].map((x, i) => tile(x, 58, 48, 38, i === 1 ? PS : F, 5) + bar(x, 102, 32, 4) + bar(x, 110, 20, 4, K, 0.75)).join('') +
    cube(120, 78, 11, PR, P, PD),
  categories:
    `<path d="M120 46v14M60 60h120M60 60v16M120 60v16M180 60v16M120 98v14" fill="none" stroke="${S2}" stroke-width="1.5"/>` +
    card(86, 22, 68, 24, 7) + `<circle cx="98" cy="34" r="4" fill="${P}"/>` + bar(107, 31.5, 36, 5, K, 0.85) +
    [32, 92, 152].map((x, i) => card(x, 76, 56, 22, 6) + `<circle cx="${x + 10}" cy="87" r="3" fill="${i === 1 ? P : S2}"/>` + bar(x + 18, 85, 28, 4)).join('') +
    card(98, 112, 44, 18, 5) + bar(106, 119, 28, 4, S),
  inventory:
    `<rect x="40" y="116" width="128" height="5" rx="2.5" fill="${S2}"/>` +
    [[46, 76], [96, 76], [71, 36]].map(([x, y], i) =>
      `<rect x="${x}" y="${y}" width="46" height="40" rx="4" fill="${i === 2 ? '#fff' : F}" stroke="${LN}" filter="url(#svl-sh)"/>` +
      `<rect x="${x + 17}" y="${y}" width="12" height="13" fill="${i === 2 ? PR : S2}"/>` + bar(x + 8, y + 28, 18, 3.5, S2)).join('') +
    card(150, 30, 62, 50, 8) + bar(158, 39, 26, 4) + bar(158, 48, 38, 7, K, 0.85) +
    `<rect x="158" y="63" width="46" height="6" rx="3" fill="${S}"/><rect x="158" y="63" width="32" height="6" rx="3" fill="${P}"/>`,
  promotions:
    `<path d="M72 34h86a8 8 0 0 1 8 8v64a8 8 0 0 1-8 8H72L48 74z" fill="#fff" stroke="${LN}" stroke-linejoin="round" filter="url(#svl-sh)"/>` +
    `<circle cx="64" cy="74" r="4.5" fill="#fff" stroke="${S2}" stroke-width="1.5"/>` +
    bar(86, 52, 40, 5) + `<line x1="83" y1="54.5" x2="130" y2="54.5" stroke="#8A8F88" stroke-width="1.5"/>` +
    bar(86, 66, 58, 10, K, 0.85) + bar(86, 86, 34, 4, S) + bar(86, 94, 50, 4, S) + percent(168, 40, 17),
  discounts:
    card(40, 42, 160, 66, 9) +
    `<path d="M143 42.5a7 7 0 0 0 14 0zM143 107.5a7 7 0 0 1 14 0z" fill="#fff" stroke="${LN}"/><rect x="143.5" y="41" width="13" height="2" fill="#fff"/><rect x="143.5" y="107" width="13" height="2" fill="#fff"/>` +
    `<line x1="150" y1="52" x2="150" y2="98" stroke="${S2}" stroke-dasharray="3 3"/>` +
    bar(54, 56, 44, 5, K, 0.85) + `<rect x="54" y="68" width="78" height="22" rx="5" fill="${PS}" stroke="${PR}" stroke-dasharray="4 3"/>` + bar(64, 76.5, 50, 5, P, 0.75) +
    percent(175, 75, 14),
  team:
    card(46, 50, 148, 76, 10) +
    `<circle cx="98" cy="48" r="16" fill="#fff"/>${avatar(98, 48, 13, S, S2)}<circle cx="120" cy="44" r="18" fill="#fff"/>${avatar(120, 44, 15)}` +
    `<circle cx="142" cy="48" r="16" fill="#fff"/><circle cx="142" cy="48" r="13" fill="#fff" stroke="${P}" stroke-width="1.5" stroke-dasharray="3 2.5"/>` +
    `<path d="M142 43v10M137 48h10" stroke="${P}" stroke-width="1.8" stroke-linecap="round"/>` +
    bar(84, 76, 72, 5, K, 0.85) + bar(96, 86, 48, 4) + `<rect x="91" y="100" width="58" height="15" rx="7.5" fill="${P}"/>` + bar(104, 106, 32, 3, '#fff'),
  search:
    `<g opacity=".5">${card(36, 24, 136, 100)}${listRows(46, 36, 116, 4, 22)}</g>` +
    `<circle cx="152" cy="80" r="25" fill="#fff" fill-opacity=".9" stroke="${K}" stroke-width="4"/>` +
    `<line x1="170" y1="98" x2="190" y2="118" stroke="${K}" stroke-width="8" stroke-linecap="round"/>` + bar(140, 74, 24, 4) + bar(144, 82, 16, 3.5, S),
  receipts:
    `<path d="M76 16h88a6 6 0 0 1 6 6v108l-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5V22a6 6 0 0 1 6-6z" fill="#fff" stroke="${LN}" stroke-linejoin="round" filter="url(#svl-sh)"/>` +
    bar(84, 28, 32, 5, K, 0.85) + `<rect x="148" y="26" width="10" height="10" rx="2.5" fill="${P}"/>` +
    [46, 56, 66].map((y) => bar(84, y, 46, 3.5) + bar(140, y, 18, 3.5)).join('') +
    `<line x1="84" y1="80" x2="158" y2="80" stroke="${S}"/>` + bar(84, 90, 26, 4, S2) + bar(130, 88, 28, 7, K, 0.85) +
    `<circle cx="170" cy="108" r="15" fill="${PS}" stroke="${PR}"/><path d="M163.5 108l4.5 4.5 8.5-9" fill="none" stroke="${P}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  audit:
    `<line x1="64" y1="34" x2="64" y2="118" stroke="${S2}" stroke-width="2"/>` +
    [28, 64, 100].map((y, i) =>
      `<circle cx="64" cy="${y + 13}" r="5.5" fill="${i === 0 ? P : '#fff'}" stroke="${i === 0 ? P : S2}" stroke-width="2"/>` +
      `<g${i === 2 ? ' opacity=".55"' : ''}>${card(80, y, 118, 26, 7)}${avatar(93, y + 13, 7, i === 0 ? PS : S, i === 0 ? P : S2)}${bar(106, y + 8, 50, 4, i === 0 ? K : S2, i === 0 ? 0.8 : 1)}${bar(106, y + 15, 30, 3.5, S)}${bar(170, y + 11, 18, 3.5, S)}</g>`).join(''),
  redirects:
    `<g opacity=".6">${card(28, 32, 126, 28, 14)}<circle cx="44" cy="46" r="5" fill="${S}"/>${bar(56, 44, 70, 4)}<line x1="54" y1="46" x2="130" y2="46" stroke="#8A8F88" stroke-width="1.3"/></g>` +
    `<path d="M62 62c0 26 6 38 24 38" fill="none" stroke="${P}" stroke-width="2.6" stroke-linecap="round"/><path d="M80 93l8 7-8 7" fill="none" stroke="${P}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    card(94, 86, 126, 28, 14) + `<circle cx="110" cy="100" r="5" fill="${P}"/>` + bar(122, 98, 78, 4, K, 0.8) +
    `<rect x="172" y="42" width="32" height="14" rx="7" fill="${PS}"/>` + bar(179, 47.5, 18, 3, P, 0.6),
  brands:
    `<g opacity=".6"><g transform="rotate(-10 84 78)">${card(52, 40, 64, 76)}${tile(62, 50, 44, 30, S)}</g><g transform="rotate(10 156 78)">${card(124, 40, 64, 76)}${tile(134, 50, 44, 30, S)}</g></g>` +
    card(84, 26, 72, 92, 10) + `<circle cx="120" cy="58" r="20" fill="${PS}"/><path d="M120 45l12 13-12 13-12-13z" fill="${P}"/><path d="M120 51l6 7-6 7-6-7z" fill="${PR}"/>` +
    bar(100, 90, 40, 5, K, 0.85) + bar(108, 100, 24, 4),
};

const FRAME = (body: string, muted: boolean) =>
  `<svg viewBox="0 0 240 150" width="100%" height="100%" focusable="false" xmlns="http://www.w3.org/2000/svg">` +
  `<defs><pattern id="svl-dots" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" fill="#D9DCD5"/></pattern>` +
  `<radialGradient id="svl-fade" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>` +
  `<mask id="svl-mask"><rect width="240" height="150" fill="url(#svl-fade)"/></mask>` +
  `<filter id="svl-sh" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="1" stdDeviation="0.6" flood-color="#161916" flood-opacity=".05"/>` +
  `<feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#161916" flood-opacity=".07"/></filter></defs>` +
  `<rect width="240" height="150" fill="url(#svl-dots)" mask="url(#svl-mask)"/>` +
  `<g${muted ? ' opacity=".6"' : ''}>${body}</g></svg>`;

/** The SVG markup of an illustration's scene (without the status badge). */
export const illustrationSvg = (name: IllustrationName): string => FRAME(SCENES[MAP[name].scene], !!MAP[name].muted);

/**
 * Empty-state illustrations: small, original "product UI" scenes drawn in the panel's own palette — white cards,
 * quiet grey placeholders and the brand blue as the only accent — on a faded dot grid. State variants (shipped,
 * draft, rejected…) add a status badge to the same scene. The markup is static and built here, so it is trusted.
 * Decorative only — hidden from assistive technology.
 */
@Component({
  selector: 'sv-illustration',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block h-[131px] w-[210px] max-w-full', 'aria-hidden': 'true' },
  template: `
    <div class="size-full" [innerHTML]="svg()"></div>
    @if (badge(); as b) {
      <span class="absolute bottom-[4px] right-[20px] flex size-[26px] items-center justify-center rounded-full text-white ring-[3px] ring-card"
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
