import { parseScan } from '../../shared/scan-code';
import { LOYALTY_KIND, parsePoints, returnRate } from './loyalty.page';

describe('loyalty page helpers', () => {
  it('says how much of the spend comes back', () => {
    expect(returnRate({ pointsPerZloty: 1, pointsPerReward: 100, rewardMinor: 500 })).toBe(5);
    expect(returnRate({ pointsPerZloty: 2, pointsPerReward: 500, rewardMinor: 1000 })).toBe(4);
    expect(returnRate({ pointsPerZloty: 1, pointsPerReward: 300, rewardMinor: 1000 })).toBe(3.3);
    expect(returnRate({ pointsPerZloty: 0, pointsPerReward: 100, rewardMinor: 500 })).toBe(0);
  });

  it('reads a correction with its sign', () => {
    expect(parsePoints('-50')).toBe(-50);
    expect(parsePoints('−20')).toBe(-20);
    expect(parsePoints('+15')).toBe(15);
    expect(parsePoints('40')).toBe(40);
    expect(parsePoints('0')).toBeNull();
    expect(parsePoints('1,5')).toBeNull();
    expect(parsePoints('abc')).toBeNull();
  });

  it('names every kind of change', () => {
    expect(Object.keys(LOYALTY_KIND).sort()).toEqual(['ADJUSTED', 'EARNED', 'IN_STORE', 'REDEEMED', 'REVOKED']);
  });
});

it('accepts a loyalty QR or typed card but rejects other documents', () => {
  expect(parseScan('SKLEPOO:CARD:0123456789ABCDEF', 'loyalty')?.value).toBe('0123456789ABCDEF');
  expect(parseScan('0123 4567 89ab cdef', 'loyalty')?.value).toBe('0123456789ABCDEF');
  expect(parseScan('SHOPIVO:ORDER:123', 'loyalty')).toBeNull();
  expect(parseScan('SKLEPOO:CARD:0123456789ABCDEF', 'product')).toBeNull();
});
