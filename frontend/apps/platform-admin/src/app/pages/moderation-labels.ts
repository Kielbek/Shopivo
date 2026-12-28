import { ModerationKind, ModerationSignal, ModerationThresholds, StoreSignals } from '@shopivo/api-client';
import { formatDate } from '@shopivo/shared-ui';

export const MODERATION_KIND: Record<ModerationKind, string> = {
  NOTE: 'Notatka',
  OK: 'Sprawdzony, bez uwag',
  WARNING: 'Wysłano ostrzeżenie',
  SUSPENDED: 'Zawieszono sklep',
};

const LEGAL: Record<string, string> = { TERMS: 'regulaminu', PRIVACY: 'polityki prywatności' };

/** A signal in a few words, with the numbers behind it. */
export function signalText(code: ModerationSignal, s: StoreSignals, t: ModerationThresholds): { label: string; detail: string } {
  switch (code) {
    case 'NEW_STORE':
      return { label: 'Nowy sklep', detail: s.publishedAt ? `opublikowany ${formatDate(s.publishedAt, 'date')}` : '' };
    case 'MISSING_LEGAL':
      return { label: 'Brak ' + s.missingLegal.map((k) => LEGAL[k] ?? k).join(' i '), detail: 'nieopublikowane w sklepie' };
    case 'MANY_RETURNS':
      return { label: 'Dużo zwrotów', detail: `${s.returns} na ${s.orders} zamówień w ${t.windowDays} dni` };
    case 'MANY_CANCELLATIONS':
      return { label: 'Dużo anulowań', detail: `${s.cancellations} z ${s.orders} zamówień w ${t.windowDays} dni` };
  }
}

/** The rules behind the queue, for the note under it. */
export function rulesText(t: ModerationThresholds): string {
  return `Sklep trafia tu, gdy: został opublikowany w ostatnich ${t.newStoreDays} dniach, nie ma opublikowanego regulaminu lub polityki prywatności, `
    + `ma co najmniej ${t.minReturns} zwrotów i ${t.returnsPercent}% zamówień ze zwrotem albo co najmniej ${t.minCancellations} anulowań `
    + `i ${t.cancellationsPercent}% anulowanych zamówień (ostatnie ${t.windowDays} dni). Po decyzji znika z listy na ${t.quietDays} dni.`;
}
