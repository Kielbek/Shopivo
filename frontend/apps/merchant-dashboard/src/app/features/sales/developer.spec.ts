import { deliveryOutcome, scopeSummary, shortUrl } from './developer.page';

describe('API i webhooki', () => {
  it('lists what a key can do, in a fixed order', () => {
    expect(scopeSummary(['STORE_READ', 'PRODUCTS_READ', 'ORDERS_READ'])).toBe('Produkty — odczyt, Zamówienia — odczyt');
    expect(scopeSummary(['STORE_READ'])).toBe('Tylko podstawowe dane sklepu');
  });

  it('describes how a delivery went', () => {
    expect(deliveryOutcome({ lastStatus: 200, lastError: null, durationMs: 84, attempts: 1 })).toBe('HTTP 200 · 84 ms');
    expect(deliveryOutcome({ lastStatus: null, lastError: 'Serwer nie odpowiedział w 10 s.', durationMs: 10003, attempts: 3 }))
      .toBe('Serwer nie odpowiedział w 10 s. · 10003 ms · próba 3');
    expect(deliveryOutcome({ lastStatus: null, lastError: null, durationMs: null, attempts: 0 })).toBe('');
  });

  it('shortens addresses for the list', () => {
    expect(shortUrl('https://erp.example.com/hooks/sklep')).toBe('erp.example.com/hooks/sklep');
  });
});
