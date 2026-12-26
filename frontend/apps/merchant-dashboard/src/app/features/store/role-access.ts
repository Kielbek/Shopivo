import { StoreRole } from '@shopivo/shared-models';

export type AccessLevel = 'edit' | 'view' | 'none';

/** Areas of the panel, grouped by the permission that guards them on the server. */
const E: AccessLevel = 'edit', V: AccessLevel = 'view', N: AccessLevel = 'none';

// Column order follows the server roles in pl.shopivo.tenants.StoreRole.
const permissions = [
  // Area                              Owner Admin Manager Products Orders Support
  ['Produkty, magazyn i promocje',       E,    E,    E,       E,       V,     V],
  ['Zamówienia',                         E,    E,    E,       N,       E,     V],
  ['Klienci',                            E,    E,    E,       N,       V,     E],
  ['Wygląd sklepu',                      E,    E,    E,       V,       V,     V],
  ['Strony, blog i SEO',                 E,    E,    E,       E,       V,     V],
  ['Ustawienia sklepu i wysyłka',        E,    E,    E,       V,       V,     V],
  ['Kampanie i porzucone koszyki',                          E,    E,    E,       N,       N,     N],
  ['Statystyki',                         V,    V,    V,       N,       N,     N],
  ['Zmiany integracji i domen',                E,    E,    N,       N,       N,     N],
  ['Zespół',                             E,    E,    V,       N,       N,     N],
  ['Dziennik zdarzeń',                   V,    V,    N,       N,       N,     N],
  ['Rozliczenia i usunięcie sklepu',                 E,    N,    N,       N,       N,     N],
] as const;

export const ACCESS_AREAS = permissions.map(row => row[0]);
export const ROLE_ACCESS: Record<StoreRole, AccessLevel[]> = {
  OWNER: permissions.map(row => row[1]),
  ADMIN: permissions.map(row => row[2]),
  MANAGER: permissions.map(row => row[3]),
  PRODUCT_MANAGER: permissions.map(row => row[4]),
  ORDER_MANAGER: permissions.map(row => row[5]),
  CUSTOMER_SUPPORT: permissions.map(row => row[6]),
};

export function accessOf(role: StoreRole): AccessLevel[] {
  return ROLE_ACCESS[role];
}

export const ACCESS_LABELS: Record<AccessLevel, string> = { edit: 'edycja', view: 'podgląd', none: 'brak' };
const RANK: Record<AccessLevel, number> = { none: 0, view: 1, edit: 2 };

/** One row of the before/after comparison shown when a member's role changes. */
export interface AccessChange { area: string; before: AccessLevel; after: AccessLevel; change: 'up' | 'down' | 'same' }

export function accessChanges(from: StoreRole, to: StoreRole): AccessChange[] {
  const a = accessOf(from), b = accessOf(to);
  return ACCESS_AREAS.map((area, i) => ({
    area, before: a[i], after: b[i], change: RANK[b[i]] > RANK[a[i]] ? 'up' : RANK[b[i]] < RANK[a[i]] ? 'down' : 'same',
  }));
}
