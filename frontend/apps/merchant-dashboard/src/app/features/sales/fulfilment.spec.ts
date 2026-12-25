import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import type { Order } from '@shopivo/shared-models';
import { physical, scanned, suggest, type Plan } from './fulfilment';

const order = {
  items: [
    { id: 'i', quantity: 2, sku: 'BOX' },
    { id: 'j', quantity: 1, sku: 'BOOK' },
  ],
} as Order;
const plan: Plan = {
  packedAt: null,
  parcels: 1,
  reminder: null,
  tag: null,
  delayed: false,
  lines: [
    { id: 'i', ean: '00111', grams: 300, length: 300, width: 210, height: 40, digital: false },
    { id: 'j', ean: null, grams: null, length: null, width: null, height: null, digital: true },
  ],
};
describe('Fulfilment', () => {
  it('omits digital items from packing', () => expect(physical(order, plan)).toEqual([order.items[0]]));
  it('matches SKU and leading-zero EAN without guessing unknown or ambiguous codes', () => {
    expect(scanned(order.items, plan, '00111')?.id).toBe('i');
    expect(scanned(order.items, plan, 'BOX')?.id).toBe('i');
    expect(scanned(order.items, plan, '111')).toBeNull();
    expect(scanned([...order.items, order.items[0]], plan, 'BOX')).toBeNull();
  });
  it('adds packaging once and stacks both units', () => {
    expect(suggest(order, plan)).toMatchObject({ lengthMm: 320, widthMm: 230, heightMm: 100, weightGrams: 750 });
  });
  it('uses the smallest matching locker class', () => {
    const locker = { ...order, pickupPoint: { carrier: 'inpost', code: 'X', name: 'X', address: 'X' } };
    expect(suggest(locker, plan)?.template).toBe('medium');
    expect(suggest(locker, { ...plan, lines: [{ ...plan.lines[0], length: 630 }, plan.lines[1]] })).toBeNull();
  });
  it('requires manual input on split, missing or overweight freight', () => {
    expect(suggest(order, { ...plan, parcels: 2 })).toBeNull();
    for (const grams of [null, 16000])
      expect(suggest(order, { ...plan, lines: [{ ...plan.lines[0], grams }, plan.lines[1]] })).toBeNull();
  });
});
