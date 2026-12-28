import { ModerationThresholds, StoreSignals } from '@shopivo/api-client';
import { rulesText, signalText } from './moderation-labels';

const t: ModerationThresholds = { newStoreDays: 14, windowDays: 90, minReturns: 5, returnsPercent: 15, minCancellations: 5,
  cancellationsPercent: 20, quietDays: 30 };
const s: StoreSignals = { tenantId: 't', storeName: 'Sklep', tenantStatus: 'ACTIVE', publishedAt: '2026-12-20T10:00:00Z', orders: 30,
  returns: 7, cancellations: 6, missingLegal: ['TERMS', 'PRIVACY'], signals: [], lastDecision: null };

describe('moderation labels', () => {
  it('names each signal with the numbers behind it', () => {
    expect(signalText('MISSING_LEGAL', s, t).label).toBe('Brak regulaminu i polityki prywatności');
    expect(signalText('MISSING_LEGAL', { ...s, missingLegal: ['PRIVACY'] }, t).label).toBe('Brak polityki prywatności');
    expect(signalText('MANY_RETURNS', s, t).detail).toBe('7 na 30 zamówień w 90 dni');
    expect(signalText('MANY_CANCELLATIONS', s, t).detail).toBe('6 z 30 zamówień w 90 dni');
    expect(signalText('NEW_STORE', s, t).detail).toContain('opublikowany');
  });

  it('explains the rules with the thresholds from the server', () => {
    const text = rulesText(t);
    expect(text).toContain('ostatnich 14 dniach');
    expect(text).toContain('co najmniej 5 zwrotów i 15%');
    expect(text).toContain('na 30 dni');
  });
});
