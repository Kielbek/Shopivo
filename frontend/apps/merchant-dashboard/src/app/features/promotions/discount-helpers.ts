import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { DiscountCode, DiscountCodeStatus, DiscountKind, DiscountValueType } from '@shopivo/api-client';
import { BadgeTone, IconName, formatMoney } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';

/** The four kinds of discount, as the merchant picks them ("Wybierz typ rabatu"). */
export const KINDS: { kind: DiscountKind; title: string; text: string; icon: IconName }[] = [
  { kind: 'PRODUCTS', title: 'Obniżka kwoty produktów', text: 'Rabat na określone produkty lub kategorie produktów', icon: 'tag' },
  { kind: 'BUY_X_GET_Y', title: 'Kup X, odbierz Y', text: 'Np. „2 + 1 gratis” — najtańsze sztuki taniej lub za darmo', icon: 'gift' },
  { kind: 'ORDER', title: 'Obniżka kwoty zamówienia', text: 'Rabat na całkowitą kwotę zamówienia', icon: 'receipt' },
  { kind: 'FREE_SHIPPING', title: 'Darmowa wysyłka', text: 'Zaoferuj darmową wysyłkę zamówienia', icon: 'shipping' },
];

export const KIND_TITLES: Record<DiscountKind, string> = Object.fromEntries(KINDS.map((k) => [k.kind, k.title])) as Record<DiscountKind, string>;

export const CODE_STATUS: Record<DiscountCodeStatus, { label: string; tone: BadgeTone }> = {
  ACTIVE: { label: 'Aktywny', tone: 'success' }, SCHEDULED: { label: 'Zaplanowany', tone: 'info' },
  EXPIRED: { label: 'Wygasł', tone: 'neutral' }, USED_UP: { label: 'Wykorzystany', tone: 'warning' }, DISABLED: { label: 'Wyłączony', tone: 'neutral' },
};

function zl(minor: number): string {
  return formatMoney(minor).replace(/,00(?=\s?zł)/, '');
}

/** What the customer reads next to the code — the same words the server uses. */
export function discountLabel(kind: DiscountKind, type: DiscountValueType | null, value: number, buy: number | null, get: number | null): string {
  const v = type === 'PERCENT' ? `−${value}%` : `−${zl(value)}`;
  switch (kind) {
    case 'PRODUCTS': return v + (type === 'AMOUNT' ? ' na każdy produkt' : ' na produkty');
    case 'ORDER': return v + ' na zamówienie';
    case 'BUY_X_GET_Y': return `Kup ${buy}, ${get === 1 ? 'kolejny' : `kolejne ${get}`}${value === 100 ? ' gratis' : ` ${value}% taniej`}`;
    case 'FREE_SHIPPING': return 'Darmowa dostawa';
  }
}

/** Conditions in plain words, for the list and the summary. */
export function conditions(c: Pick<DiscountCode, 'kind' | 'scope' | 'products' | 'categories' | 'minSubtotalMinor' | 'excludeSale' | 'usageLimit' | 'oncePerCustomer'>): string[] {
  const out: string[] = [];
  if (c.kind === 'PRODUCTS' || c.kind === 'BUY_X_GET_Y') {
    if (c.scope === 'CATEGORIES') out.push('Kategorie: ' + c.categories.map((x) => x.name).join(', '));
    else if (c.scope === 'PRODUCTS') out.push(c.products.length === 1 ? 'Produkt: ' + c.products[0].name : `${c.products.length} wybranych produktów`);
    else out.push('Wszystkie produkty');
  }
  if (c.minSubtotalMinor) out.push('Zamówienie od ' + zl(c.minSubtotalMinor));
  if (c.excludeSale) out.push('Bez produktów już przecenionych');
  if (c.usageLimit) out.push(`Łącznie ${c.usageLimit} ${c.usageLimit === 1 ? 'użycie' : 'użyć'}`);
  if (c.oncePerCustomer) out.push('Raz na klienta');
  return out;
}

/** A readable random code, e.g. "RABAT-7KQ4X" (no 0/O, 1/I to avoid typos). */
export function generateCode(prefix = 'RABAT'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return `${prefix}-${Array.from(bytes, (b) => chars[b % chars.length]).join('')}`;
}

/** Normalised as the server stores it: upper case, spaces → hyphens. */
export function normalizeCode(v: string): string {
  return v.trim().toUpperCase().replace(/\s+/g, '-');
}

export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,39}$/;

/** "Promocje czasowe | Kody rabatowe" — the two kinds of discounts, one area of the panel. */
@Component({
  selector: 'sv-discount-tabs',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="mt-5 inline-flex rounded-[12px] border border-line bg-surface p-1" aria-label="Rodzaje rabatów">
      <a [routerLink]="['/sklep', ctx.tenantId(), 'promocje']" [routerLinkActiveOptions]="{ exact: true }" routerLinkActive="!bg-ink !text-white"
        ariaCurrentWhenActive="page" class="rounded-[9px] px-3.5 py-1.5 text-[13px] font-medium text-ink-soft hover:text-ink">Promocje czasowe</a>
      <a [routerLink]="['/sklep', ctx.tenantId(), 'promocje', 'kody']" routerLinkActive="!bg-ink !text-white" ariaCurrentWhenActive="page"
        class="rounded-[9px] px-3.5 py-1.5 text-[13px] font-medium text-ink-soft hover:text-ink">Kody rabatowe</a>
    </nav>
  `,
})
export class DiscountTabsComponent {
  protected readonly ctx = inject(StoreContext);
}
