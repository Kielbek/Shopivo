import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type IllustrationName = 'brands' | 'customers' | 'products' | 'orders' | 'returns' | 'reviews' | 'newsletter' | 'pages' | 'categories' | 'inventory' | 'store' | 'promotions' | 'discounts' | 'team'
  | 'orders-new' | 'orders-processing' | 'orders-shipped' | 'orders-completed' | 'orders-canceled'
  | 'returns-open' | 'returns-accepted' | 'returns-completed' | 'returns-rejected'
  | 'search' | 'products-active' | 'products-draft' | 'products-archived' | 'stock-ok' | 'reviews-pending' | 'reviews-approved' | 'reviews-rejected' | 'newsletter-confirmed' | 'newsletter-pending' | 'newsletter-unsubscribed' | 'page-published' | 'page-draft' | 'receipts' | 'audit';

type Scene = 'brands' | 'customers' | 'products' | 'orders' | 'returns' | 'reviews' | 'newsletter' | 'pages' | 'categories' | 'inventory' | 'store' | 'promotions' | 'discounts' | 'team' | 'search' | 'receipts' | 'audit';
type Badge = 'check' | 'done' | 'clock' | 'cross' | 'truck' | 'pencil' | 'spark' | 'archive';

/** Each illustration is a scene; state variants (shipped, draft, rejected…) add a status badge to the same scene. */
const MAP: Record<IllustrationName, { scene: Scene; tint: string; badge?: Badge; muted?: boolean }> = {
  brands: { scene: 'brands', tint: '#FFF1D6' },
  customers: { scene: 'customers', tint: '#E8EEFF' },
  products: { scene: 'products', tint: '#FFE7EE' },
  orders: { scene: 'orders', tint: '#FFF1D6' },
  returns: { scene: 'returns', tint: '#E3F4FF' },
  reviews: { scene: 'reviews', tint: '#FFF1D6' },
  newsletter: { scene: 'newsletter', tint: '#E8EEFF' },
  pages: { scene: 'pages', tint: '#EFEAFF' },
  categories: { scene: 'categories', tint: '#E8EEFF' },
  inventory: { scene: 'inventory', tint: '#DFF7EF' },
  store: { scene: 'store', tint: '#FFE9E3' },
  promotions: { scene: 'promotions', tint: '#FFE7EE' },
  discounts: { scene: 'discounts', tint: '#EFEAFF' },
  team: { scene: 'team', tint: '#E8EEFF' },
  search: { scene: 'search', tint: '#E3F4FF' },
  receipts: { scene: 'receipts', tint: '#DFF7EF' },
  audit: { scene: 'audit', tint: '#EFEAFF' },
  'orders-new': { scene: 'orders', tint: '#FFF1D6', badge: 'spark' },
  'orders-processing': { scene: 'orders', tint: '#FFF1D6', badge: 'clock' },
  'orders-shipped': { scene: 'orders', tint: '#E3F4FF', badge: 'truck' },
  'orders-completed': { scene: 'orders', tint: '#DFF7EF', badge: 'check' },
  'orders-canceled': { scene: 'orders', tint: '#FFE9E3', badge: 'cross', muted: true },
  'returns-open': { scene: 'returns', tint: '#FFF1D6', badge: 'clock' },
  'returns-accepted': { scene: 'returns', tint: '#E3F4FF', badge: 'done' },
  'returns-completed': { scene: 'returns', tint: '#DFF7EF', badge: 'check' },
  'returns-rejected': { scene: 'returns', tint: '#FFE9E3', badge: 'cross', muted: true },
  'products-active': { scene: 'products', tint: '#DFF7EF', badge: 'check' },
  'products-draft': { scene: 'products', tint: '#EFEAFF', badge: 'pencil' },
  'products-archived': { scene: 'products', tint: '#EEF1F6', badge: 'archive', muted: true },
  'stock-ok': { scene: 'inventory', tint: '#DFF7EF', badge: 'check' },
  'reviews-pending': { scene: 'reviews', tint: '#FFF1D6', badge: 'clock' },
  'reviews-approved': { scene: 'reviews', tint: '#DFF7EF', badge: 'check' },
  'reviews-rejected': { scene: 'reviews', tint: '#FFE9E3', badge: 'cross', muted: true },
  'newsletter-confirmed': { scene: 'newsletter', tint: '#DFF7EF', badge: 'check' },
  'newsletter-pending': { scene: 'newsletter', tint: '#FFF1D6', badge: 'clock' },
  'newsletter-unsubscribed': { scene: 'newsletter', tint: '#FFE9E3', badge: 'cross', muted: true },
  'page-published': { scene: 'pages', tint: '#DFF7EF', badge: 'check' },
  'page-draft': { scene: 'pages', tint: '#EFEAFF', badge: 'pencil' },
};

