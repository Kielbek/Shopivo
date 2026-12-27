// Load test of a published store: shoppers browsing the server-rendered store (SSR) and building carts through
// the storefront API. Run against a local stack or staging — never production. See loadtest/README.md.
//
//   k6 run -e STORE_HOST=<sklep>.shopivo.localhost loadtest/storefront.js
//   k6 run -e STORE_HOST=... -e PROFILE=smoke loadtest/storefront.js
//
// Each iteration pretends to be a different shopper (X-Forwarded-For from a test range), so per-address limits
// (600 storefront requests/min, 30 new carts/min) apply per simulated shopper, as in real traffic. This only works
// when the request comes from a trusted proxy address (SHOPIVO_TRUSTED_PROXIES; locally 127.0.0.1).
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const STORE_HOST = __ENV.STORE_HOST;
if (!STORE_HOST) throw new Error('Podaj STORE_HOST, np. -e STORE_HOST=moj-sklep.shopivo.localhost');
const SF_URL = __ENV.SF_URL || `http://${STORE_HOST}:4000`;
const API_URL = __ENV.API_URL || 'http://localhost:8080';
const PLACE_ORDERS = __ENV.PLACE_ORDERS === '1';
const PROFILE = __ENV.PROFILE || 'load';

// Browsers send a real user agent; short or bot-like ones are not counted as visits.
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 k6-loadtest';

const PROFILES = {
  // one shopper of each kind, to check the script and the stack
  smoke: {
    browse: { executor: 'constant-vus', vus: 1, duration: '30s' },
    cart: { executor: 'constant-vus', vus: 1, duration: '30s' },
  },
  // ordinary busy hours: ~20 browsing shoppers and 2 carts a second
  load: {
    browse: { executor: 'ramping-vus', startVUs: 0, stages: [
      { duration: '30s', target: 20 }, { duration: '2m', target: 20 }, { duration: '20s', target: 0 }] },
    cart: { executor: 'constant-arrival-rate', rate: 2, timeUnit: '1s', duration: '2m50s', preAllocatedVUs: 10, maxVUs: 40 },
  },
  // a promotion or a newsletter: steps up until something gives
  stress: {
    browse: { executor: 'ramping-vus', startVUs: 0, stages: [
      { duration: '1m', target: 50 }, { duration: '1m', target: 100 }, { duration: '1m', target: 150 }, { duration: '30s', target: 0 }] },
    cart: { executor: 'ramping-arrival-rate', startRate: 2, timeUnit: '1s', preAllocatedVUs: 20, maxVUs: 150, stages: [
      { duration: '1m', target: 5 }, { duration: '1m', target: 10 }, { duration: '1m', target: 15 }, { duration: '30s', target: 0 }] },
  },
};
if (!PROFILES[PROFILE]) throw new Error(`Nieznany PROFILE=${PROFILE} (smoke, load, stress)`);

