import { ACCESS_AREAS, ROLE_ACCESS } from './role-access';

describe('role access table', () => {
  it('has a level for every area and every invitable role', () => {
    for (const levels of Object.values(ROLE_ACCESS)) expect(levels).toHaveLength(ACCESS_AREAS.length);
    expect(Object.keys(ROLE_ACCESS).sort()).toEqual(['ADMIN', 'CUSTOMER_SUPPORT', 'MANAGER', 'ORDER_MANAGER', 'PRODUCT_MANAGER']);
  });

  it('mirrors the backend permission sets for key areas', () => {
    const at = (role: keyof typeof ROLE_ACCESS, area: (typeof ACCESS_AREAS)[number]) => ROLE_ACCESS[role][ACCESS_AREAS.indexOf(area)];
    expect(at('PRODUCT_MANAGER', 'Zamówienia')).toBe('none'); // no ORDERS_READ
    expect(at('ORDER_MANAGER', 'Zamówienia')).toBe('edit'); // ORDERS_WRITE
    expect(at('CUSTOMER_SUPPORT', 'Klienci')).toBe('edit'); // CUSTOMERS_WRITE
    expect(at('MANAGER', 'Zespół')).toBe('view'); // TEAM_READ only
    expect(at('ADMIN', 'Zespół')).toBe('edit'); // TEAM_MANAGE
  });
});
