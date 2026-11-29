import { PERIOD_PRESETS, addDays, comparePeriod, daysBetween, periodLabel, refreshPeriod } from '@shopivo/shared-ui';

describe('report periods', () => {
  const range = (id: string, today: string) => PERIOD_PRESETS.find((p) => p.id === id)!.range(today);

  it('presets are calendar days ending today', () => {
    expect(range('30d', '2026-11-29')).toEqual({ from: '2026-10-31', to: '2026-11-29' });
    expect(range('month', '2026-11-29')).toEqual({ from: '2026-11-01', to: '2026-11-29' });
    expect(range('last-month', '2026-03-15')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(range('last-year', '2026-11-29')).toEqual({ from: '2025-01-01', to: '2025-12-31' });
  });

  it('compares with the same number of days before, or the same dates a year earlier', () => {
    expect(comparePeriod({ from: '2026-11-01', to: '2026-11-29', compare: 'previous' })).toEqual({ from: '2026-10-03', to: '2026-10-31' });
    expect(comparePeriod({ from: '2026-11-01', to: '2026-11-29', compare: 'year' })).toEqual({ from: '2025-11-01', to: '2025-11-29' });
    expect(comparePeriod({ from: '2026-11-01', to: '2026-11-29', compare: 'none' })).toBeNull();
    expect(daysBetween('2026-11-01', '2026-11-29')).toBe(29);
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
  });

  it('keeps presets relative and labels periods', () => {
    expect(refreshPeriod({ from: '2026-01-01', to: '2026-01-07', compare: 'previous', preset: '7d' }, '2026-11-29'))
      .toMatchObject({ from: '2026-11-23', to: '2026-11-29' });
    expect(refreshPeriod({ from: '2026-01-01', to: '2026-01-07', compare: 'previous' }, '2026-11-29')).toMatchObject({ from: '2026-01-01' });
    expect(periodLabel('2026-11-01', '2026-11-29')).toBe('1 lis – 29 lis 2026');
    expect(periodLabel('2025-12-28', '2026-01-03')).toBe('28 gru 2025 – 3 sty 2026');
  });
});
