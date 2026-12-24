import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PushApi } from '@shopivo/api-client';
import { ToastService } from '@shopivo/shared-ui';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PushCard } from './push-card';

const KEY = 'BH2hBtym49cv0lVil-fRoC_21bbQo4h_VEQvDlf92KevHkRfkmW_Yr5N9dc9lD8Hh26QngNaG0YJfNEnRin-1Lk';

function setup(opts: { enabled: boolean; push: boolean; permission?: NotificationPermission }) {
  const api = {
    config: vi.fn(() => of({ enabled: opts.enabled, publicKey: opts.enabled ? KEY : null })),
    devices: vi.fn(() => of([{ id: 'd-1', label: 'Firefox · Linux', createdAt: new Date().toISOString(), lastUsedAt: null }])),
    subscribe: vi.fn(() => of({ id: 'd-2' })),
    remove: vi.fn(() => of(undefined)),
    sendTest: vi.fn(() => of(undefined)),
  };
  const subscription = { toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'p', auth: 'a' } }), unsubscribe: vi.fn() };
  const pushManager = { getSubscription: vi.fn(async () => null), subscribe: vi.fn(async (_options: PushSubscriptionOptionsInit) => subscription) };
  if (opts.push) {
    vi.stubGlobal('PushManager', class {});
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('Notification', { permission: opts.permission ?? 'default', requestPermission: vi.fn(async () => 'granted') });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register: vi.fn(async () => ({ pushManager })), getRegistration: vi.fn(async () => ({ pushManager })), ready: Promise.resolve() },
    });
  }
  TestBed.configureTestingModule({
    providers: [provideZonelessChangeDetection(), { provide: PushApi, useValue: api },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } }],
  });
  const fixture = TestBed.createComponent(PushCard);
  return { fixture, api, pushManager };
}

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
  await fixture.whenStable();
  fixture.detectChanges();
  await fixture.whenStable();
}

describe('PushCard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'serviceWorker');
    localStorage.clear();
  });

  it('says honestly when the server has no push set up', async () => {
    const { fixture } = setup({ enabled: false, push: true });
    await settle(fixture);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('nie są jeszcze uruchomione');
    expect(text).not.toContain('Włącz na tym urządzeniu');
  });

  it('subscribes this browser with the server key and saves it', async () => {
    const { fixture, api, pushManager } = setup({ enabled: true, push: true });
    await settle(fixture);
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((b: HTMLElement) => b.textContent?.includes('Włącz na tym urządzeniu')) as HTMLButtonElement;
    button.click();
    await vi.waitFor(() => expect(api.subscribe).toHaveBeenCalled());
    const options = pushManager.subscribe.mock.calls[0][0];
    expect(options.userVisibleOnly).toBe(true);
    expect((options.applicationServerKey as Uint8Array).length).toBe(65);
    expect(api.subscribe).toHaveBeenCalledWith({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'p', auth: 'a' } });
    expect(localStorage.getItem('sv-push-device')).toBe('d-2');
  });

  it('explains a blocked permission and lists other devices with remove', async () => {
    const { fixture, api } = setup({ enabled: true, push: true, permission: 'denied' });
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('zablokowane w ustawieniach przeglądarki');
    expect(el.textContent).toContain('Firefox · Linux');
    (el.querySelector('[aria-label="Usuń Firefox · Linux"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(api.remove).toHaveBeenCalledWith('d-1'));
  });

  it('tells browsers without push support what to use', async () => {
    const { fixture } = setup({ enabled: true, push: false });
    await settle(fixture);
    expect(fixture.nativeElement.textContent).toMatch(/nie obsługuje powiadomień push|Do ekranu początkowego/);
  });
});
