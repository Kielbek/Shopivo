import { GIFT_CARD_STATUS, GIFT_CARD_TX, maskedCode, parseDelta } from './gift-cards.page';

describe('gift cards page helpers', () => {
  it('reads a balance correction with its sign in złoty', () => {
    expect(parseDelta('-20')).toBe(-2000);
    expect(parseDelta('−15,50')).toBe(-1550);
    expect(parseDelta('+5')).toBe(500);
    expect(parseDelta('12.30')).toBe(1230);
    expect(parseDelta('0')).toBeNull();
    expect(parseDelta('abc')).toBeNull();
    expect(parseDelta('')).toBeNull();
  });

  it('never shows more than the last 4 characters', () => {
    expect(maskedCode('Q7XZ')).toBe('···· Q7XZ');
  });

  it('has a label for every status and history entry', () => {
    expect(Object.keys(GIFT_CARD_STATUS).sort()).toEqual(['ACTIVE', 'DISABLED', 'EXPIRED', 'USED']);
    expect(Object.keys(GIFT_CARD_TX).sort()).toEqual(['ADJUSTED', 'ISSUED', 'REDEEMED', 'REFUNDED']);
  });
});
