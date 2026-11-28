import { describe, expect, it } from 'vitest';
import { CODE_PATTERN, conditions, discountLabel, generateCode, normalizeCode } from './discount-helpers';

describe('discount code helpers', () => {
  it('label codes with the same words as the server', () => {
    expect(discountLabel('ORDER', 'PERCENT', 10, null, null)).toBe('−10% na zamówienie');
    expect(discountLabel('PRODUCTS', 'AMOUNT', 2000, null, null)).toMatch(/^−20\s?zł na każdy produkt$/);
    expect(discountLabel('BUY_X_GET_Y', 'PERCENT', 100, 2, 1)).toBe('Kup 2, kolejny gratis');
    expect(discountLabel('BUY_X_GET_Y', 'PERCENT', 50, 3, 2)).toBe('Kup 3, kolejne 2 50% taniej');
    expect(discountLabel('FREE_SHIPPING', null, 0, null, null)).toBe('Darmowa dostawa');
  });

  it('describe conditions in plain words', () => {
    expect(conditions({ kind: 'PRODUCTS', scope: 'CATEGORIES', products: [], categories: [{ id: '1', name: 'Buty' }], minSubtotalMinor: 10_000,
      excludeSale: true, usageLimit: 100, oncePerCustomer: true })).toEqual(['Kategorie: Buty', expect.stringMatching(/^Zamówienie od 100\s?zł$/),
      'Bez produktów już przecenionych', 'Łącznie 100 użyć', 'Raz na klienta']);
    expect(conditions({ kind: 'FREE_SHIPPING', scope: 'ALL', products: [], categories: [], minSubtotalMinor: null, excludeSale: false,
      usageLimit: null, oncePerCustomer: false })).toEqual([]);
  });

  it('generate and normalise codes the server accepts', () => {
    for (let i = 0; i < 20; i++) expect(CODE_PATTERN.test(generateCode())).toBe(true);
    expect(generateCode('DOSTAWA')).toMatch(/^DOSTAWA-[A-Z2-9]{5}$/);
    expect(normalizeCode(' lato 10 ')).toBe('LATO-10');
    expect(CODE_PATTERN.test('Ź!')).toBe(false);
  });
});
