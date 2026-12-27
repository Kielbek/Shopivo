import { SectionTabsComponent } from '../store/section-tabs';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DiscountCode, DiscountCodeInput, DiscountCodeStatus, DiscountKind, DiscountMethod, DiscountScope, DiscountValueType } from '@shopivo/api-client';
import { toWarsaw } from '../catalog/product-release';
import { BadgeTone, IconName, formatMoney, plural } from '@shopivo/shared-ui';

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
      : d.scope === 'PRODUCTS' ? plural(d.productCount, 'produkt', 'produkty', 'produktów') : 'Wszystkie produkty');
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

/** The saved discount as the form sends it (duplicate, switch on/off from the list). */
export function toInput(c: DiscountCode): DiscountCodeInput {
  const local = (iso: string | null) => (iso ? `${toWarsaw(iso).date}T${toWarsaw(iso).time}` : null);
  return {
    method: c.method, code: c.code, title: c.title, kind: c.kind, valueType: c.valueType, value: c.value,
    scope: c.scope, productIds: c.products.map((p) => p.id), categoryIds: c.categories.map((x) => x.id),
    buyQuantity: c.buyQuantity, buyAmountMinor: c.buyAmountMinor, getQuantity: c.getQuantity,
    getScope: c.getScope, getProductIds: c.getProducts.map((p) => p.id), getCategoryIds: c.getCategories.map((x) => x.id), maxPerOrder: c.maxPerOrder,
    excludeSale: c.excludeSale, minSubtotalMinor: c.minSubtotalMinor, minQuantity: c.minQuantity, freeShippingMaxMinor: c.freeShippingMaxMinor,
    startsAt: local(c.startsAt), endsAt: local(c.endsAt), usageLimit: c.usageLimit, oncePerCustomer: c.oncePerCustomer, active: c.active,
    version: c.version,
  };
}

/** The big words of a printed card: "−10%" + "na całe zamówienie", "Darmowa dostawa", "2 + 1 gratis"… */
export function cardValue(c: DiscountCode): { value: string; caption: string } {
  const v = c.valueType === 'PERCENT' ? `−${c.value}%` : `−${zl(c.value)}`;
  switch (c.kind) {
    case 'ORDER': return { value: v, caption: 'na całe zamówienie' };
    case 'PRODUCTS': return { value: v, caption: c.scope === 'ALL' ? (c.valueType === 'AMOUNT' ? 'na każdy produkt' : 'na produkty w sklepie') : 'na wybrane produkty' };
    case 'FREE_SHIPPING': return { value: 'Darmowa', caption: 'dostawa zamówienia' };
    case 'BUY_X_GET_Y': return { value: c.label, caption: '' };
  }
}

const LONG_DAY = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'long', year: 'numeric' });

/** The conditions a customer must know, short enough for a printed card (only what the discount really sets). */
export function cardConditions(c: DiscountCode, now = Date.now()): string[] {
  const out: string[] = [];
  if (c.minSubtotalMinor) out.push(`Przy zakupie od ${zl(c.minSubtotalMinor)}`);
  else if (c.minQuantity) out.push(`Przy zakupie min. ${c.minQuantity} szt.`);
  if (c.kind === 'PRODUCTS' && c.scope !== 'ALL') out.push('Dotyczy wybranych produktów');
  if (c.kind === 'FREE_SHIPPING' && c.freeShippingMaxMinor) out.push(`Dostawa do ${zl(c.freeShippingMaxMinor)}`);
  if (c.excludeSale && c.kind !== 'FREE_SHIPPING') out.push('Nie łączy się z przecenami');
  if (c.oncePerCustomer) out.push('Jeden raz na klienta');
  if (c.startsAt && new Date(c.startsAt).getTime() > now) out.push(`Ważny od ${LONG_DAY.format(new Date(c.startsAt))}`);
  if (c.endsAt) out.push(`Ważny do ${LONG_DAY.format(new Date(c.endsAt))}`);
  return out;
}

export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,39}$/;

/** "Promocje czasowe | Kody rabatowe" — the two kinds of discounts, one area of the panel. */
@Component({
  selector: 'sv-discount-tabs',
  imports: [SectionTabsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<sv-section-tabs section="promocje" />`,
})
export class DiscountTabsComponent {}
