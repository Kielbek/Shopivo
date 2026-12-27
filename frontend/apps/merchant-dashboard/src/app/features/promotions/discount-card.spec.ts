import { DiscountCode } from '@shopivo/api-client';
import { describe, expect, it } from 'vitest';
import { CardContent, cardDocument, inkOn } from './discount-card';
import { cardConditions, cardValue, toInput } from './discount-helpers';

function code(o: Partial<DiscountCode> = {}): DiscountCode {
  return {
    id: 'd1', method: 'CODE', code: 'LATO10', title: null, kind: 'ORDER', valueType: 'PERCENT', value: 10, scope: 'ALL', products: [], categories: [],
    buyQuantity: null, buyAmountMinor: null, getQuantity: null, getScope: 'ALL', getProducts: [], getCategories: [], maxPerOrder: null,
    excludeSale: false, minSubtotalMinor: null, minQuantity: null, freeShippingMaxMinor: null, startsAt: null, endsAt: null, usageLimit: null,
    oncePerCustomer: false, usedCount: 0, active: true, status: 'ACTIVE', label: '−10% na zamówienie', version: 3,
    uniqueOnly: false, uniqueTotal: 0, uniqueUsed: 0, ...o,
  };
}

const base: CardContent = {
  design: 'classic', format: 'A6', accent: '#1d3fd6', store: 'Pracownia Ola', logo: null, showLogo: true, value: '−10%', caption: 'na całe zamówienie',
  message: 'Dziękujemy!', code: 'LATO10', conditions: ['Przy zakupie od 100 zł'], host: 'ola.sklepoo.pl', qr: null,
};

describe('printed discount card', () => {
  it('shows the store, value, code and conditions, and escapes what the merchant typed', () => {
    const html = cardDocument({ ...base, message: '<script>alert(1)</script>', store: 'A & B' }, true);
    expect(html).toContain('LATO10');
    expect(html).toContain('A &amp; B');
    expect(html).toContain('Przy zakupie od 100 zł');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('prints the chosen format: A6 pages, four per A4 or ten business cards per A4', () => {
    expect(cardDocument(base, false, 3).match(/class="card /g)).toHaveLength(3);
    expect(cardDocument(base, false, 3)).toContain('@page{size:105mm 148mm');
    const a4 = cardDocument({ ...base, format: 'A4x4' }, false, 2);
    expect(a4.match(/class="card /g)).toHaveLength(8);
    expect(a4).toContain('@page{size:A4');
    expect(cardDocument({ ...base, format: 'CARD' }, false, 1).match(/class="card /g)).toHaveLength(10);
  });

  it('uses only image URLs it can trust and an initial when there is no logo', () => {
    expect(cardDocument({ ...base, logo: 'javascript:alert(1)' }, true)).not.toContain('javascript:');
    expect(cardDocument(base, true)).toContain('class="mono"');
    expect(cardDocument({ ...base, logo: 'https://cdn.example/logo.png' }, true)).toContain('src="https://cdn.example/logo.png"');
    expect(cardDocument({ ...base, showLogo: false }, true)).not.toContain('class="mono"');
  });

  it('picks readable text on the accent colour', () => {
    expect(inkOn('#141414')).toBe('#ffffff');
    expect(inkOn('#f7e27a')).toBe('#141414');
  });
});

describe('card words', () => {
  it('names the value as the customer gets it', () => {
    expect(cardValue(code())).toEqual({ value: '−10%', caption: 'na całe zamówienie' });
    expect(cardValue(code({ kind: 'FREE_SHIPPING', valueType: null, value: 0 })).value).toBe('Darmowa');
    const amount = cardValue(code({ kind: 'PRODUCTS', valueType: 'AMOUNT', value: 2000, scope: 'PRODUCTS' }));
    expect(amount.value).toMatch(/^−20\s?zł$/);
    expect(amount.caption).toBe('na wybrane produkty');
  });

  it('lists only the conditions the discount really sets', () => {
    expect(cardConditions(code())).toEqual([]);
    const c = cardConditions(code({ minSubtotalMinor: 15000, oncePerCustomer: true, endsAt: '2026-12-31T22:59:00Z' }), Date.parse('2026-12-01T00:00:00Z'));
    expect(c.map((x) => x.replace(/\s/g, ' '))).toEqual(['Przy zakupie od 150 zł', 'Jeden raz na klienta', 'Ważny do 31 grudnia 2026']);
  });

  it('turns a saved discount back into the form input (Polish local time)', () => {
    const i = toInput(code({ endsAt: '2026-07-31T21:59:00Z', products: [{ id: 'p1', name: 'A' }] }));
    expect(i.endsAt).toBe('2026-07-31T23:59');
    expect(i.productIds).toEqual(['p1']);
    expect(i.version).toBe(3);
  });
});

describe('karty z kodami jednorazowymi', () => {
  it('każda karta dostaje własny kod, ostatni arkusz zostaje w siatce', async () => {
    const { uniqueCardsDocument } = await import('./discount-card');
    const base = {
      design: 'classic' as const, format: 'A4x4' as const, accent: '#1d4ed8', store: 'Sklep', logo: null, showLogo: true, value: '−10%', caption: '',
      message: '', code: 'X', conditions: [], host: null, qr: null,
    };
    const html = uniqueCardsDocument(base, [{ code: 'KOD-AAAA2222', qr: null }, { code: 'KOD-BBBB3333', qr: null }, { code: 'KOD-<b>', qr: null },
      { code: 'KOD-CCCC4444', qr: null }, { code: 'KOD-DDDD5555', qr: null }]);
    expect(html.match(/class="sheet /g)?.length).toBe(2);
    expect(html.match(/class="cell blank"/g)?.length).toBe(3);
    expect(html).toContain('KOD-AAAA2222');
    expect(html).toContain('KOD-DDDD5555');
    expect(html).not.toContain('KOD-<b>');
  });

  it('CSV z kodami ma nagłówek i BOM dla Excela', async () => {
    const { uniqueCsv } = await import('./discount-unique');
    const csv = uniqueCsv({ uniqueOnly: true, total: 2, used: 1, codes: [
      { id: '1', code: 'A-1', createdAt: '', usedAt: '2026-12-01T10:00:00Z', orderId: 'o', orderNumber: 1042 },
      { id: '2', code: 'A-2', createdAt: '', usedAt: null, orderId: null, orderNumber: null },
    ] });
    expect(csv.startsWith('\uFEFFkod;status')).toBe(true);
    expect(csv).toContain('A-1;wykorzystany;2026-12-01T10:00:00Z;1042');
    expect(csv).toContain('A-2;wolny;;');
  });
});
