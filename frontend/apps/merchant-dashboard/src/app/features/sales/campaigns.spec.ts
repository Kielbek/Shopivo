import { Type, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Campaign, CampaignsApi, CatalogApi } from '@shopivo/api-client';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreContext } from '../store/store-context';
import { CampaignEditPage, paragraphs, subscribersLabel } from './campaign-edit.page';
import { CartRecoveryPage } from './cart-recovery.page';

function campaign(over: Partial<Campaign> = {}): Campaign {
  return {
    id: 'c1', subject: 'Nowości jesienne', preheader: null, heading: 'Jesień', body: 'Pierwszy akapit\nciąg dalszy\n\nDrugi akapit', buttonLabel: null,
    buttonUrl: null, image: null, productIds: [], scheduledAt: null, status: 'DRAFT', recipientsCount: 0, sentCount: 0, failedCount: 0, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z',
    sendingAt: null, sentAt: null, version: 0, ...over,
  };
}

describe('campaign body', () => {
  it('splits paragraphs on blank lines and keeps line breaks inside them', () => {
    expect(paragraphs('A\nB\n\n\nC\n')).toEqual([['A', 'B'], ['C']]);
    expect(paragraphs('  \n\n')).toEqual([]);
  });

  it('counts subscribers the Polish way', () => {
    expect(subscribersLabel(1)).toBe('1 subskrybent');
    expect(subscribersLabel(3)).toBe('3 subskrybenci');
    expect(subscribersLabel(12)).toBe('12 subskrybentów');
    expect(subscribersLabel(22)).toBe('22 subskrybenci');
    expect(subscribersLabel(0)).toBe('0 subskrybentów');
  });
});

describe('campaign pages', () => {
  let current: Campaign;
  const api = {
    list: vi.fn(() => of({ audience: 12, campaigns: [current] })),
    get: vi.fn(() => of(current)),
    create: vi.fn(), update: vi.fn(), delete: vi.fn(), sendTest: vi.fn(() => of({ sentTo: 'ja@example.com' })),
    send: vi.fn(() => of(campaign({ status: 'SENDING', recipientsCount: 12, version: 1 }))), cancel: vi.fn(),
    schedule: vi.fn((_t: string, _id: string, at: string) => of(campaign({ status: 'SCHEDULED', scheduledAt: at, version: 1 }))),
    unschedule: vi.fn(() => of(campaign({ version: 2 }))),
    cartRecovery: vi.fn(() => of({ enabled: false, delayHours: 3, sent30d: 4, recovered30d: 1 })),
    saveCartRecovery: vi.fn(() => of({ enabled: true, delayHours: 6, sent30d: 4, recovered30d: 1 })),
  };

  const catalog = {
    categories: vi.fn(() => of([{ id: 'k1', parentId: null, name: 'Swetry', slug: 'swetry', depth: 0, visible: true }])),
    product: vi.fn(() => of({ name: 'Sweter', status: 'ACTIVE', variants: [{ priceMinor: 19900 }], images: [] })),
  };

  beforeEach(() => {
    // jsdom has no <dialog> modal API
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
    current = campaign();
    Object.values(api).forEach((f) => f.mockClear());
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: CampaignsApi, useValue: api },
        { provide: CatalogApi, useValue: catalog },
        { provide: StoreContext, useValue: { tenantId: () => 't1', can: () => true, hasFeature: () => true, store: () => ({ name: 'Mój sklep' }), subscription: () => null } }],
    });
  });

  async function render<T>(type: Type<T>, inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(type);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, text: () => el.textContent?.replace(/\s+/g, ' ').trim() ?? '' };
  }

  it('previews the draft and sends it after confirmation', async () => {
    const { fixture, el, text } = await render(CampaignEditPage, { campaignId: 'c1' });
    expect(text()).toContain('Jesień');
    expect(el.querySelectorAll('aside p.mb-3').length).toBe(2);
    const sendButton = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Wyślij do subskrybentów'))!;
    sendButton.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('potwierdzeni subskrybenci: 12 subskrybentów');
    [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Wyślij teraz'))!.click();
    await fixture.whenStable();
    expect(api.send).toHaveBeenCalledWith('t1', 'c1', 0);
    fixture.detectChanges();
    expect(text()).toContain('Wysyłanie');
  });

  it('rejects a button address outside the store or https', async () => {
    current = campaign({ buttonLabel: 'Zobacz', buttonUrl: 'https://example.com' });
    const { fixture, el, text } = await render(CampaignEditPage, { campaignId: 'c1' });
    const url = el.querySelector<HTMLInputElement>('#c-url')!;
    url.value = 'javascript:alert(1)';
    url.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('Adres musi zaczynać się od / albo https://');
  });

  it('shows chosen products in the preview and schedules the sending', async () => {
    current = campaign({ productIds: ['p1'] });
    const { fixture, text } = await render(CampaignEditPage, { campaignId: 'c1' });
    fixture.detectChanges();
    expect(text()).toContain('Sweter');
    expect(text()).toContain('199,00');
    [...document.querySelectorAll<HTMLButtonElement>('button[role=radio]')].find((b) => b.textContent?.includes('Zaplanuj'))!.click();
    fixture.detectChanges();
    [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Jutro, 9:00'))!.click();
    fixture.detectChanges();
    [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Zaplanuj wysyłkę'))!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('Zaplanować wysyłkę?');
    [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'Zaplanuj').at(-1)!.click();
    await fixture.whenStable();
    expect(api.schedule).toHaveBeenCalledWith('t1', 'c1', expect.stringMatching(/T0[78]:00:00/), 0);
    fixture.detectChanges();
    expect(text()).toContain('Wysyłka zaplanowana na');
    [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Cofnij do szkicu'))!.click();
    await fixture.whenStable();
    expect(api.unschedule).toHaveBeenCalledWith('t1', 'c1');
  });

  it('switches abandoned cart reminders on with the chosen delay', async () => {
    const { fixture, el, text } = await render(CartRecoveryPage);
    expect(text()).toContain('Wysłane przypomnienia (30 dni)');
    el.querySelector<HTMLInputElement>('input[role=switch]')!.click();
    const select = el.querySelector<HTMLSelectElement>('#delay')!;
    select.value = select.options[2].value;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
    expect(api.saveCartRecovery).toHaveBeenCalledWith('t1', true, 6);
  });
});
