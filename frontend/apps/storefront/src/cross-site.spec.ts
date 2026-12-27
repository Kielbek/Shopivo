import { describe, expect, it } from 'vitest';
import { refusedCrossSite } from './cross-site';

describe('refusedCrossSite', () => {
  it('lets the store page itself change things', () => {
    expect(refusedCrossSite('POST', '/api/v1/storefront/account/password', 'same-origin')).toBe(false);
    expect(refusedCrossSite('DELETE', '/api/v1/storefront/account/wishlist/x', undefined)).toBe(false);
  });

  it('refuses changes started by another store or site', () => {
    expect(refusedCrossSite('POST', '/api/v1/storefront/account/orders/1001/pay', 'same-site')).toBe(true);
    expect(refusedCrossSite('PATCH', '/api/v1/storefront/account/me', 'cross-site')).toBe(true);
    expect(refusedCrossSite('post', '/api/v1/storefront/account/logout', 'cross-site')).toBe(true);
  });

  it('keeps reads and one-click unsubscribe open', () => {
    expect(refusedCrossSite('GET', '/api/v1/storefront/products', 'cross-site')).toBe(false);
    expect(refusedCrossSite('POST', '/api/v1/storefront/newsletter/unsubscribe-one-click?t=abc', 'cross-site')).toBe(false);
  });
});
