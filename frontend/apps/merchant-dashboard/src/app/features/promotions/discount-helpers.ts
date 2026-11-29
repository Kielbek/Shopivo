import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { DiscountCodeStatus, DiscountKind, DiscountMethod, DiscountScope, DiscountValueType } from '@shopivo/api-client';
import { BadgeTone, IconName, formatMoney } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';

/** The four kinds of discount, as the merchant picks them ("Wybierz typ rabatu"). */
export const KINDS: { kind: DiscountKind; title: string; text: string; icon: IconName; target: string }[] = [
  { kind: 'PRODUCTS', title: 'Obniżka kwoty produktów', text: 'Rabat na wybrane produkty lub kategorie', icon: 'tag', target: 'Rabat na produkt' },
  { kind: 'BUY_X_GET_Y', title: 'Kup X, otrzymaj Y', text: 'Np. „2 + 1 gratis” albo prezent przy zakupie', icon: 'gift', target: 'Rabat na produkt' },
  { kind: 'ORDER', title: 'Obniżka kwoty zamówienia', text: 'Rabat na całkowitą kwotę zamówienia', icon: 'receipt', target: 'Rabat na zamówienie' },
  { kind: 'FREE_SHIPPING', title: 'Darmowa wysyłka', text: 'Darmowa dostawa zamówienia', icon: 'shipping', target: 'Rabat na wysyłkę' },
];

export const KIND_TITLES: Record<DiscountKind, string> = Object.fromEntries(KINDS.map((k) => [k.kind, k.title])) as Record<DiscountKind, string>;

export const CODE_STATUS: Record<DiscountCodeStatus, { label: string; tone: BadgeTone }> = {
  ACTIVE: { label: 'Aktywny', tone: 'success' }, SCHEDULED: { label: 'Zaplanowany', tone: 'info' },
  EXPIRED: { label: 'Wygasł', tone: 'neutral' }, USED_UP: { label: 'Wykorzystany', tone: 'warning' }, DISABLED: { label: 'Wyłączony', tone: 'neutral' },
};

export function zl(minor: number): string {
  return formatMoney(minor).replace(/,00(?=\s?zł)/, '');
}

/** What the customer reads next to the discount — the same words the server uses. */
export function discountLabel(kind: DiscountKind, type: DiscountValueType | null, value: number, buy: number | null, buyAmount: number | null,
  get: number | null): string {
  const v = type === 'PERCENT' ? `−${value}%` : `−${zl(value)}`;
  switch (kind) {
    case 'PRODUCTS': return v + (type === 'AMOUNT' ? ' na każdy produkt' : ' na produkty');
    case 'ORDER': return v + ' na zamówienie';
    case 'BUY_X_GET_Y': {
      const condition = buyAmount != null ? `Przy zakupie za ${zl(buyAmount)}` : `Kup ${buy}`;
      const gift = type === 'PERCENT' && value === 100 ? 'gratis' : type === 'PERCENT' ? `${value}% taniej` : `${zl(value)} taniej`;
      const pieces = buyAmount != null ? `${get} szt. ` : get === 1 ? 'kolejny ' : `kolejne ${get} `;
      return `${condition}, ${pieces}${gift}`;
    }
    case 'FREE_SHIPPING': return 'Darmowa dostawa';
  }
}

export interface DetailsInput {
  method: DiscountMethod; kind: DiscountKind; scope: DiscountScope; productCount: number; categoryNames: string[];
  minSubtotalMinor: number | null; minQuantity: number | null; excludeSale: boolean; usageLimit: number | null; oncePerCustomer: boolean;
  maxPerOrder: number | null; freeShippingMaxMinor: number | null; startsAt: Date | null; endsAt: Date | null;
}

const DAY = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'short' });

/** The discount's conditions in plain words (summary next to the form, and the list). */
export function details(d: DetailsInput, now = Date.now()): string[] {
  const out: string[] = [];
  if (d.kind === 'PRODUCTS') {
    out.push(d.scope === 'CATEGORIES' ? `Kategorie: ${d.categoryNames.join(', ') || '—'}`
      : d.scope === 'PRODUCTS' ? (d.productCount === 1 ? '1 produkt' : `${d.productCount} produktów`) : 'Wszystkie produkty');
  }
  if (d.kind === 'FREE_SHIPPING') out.push(d.freeShippingMaxMinor ? `Stawki wysyłki do ${zl(d.freeShippingMaxMinor)}` : 'Wszystkie stawki wysyłki');
  if (d.kind !== 'BUY_X_GET_Y') {
    out.push(d.minSubtotalMinor ? `Zakup od ${zl(d.minSubtotalMinor)}` : d.minQuantity ? `Co najmniej ${d.minQuantity} szt. w koszyku` : 'Brak wymogu minimalnego zakupu');
  }
  if (d.kind === 'BUY_X_GET_Y' && d.maxPerOrder) out.push(`Najwyżej ${d.maxPerOrder}× na zamówienie`);
  const limits = [d.usageLimit ? `Łącznie ${d.usageLimit} ${d.usageLimit === 1 ? 'użycie' : 'użyć'}` : '', d.oncePerCustomer ? 'raz na klienta' : ''].filter(Boolean);
  out.push(limits.length ? limits.join(', ').replace(/^r/, 'R') : 'Brak limitów wykorzystania');
  if (d.kind !== 'FREE_SHIPPING') out.push(d.excludeSale ? 'Nie obejmuje produktów przecenionych' : 'Łączy się z promocjami czasowymi');
  const start = d.startsAt && d.startsAt.getTime() > now ? `Aktywny od ${DAY.format(d.startsAt)}` : 'Aktywny od dzisiaj';
  out.push(d.endsAt ? `${start} do ${DAY.format(d.endsAt)}` : start);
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
    <nav class="mt-4 flex gap-5 border-b border-line text-[13px]" aria-label="Rodzaje rabatów">
      <a [routerLink]="['/sklep', ctx.tenantId(), 'promocje']" [routerLinkActiveOptions]="{ exact: true }" routerLinkActive="!border-ink !text-ink"
        ariaCurrentWhenActive="page" class="-mb-px border-b-2 border-transparent pb-2.5 font-medium text-ink-muted hover:text-ink">Promocje czasowe</a>
      <a [routerLink]="['/sklep', ctx.tenantId(), 'promocje', 'kody']" routerLinkActive="!border-ink !text-ink" ariaCurrentWhenActive="page"
        class="-mb-px border-b-2 border-transparent pb-2.5 font-medium text-ink-muted hover:text-ink">Rabaty i kody</a>
    </nav>
  `,
})
export class DiscountTabsComponent {
  protected readonly ctx = inject(StoreContext);
}
