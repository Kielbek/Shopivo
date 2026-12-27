import { Type, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Campaign, CampaignsApi, CatalogApi, SessionStore } from '@shopivo/api-client';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreContext } from '../store/store-context';
import { CampaignEditPage, testAddresses } from './campaign-edit.page';
import { bodyLinkError, formatted, paragraphs, placeholders, plain, subscribersLabel } from './campaign-text';
import { CampaignsPage } from './campaigns.page';
import { CartRecoveryPage } from './cart-recovery.page';

function campaign(over: Partial<Campaign> = {}): Campaign {
  return {
    id: 'c1', subject: 'Nowości jesienne', preheader: null, heading: 'Jesień', body: 'Pierwszy akapit\nciąg dalszy\n\nDrugi akapit', buttonLabel: null,
    buttonUrl: null, image: null, productIds: [], scheduledAt: null, audience: 'ALL', audienceCategoryId: null, status: 'DRAFT', recipientsCount: 0, sentCount: 0, failedCount: 0, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z',
    sendingAt: null, sentAt: null, stats: null, version: 0, ...over,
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

  it('formats bold and links like the e-mail, and leaves bad links as text', () => {
    expect(formatted('A **B** [C](/x)\n[D](javascript:y)')).toEqual([[
      [{ text: 'A ', bold: false, href: null }, { text: 'B', bold: true, href: null }, { text: ' ', bold: false, href: null }, { text: 'C', bold: false, href: '/x' }],
      [{ text: '[D](javascript:y)', bold: false, href: null }],
    ]]);
    expect(bodyLinkError('[ok](https://a.pl) [zły](//evil.pl)')).toContain('Link „zły”');
    expect(bodyLinkError('[ok](/produkty)')).toBeNull();
    expect(plain('**Nowe** [buty](/b)')).toBe('Nowe buty');
  });

  it('finds template spots to fill in and splits test addresses', () => {
    expect(placeholders('«Temat»', 'a «b» c «d»', '')).toBe(3);
    expect(testAddresses(' a@x.pl, b@x.pl;a@x.pl  c@x.pl ')).toEqual(['a@x.pl', 'b@x.pl', 'c@x.pl']);
  });
});

