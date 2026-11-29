import { describe, expect, it } from 'vitest';
import { CODE_PATTERN, details, discountLabel, generateCode, normalizeCode } from './discount-helpers';

describe('discount helpers', () => {
  it('label discounts with the same words as the server', () => {
    expect(discountLabel('ORDER', 'PERCENT', 10, null, null, null)).toBe('−10% na zamówienie');
    expect(discountLabel('PRODUCTS', 'AMOUNT', 2000, null, null, null)).toMatch(/^−20\s?zł na każdy produkt$/);
    expect(discountLabel('BUY_X_GET_Y', 'PERCENT', 100, 2, null, 1)).toBe('Kup 2, kolejny gratis');
    expect(discountLabel('BUY_X_GET_Y', 'PERCENT', 50, 3, null, 2)).toBe('Kup 3, kolejne 2 50% taniej');
    expect(discountLabel('BUY_X_GET_Y', 'PERCENT', 100, null, 15000, 1)).toMatch(/^Przy zakupie za 150\s?zł, 1 szt\. gratis$/);
    expect(discountLabel('FREE_SHIPPING', null, 0, null, null, null)).toBe('Darmowa dostawa');
  });

  it('describe the conditions in plain words', () => {
    const base = { method: 'CODE' as const, kind: 'ORDER' as const, scope: 'ALL' as const, productCount: 0, categoryNames: [], minSubtotalMinor: null,
      minQuantity: null, excludeSale: false, usageLimit: null, oncePerCustomer: false, maxPerOrder: null, freeShippingMaxMinor: null, startsAt: null, endsAt: null };
    expect(details(base)).toEqual(['Brak wymogu minimalnego zakupu', 'Brak limitów wykorzystania', 'Łączy się z promocjami czasowymi', 'Aktywny od dzisiaj']);
    const d = details({ ...base, kind: 'FREE_SHIPPING', minQuantity: 3, usageLimit: 100, oncePerCustomer: true, freeShippingMaxMinor: 2000 });
    expect(d[0]).toMatch(/^Stawki wysyłki do 20\s?zł$/);
    expect(d).toContain('Co najmniej 3 szt. w koszyku');
    expect(d).toContain('Łącznie 100 użyć, raz na klienta');
  });

  it('generate and normalise codes the server accepts', () => {
    for (let i = 0; i < 20; i++) expect(CODE_PATTERN.test(generateCode())).toBe(true);
    expect(generateCode('DOSTAWA')).toMatch(/^DOSTAWA-[A-Z2-9]{5}$/);
    expect(normalizeCode(' lato 10 ')).toBe('LATO-10');
  });
});
