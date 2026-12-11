import { describe, expect, it } from 'vitest';
import { pageEvent, trackingConfig, widenCsp } from './tracking';

const CSP = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; img-src 'self' data: blob:; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; object-src 'none'";

describe('store tracking', () => {
  it('keeps only well-formed ids and nothing when none is set', () => {
    expect(trackingConfig({ ga4Id: 'G-ABC123XYZ', gtmId: 'GTM-<script>', metaPixelId: '1234567890' }))
      .toEqual({ ga4Id: 'G-ABC123XYZ', gtmId: null, metaPixelId: '1234567890' });
    expect(trackingConfig({ ga4Id: null, gtmId: null, metaPixelId: 'abc' })).toBeNull();
    expect(trackingConfig(null)).toBeNull();
  });

  it('allows only the hosts of the tags the store uses', () => {
    const google = widenCsp(CSP, { ga4Id: 'G-ABC123', gtmId: null, metaPixelId: null });
    expect(google).toContain("script-src 'self' https://challenges.cloudflare.com https://www.googletagmanager.com");
    expect(google).toContain('https://*.google-analytics.com');
    expect(google).not.toContain('facebook');
    expect(google).not.toContain("'unsafe-inline'");
    const meta = widenCsp(CSP, { ga4Id: null, gtmId: null, metaPixelId: '1234567890' });
    expect(meta).toContain('script-src \'self\' https://challenges.cloudflare.com https://connect.facebook.net');
    expect(meta).not.toContain('googletagmanager');
    expect(meta).toContain("object-src 'none'");
  });

  it('describes the page as a GA4 e-commerce event in major units', () => {
    expect(pageEvent('product', { product: { id: 'p1', name: 'Kubek', price: 4500, currency: 'PLN' } }, null))
      .toEqual({ name: 'view_item', currency: 'PLN', value: 45, items: [{ item_id: 'p1', item_name: 'Kubek', price: 45, quantity: 1 }] });
    const purchase = pageEvent('order', { order: { number: 17, total: 10599, currency: 'PLN', items: [{ name: 'Kubek', variant_title: null, quantity: 2, line_total: 9000 }] } }, null);
    expect(purchase).toMatchObject({ name: 'purchase', transaction_id: '17', value: 105.99, items: [{ item_name: 'Kubek', quantity: 2, price: 45 }] });
    expect(pageEvent('checkout', {}, { currency: 'PLN', total: 0, lines: [] })).toBeNull();
    expect(pageEvent('home', {}, null)).toBeNull();
  });
});
