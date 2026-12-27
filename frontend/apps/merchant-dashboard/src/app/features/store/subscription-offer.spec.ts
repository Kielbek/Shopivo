import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BillingApi } from '@shopivo/api-client';
import { Plan, Subscription } from '@shopivo/shared-models';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { SubscriptionOffer, offerReason } from './subscription-offer';

function sub(overrides: Partial<Subscription>): Subscription {
  return {
    id: 's', status: 'EXPIRED', access: 'READ_ONLY', plan: { id: 'p2', code: 'BUSINESS', name: 'Business' }, price: null, interval: 'MONTH',
    trialEndsAt: null, currentPeriodStart: '2026-10-01T00:00:00Z', currentPeriodEnd: '2026-11-01T00:00:00Z',
    cancelAtPeriodEnd: false, graceUntil: null, pendingPlan: null, pendingInterval: null, coupon: null, unpaidCharges: [],
    entitlements: [], usage: [], paymentsAvailable: true, vatRateBps: 2300, ...overrides,
  };
}

function plan(id: string, code: string, name: string, month: number): Plan {
  return {
    id, code, name, description: null, sortOrder: 0, active: true, publicPlan: true, trialDays: 0, version: 1,
    prices: [{ id: id + 'm', interval: 'MONTH', currency: 'PLN', amountMinor: month, monthlyAmountMinor: month },
      { id: id + 'y', interval: 'YEAR', currency: 'PLN', amountMinor: month * 10, monthlyAmountMinor: Math.round((month * 10) / 12) }],
    entitlements: { 'products.max': '100', 'domains.custom': code === 'STARTER' ? 'false' : 'true' },
  };
}

const PLANS = {
  plans: [plan('p1', 'STARTER', 'Starter', 7900), plan('p2', 'BUSINESS', 'Business', 14900), plan('p3', 'PRO', 'Pro', 39900)],
  entitlements: [{ key: 'products.max', label: 'Produkty', kind: 'LIMIT' as const }, { key: 'domains.custom', label: 'Własna domena', kind: 'FEATURE' as const }],
};

describe('SubscriptionOffer', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: BillingApi, useValue: { plans: () => of(PLANS) } }],
    });
  });

  async function render(s: Subscription, canManage = true) {
    const fixture = TestBed.createComponent(SubscriptionOffer);
    fixture.componentRef.setInput('subscription', s);
    fixture.componentRef.setInput('storeName', 'Pracownia Ola');
    fixture.componentRef.setInput('subscriptionLink', ['/sklep', 't', 'subskrypcja']);
    fixture.componentRef.setInput('canManage', canManage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, text: el.textContent?.replace(/\s+/g, ' ').trim() ?? '' };
  }

  it('names why the store is read-only', () => {
    expect(offerReason(sub({ status: 'CANCELED' })).badge).toBe('Subskrypcja zakończona');
    expect(offerReason(sub({ status: 'EXPIRED', trialEndsAt: '2026-11-01T00:00:00Z', currentPeriodStart: null })).badge).toBe('Okres próbny się zakończył');
    expect(offerReason(sub({})).badge).toBe('Subskrypcja wygasła');
  });

  it('shows the real plans with links to their checkout and can be closed', async () => {
    const { fixture, el, text } = await render(sub({}));
    expect(text).toContain('Pracownia Ola');
    expect(text).toContain('nie przyjmuje teraz nowych zamówień');
    expect(el.querySelectorAll('section[aria-label^="Plan "]').length).toBe(3);
    expect(text).toContain('Twój dotychczasowy plan');
    const links = [...el.querySelectorAll<HTMLAnchorElement>('a')].map((a) => a.getAttribute('href'));
    expect(links).toContain('/sklep/t/subskrypcja?plan=STARTER&okres=MONTH');
    expect(links).toContain('/sklep/t/subskrypcja?plan=PRO&okres=MONTH');
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    el.querySelector<HTMLButtonElement>('button[aria-label="Zamknij i przeglądaj panel"]')!.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toBe(2);
  });

  it('without billing rights or online payments it offers no payment buttons', async () => {
    const staff = await render(sub({}), false);
    expect(staff.text).toContain('tylko właściciel sklepu');
    expect(staff.text).not.toContain('Wybierz Starter');
    const noPayments = await render(sub({ paymentsAvailable: false }));
    expect(noPayments.text).toContain('chwilowo niedostępne');
    expect(noPayments.text).not.toContain('Wybierz Starter');
  });
});