export const options = {
  hosts: { [STORE_HOST]: __ENV.STORE_IP || '127.0.0.1' },
  scenarios: {
    browse: { ...PROFILES[PROFILE].browse, exec: 'browse' },
    cart: { ...PROFILES[PROFILE].cart, exec: 'cart' },
  },
  thresholds: {
    // API: p95 < 300 ms (docs/PROJECT_SPECIFICATION.md). Store page (whole SSR response): p95 < 800 ms, our budget so that
    // LCP < 2.5 s stays reachable on mobile. Failures under 1%.
    'http_req_failed': ['rate<0.01'],
    'http_req_duration{kind:page}': ['p(95)<800'],
    'http_req_duration{kind:api}': ['p(95)<300'],
    'checks': ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

const pageTime = new Trend('store_page_ms', true);
const ordersPlaced = new Counter('orders_placed');

function shopperIp() {
  // 198.18.0.0/15 is reserved for benchmarking (RFC 2544): never a real customer address
  return `198.18.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;
}

function apiHeaders(ip, extra = {}) {
  return { 'X-Forwarded-Host': STORE_HOST, 'X-Forwarded-For': ip, 'User-Agent': UA, Accept: 'application/json', ...extra };
}

export function setup() {
  const res = http.get(`${API_URL}/api/v1/storefront/products?size=24`, { headers: apiHeaders('198.18.0.1'), tags: { kind: 'setup' } });
  if (res.status !== 200) throw new Error(`Sklep ${STORE_HOST} nie odpowiada (${res.status}) — czy jest opublikowany?`);
  const products = res.json('items').filter((p) => p.available).map((p) => p.slug);
  if (!products.length) throw new Error('Sklep nie ma dostępnych produktów.');
  const cats = http.get(`${API_URL}/api/v1/storefront/categories`, { headers: apiHeaders('198.18.0.1'), tags: { kind: 'setup' } });
  const categories = cats.status === 200 ? (cats.json() || []).map((c) => c.slug).filter(Boolean) : [];
  return { products, categories };
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function page(path, ip, name) {
  const res = http.get(SF_URL + path, { headers: { 'User-Agent': UA, 'X-Forwarded-For': ip }, tags: { kind: 'page', name } });
  check(res, { [`${name}: 200`]: (r) => r.status === 200, [`${name}: HTML`]: (r) => String(r.body).includes('</html>') });
  pageTime.add(res.timings.duration, { name });
  return res;
}

/** A shopper looking around: home, catalogue (sometimes a category or sorted), two products, sometimes a search. */
export function browse(data) {
  const ip = shopperIp();
  group('przeglądanie', () => {
    page('/', ip, 'home');
    sleep(1 + Math.random() * 2);
    if (data.categories.length && Math.random() < 0.5) page(`/kategoria/${pick(data.categories)}`, ip, 'category');
    else page(Math.random() < 0.3 ? '/produkty?sort=price_asc' : '/produkty', ip, 'catalogue');
    sleep(1 + Math.random() * 2);
    page(`/produkt/${pick(data.products)}`, ip, 'product');
    sleep(1 + Math.random() * 3);
    page(`/produkt/${pick(data.products)}`, ip, 'product');
    if (Math.random() < 0.2) page('/szukaj?q=a', ip, 'search');
  });
  sleep(1);
}

/** A shopper building a cart through the API (what the store's script does), optionally ordering (cash on delivery). */
export function cart(data) {
  const ip = shopperIp();
  group('koszyk', () => {
    const product = http.get(`${API_URL}/api/v1/storefront/products/${pick(data.products)}`, { headers: apiHeaders(ip), tags: { kind: 'api', name: 'product' } });
    if (!check(product, { 'produkt: 200': (r) => r.status === 200 })) return;
    const variant = (product.json('variants') || []).find((v) => v.available !== false);
    if (!variant) return;

    const created = http.post(`${API_URL}/api/v1/storefront/cart`, null, { headers: apiHeaders(ip), tags: { kind: 'api', name: 'cart_create' } });
    if (!check(created, { 'nowy koszyk: 201': (r) => r.status === 201 })) return;
    const token = created.json('token');
    const withToken = apiHeaders(ip, { 'X-Cart-Token': token, 'Content-Type': 'application/json' });

    const added = http.post(`${API_URL}/api/v1/storefront/cart/items`, JSON.stringify({ variantId: variant.id, quantity: 1 }),
      { headers: withToken, tags: { kind: 'api', name: 'cart_add' } });
    check(added, { 'dodanie do koszyka: 200': (r) => r.status === 200 });
    const view = http.get(`${API_URL}/api/v1/storefront/cart`, { headers: withToken, tags: { kind: 'api', name: 'cart_view' } });
    check(view, { 'koszyk: 200': (r) => r.status === 200 });
    const opts = http.get(`${API_URL}/api/v1/storefront/checkout/options`, { headers: withToken, tags: { kind: 'api', name: 'checkout_options' } });
    check(opts, { 'opcje zamówienia: 200': (r) => r.status === 200 });

    if (!PLACE_ORDERS) return;
    const shipping = (opts.json('shippingMethods') || []).find((m) => !m.requiresPickupPoint);
    const payments = (opts.json('paymentMethods') || []).map((m) => m.method).filter((m) => m !== 'ONLINE');
    if (!shipping || !payments.length) return;
    const order = http.post(`${API_URL}/api/v1/storefront/checkout`, JSON.stringify({
      email: `k6-${Date.now()}-${Math.floor(Math.random() * 1e6)}@loadtest.sklepo.test`, firstName: 'Test', lastName: 'Obciążeniowy',
      shippingAddress: { name: 'Test Obciążeniowy', line1: 'ul. Testowa 1', postalCode: '00-001', city: 'Warszawa', countryCode: 'PL' },
      shippingMethodId: shipping.id, paymentMethod: payments.includes('COD') ? 'COD' : payments[0], termsAccepted: true, marketingConsent: false,
    }), { headers: withToken, tags: { kind: 'api', name: 'checkout' } });
    if (check(order, { 'zamówienie: 201': (r) => r.status === 201 })) ordersPlaced.add(1);
  });
  sleep(1);
}
