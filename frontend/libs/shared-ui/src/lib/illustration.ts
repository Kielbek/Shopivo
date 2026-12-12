import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { IconName, icons } from './icons';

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

const SCENE_ICON: Record<Scene, IconName> = {
  brands: 'tag', customers: 'users', products: 'products', orders: 'orders', returns: 'undo', reviews: 'star',
  newsletter: 'mail', pages: 'pages', categories: 'categories', inventory: 'inventory', store: 'store',
  promotions: 'marketing', discounts: 'discount', team: 'users', search: 'search', receipts: 'receipt', audit: 'audit',
};

const BADGE_ICON: Record<Badge, IconName> = {
  check: 'check', done: 'check', clock: 'schedule', cross: 'close', truck: 'shipping', pencil: 'pencil', spark: 'sparkles', archive: 'box',
};

/**
 * Empty-state mark: one quiet line icon on a neutral tile, with a small status badge for state variants (shipped,
 * draft, rejected…). Monochrome on purpose — the panel's palette is ink + brand blue, so empty states stay calm.
 * Decorative only — hidden from assistive technology.
 */
@Component({
  selector: 'sv-illustration',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative inline-flex', 'aria-hidden': 'true' },
  template: `
    <span class="flex size-12 items-center justify-center rounded-[12px] border border-line bg-[#F7F7F5] text-[#8A8F88]"
      [class.opacity-70]="spec().muted">
      <svg [lucideIcon]="ICONS[sceneIcon()]" [size]="22" [strokeWidth]="1.6" />
    </span>
    @if (badgeIcon(); as b) {
      <span class="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full border-2 border-card bg-ink text-white">
        <svg [lucideIcon]="ICONS[b]" [size]="11" [strokeWidth]="2.4" />
      </span>
    }
  `,
})
export class IllustrationComponent {
  protected readonly ICONS = icons;
  readonly name = input.required<IllustrationName>();
  protected readonly spec = computed(() => MAP[this.name()]);
  protected readonly sceneIcon = computed(() => SCENE_ICON[this.spec().scene]);
  protected readonly badgeIcon = computed(() => { const b = this.spec().badge; return b ? BADGE_ICON[b] : null; });
}
