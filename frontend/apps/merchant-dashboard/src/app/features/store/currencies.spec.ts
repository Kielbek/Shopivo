import { minorText, parseMinor } from '../catalog/product-currency-prices';
import { CURRENCY_NAMES, ROUNDING_LABELS, rateText } from './currencies.page';

describe('currencies', () => {
  it('reads amounts typed the Polish way', () => {
    expect(parseMinor('24,99')).toBe(2499);
    expect(parseMinor(' 25 ')).toBe(2500);
    expect(parseMinor('1 024.5')).toBe(102450);
    expect(parseMinor('')).toBeNull();
    expect(Number.isNaN(parseMinor('abc') as number)).toBe(true);
    expect(Number.isNaN(parseMinor('1,999') as number)).toBe(true);
    expect(minorText(2499)).toBe('24,99');
    expect(minorText(null)).toBe('');
  });

  it('shows the NBP rate and the rounding choices', () => {
    expect(rateText(4.2735, 'EUR')).toBe('4,2735 zł za 1 EUR');
    expect(Object.keys(ROUNDING_LABELS)).toEqual(['NINETY_NINE', 'WHOLE', 'NONE']);
    expect(CURRENCY_NAMES['EUR']).toBe('euro');
  });
});
