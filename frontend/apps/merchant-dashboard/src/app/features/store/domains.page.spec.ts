import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DomainsApi, DomainsOverview, StoreDomain, TenantApi } from '@shopivo/api-client';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DomainsPage } from './domains.page';
import { StoreContext } from './store-context';

function domain(over: Partial<StoreDomain>): StoreDomain {
  return {
    id: 'd1', hostname: 'sklep.shopivo.pl', type: 'PLATFORM_SUBDOMAIN', status: 'ACTIVE', primary: true, createdAt: '2026-12-01T10:00:00Z',
    sslStatus: null, ownershipTxtName: null, ownershipTxtValue: null, lastError: null, lastCheckedAt: null, ...over,
  };
}

describe('DomainsPage', () => {
  let overview: DomainsOverview;
  const api = { list: vi.fn(() => of(overview)), add: vi.fn(() => of(domain({}))), check: vi.fn(), makePrimary: vi.fn(), remove: vi.fn() };
  let feature = true;

  beforeEach(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
    feature = true;
    api.add.mockClear();
    overview = {
      available: true, cnameTarget: 'customers.shopivo.pl', limit: 3,
      domains: [domain({}), domain({ id: 'd2', hostname: 'www.mojsklep.pl', type: 'CUSTOM', status: 'PENDING_VERIFICATION', primary: false,
        ownershipTxtName: '_cf-custom-hostname.www.mojsklep.pl', ownershipTxtValue: 'abc-123', lastError: 'custom hostname does not CNAME to this zone.' })],
    };
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([]),
        { provide: DomainsApi, useValue: api }, { provide: TenantApi, useValue: {} },
        { provide: StoreContext, useValue: { tenantId: () => 't1', can: () => true, hasFeature: () => feature, subscription: () => null, updateStore: vi.fn() } }],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(DomainsPage);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, text: el.textContent?.replace(/\s+/g, ' ').trim() ?? '' };
  }

  it('shows the DNS record to set for a domain that is not live yet', async () => {
    const { text, el } = await render();
    const cells = [...el.querySelectorAll('dl.record')[0].querySelectorAll('dd')].map((dd) => dd.textContent?.trim());
    expect(text).toContain('Adres platformy');
    expect(text).toContain('Czeka na DNS');
    expect(cells.slice(0, 3)).toEqual(['CNAME', 'www.mojsklep.pl', 'customers.shopivo.pl']);
    expect(text).toContain('_cf-custom-hostname.www.mojsklep.pl');
    expect(el.querySelector('.problem[role="alert"]')?.textContent).toContain('custom hostname does not CNAME to this zone.');
  });

  it('adds a domain with what the merchant typed', async () => {
    const { fixture, el } = await render();
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Podłącz domenę'))!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const input = el.querySelector<HTMLInputElement>('#hostname')!;
    input.value = 'sklep.firma.pl';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(api.add).toHaveBeenCalledWith('t1', 'sklep.firma.pl');
  });

  it('says honestly when the platform has custom domains switched off', async () => {
    overview = { ...overview, available: false, domains: [domain({})] };
    const { text, el } = await render();
    expect(text).toContain('Podłączanie własnych domen jest obecnie niedostępne.');
    expect(el.querySelector('#hostname')).toBeNull();
    expect([...el.querySelectorAll('sv-page-header button')].some((b) => b.textContent?.includes('Podłącz domenę'))).toBe(false);
  });

  it('tells which part goes into the name field and suggests www for a bare domain', async () => {
    overview = { ...overview, domains: [domain({}), domain({ id: 'd3', hostname: 'mojsklep.pl', type: 'CUSTOM', status: 'PENDING_VERIFICATION', primary: false })] };
    const { text } = await render();
    expect(text).toContain('Skonfiguruj DNS u operatora domeny');
    expect(text).toContain('Jeśli operator nie obsługuje CNAME dla domeny głównej, podłącz www.mojsklep.pl');
    expect(text).not.toContain('w polu nazwy wpisz tylko');
  });

  it('names the host part for an address with www', async () => {
    const { text } = await render();
    expect(text).toContain('w polu nazwy wpisz tylko www');
    expect(text).toContain('Adres główny');
  });
});