const BADGE_COLOR: Record<Badge, string> = {
  check: '#12B886', done: '#3B6CF6', clock: '#FFA91F', cross: '#FF5A4E', truck: '#2E9BF0', pencil: '#7C5CFF', spark: '#FF5DA2', archive: '#64748B',
};

/**
 * Spot illustrations for first-time empty states — original Sklepo artwork: a soft tinted blob, white cards and
 * vivid accents (blue, violet, pink, coral, sunny yellow, mint), with a status badge for state-specific variants.
 * Decorative only — hidden from assistive technology.
 */
@Component({
  selector: 'sv-illustration',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 240 180" class="h-auto w-full" focusable="false">
      <path d="M58 66c10-30 48-46 84-40s60 30 56 64-28 60-72 60-74-22-72-50c1-14 0-22 4-34z" [attr.fill]="spec().tint"/>
      <circle cx="44" cy="58" r="4" fill="#FFC53D"/><circle cx="204" cy="44" r="5" fill="none" stroke="#7C5CFF" stroke-width="2.5"/>
      <path d="M202 92l2.4 5.6 5.6 2.4-5.6 2.4-2.4 5.6-2.4-5.6-5.6-2.4 5.6-2.4z" fill="#FF5DA2"/><circle cx="40" cy="132" r="3" fill="#3B6CF6"/>
      <g [attr.opacity]="spec().muted ? 0.6 : 1">
      @switch (spec().scene) {
      @case ('products') {
        <g transform="rotate(-9 88 98)"><rect x="54" y="58" width="64" height="84" rx="10" fill="#1B2A5A" opacity=".08" transform="translate(4 5)"/><rect x="54" y="58" width="64" height="84" rx="10" fill="#7C5CFF"/><circle cx="86" cy="88" r="16" fill="#fff" opacity=".9"/><circle cx="86" cy="88" r="7" fill="#FFC53D"/><rect x="64" y="118" width="34" height="5" rx="2.5" fill="#fff" opacity=".7"/></g>
        <rect x="100" y="40" width="76" height="102" rx="11" fill="#1B2A5A" opacity=".1" transform="translate(4 6)"/><rect x="100" y="40" width="76" height="102" rx="11" fill="#fff"/>
        <rect x="108" y="48" width="60" height="50" rx="8" fill="#FFE3EC"/>
        <path d="M126 60l7-4h10l7 4 7 8-7 5-3-3v20h-21V70l-3 3-7-5z" fill="#FF5A7A"/><path d="M133 56q5 5 10 0" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>
        <rect x="108" y="106" width="40" height="5" rx="2.5" fill="#1E2A4A"/><rect x="108" y="116" width="26" height="4" rx="2" fill="#D9E0EE"/>
        <rect x="140" y="122" width="28" height="12" rx="6" fill="#3B6CF6"/><rect x="146" y="126.5" width="16" height="3" rx="1.5" fill="#fff"/>
        <circle cx="166" cy="52" r="5" fill="#fff"/><path d="M163.6 51.4a1.6 1.6 0 0 1 2.4-1.4 1.6 1.6 0 0 1 2.4 1.4c0 1.4-2.4 3-2.4 3s-2.4-1.6-2.4-3z" fill="#FF5A7A"/>
      }
      @case ('orders') {
        <rect x="92" y="38" width="56" height="74" rx="6" fill="#fff"/><rect x="100" y="48" width="24" height="5" rx="2.5" fill="#3B6CF6"/>
        <rect x="100" y="60" width="38" height="4" rx="2" fill="#D9E0EE"/><rect x="100" y="69" width="30" height="4" rx="2" fill="#D9E0EE"/><rect x="100" y="78" width="36" height="4" rx="2" fill="#D9E0EE"/>
        <path d="M74 98l12-14h68l12 14z" fill="#E59A00"/>
        <path d="M74 98L54 88l10-11 22 7z" fill="#FFD66B"/><path d="M166 98l20-10-10-11-22 7z" fill="#FFD66B"/>
        <rect x="74" y="98" width="92" height="56" rx="4" fill="#1B2A5A" opacity=".1" transform="translate(4 5)"/><rect x="74" y="98" width="92" height="56" rx="4" fill="#FFC53D"/>
        <rect x="112" y="98" width="16" height="56" fill="#FFD66B"/>
        <rect x="84" y="120" width="22" height="16" rx="3" fill="#fff"/><rect x="88" y="125" width="14" height="2.5" rx="1.25" fill="#FF5A4E"/><rect x="88" y="130" width="10" height="2.5" rx="1.25" fill="#D9E0EE"/>
      }
      @case ('returns') {
        <rect x="70" y="82" width="88" height="66" rx="5" fill="#1B2A5A" opacity=".1" transform="translate(4 5)"/><rect x="70" y="82" width="88" height="66" rx="5" fill="#FFC53D"/>
        <rect x="64" y="70" width="100" height="18" rx="4" fill="#FFD66B"/><rect x="106" y="70" width="16" height="78" fill="#FFE39A"/>
        <rect x="80" y="122" width="20" height="14" rx="3" fill="#fff"/>
        <path d="M86 52c12-18 40-22 58-8" fill="none" stroke="#2E9BF0" stroke-width="5" stroke-linecap="round"/><path d="M78 44l8 9 11-5" fill="none" stroke="#2E9BF0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      }
      @case ('reviews') {
        <path d="M58 46h104a10 10 0 0 1 10 10v44a10 10 0 0 1-10 10H104l-18 16v-16H58a10 10 0 0 1-10-10V56a10 10 0 0 1 10-10z" fill="#1B2A5A" opacity=".1" transform="translate(4 5)"/>
        <path d="M58 46h104a10 10 0 0 1 10 10v44a10 10 0 0 1-10 10H104l-18 16v-16H58a10 10 0 0 1-10-10V56a10 10 0 0 1 10-10z" fill="#fff"/>
        @for (x of [70, 89, 108, 127]; track x) {<polygon points="0,-8 2.4,-2.8 7.6,-2.5 3.8,1.4 4.8,6.9 0,3.9 -4.8,6.9 -3.8,1.4 -7.6,-2.5 -2.4,-2.8" [attr.transform]="'translate(' + x + ' 70)'" fill="#FFB800"/>}
        <polygon points="0,-8 2.4,-2.8 7.6,-2.5 3.8,1.4 4.8,6.9 0,3.9 -4.8,6.9 -3.8,1.4 -7.6,-2.5 -2.4,-2.8" transform="translate(146 70)" fill="#E3E8F2"/>
        <rect x="62" y="88" width="80" height="4" rx="2" fill="#D9E0EE"/><rect x="62" y="96" width="56" height="4" rx="2" fill="#D9E0EE"/>
        @if (!spec().badge) {<circle cx="168" cy="122" r="20" fill="#FF5DA2"/><path d="M168 132l-8-7.6a5 5 0 0 1 8-6.4 5 5 0 0 1 8 6.4z" fill="#fff"/>}
      }
      @case ('newsletter') {
        <path d="M150 50l38-16-12 38-9-12z" fill="#FFC53D"/><path d="M167 60l21-26-32 18z" fill="#E59A00"/>
        <path d="M150 64q-10 6-20 6" fill="none" stroke="#9AA8C7" stroke-width="2" stroke-dasharray="3 4" stroke-linecap="round"/>
        <rect x="66" y="84" width="108" height="68" rx="9" fill="#1B2A5A" opacity=".1" transform="translate(4 5)"/><rect x="66" y="84" width="108" height="68" rx="9" fill="#2F5BEA"/>
        <rect x="80" y="56" width="80" height="62" rx="5" fill="#fff"/><rect x="88" y="65" width="22" height="16" rx="3" fill="#FFE3EC"/><circle cx="99" cy="73" r="4" fill="#FF5A7A"/>
        <rect x="116" y="66" width="34" height="4" rx="2" fill="#1E2A4A"/><rect x="116" y="75" width="24" height="3.5" rx="1.75" fill="#D9E0EE"/><rect x="88" y="88" width="62" height="3.5" rx="1.75" fill="#D9E0EE"/>
        <path d="M66 92l54 32 54-32v51a9 9 0 0 1-9 9H75a9 9 0 0 1-9-9z" fill="#3B6CF6"/><path d="M66 150l40-28M174 150l-40-28" stroke="#2F5BEA" stroke-width="2.5"/>
      }
      @case ('pages') {
        <rect x="52" y="40" width="136" height="104" rx="10" fill="#1B2A5A" opacity=".1" transform="translate(4 6)"/><rect x="52" y="40" width="136" height="104" rx="10" fill="#fff"/>
        <path d="M52 50a10 10 0 0 1 10-10h116a10 10 0 0 1 10 10v6H52z" fill="#F1F4FA"/><circle cx="63" cy="48" r="2.8" fill="#FF5A4E"/><circle cx="72" cy="48" r="2.8" fill="#FFC53D"/><circle cx="81" cy="48" r="2.8" fill="#12B886"/>
        <rect x="62" y="64" width="58" height="46" rx="7" fill="#7C5CFF"/><circle cx="106" cy="76" r="6" fill="#FFC53D"/><path d="M62 104l17-18 12 12 8-7 21 17v-1a7 7 0 0 1-7 3H69a7 7 0 0 1-7-6z" fill="#B7A6FF"/>
        <rect x="130" y="66" width="44" height="6" rx="3" fill="#1E2A4A"/><rect x="130" y="78" width="38" height="4" rx="2" fill="#D9E0EE"/><rect x="130" y="87" width="42" height="4" rx="2" fill="#D9E0EE"/>
        <rect x="130" y="98" width="30" height="12" rx="6" fill="#FF5DA2"/>
        <rect x="62" y="120" width="112" height="4" rx="2" fill="#E3E8F2"/><rect x="62" y="129" width="84" height="4" rx="2" fill="#E3E8F2"/>
      }
      @case ('categories') {
        <path d="M60 56a5 5 0 0 1 5-5h20l7 7h63a5 5 0 0 1 5 5v52a5 5 0 0 1-5 5H65a5 5 0 0 1-5-5z" fill="#FFC53D"/>
        <path d="M72 74a5 5 0 0 1 5-5h20l7 7h63a5 5 0 0 1 5 5v52a5 5 0 0 1-5 5H77a5 5 0 0 1-5-5z" fill="#FF5DA2"/>
        <path d="M84 92a5 5 0 0 1 5-5h20l7 7h63a5 5 0 0 1 5 5v52a5 5 0 0 1-5 5H89a5 5 0 0 1-5-5z" fill="#1B2A5A" opacity=".1" transform="translate(4 5)"/>
        <path d="M84 92a5 5 0 0 1 5-5h20l7 7h63a5 5 0 0 1 5 5v52a5 5 0 0 1-5 5H89a5 5 0 0 1-5-5z" fill="#3B6CF6"/>
        <rect x="98" y="112" width="40" height="5" rx="2.5" fill="#fff" opacity=".85"/><rect x="98" y="122" width="26" height="5" rx="2.5" fill="#fff" opacity=".5"/>
      }
      @case ('inventory') {
        <rect x="58" y="36" width="7" height="122" rx="3" fill="#1E2A4A"/><rect x="175" y="36" width="7" height="122" rx="3" fill="#1E2A4A"/>
        <rect x="58" y="88" width="124" height="6" rx="3" fill="#1E2A4A"/><rect x="58" y="142" width="124" height="6" rx="3" fill="#1E2A4A"/>
        <rect x="70" y="56" width="32" height="32" rx="4" fill="#FFC53D"/><rect x="82" y="56" width="8" height="32" fill="#FFE39A"/>
        <rect x="106" y="66" width="26" height="22" rx="4" fill="#FF5DA2"/><rect x="136" y="50" width="34" height="38" rx="4" fill="#12B886"/><rect x="142" y="58" width="22" height="5" rx="2.5" fill="#fff" opacity=".6"/>
        <rect x="70" y="108" width="44" height="34" rx="4" fill="#3B6CF6"/><rect x="88" y="108" width="8" height="34" fill="#6C93FF"/>
        <rect x="118" y="116" width="26" height="26" rx="4" fill="#7C5CFF"/><rect x="148" y="122" width="22" height="20" rx="4" fill="#FF7A45"/>
      }
      @case ('store') {
        <rect x="62" y="74" width="116" height="78" rx="4" fill="#1B2A5A" opacity=".1" transform="translate(4 5)"/><rect x="62" y="74" width="116" height="78" rx="4" fill="#fff"/>
        <rect x="54" y="46" width="132" height="12" rx="4" fill="#1E2A4A"/>
        @for (i of [0, 1, 2, 3, 4, 5]; track i) {<path [attr.d]="'M' + (56 + i * 22) + ' 58h22v14a11 11 0 0 1-22 0z'" [attr.fill]="i % 2 ? '#fff' : '#FF5A4E'"/>}
        <rect x="74" y="98" width="40" height="30" rx="4" fill="#E3F4FF"/><path d="M78 124l10-12 8 8 6-5 10 9z" fill="#2E9BF0"/>
        <rect x="126" y="98" width="38" height="54" rx="4" fill="#3B6CF6"/><circle cx="156" cy="126" r="2.5" fill="#fff"/>
        <rect x="80" y="134" width="28" height="18" rx="3" fill="#FFC53D"/>
      }
      @case ('promotions') {
        <g transform="rotate(-12 116 96)"><path d="M88 58h70a9 9 0 0 1 9 9v60a9 9 0 0 1-9 9H88l-28-39z" fill="#1B2A5A" opacity=".1" transform="translate(5 6)"/>
        <path d="M88 58h70a9 9 0 0 1 9 9v60a9 9 0 0 1-9 9H88l-28-39z" fill="#FF5DA2"/><circle cx="84" cy="97" r="6.5" fill="#fff"/>
        <circle cx="112" cy="82" r="8.5" fill="none" stroke="#fff" stroke-width="5"/><circle cx="144" cy="112" r="8.5" fill="none" stroke="#fff" stroke-width="5"/><path d="M147 76l-38 42" stroke="#fff" stroke-width="5" stroke-linecap="round"/></g>
        <circle cx="172" cy="134" r="22" fill="#fff"/><circle cx="172" cy="134" r="17" fill="#FFC53D"/><path d="M172 125v9l6 5" fill="none" stroke="#1E2A4A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      }
      @case ('discounts') {
        <rect x="52" y="58" width="136" height="68" rx="10" fill="#1B2A5A" opacity=".1" transform="translate(4 5)"/><rect x="52" y="58" width="136" height="68" rx="10" fill="#fff"/>
        <path d="M52 68a10 10 0 0 1 10-10h50v68H62a10 10 0 0 1-10-10z" fill="#7C5CFF"/>
        <circle cx="112" cy="58" r="7" [attr.fill]="spec().tint"/><circle cx="112" cy="126" r="7" [attr.fill]="spec().tint"/><path d="M112 70v44" stroke="#C9D1E3" stroke-width="2.5" stroke-dasharray="4 4" stroke-linecap="round"/>
        <circle cx="72" cy="80" r="6" fill="none" stroke="#fff" stroke-width="4"/><circle cx="92" cy="104" r="6" fill="none" stroke="#fff" stroke-width="4"/><path d="M94 76l-24 32" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>
        <rect x="124" y="74" width="42" height="6" rx="3" fill="#1E2A4A"/><rect x="124" y="86" width="30" height="4" rx="2" fill="#D9E0EE"/>
        <rect x="124" y="98" width="52" height="14" rx="7" fill="#FFC53D"/><rect x="132" y="103.5" width="36" height="3" rx="1.5" fill="#1E2A4A" opacity=".55"/>
      }
      @case ('team') {
        <circle cx="86" cy="96" r="30" fill="#FF5DA2"/><circle cx="86" cy="88" r="10" fill="#fff"/><path d="M68 116a18 15 0 0 1 36 0z" fill="#fff"/>
        <circle cx="154" cy="96" r="30" fill="#FFC53D"/><circle cx="154" cy="88" r="10" fill="#fff"/><path d="M136 116a18 15 0 0 1 36 0z" fill="#fff"/>
        <circle cx="120" cy="90" r="38" fill="#fff"/><circle cx="120" cy="90" r="34" fill="#3B6CF6"/><circle cx="120" cy="80" r="12" fill="#fff"/><path d="M98 110a22 18 0 0 1 44 0z" fill="#fff"/>
        <circle cx="146" cy="128" r="15" fill="#fff"/><circle cx="146" cy="128" r="12" fill="#12B886"/><path d="M146 122v12M140 128h12" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>
      }
      @case ('customers') {
        <rect x="74" y="40" width="92" height="104" rx="11" fill="#1B2A5A" opacity=".1" transform="translate(4 6)"/><rect x="74" y="40" width="92" height="104" rx="11" fill="#fff"/>
        <circle cx="120" cy="74" r="20" fill="#E8EEFF"/><circle cx="120" cy="69" r="7.5" fill="#3B6CF6"/><path d="M106 88a14 12 0 0 1 28 0z" fill="#3B6CF6"/>
        <rect x="98" y="104" width="44" height="6" rx="3" fill="#1E2A4A"/><rect x="104" y="116" width="32" height="4" rx="2" fill="#D9E0EE"/>
        <rect x="100" y="126" width="40" height="10" rx="5" fill="#E3F7F1"/><rect x="108" y="129.5" width="24" height="3" rx="1.5" fill="#12B886"/>
        <circle cx="62" cy="112" r="16" fill="#FF5DA2"/><circle cx="62" cy="108" r="5" fill="#fff"/><path d="M53 121a9 8 0 0 1 18 0z" fill="#fff"/>
        <circle cx="180" cy="62" r="14" fill="#FFC53D"/><circle cx="180" cy="58.5" r="4.5" fill="#fff"/><path d="M172 70a8 7 0 0 1 16 0z" fill="#fff"/>
      }
      @case ('search') {
        <rect x="64" y="42" width="84" height="104" rx="10" fill="#1B2A5A" opacity=".1" transform="translate(4 6)"/><rect x="64" y="42" width="84" height="104" rx="10" fill="#fff"/>
        <rect x="74" y="56" width="42" height="6" rx="3" fill="#1E2A4A"/><rect x="74" y="70" width="60" height="4" rx="2" fill="#D9E0EE"/><rect x="74" y="79" width="52" height="4" rx="2" fill="#D9E0EE"/>
        <rect x="74" y="92" width="58" height="4" rx="2" fill="#D9E0EE"/><rect x="74" y="101" width="40" height="4" rx="2" fill="#D9E0EE"/>
        <path d="M162 124l20 20" stroke="#1E2A4A" stroke-width="11" stroke-linecap="round"/>
        <circle cx="144" cy="106" r="27" fill="#fff" fill-opacity=".75"/><circle cx="144" cy="106" r="27" fill="none" stroke="#3B6CF6" stroke-width="8"/>
        <path d="M132 98a14 14 0 0 1 12-6" fill="none" stroke="#9DB7FF" stroke-width="3.5" stroke-linecap="round"/>
      }
      @case ('receipts') {
        <path d="M84 40h72v108l-9-7-9 7-9-7-9 7-9-7-9 7-9-7-9 7z" fill="#1B2A5A" opacity=".1" transform="translate(4 5)"/>
        <path d="M84 40h72v108l-9-7-9 7-9-7-9 7-9-7-9 7-9-7-9 7z" fill="#fff"/>
        <rect x="94" y="52" width="30" height="6" rx="3" fill="#12B886"/>
        <rect x="94" y="68" width="40" height="4" rx="2" fill="#D9E0EE"/><rect x="138" y="68" width="10" height="4" rx="2" fill="#D9E0EE"/>
        <rect x="94" y="78" width="34" height="4" rx="2" fill="#D9E0EE"/><rect x="138" y="78" width="10" height="4" rx="2" fill="#D9E0EE"/>
        <rect x="94" y="88" width="38" height="4" rx="2" fill="#D9E0EE"/><rect x="138" y="88" width="10" height="4" rx="2" fill="#D9E0EE"/>
        <path d="M94 102h54" stroke="#C9D1E3" stroke-width="2" stroke-dasharray="3 3"/><rect x="94" y="110" width="24" height="6" rx="3" fill="#1E2A4A"/><rect x="128" y="110" width="20" height="6" rx="3" fill="#1E2A4A"/>
        <circle cx="70" cy="122" r="17" fill="#FFC53D"/><circle cx="70" cy="122" r="11" fill="none" stroke="#E59A00" stroke-width="2.5"/><path d="M70 116v12" stroke="#E59A00" stroke-width="2.5" stroke-linecap="round"/>
      }
      @case ('audit') {
        <rect x="76" y="46" width="88" height="104" rx="9" fill="#1B2A5A" opacity=".1" transform="translate(4 6)"/><rect x="76" y="46" width="88" height="104" rx="9" fill="#fff"/>
        <rect x="100" y="38" width="40" height="16" rx="6" fill="#1E2A4A"/><circle cx="120" cy="46" r="3" fill="#fff"/>
        <circle cx="92" cy="74" r="5" fill="#12B886"/><rect x="104" y="72" width="44" height="5" rx="2.5" fill="#1E2A4A"/>
        <circle cx="92" cy="94" r="5" fill="#FFC53D"/><rect x="104" y="92" width="36" height="5" rx="2.5" fill="#D9E0EE"/>
        <circle cx="92" cy="114" r="5" fill="#3B6CF6"/><rect x="104" y="112" width="40" height="5" rx="2.5" fill="#D9E0EE"/>
        <circle cx="92" cy="134" r="5" fill="#FF5DA2"/><rect x="104" y="132" width="30" height="5" rx="2.5" fill="#D9E0EE"/>
      }
      @case ('brands') {
        <path d="M100 66v-8a20 20 0 0 1 40 0v8" fill="none" stroke="#1E2A4A" stroke-width="5" stroke-linecap="round"/>
        <rect x="78" y="64" width="84" height="88" rx="9" fill="#1B2A5A" opacity=".1" transform="translate(4 6)"/><rect x="78" y="64" width="84" height="88" rx="9" fill="#FFC53D"/>
        <rect x="78" y="64" width="84" height="12" rx="6" fill="#FFD66B"/>
        <circle cx="120" cy="110" r="21" fill="#fff"/><polygon points="0,-8 2.4,-2.8 7.6,-2.5 3.8,1.4 4.8,6.9 0,3.9 -4.8,6.9 -3.8,1.4 -7.6,-2.5 -2.4,-2.8" transform="translate(120 111) scale(1.5)" fill="#3B6CF6"/>
        <g transform="rotate(16 178 112)"><path d="M168 94h20a2 2 0 0 1 2 2v28l-12 10-12-10v-28a2 2 0 0 1 2-2z" fill="#7C5CFF"/><circle cx="178" cy="101" r="2.6" fill="#fff"/><rect x="172" y="110" width="12" height="3" rx="1.5" fill="#fff" opacity=".7"/></g>
        <path d="M152 76q12 4 18 18" fill="none" stroke="#9AA8C7" stroke-width="1.6"/>
      }
      }
      </g>
      @if (spec().badge; as b) {
        <g transform="translate(178 136)">
          <circle r="19" fill="#fff"/><circle r="15" [attr.fill]="badgeColor()"/>
          <g fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
          @switch (b) {
            @case ('check') {<path d="M-6 0.5l4 4 8-9"/>}
            @case ('done') {<path d="M-7 1l3.5 3.5L3-3M0 4.5L8-4"/>}
            @case ('clock') {<circle r="7.5"/><path d="M0-4v4.5l3 2"/>}
            @case ('cross') {<path d="M-5-5l10 10M5-5L-5 5"/>}
            @case ('truck') {<path d="M-8-4h9v8h-9zM1-1h4l3 3v2H1z" stroke-width="2.2"/><circle cx="-4.5" cy="6" r="1.6" fill="#fff" stroke="none"/><circle cx="4.5" cy="6" r="1.6" fill="#fff" stroke="none"/>}
            @case ('pencil') {<path d="M-6 6l1.5-5L3.5-7l3.5 3.5-8 8z" stroke-width="2.3"/>}
            @case ('spark') {<path d="M0-8l2.2 5.8L8 0l-5.8 2.2L0 8l-2.2-5.8L-8 0l5.8-2.2z" fill="#fff" stroke="none"/>}
            @case ('archive') {<path d="M-7-6h14v4H-7zM-6-2v8h12v-8M-2 2h4" stroke-width="2.3"/>}
          }
          </g>
        </g>
      }
    </svg>
  `,
})
export class IllustrationComponent {
  readonly name = input.required<IllustrationName>();
  protected readonly spec = computed(() => MAP[this.name()] ?? MAP.pages);
  protected readonly badgeColor = computed(() => BADGE_COLOR[this.spec().badge ?? 'check']);
}
