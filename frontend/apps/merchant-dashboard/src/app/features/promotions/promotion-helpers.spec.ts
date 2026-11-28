import { describe, expect, it } from 'vitest';
import { discountLabel, discounted, duration, endPicks, progress, scopeLabel } from './promotion-helpers';
import { fromWarsaw } from '../catalog/product-release';

describe('promotion helpers', () => {
  it('computes the price like the server', () => {
    expect(discounted('PERCENT', 20, 10_000)).toBe(8_000);
    expect(discounted('PERCENT', 15, 1_999)).toBe(1_699); // 16,99 (rounded to the grosz)
    expect(discounted('AMOUNT', 3_000, 10_000)).toBe(7_000);
    expect(discounted('AMOUNT', 5_000, 4_000)).toBe(4_000); // never free
  });

  it('labels discounts and scopes in Polish', () => {
    expect(discountLabel('PERCENT', 20)).toBe('−20%');
    expect(discountLabel('AMOUNT', 3_000)).toMatch(/^−30,00\s?zł$/);
    expect(scopeLabel({ scope: 'ALL', products: [], categories: [] })).toBe('Cały sklep');
    expect(scopeLabel({ scope: 'PRODUCTS', products: [{ id: '1', name: 'Kubek' }, { id: '2', name: 'Talerz' }], categories: [] })).toBe('2 produkty');
    expect(scopeLabel({ scope: 'CATEGORIES', products: [], categories: [{ id: '1', name: 'Kubki' }] })).toBe('Kategorie: Kubki');
  });

  it('tells where a promotion is in its window', () => {
    const now = Date.parse('2026-11-28T12:00:00Z');
    const running = progress({ status: 'ACTIVE', startsAt: '2026-11-28T00:00:00Z', endsAt: '2026-11-29T00:00:00Z' }, now);
    expect(running.share).toBeCloseTo(0.5);
    expect(running.text).toBe('kończy się za 12 godz.');
    expect(progress({ status: 'SCHEDULED', startsAt: '2026-11-30T12:00:00Z', endsAt: '2026-12-01T00:00:00Z' }, now).text).toBe('zacznie się za 2 dni');
    expect(duration(0, (3 * 24 + 4) * 3_600_000)).toBe('3 dni 4 godz.');
  });

  it('offers end times after the start, in Polish time', () => {
    // Saturday 28 Nov 2026, 10:00 in Warsaw
    const start = fromWarsaw('2026-11-28', '10:00')!.getTime();
    const picks = endPicks(start);
    expect(picks.find((p) => p.label === 'Do końca dnia')).toEqual({ label: 'Do końca dnia', date: '2026-11-28', time: '23:59' });
    expect(picks.find((p) => p.label === 'Do niedzieli')).toEqual({ label: 'Do niedzieli', date: '2026-11-29', time: '23:59' });
    expect(picks.find((p) => p.label === 'Tydzień')).toEqual({ label: 'Tydzień', date: '2026-12-05', time: '10:00' });
    // Starting at 23:59 the same day leaves no "end of the day"
    const sundayLate = fromWarsaw('2026-11-29', '23:59')!.getTime();
    expect(endPicks(sundayLate).some((p) => p.label === 'Do końca dnia')).toBe(false);
  });
});
