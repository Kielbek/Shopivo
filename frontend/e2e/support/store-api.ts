import { expect, type APIRequestContext } from '@playwright/test';
import { linkFromEmail, uniqueEmail } from './mailpit';

export const PASSWORD = 'E2e-Bezpieczne-Haslo-2026';

/**
 * The panel's API through the panel dev server (its proxy forwards /api to the backend), with the CSRF token the
 * Angular client sends: GET /auth/csrf sets the cookie and returns the value for the X-XSRF-TOKEN header.
 */
export class PanelApi {
  private csrf: string | null = null;

  constructor(private readonly request: APIRequestContext) {}

  private async token(): Promise<string> {
    if (!this.csrf) this.csrf = ((await (await this.request.get('/api/v1/auth/csrf')).json()) as { token: string }).token;
    return this.csrf;
  }

  async send<T = Record<string, unknown>>(method: 'POST' | 'PUT' | 'GET', path: string, data?: unknown, expected?: number): Promise<T> {
    const headers: Record<string, string> = method === 'GET' ? {} : { 'X-XSRF-TOKEN': await this.token() };
    let res = await this.request.fetch('/api/v1' + path, { method, data, headers });
    // The backend allows 5 registrations per IP and minute; a full run registers more merchants than that, so a
    // registration waits for the time the limit names and tries once more (the limit itself stays as in production).
    if (res.status() === 429 && path === '/auth/register') {
      const wait = ((await res.json()) as { retryAfterSeconds?: number }).retryAfterSeconds ?? 60;
      await new Promise((resolve) => setTimeout(resolve, (Math.min(wait, 70) + 1) * 1000));
      res = await this.request.fetch('/api/v1' + path, { method, data, headers });
    }
    if (expected) expect(res.status(), `${method} ${path}: ${await res.text()}`).toBe(expected);
    else expect(res.ok(), `${method} ${path}: ${await res.text()}`).toBeTruthy();
    // signing in starts a new session with a new CSRF token
    if (path.startsWith('/auth/login')) this.csrf = null;
    const text = await res.text();
    return (text ? JSON.parse(text) : {}) as T;
  }
}

export interface PublishedStore {
  email: string;
  tenant: string;
  slug: string;
  host: string;
  product: string;
}

/**
 * A fresh merchant with a published store: an account confirmed by e-mail (Mailpit), seller data, terms and privacy
 * policy from the templates, one product, a courier and cash on delivery / bank transfer — what publishing requires.
 * The session stays in the request context (the same cookies as the browser page using it).
 */
export async function publishedStore(api: PanelApi, product = { name: 'Kubek ceramiczny 350 ml', priceMinor: 5990 }): Promise<PublishedStore> {
  const email = uniqueEmail('zakupy');
  await api.send('POST', '/auth/register', { email, password: PASSWORD, firstName: 'Anna', lastName: 'Testowa', acceptTerms: true }, 202);
  const link = new URL(await linkFromEmail(email, 'Potwierdź adres e-mail', 'weryfikacja-email'));
  await api.send('POST', '/auth/verify-email', { token: link.searchParams.get('token') }, 204);
  await api.send('POST', '/auth/login', { email, password: PASSWORD, rememberMe: false }, 200);

  const slug = `e2e-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const store = await api.send<{ tenantId: string }>('POST', '/stores', { name: 'Pracownia E2E', slug }, 201);
  const t = `/tenants/${store.tenantId}`;
  const variant = { optionValues: {}, sku: 'KUB-350', priceMinor: product.priceMinor, trackInventory: true, allowBackorder: false, initialStock: 10 };
  await api.send('POST', `${t}/products`, { name: product.name, status: 'ACTIVE', variants: [variant], version: 0 }, 201);
  await api.send('POST', `${t}/shipping-methods`, { name: 'Kurier', type: 'COURIER', priceMinor: 1500, active: true, version: 0 }, 201);
  await api.send('PUT', `${t}/payment-settings`, {
    bankTransferEnabled: true, bankAccountHolder: 'Pracownia E2E', bankAccountNumber: 'PL61109010140000071219812874',
    codEnabled: true, codFeeMinor: 0, unpaidCancelDays: 7, version: -1,
  });
  const settings = await api.send<{ version: number }>('GET', `${t}/store/settings`);
  await api.send('PUT', `${t}/store/settings`, {
    legalCompanyName: 'Pracownia E2E Sp. z o.o.', taxId: '5260001246', addressLine1: 'ul. Testowa 1', postalCode: '00-001',
    city: 'Warszawa', countryCode: 'PL', orderEmail: email, pricesIncludeTax: true, version: settings.version,
  });
  for (const key of ['TERMS', 'PRIVACY']) {
    const page = await api.send<{ id: string; title: string; body: string; version: number }>('POST', `${t}/content/legal/${key}`, {}, 201);
    await api.send('PUT', `${t}/content/${page.id}`, {
      kind: 'PAGE', title: page.title, body: page.body.replace(/\[uzupełnij[^\]]*\]/g, '1 grudnia 2026 r.'), status: 'PUBLISHED',
      showInFooter: true, version: page.version,
    });
  }
  await api.send('POST', `${t}/store/publish`, {}, 200);
  return { email, tenant: store.tenantId, slug, host: `${slug}.shopivo.localhost`, product: product.name };
}
