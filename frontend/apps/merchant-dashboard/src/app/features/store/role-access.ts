import { InvitableRole, StoreRole } from '@shopivo/shared-models';

export type AccessLevel = 'edit' | 'view' | 'none';

/** Areas of the panel, grouped by the permission that guards them on the server. */
export const ACCESS_AREAS = [
  'Produkty, magazyn i promocje', // PRODUCTS_WRITE / PRODUCTS_READ
  'Zamówienia', //                    ORDERS_WRITE / ORDERS_READ
  'Klienci', //                       CUSTOMERS_WRITE / CUSTOMERS_READ
  'Wygląd sklepu', //                 THEMES_WRITE
  'Strony, blog i SEO', //            CONTENT_WRITE
  'Ustawienia, wysyłka i integracje', // STORE_SETTINGS_WRITE
  'Zespół', //                        TEAM_MANAGE / TEAM_READ
  'Dziennik zdarzeń', //              AUDIT_READ
] as const;

const E: AccessLevel = 'edit', V: AccessLevel = 'view', N: AccessLevel = 'none';

/**
 * What each invitable role may do, derived from the backend's `StoreRole` permission sets
 * (pl.shopivo.tenants.StoreRole) and the permissions its controllers check. The backend stays the source of truth;
 * keep this table in sync with it. Look, content and settings are readable with STORE_READ (every role); editing
 * needs the write permission. Plan and subscription payments are owner-only.
 */
export const ROLE_ACCESS: Record<InvitableRole, AccessLevel[]> = {
  //                 prod ord cust look cont sett team audit
  ADMIN:            [E,   E,  E,   E,   E,   E,   E,   V],
  MANAGER:          [E,   E,  E,   E,   E,   E,   V,   N],
  PRODUCT_MANAGER:  [E,   N,  N,   V,   E,   V,   N,   N],
  ORDER_MANAGER:    [V,   E,  V,   V,   V,   V,   N,   N],
  CUSTOMER_SUPPORT: [V,   V,  E,   V,   V,   V,   N,   N],
};

/** Access of any store role; the owner may do everything, including the plan and subscription payments. */
export function accessOf(role: StoreRole): AccessLevel[] {
  return role === 'OWNER' ? ACCESS_AREAS.map(() => E) : ROLE_ACCESS[role];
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
