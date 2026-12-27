// Creates a published test store for load tests on a LOCAL or STAGING stack (needs Mailpit to confirm the account):
// merchant account, seller data, terms and privacy policy, 12 products without stock tracking, a courier, bank transfer
// and cash on delivery. Prints the store host for k6 (STORE_HOST).
//
//   node loadtest/seed-store.mjs                       # API http://localhost:8080, Mailpit http://localhost:8025
//   API_URL=… MAILPIT_URL=… node loadtest/seed-store.mjs
const API = (process.env.API_URL ?? 'http://localhost:8080').replace(/\/$/, '');
const MAILPIT = (process.env.MAILPIT_URL ?? 'http://localhost:8025').replace(/\/$/, '');
const PASSWORD = 'Obciazenie-Testowe-2026';

const jar = new Map();
let csrf = null;

async function call(method, path, body, expected) {
  if (method !== 'GET' && !csrf) csrf = (await call('GET', '/auth/csrf')).token;
  const headers = { accept: 'application/json', cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET') headers['x-xsrf-token'] = csrf;
  const res = await fetch(API + '/api/v1' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  for (const c of res.headers.getSetCookie()) {
    const [pair] = c.split(';');
    const i = pair.indexOf('=');
    jar.set(pair.slice(0, i), pair.slice(i + 1));
  }
  const text = await res.text();
  if (expected ? res.status !== expected : !res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 300)}`);
  if (path === '/auth/login') csrf = null; // a new session has a new token
  return text ? JSON.parse(text) : {};
}

async function verificationToken(email) {
  for (let i = 0; i < 30; i++) {
    const list = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
    const msg = list.messages?.find((m) => m.Subject.includes('Potwierdź adres e-mail'));
    if (msg) {
      const full = await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json();
      const m = `${full.Text}\n${full.HTML}`.match(/[?&]token=([A-Za-z0-9_-]+)/);
      if (m) return m[1];
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('Brak e-maila z potwierdzeniem w Mailpit.');
}

const stamp = Date.now().toString(36);
const email = `obciazenie-${stamp}@loadtest.sklepo.test`;
await call('POST', '/auth/register', { email, password: PASSWORD, firstName: 'Test', lastName: 'Obciążeniowy', acceptTerms: true }, 202);
await call('POST', '/auth/verify-email', { token: await verificationToken(email) }, 204);
await call('POST', '/auth/login', { email, password: PASSWORD, rememberMe: false }, 200);

const slug = `obciazenie-${stamp}`;
const { tenantId } = await call('POST', '/stores', { name: 'Sklep obciążeniowy', slug }, 201);
const t = `/tenants/${tenantId}`;
const names = ['Kubek', 'Talerz', 'Miska', 'Dzbanek', 'Wazon', 'Świeca', 'Koc', 'Poduszka', 'Ramka', 'Lampka', 'Kosz', 'Taca'];
for (const [i, name] of names.entries()) {
  const variant = { optionValues: {}, sku: `LT-${i + 1}`, priceMinor: 1990 + i * 1000, trackInventory: false, allowBackorder: false, initialStock: 0 };
  await call('POST', `${t}/products`, { name: `${name} testowy`, status: 'ACTIVE', variants: [variant], version: 0 }, 201);
}
await call('POST', `${t}/shipping-methods`, { name: 'Kurier', type: 'COURIER', priceMinor: 1500, active: true, version: 0 }, 201);
await call('PUT', `${t}/payment-settings`, { bankTransferEnabled: true, bankAccountHolder: 'Sklep obciążeniowy',
  bankAccountNumber: 'PL61109010140000071219812874', codEnabled: true, codFeeMinor: 0, unpaidCancelDays: 7, version: -1 });
const settings = await call('GET', `${t}/store/settings`);
await call('PUT', `${t}/store/settings`, { legalCompanyName: 'Sklep obciążeniowy Sp. z o.o.', taxId: '5260001246', addressLine1: 'ul. Testowa 1',
  postalCode: '00-001', city: 'Warszawa', countryCode: 'PL', orderEmail: email, pricesIncludeTax: true, version: settings.version });
for (const key of ['TERMS', 'PRIVACY']) {
  const page = await call('POST', `${t}/content/legal/${key}`, {}, 201);
  await call('PUT', `${t}/content/${page.id}`, { kind: 'PAGE', title: page.title, body: page.body.replace(/\[uzupełnij[^\]]*\]/g, '1 grudnia 2026 r.'),
    status: 'PUBLISHED', showInFooter: true, version: page.version });
}
const published = await call('POST', `${t}/store/publish`, {}, 200);
console.log(`STORE_HOST=${published.primaryHostname ?? `${slug}.shopivo.localhost`}`);
