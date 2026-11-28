import { describe, expect, it } from 'vitest';
import { fromWarsaw, timeLeft, toWarsaw } from './product-release';

describe('product release time (Polish local time)', () => {
  it('turns Warsaw local time into the instant, in winter and in summer', () => {
    expect(fromWarsaw('2026-12-05', '20:00')?.toISOString()).toBe('2026-12-05T19:00:00.000Z');
    expect(fromWarsaw('2026-07-05', '20:00')?.toISOString()).toBe('2026-07-05T18:00:00.000Z');
    expect(fromWarsaw('2026-12-05', '')).toBeNull();
  });
  it('shows a saved instant as Warsaw date and time', () => {
    expect(toWarsaw('2026-12-05T19:00:00Z')).toEqual({ date: '2026-12-05', time: '20:00' });
    expect(toWarsaw('2026-07-05T22:30:00Z')).toEqual({ date: '2026-07-06', time: '00:30' });
  });
  it('says how long until the release', () => {
    expect(timeLeft((3 * 24 + 4) * 3_600_000)).toBe('za 3 dni i 4 godz.');
    expect(timeLeft(86_400_000)).toBe('za 1 dzień');
    expect(timeLeft(25 * 60_000)).toBe('za 25 min');
  });
});
