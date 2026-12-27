import { describeRule } from './automations.page';

describe('describeRule', () => {
  it('reads as one sentence: when, if, then', () => {
    expect(describeRule({
      trigger: 'ORDER_PLACED',
      conditions: [{ type: 'ORDER_TOTAL_AT_LEAST', amountMinor: 50000 }, { type: 'PAYMENT_METHOD', paymentMethod: 'COD' }],
      actions: [{ type: 'TAG_CUSTOMER', tag: 'VIP' }, { type: 'NOTIFY_TEAM' }],
    }).replace(/\s/g, ' ')).toBe('Gdy zamówienie zostanie złożone, jeśli kwota od 500,00 zł i płatność: za pobraniem → tag klienta „VIP”, e-mail do zespołu');
  });

  it('leaves out the condition part when there is none', () => {
    expect(describeRule({ trigger: 'ORDER_PAID', conditions: [], actions: [{ type: 'MARK_PROCESSING' }] }))
      .toBe('Gdy zamówienie zostanie opłacone → przyjęcie do realizacji');
  });

  it('names the product and the customer order count', () => {
    expect(describeRule({
      trigger: 'ORDER_PLACED',
      conditions: [{ type: 'CONTAINS_PRODUCT', productId: 'p', productName: 'Świeca' }, { type: 'CUSTOMER_ORDER_COUNT_AT_LEAST', count: 3 }],
      actions: [{ type: 'ORDER_NOTE', text: 'x' }],
    })).toBe('Gdy zamówienie zostanie złożone, jeśli zawiera „Świeca” i to co najmniej 3. zamówienie klienta → notatka w zamówieniu');
  });
});