describe('campaign pages', () => {
  let current: Campaign;
  const api = {
    list: vi.fn((_tenant: string, _tab: string, _page: number) =>
      of({ audience: 12, campaigns: [current], counts: { all: 1, drafts: 1, scheduled: 0, sent: 0 } })),
    get: vi.fn(() => of(current)),
    create: vi.fn((_t: string, input: object) => of(campaign({ ...input, id: 'c9' }))), update: vi.fn(), delete: vi.fn(() => of(undefined)),
    sendTest: vi.fn(() => of({ sentTo: 'ja@example.com' })),
    audienceCount: vi.fn((_t: string, type: string) => of({ count: type === 'CUSTOMERS' ? 5 : 12 })),
    duplicate: vi.fn(() => of(campaign({ id: 'c2', subject: 'Kopia: Nowości jesienne' }))),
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
        { provide: CatalogApi, useValue: catalog }, { provide: SessionStore, useValue: { user: () => ({ email: 'ja@example.com' }) } },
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
    expect(text()).toContain('Odbiorcy wszyscy subskrybenci: 12 subskrybentów');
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

  it('starts a new campaign from a template and counts the chosen group', async () => {
    const { fixture, el, text } = await render(CampaignEditPage);
    expect(text()).toContain('Zacznij od szablonu');
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Promocja'))!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).not.toContain('Zacznij od szablonu');
    expect(el.querySelector<HTMLInputElement>('#c-subject')!.value).toContain('«');
    expect(text()).toContain('Zobacz promocje');
    expect(text()).toContain('Teraz w tej grupie: 12 subskrybentów');
    el.querySelector<HTMLButtonElement>('#c-audience')!.click();
    fixture.detectChanges();
    [...document.querySelectorAll<HTMLElement>('[role=option]')].find((o) => o.textContent?.includes('Klienci'))!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.audienceCount).toHaveBeenLastCalledWith('t1', 'CUSTOMERS', null);
    expect(text()).toContain('Teraz w tej grupie: 5 subskrybentów z 12 potwierdzonych');
    fixture.componentInstance['save']();
    await fixture.whenStable();
    expect(api.create).toHaveBeenCalledWith('t1', expect.objectContaining({ audience: 'CUSTOMERS', audienceCategoryId: null }));
    fixture.detectChanges();
    expect(text()).toContain('Uzupełnij miejsca w «nawiasach»');
    const send = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Wyślij do subskrybentów'))!;
    expect(send.disabled).toBe(true);
  });

  it('wraps the selection in bold and sends a test to typed addresses', async () => {
    const { fixture, el, text } = await render(CampaignEditPage, { campaignId: 'c1' });
    await fixture.whenStable();
    const area = el.querySelector<HTMLTextAreaElement>('#c-body')!;
    area.setSelectionRange(0, 9);
    el.querySelector<HTMLButtonElement>('button[aria-label=Pogrubienie]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(area.value.slice(0, 19)).toBe('**Pierwszy** akapit');
    expect(el.querySelector('aside strong')?.textContent).toBe('Pierwszy');
    // back to the saved text, so the test can go out
    fixture.componentInstance['discard']();
    fixture.detectChanges();
    const to = el.querySelector<HTMLInputElement>('#t-to')!;
    to.value = 'a@x.pl, b@x.pl, c@x.pl, d@x.pl';
    to.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(text()).toContain('Najwyżej 3 adresy naraz.');
    to.value = 'a@x.pl, b@x.pl';
    to.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Wyślij test')!.click();
    await fixture.whenStable();
    expect(api.sendTest).toHaveBeenCalledWith('t1', 'c1', ['a@x.pl', 'b@x.pl']);
  });

  it('shows the results of a sent campaign', async () => {
    current = campaign({ status: 'SENT', recipientsCount: 40, sentCount: 40, sentAt: '2026-12-02T10:00:00Z',
      stats: { clickers: 6, clicks: 9, orders: 2, revenueMinor: 45900, links: [{ url: 'https://sklep.pl/produkty', clickers: 5, clicks: 7 }] } });
    const { text } = await render(CampaignEditPage, { campaignId: 'c1' });
    expect(text()).toContain('Kliknęli link6 15%');
    expect(text()).not.toContain('Liczymy odbiorców');
    expect(text()).toContain('Zamówienia2');
    expect(text()).toContain('459,00');
    expect(text()).toContain('/produktysklep.pl57');
    expect(text()).toContain('Nie mierzymy otwarć');
    expect(api.audienceCount).not.toHaveBeenCalled();
  });

  it('lists campaigns by status and deletes one after confirmation', async () => {
    const sent = campaign({ id: 'c3', subject: 'Wysłana', status: 'SENT', sentCount: 10, recipientsCount: 10, audience: 'CUSTOMERS',
      stats: { clickers: 3, clicks: 4, orders: 1, revenueMinor: 10000, links: [] } });
    const counts = { all: 2, drafts: 1, scheduled: 0, sent: 1 };
    api.list.mockImplementationOnce(() => of({ audience: 12, campaigns: [current, sent], counts }))
      .mockImplementationOnce(() => of({ audience: 12, campaigns: [sent], counts }));
    const { fixture, el, text } = await render(CampaignsPage);
    expect(text()).toContain('Wszystkie 2');
    expect(text()).toContain('Szkice 1');
    expect(text()).toContain('Wysłane 1');
    expect(text()).toContain('3 · 30%');
    expect(text()).toContain('Klienci');
    [...el.querySelectorAll<HTMLButtonElement>('[role=tab]')].find((b) => b.textContent?.includes('Wysłane'))!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.list).toHaveBeenLastCalledWith('t1', 'sent', 0);
    expect(el.querySelectorAll('tbody tr').length).toBe(1);
    el.querySelector<HTMLButtonElement>('tbody sv-menu button')!.click();
    fixture.detectChanges();
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Usuń')!.click();
    fixture.detectChanges();
    expect(text()).toContain('Usunąć kampanię?');
    api.list.mockImplementationOnce(() => of({ audience: 12, campaigns: [], counts: { ...counts, all: 1, sent: 0 } }));
    [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'Usuń').at(-1)!.click();
    await fixture.whenStable();
    expect(api.delete).toHaveBeenCalledWith('t1', 'c3');
    expect(api.list).toHaveBeenCalledTimes(3);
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
