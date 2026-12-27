import { createECDH, randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

/**
 * The panel as an app: manifest and service worker are served, and push notifications are turned on and off on this
 * device. The permission and the browser's push service are stubbed (headless Chromium has neither), so this checks
 * the panel and the API, not delivery — delivery and encryption are covered by PushNotificationsIT.
 */
test('powiadomienia push: włączenie na urządzeniu i wyłączenie', async ({ page }) => {
  const manifest = await page.request.get('/manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  expect(await manifest.json()).toMatchObject({ display: 'standalone', start_url: '/start', scope: '/' });
  const sw = await page.request.get('/sw.js');
  expect(sw.ok()).toBe(true);
  expect(await sw.text()).toContain("addEventListener('push'");

  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Świeca sojowa', priceMinor: 5900 });
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const subscription = {
    endpoint: `https://fcm.googleapis.com/fcm/send/e2e-${Date.now()}`,
    keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') },
  };
  await page.addInitScript((sub) => {
    // Headless Chromium always denies notifications: the user's "Zezwól" is part of the stub.
    Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'granted' });
    Notification.requestPermission = async () => 'granted';
    let current: unknown = null;
    const fake = { ...sub, toJSON: () => sub, unsubscribe: async () => { current = null; return true; } };
    PushManager.prototype.subscribe = async function (options?: PushSubscriptionOptionsInit) {
      (window as unknown as { __pushKeyLength: number }).__pushKeyLength = (options?.applicationServerKey as Uint8Array).length;
      current = fake;
      return fake as unknown as PushSubscription;
    };
    PushManager.prototype.getSubscription = async () => current as PushSubscription | null;
  }, subscription);

  await page.goto(`/sklep/${store.tenant}/powiadomienia`);
  const card = page.getByRole('region', { name: 'Powiadomienia o nowych zamówieniach' });
  await expect(card).toContainText('Dostaniesz powiadomienie o każdym zamówieniu');
  await card.getByRole('button', { name: 'Włącz na tym urządzeniu' }).click();
  await expect(page.getByText('Powiadomienia włączone na tym urządzeniu')).toBeVisible();
  await expect(card).toContainText('Włączone na tym urządzeniu');
  await expect(card).toContainText(/Chrome · \w+ · to urządzenie/);
  expect(await page.evaluate(() => (window as unknown as { __pushKeyLength: number }).__pushKeyLength)).toBe(65);
  expect(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration('/')))).toBe(true);

  const devices = await api.send<{ id: string; label: string }[]>('GET', '/account/push/devices');
  expect(devices).toHaveLength(1);

  await card.getByRole('button', { name: 'Wyłącz na tym urządzeniu' }).click();
  await expect(page.getByText('Powiadomienia wyłączone na tym urządzeniu')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Włącz na tym urządzeniu' })).toBeVisible();
  expect(await api.send<unknown[]>('GET', '/account/push/devices')).toHaveLength(0);
});
