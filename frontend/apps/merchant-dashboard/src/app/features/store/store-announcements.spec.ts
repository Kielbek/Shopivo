import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { StoreNotice } from '@shopivo/api-client';
import { beforeEach, describe, expect, it } from 'vitest';
import { StoreAnnouncements } from './store-announcements';

const notice = (o: Partial<StoreNotice>): StoreNotice => ({
  id: 'a1', title: 'Przerwa techniczna', body: 'W nocy panel może działać wolniej.', tone: 'WARNING', linkUrl: null, linkLabel: null,
  dismissible: true, startsAt: '2026-12-28T10:00:00Z', ...o,
});

describe('StoreAnnouncements', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  async function render(list: StoreNotice[]) {
    const fixture = TestBed.createComponent(StoreAnnouncements);
    fixture.componentRef.setInput('tenantId', 't1');
    TestBed.tick();
    http.expectOne('/api/v1/tenants/t1/announcements').flush(list);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('links inside the store panel or out to https, and hides a closed bar at once', async () => {
    const { fixture, el } = await render([
      notice({ linkUrl: '/subskrypcja', linkLabel: 'Wybierz plan' }),
      notice({ id: 'a2', title: 'Nowość', tone: 'INFO', linkUrl: 'https://sklepoo.pl/blog', linkLabel: 'Czytaj', dismissible: false }),
    ]);
    const links = [...el.querySelectorAll('a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/sklep/t1/subskrypcja', 'https://sklepoo.pl/blog']);
    expect(links[1].getAttribute('target')).toBe('_blank');
    expect(el.querySelectorAll('button[aria-label="Zamknij komunikat"]').length).toBe(1);

    (el.querySelector('button[aria-label="Zamknij komunikat"]') as HTMLButtonElement).click();
    TestBed.tick();
    http.expectOne({ method: 'POST', url: '/api/v1/tenants/t1/announcements/a1/dismiss' }).flush(null);
    await fixture.whenStable();
    expect(el.textContent).not.toContain('Przerwa techniczna');
    expect(el.textContent).toContain('Nowość');
  });

  it('shows nothing when the request fails', async () => {
    const fixture = TestBed.createComponent(StoreAnnouncements);
    fixture.componentRef.setInput('tenantId', 't1');
    TestBed.tick();
    http.expectOne('/api/v1/tenants/t1/announcements').flush('x', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
  });
});
