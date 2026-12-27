import { BundleRow, partsPrice, rowOf, sameParts, setsAvailable } from './product-bundle';

const row = (variantId: string, quantity: number, priceMinor: number, available: number | null): BundleRow =>
  ({ variantId, productId: 'p-' + variantId, productName: variantId, variantTitle: '', quantity, priceMinor, available, inactive: false });

describe('product bundle card', () => {
  it('adds up the parts bought one by one', () => {
    expect(partsPrice([row('kubek', 3, 2500, 10), row('spodek', 1, 1200, 4)])).toBe(8700);
    expect(partsPrice([])).toBe(0);
  });

  it('counts full sets from tracked parts only', () => {
    expect(setsAvailable([row('kubek', 3, 2500, 10), row('spodek', 1, 1200, 4)])).toBe(3);
    expect(setsAvailable([row('kubek', 3, 2500, 2)])).toBe(0);
    expect(setsAvailable([row('kubek', 3, 2500, 10), row('łyżeczka', 2, 500, null)])).toBe(3);
    expect(setsAvailable([row('łyżeczka', 2, 500, null)])).toBeNull();
    expect(setsAvailable([row('kubek', 1, 2500, -2)])).toBe(0);
  });

  it('sees a change of order or quantity as unsaved', () => {
    const a = [row('kubek', 3, 2500, 10), row('spodek', 1, 1200, 4)];
    expect(sameParts(a, a.map((r) => ({ ...r })))).toBe(true);
    expect(sameParts(a, [a[1], a[0]])).toBe(false);
    expect(sameParts(a, [a[0], { ...a[1], quantity: 2 }])).toBe(false);
    expect(sameParts(a, [a[0]])).toBe(false);
  });

  it('marks parts not on sale by themselves', () => {
    const c = { variantId: 'v', productId: 'p', productName: 'Kubek', variantTitle: 'Biały', sku: null, quantity: 2, priceMinor: 100, available: null };
    expect(rowOf({ ...c, status: 'ARCHIVED' }).inactive).toBe(true);
    expect(rowOf({ ...c, status: 'ACTIVE' }).inactive).toBe(false);
  });
});
