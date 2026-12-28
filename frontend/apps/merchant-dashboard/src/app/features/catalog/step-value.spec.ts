import { stepValue } from '@shopivo/shared-ui';

describe('stepValue (strzałki przy cenie i stanie)', () => {
  it('adds and subtracts whole units, never below the minimum', () => {
    expect(stepValue('5', 1)).toBe('6');
    expect(stepValue(5, -1)).toBe('4');
    expect(stepValue('0', -1)).toBe('0');
    expect(stepValue('', 1)).toBe('1');
    expect(stepValue('1000000', 1, 0, 1_000_000)).toBe('1000000');
  });

  it('keeps the decimals the merchant typed, with a comma', () => {
    expect(stepValue('79,90', 1)).toBe('80,90');
    expect(stepValue('79.5', -10)).toBe('69,5');
    expect(stepValue('279', 10)).toBe('289');
  });
});
