import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BillingApi, StoresApi, TenantApi } from '@shopivo/api-client';
import { Subscription } from '@shopivo/shared-models';
import { beforeEach, describe, expect, it } from 'vitest';
import { PlanLock } from './plan-lock';
import { StoreContext } from './store-context';

function sub(marketing: string): Subscription {
  return {
    id: 's', status: 'ACTIVE', access: 'FULL', plan: { id: 'p1', code: 'STARTER', name: 'Starter' }, price: null, interval: 'MONTH',
    trialEndsAt: null, currentPeriodStart: null, currentPeriodEnd: null, cancelAtPeriodEnd: false, graceUntil: null, pendingPlan: null,
    pendingInterval: null, coupon: null, unpaidCharges: [], usage: [], paymentsAvailable: true, vatRateBps: 2300,
    entitlements: [{ key: 'marketing.tools', label: 'Narzędzia marketingowe', kind: 'FEATURE', value: marketing, overridden: false }],
  } as unknown as Subscription;
}

describe('PlanLock', () => {
  let ctx: StoreContext;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([]), StoreContext,
        { provide: BillingApi, useValue: {} }, { provide: StoresApi, useValue: {} }, { provide: TenantApi, useValue: {} }],
    });
    ctx = TestBed.inject(StoreContext);
  });

  async function render() {
    const fixture = TestBed.createComponent(PlanLock);
    fixture.componentRef.setInput('feature', 'marketing.tools');
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  it('explains a function outside the plan', async () => {
    ctx.setSubscription(sub('false'));
    expect(ctx.hasFeature('marketing.tools')).toBe(false);
    const text = await render();
    expect(text).toContain('„Narzędzia marketingowe” nie są w Twoim planie Starter');
    expect(text).toContain('kody rabatowe nie działają w kasie sklepu');
  });

  it('shows nothing when the plan includes it or the subscription is unknown', async () => {
    expect(ctx.hasFeature('marketing.tools')).toBe(true);
    ctx.setSubscription(sub('true'));
    expect(await render()).toBe('');
  });
});
