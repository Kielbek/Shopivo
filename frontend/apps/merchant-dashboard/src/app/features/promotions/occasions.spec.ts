import { OCCASIONS, blackFriday, easter, nextWindow, upcoming } from './occasions';
import { promoArt } from './promo-art';
import { artFor, rangeLabel } from './promotion-helpers';

describe('occasions', () => {
  it('computes Black Friday and Easter', () => {
    expect(blackFriday(2025)).toBe(28);
    expect(blackFriday(2026)).toBe(27);
    expect(blackFriday(2027)).toBe(26);
    expect(easter(2026)).toEqual([4, 5]);
    expect(easter(2027)).toEqual([3, 28]);
  });

  it('Black Week runs from the Monday before Black Friday to Cyber Monday', () => {
    const bw = OCCASIONS.find((o) => o.key === 'black_week')!;
    expect(bw.window!(2026)).toEqual({ startDate: '2026-11-23', startTime: '00:00', endDate: '2026-11-30', endTime: '23:59' });
  });

  it('gives the next occurrence that has not ended', () => {
    const now = Date.parse('2026-11-29T10:00:00Z');
    const vday = nextWindow(OCCASIONS.find((o) => o.key === 'valentines')!, now)!;
    expect(vday.window.startDate).toBe('2027-02-07');
    // Black Week 2026 is still running on 29 November
    const bw = nextWindow(OCCASIONS.find((o) => o.key === 'black_week')!, now)!;
    expect(bw.window.endDate).toBe('2026-11-30');
    expect(bw.startsAt).toBeLessThan(now);
    // The calendar is sorted by start; the after-Christmas sale spans the new year
    const list = upcoming(now);
    expect(list[0].occasion.key).toBe('black_week');
    expect(list.find((u) => u.occasion.key === 'after_christmas')!.window.endDate).toBe('2027-01-06');
  });

  it('weekend sale: the running weekend, otherwise the coming one', () => {
    const w = OCCASIONS.find((o) => o.key === 'weekend')!;
    // Sunday 29 Nov 2026
    expect(w.relative!(Date.parse('2026-11-29T10:00:00Z'))).toMatchObject({ startDate: '2026-11-27', endDate: '2026-11-29' });
    // Tuesday 1 Dec 2026
    expect(w.relative!(Date.parse('2026-12-01T10:00:00Z'))).toMatchObject({ startDate: '2026-12-04', startTime: '18:00', endDate: '2026-12-06' });
  });

  it('every occasion key is unique', () => {
    expect(new Set(OCCASIONS.map((o) => o.key)).size).toBe(OCCASIONS.length);
  });
});

describe('promotion graphic', () => {
  it('shows "do" and the largest discount when products differ, and escapes text', () => {
    const input = artFor({ occasion: 'black_week', type: 'PERCENT', valueMin: 5, valueMax: 30, startsAt: 0, endsAt: 0 }, 'Sklep <Ala> & "Ola"');
    expect(input.prefix).toBe('do');
    expect(input.discount).toBe('−30%');
    const svg = promoArt(input);
    expect(svg).toContain('>BLACK WEEK<');
    expect(svg).toContain('Sklep &lt;Ala&gt; &amp; &quot;Ola&quot;');
    expect(svg).not.toContain('<Ala>');
    expect(promoArt(input, 'square')).toContain('width="1080" height="1080"');
  });

  it('labels a range of discounts', () => {
    expect(rangeLabel('PERCENT', 20, 20)).toBe('−20%');
    expect(rangeLabel('PERCENT', 5, 30)).toBe('−5% do −30%');
  });
});
