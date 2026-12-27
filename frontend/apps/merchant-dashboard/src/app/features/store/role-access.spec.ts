import { ACCESS_AREAS, ROLE_ACCESS, accessChanges, accessOf } from './role-access';

describe('role access table', () => {
  it('has a level for every area and every store role', () => {
    for (const levels of Object.values(ROLE_ACCESS)) expect(levels).toHaveLength(ACCESS_AREAS.length);
    expect(Object.keys(ROLE_ACCESS).sort()).toEqual(['ADMIN', 'CUSTOMER_SUPPORT', 'MANAGER', 'ORDER_MANAGER', 'OWNER', 'PRODUCT_MANAGER']);
  });

  it('mirrors the backend permission sets for key areas', () => {
    const at = (role: keyof typeof ROLE_ACCESS, area: (typeof ACCESS_AREAS)[number]) => ROLE_ACCESS[role][ACCESS_AREAS.indexOf(area)];
    expect(at('PRODUCT_MANAGER', 'Zamówienia')).toBe('none'); // no ORDERS_READ
    expect(at('ORDER_MANAGER', 'Zamówienia')).toBe('edit'); // ORDERS_WRITE
    expect(at('CUSTOMER_SUPPORT', 'Klienci')).toBe('edit'); // CUSTOMERS_WRITE
    expect(at('MANAGER', 'Zespół')).toBe('view'); // TEAM_READ only
    expect(at('ADMIN', 'Zespół')).toBe('edit'); // TEAM_MANAGE
  });

  it('compares access before and after a role change', () => {
    const rows = accessChanges('PRODUCT_MANAGER', 'ORDER_MANAGER');
    const row = (area: (typeof ACCESS_AREAS)[number]) => rows.find((r) => r.area === area)!;
    expect(row('Produkty, magazyn i promocje')).toMatchObject({ before: 'edit', after: 'view', change: 'down' });
    expect(row('Zamówienia')).toMatchObject({ before: 'none', after: 'edit', change: 'up' });
    expect(row('Wygląd sklepu').change).toBe('same');
    // the owner reaches every area (statistics and the event log are read-only for everyone)
    expect(accessOf('OWNER').includes('none')).toBe(false);
    expect(accessChanges('OWNER', 'ADMIN').filter((r) => r.change === 'down').map((r) => r.area)).toEqual(['Rozliczenia i usunięcie sklepu']);
  });
});
