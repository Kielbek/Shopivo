import { createNodeRequestHandler, isMainModule } from '@angular/ssr/node';
import compression from 'compression';
import express from 'express';
import { join } from 'node:path';
import { PREVIEW_COOKIE, templateEngine } from './engine/routes';
import { readCookie, validPreviewToken } from './engine/request-utils';
import { demoHost, isPlatformHost, platformLanding } from './landing/landing';
import { statusPage } from './engine/status-page';
import { refusedCrossSite } from './cross-site';

const browserDistFolder = join(import.meta.dirname, '../browser');
const apiOrigin = process.env['SHOPIVO_API_URL'] ?? 'http://localhost:8080';

const app = express();
app.disable('x-powered-by');
// One instance serves every store: the visitor's host is forwarded to the backend, which resolves the store
// (unknown hosts → 404). Proxy headers are trusted only from the platform's load balancer.
app.set('trust proxy', process.env['SHOPIVO_TRUST_PROXY'] ?? 'loopback');
// Pages, styles and scripts compressed (brotli or gzip): the stylesheets block the first paint, ~160 kB → ~25 kB.
// Cloudflare would compress on its own; this also covers the origin link and deployments without it.
app.use(compression({ threshold: 1024 }));

const FORWARDED_REQUEST_HEADERS = ['accept', 'content-type', 'x-cart-token', 'x-cart-lines', 'x-order-token', 'x-review-token', 'x-store-preview', 'x-shop-language', 'x-requested-with', 'x-captcha-token', 'user-agent'];
/** The only cookie the storefront API ever sees: the customer session (HttpOnly, host-only). */
const CUSTOMER_COOKIE = 'shopivo_customer';
const FORWARDED_RESPONSE_HEADERS = ['content-type', 'cache-control', 'vary', 'retry-after'];

