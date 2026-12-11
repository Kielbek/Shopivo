import { parseAmount } from './order-refunds';

describe('parseAmount', () => {
  it('reads Polish and dotted amounts into grosze', () => {
    expect(parseAmount('38,45')).toBe(3845);
    expect(parseAmount('38.4')).toBe(3840);
    expect(parseAmount(' 100 zł ')).toBe(10000);
    expect(parseAmount('1 234,50')).toBe(123450);
  });

  it('rejects zero, negatives, too many decimals and text', () => {
    expect(parseAmount('0')).toBeNull();
    expect(parseAmount('-5')).toBeNull();
    expect(parseAmount('1,234')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('')).toBeNull();
  });
});
