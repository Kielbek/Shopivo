import { InvitableRole } from '@shopivo/shared-models';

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