/** Proxies one request to the backend with the visitor's host and IP (the backend resolves the store from the host). */
async function proxy(req: express.Request, res: express.Response, next: express.NextFunction, path: string, body?: Buffer) {
  try {
    const headers: Record<string, string> = {
      'x-forwarded-host': req.hostname,
      'x-forwarded-proto': req.protocol,
      'x-forwarded-for': req.ip ?? '',
    };
    for (const h of FORWARDED_REQUEST_HEADERS) {
      const v = req.headers[h];
      if (typeof v === 'string') headers[h] = v;
    }
    // Inside a draft preview the page links carry no token: the runtime's API calls use the one the page remembered
    if (!headers['x-store-preview']) {
      const kept = readCookie(req.headers.cookie, PREVIEW_COOKIE);
      if (validPreviewToken(kept)) headers['x-store-preview'] = kept;
    }
    // The visitor's currency for the store's own script calls (cart, checkout) — the same cookie the pages use
    const currency = cookieValue(req.headers.cookie, 'shopivo_currency');
    if (currency && /^[A-Z]{3}$/.test(currency)) headers['x-shop-currency'] = currency;
    const session = customerSession(req.headers.cookie);
    const google = path.startsWith('/api/v1/storefront/account/google/');
    const cookies: string[] = [];
    // the checkout too: a store can require a signed-in customer to order (Sklep i zakupy → Koszyk i zamówienie)
    if (session && (path.startsWith('/api/v1/storefront/account/') || path === '/api/v1/storefront/checkout')) cookies.push(`${CUSTOMER_COOKIE}=${session}`);
    if (google) {
      // Google sign-in: the state cookie goes along, and the store's origin as the visitor sees it (callback address)
      const state = cookieValue(req.headers.cookie, OAUTH_COOKIE);
      if (state) cookies.push(`${OAUTH_COOKIE}=${state}`);
      headers['x-shop-origin'] = `${req.protocol}://${req.get('host') ?? req.hostname}`;
    }
    if (cookies.length) headers['cookie'] = cookies.join('; ');
    const upstream = await fetch(apiOrigin + path, {
      method: req.method,
      headers,
      body: body && body.length ? new Uint8Array(body) : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
    res.status(upstream.status);
    for (const header of FORWARDED_RESPONSE_HEADERS) {
      const value = upstream.headers.get(header);
      if (value) res.setHeader(header, value);
    }
    if (path.startsWith('/api/v1/storefront/account/')) {
      const allowed = google ? [CUSTOMER_COOKIE, OAUTH_COOKIE] : [CUSTOMER_COOKIE];
      const set = upstream.headers.getSetCookie().filter((c) => allowed.some((n) => c.startsWith(n + '=')));
      if (set.length) res.setHeader('set-cookie', set);
    }
    // Google sign-in redirects: only to Google's sign-in page or back into this store
    const location = upstream.headers.get('location');
    if (google && location && (location.startsWith('https://accounts.google.com/') || /^\/(?!\/)/.test(location))) res.setHeader('location', location);
    // Tracked links in newsletter e-mails: the API checked the link's signature, so its target (the store's own address —
    // http only on a local machine — a store page or an https address) goes on
    if (path.startsWith('/api/v1/storefront/newsletter/click') && location && (/^https?:\/\//.test(location) || /^\/(?!\/)/.test(location))) {
      res.setHeader('location', location);
    }
    res.send(Buffer.from(await upstream.arrayBuffer()));
  } catch (error) {
    next(error);
  }
}

/** Google sign-in state (HttpOnly, only on the Google sign-in paths). */
const OAUTH_COOKIE = 'shopivo_oauth';

function cookieValue(cookieHeader: string | undefined, name: string): string | null {
  for (const part of (cookieHeader ?? '').split(';')) {
    const [n, ...rest] = part.trim().split('=');
    if (n === name) {
      const value = rest.join('=');
      return /^[A-Za-z0-9_-]{20,100}$/.test(value) ? value : null;
    }
  }
  return null;
}

function customerSession(cookieHeader: string | undefined): string | null {
  for (const part of (cookieHeader ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === CUSTOMER_COOKIE) {
      const value = rest.join('=');
      return /^[A-Za-z0-9_-]{20,100}$/.test(value) ? value : null;
    }
  }
  return null;
}

/** Asks the backend for a redirect of the request path; only store-relative targets are ever followed. */
async function redirectFor(req: express.Request): Promise<string | null> {
  try {
    const upstream = await fetch(`${apiOrigin}/api/v1/storefront/redirect?path=${encodeURIComponent(req.path)}`, {
      headers: { 'x-forwarded-host': req.hostname, 'x-forwarded-proto': req.protocol, 'x-forwarded-for': req.ip ?? '' },
      signal: AbortSignal.timeout(3_000),
    });
    if (upstream.status !== 200) return null;
    const { location } = (await upstream.json()) as { location?: string };
    return typeof location === 'string' && /^\/(?!\/)/.test(location) && !location.includes('\\') ? location : null;
  } catch {
    return null;
  }
}

/**
 * Bought files (link from the order e-mail): streamed straight from the API without buffering, so large files work.
 * Only the headers have a time limit; the body may take as long as the visitor's connection needs.
 */
async function streamDownload(req: express.Request, res: express.Response, next: express.NextFunction, token: string, file: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token) || !/^[0-9a-f-]{36}$/.test(file)) {
    res.status(404).end();
    return;
  }
  const headersTimeout = new AbortController();
  const timer = setTimeout(() => headersTimeout.abort(), 15_000);
  try {
    const upstream = await fetch(`${apiOrigin}/api/v1/storefront/downloads/${token}/${file}`, {
      headers: { 'x-forwarded-host': req.hostname, 'x-forwarded-proto': req.protocol, 'x-forwarded-for': req.ip ?? '' },
      redirect: 'manual',
      signal: headersTimeout.signal,
    });
    clearTimeout(timer);
    res.status(upstream.status);
    for (const h of ['content-type', 'content-length', 'content-disposition', 'cache-control', 'x-content-type-options', 'content-security-policy']) {
      const v = upstream.headers.get(h);
      if (v) res.setHeader(h, v);
    }
    res.setHeader('x-robots-tag', 'noindex');
    if (!upstream.body) {
      res.end();
      return;
    }
    const { Readable } = await import('node:stream');
    const body = Readable.fromWeb(upstream.body as import('node:stream/web').ReadableStream);
    req.on('close', () => body.destroy());
    body.on('error', () => res.destroy());
    body.pipe(res);
  } catch (error) {
    clearTimeout(timer);
    next(error);
  }
}

app.get('/pobierz/:token/:file', (req, res, next) => void streamDownload(req, res, next, req.params['token'], req.params['file']));
app.get('/api/v1/storefront/downloads/:token/:file', (req, res, next) => void streamDownload(req, res, next, req.params['token'], req.params['file']));

// Storefront API (cart and checkout included). Bodies are small JSON documents — anything larger is refused here.
// Bounded JPEG attachments are accepted only by account review and return endpoints.
app.use(/^\/api\/v1\/storefront\/account\/(reviews|orders\/\d+\/returns)$/, express.raw({ type: 'application/json', limit: '256kb' }));
app.all('/api/v1/storefront/{*path}', express.raw({ type: () => true, limit: '64kb' }), (req, res, next) => {
  if (!['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    res.status(405).end();
    return;
  }
  if (refusedCrossSite(req.method, req.originalUrl, req.headers['sec-fetch-site'])) {
    res.status(403).json({ code: 'CROSS_SITE_REQUEST', message: 'Odśwież stronę sklepu i spróbuj ponownie.' });
    return;
  }
  void proxy(req, res, next, req.originalUrl, Buffer.isBuffer(req.body) ? req.body : undefined);
});

// Product images (immutable, long-cached; a CDN in front caches them at the edge).
app.get('/api/v1/media/{*path}', (req, res, next) => void proxy(req, res, next, req.originalUrl));
app.get('/api/v1/theme-assets/{*path}', (req, res, next) => void proxy(req, res, next, req.originalUrl));

// Per-store sitemap and robots.txt.
// The platform's own domain has its own (served by the landing router below).
app.get('/sitemap.xml', (req, res, next) => isPlatformHost(req.hostname, PLATFORM_DOMAIN) ? next() : void proxy(req, res, next, '/api/v1/storefront/sitemap.xml'));
app.get('/robots.txt', (req, res, next) => isPlatformHost(req.hostname, PLATFORM_DOMAIN) ? next() : void proxy(req, res, next, '/api/v1/storefront/robots.txt'));
// Google Search Console's HTML verification file (the one the merchant registered in the panel → SEO i Google).
app.get(/^\/google[a-f0-9]{8,32}\.html$/, (req, res, next) => isPlatformHost(req.hostname, PLATFORM_DOMAIN) ? next()
  : void proxy(req, res, next, '/api/v1/storefront/verification' + req.path));

// Product feeds for Google Merchant Center / Meta (google.xml) and Ceneo (ceneo.xml).
app.get('/feeds/:name.xml', (req, res, next) => {
  const name = req.params['name'];
  if (name !== 'google' && name !== 'ceneo') return next();
  void proxy(req, res, next, `/api/v1/storefront/feeds/${name}.xml`);
});

/**
 * Origins of the merchant panel (comma-separated, e.g. https://panel.shopivo.pl). Only preview responses (`?podglad=`,
 * draft content behind a signed token) may be framed by them — for the panel's device preview. Live pages stay unframeable.
 */
const PANEL_ORIGINS = (process.env['SHOPIVO_PANEL_ORIGIN'] ?? '')
  .split(',').map((o) => o.trim()).filter((o) => /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o));
/**
 * Local development without SHOPIVO_PANEL_ORIGIN: stores on `*.localhost` (which never resolve outside this machine)
 * may be previewed by the panel's dev server. Real hosts still need the variable.
 */
const LOCAL_PANEL_ORIGINS = ['http://localhost:4200', 'http://127.0.0.1:4200'];

function previewFramers(hostname: string): string[] {
  if (PANEL_ORIGINS.length) return PANEL_ORIGINS;
  return hostname === 'localhost' || hostname.endsWith('.localhost') ? LOCAL_PANEL_ORIGINS : [];
}

/**
 * Who may frame a response: draft previews (`?podglad=`) only the panel; a template demo (`?szablon=`) also Sklepo's own
 * website, whose template catalogue shows the demo store in a preview dialog. Everything else only this origin.
 */
function frameAncestors(req: express.Request, verifiedPreview = false): string {
  // On the demo host every page is a template demo, also the ones clicked to inside the panel's or the catalogue's frame
  const demo = 'szablon' in req.query || req.hostname.toLowerCase() === demoHost(PLATFORM_DOMAIN);
  const framers = verifiedPreview || demo ? [...previewFramers(req.hostname)] : [];
  if (demo) framers.push(`${req.protocol}://${PLATFORM_DOMAIN}${/:\d+$/.exec(req.headers.host ?? '')?.[0] ?? ''}`);
  return `frame-ancestors 'self'${framers.length ? ' ' + framers.join(' ') : ''}`;
}

// Baseline security headers for every page.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  // Scripts only from this origin and Cloudflare Turnstile: store pages have no inline scripts (only JSON data blocks).
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self' https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self' https://challenges.cloudflare.com",
    // Sklepo's template catalogue (/szablony on the platform domain) previews the demo store in a frame
    `frame-src https://challenges.cloudflare.com${req.hostname === PLATFORM_DOMAIN ? ` ${req.protocol}://${demoHost(PLATFORM_DOMAIN)}${/:\d+$/.exec(req.headers.host ?? '')?.[0] ?? ''}` : ''}`,
    frameAncestors(req),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '));
  next();
});

/**
 * Sklepo's own home page on the platform's main domain (store subdomains and custom domains never match it). The
 * domain is the backend's SHOPIVO_PLATFORM_DOMAIN; sign-up and sign-in links lead to the merchant panel.
 */
const PLATFORM_DOMAIN = (process.env['SHOPIVO_PLATFORM_DOMAIN'] ?? 'shopivo.localhost').toLowerCase();
const PANEL_URL = (process.env['SHOPIVO_PANEL_URL'] ?? PANEL_ORIGINS[0] ?? 'http://localhost:4200').replace(/\/+$/, '');
app.use(platformLanding({ apiOrigin, platformDomain: PLATFORM_DOMAIN, panelUrl: PANEL_URL, staticDir: browserDistFolder }));

// Template demos (/szablony → "Zobacz podgląd") live on demo.<platform domain>: the engine serves the template's example
// catalogue for ?szablon=CODE and remembers it in a cookie. A visit without a template, or "Zamknij" (?szablon=), goes back
// to the template catalogue — that host has no store of its own.
app.use((req, res, next) => {
  if (req.hostname.toLowerCase() !== demoHost(PLATFORM_DOMAIN)) return next();
  // The page's own files (shared and template assets, example photos, fonts) never depend on the remembered template:
  // in a frame (the catalogue's preview dialog) the browser may not send the cookie with them.
  if (/^\/(?:_shop|_t|api\/v1\/theme-assets)\//.test(req.path) || /\.(?:css|js|woff2?|png|jpe?g|webp|svg|ico)$/i.test(req.path)) return next();
  const asked = req.query['szablon'];
  const remembered = /(?:^|;\s*)shopivo_template_demo=[A-Za-z]/.test(req.headers.cookie ?? '');
  if ((typeof asked === 'string' && asked !== '') || (asked === undefined && remembered)) return next();
  // In a frame on another site (the panel's template preview) the browser keeps the cookie to itself: a link clicked in
  // the demo carries the template on in its address instead, taken from the page it was clicked on
  if (asked === undefined) {
    const code = demoFromReferer(req);
    if (code) {
      const url = new URL(req.originalUrl, 'http://demo');
      url.searchParams.set('szablon', code);
      res.redirect(302, url.pathname + url.search);
      return;
    }
  }
  if (remembered) res.clearCookie('shopivo_template_demo', { path: '/' });
  const port = /:\d+$/.exec(req.get('host') ?? '')?.[0] ?? '';
  res.redirect(302, `${req.protocol}://${PLATFORM_DOMAIN}${port}/szablony#katalog`);
});

/** The template of the demo page a request came from (same demo host), from its `?szablon=`. */
function demoFromReferer(req: express.Request): string | null {
  try {
    const from = new URL(req.get('referer') ?? '');
    if (from.host.toLowerCase() !== (req.get('host') ?? '').toLowerCase()) return null;
    const code = from.searchParams.get('szablon') ?? '';
    return /^[A-Za-z]{2,20}$/.test(code) ? code.toUpperCase() : null;
  } catch {
    return null;
  }
}

// Every store page is rendered by the template engine from the store's template package (templates/<name>/).
app.use(templateEngine(apiOrigin, { demoHost: demoHost(PLATFORM_DOMAIN), previewFrameAncestors: (req) => frameAncestors(req, true) }).router);

// Static files of the storefront (fonts shared by templates).
app.use(express.static(browserDistFolder, { maxAge: '1y', index: false, redirect: false }));

// Anything else (a missing file): a redirect the merchant set up for this path, otherwise "not found".
app.use((req, res, next) => {
  void (async () => {
    try {
      if (req.method === 'GET') {
        const location = await redirectFor(req);
        if (location) return res.redirect(301, location);
      }
      const page = statusPage('not_found');
      res.status(page.status).setHeader('Cache-Control', 'private, no-cache');
      res.type('html').send(page.html);
    } catch (e) {
      next(e);
    }
  })();
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) throw error;
    console.log(`Shopivo storefront listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
