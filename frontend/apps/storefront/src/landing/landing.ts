import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import { ContactPageData, LANDING_DESCRIPTION, LANDING_TITLE, LandingPage, PAGE_META, PlansResponse, contactBody, landingBody, pricingBody } from '@shopivo/landing';
import { loadAll } from '../engine/template-package';

/**
 * Sklepo's own home page (content: @shopivo/landing), on the platform's main domain (`<platform-domain>`, `www.<platform-domain>`; `localhost` in
 * development) — store hosts never reach it. Everything on it is real: the plans and prices come from the plan
 * catalogue (`/api/v1/plans`), the templates from the template packages, the integrations are the ones the panel
 * offers, and every call to action opens the merchant panel (sign-up, sign-in).
 */
export interface LandingOptions {
  apiOrigin: string;
  /** e.g. `sklepo.pl` (SHOPIVO_PLATFORM_DOMAIN, the same value the backend uses for store subdomains). */
  platformDomain: string;
  /** The merchant panel, e.g. `https://panel.sklepo.pl`. */
  panelUrl: string;
  /** The storefront's static folder (holds `_sklepo/`: the page's styles, script and images). */
  staticDir: string;
}

export function isPlatformHost(hostname: string, platformDomain: string): boolean {
  const h = hostname.toLowerCase();
  return h === platformDomain || h === `www.${platformDomain}` || h === 'localhost' || h === '127.0.0.1';
}

const PLANS_TTL_MS = 5 * 60_000;

export function platformLanding(options: LandingOptions) {
  const router = express.Router();
  const templates = [...loadAll().values()].map((p) => ({ code: p.code.toLowerCase(), name: p.name, description: p.description }));
  const cssVersion = version(join(options.staticDir, '_sklepo', 'landing.css'), join(options.staticDir, '_sklepo', 'landing.js'));
  let plans: { at: number; data: PlansResponse | null } = { at: 0, data: null };

  async function loadPlans(): Promise<PlansResponse | null> {
    if (plans.data && Date.now() - plans.at < PLANS_TTL_MS) return plans.data;
    try {
      const r = await fetch(`${options.apiOrigin}/api/v1/plans`, { signal: AbortSignal.timeout(3_000) });
      if (!r.ok) throw new Error(String(r.status));
      plans = { at: Date.now(), data: (await r.json()) as PlansResponse };
    } catch {
      // Keep the last good list; without one the page shows a link to the panel instead of prices
      plans = { at: Date.now() - PLANS_TTL_MS + 30_000, data: plans.data };
    }
    return plans.data;
  }

  let contactConfig: { at: number; siteKey: string | null } = { at: 0, siteKey: null };
  async function captchaSiteKey(): Promise<string | null> {
    if (contactConfig.at && Date.now() - contactConfig.at < PLANS_TTL_MS) return contactConfig.siteKey;
    try {
      const r = await fetch(`${options.apiOrigin}/api/v1/contact`, { signal: AbortSignal.timeout(3_000) });
      if (!r.ok) throw new Error(String(r.status));
      contactConfig = { at: Date.now(), siteKey: ((await r.json()) as { captchaSiteKey: string | null }).captchaSiteKey ?? null };
    } catch {
      contactConfig = { at: Date.now() - PLANS_TTL_MS + 30_000, siteKey: contactConfig.siteKey };
    }
    return contactConfig.siteKey;
  }

  const pages: Record<string, LandingPage> = { '/': 'home', '/cennik': 'cennik', '/kontakt': 'kontakt' };
  router.get(['/', '/cennik', '/kontakt'], (req, res, next) => {
    if (!isPlatformHost(req.hostname, options.platformDomain)) return next();
    void (async () => {
      try {
        const host = req.get('host') ?? req.hostname;
        const panelUrl = hostOf(options.panelUrl) === host.toLowerCase() ? '' : options.panelUrl;
        const page = pages[req.path] ?? 'home';
        const topic = typeof req.query['temat'] === 'string' ? req.query['temat'] : null;
        const html = renderLanding({ page, plans: await loadPlans(), templates, panelUrl, cssVersion, origin: `${req.protocol}://${host}`,
          signedIn: hasPanelSession(req.headers.cookie), topic, captchaSiteKey: page === 'kontakt' ? await captchaSiteKey() : null });
        res.setHeader('Cache-Control', 'private, no-cache');
        res.type('html').send(html);
      } catch (e) {
        next(e);
      }
    })();
  });

  // The contact form's API on the platform domain (store hosts never reach it): the visitor's IP goes along for rate limits.
  router.post('/api/v1/contact', express.raw({ type: 'application/json', limit: '16kb' }), (req, res, next) => {
    if (!isPlatformHost(req.hostname, options.platformDomain)) return next();
    void (async () => {
      try {
        const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json',
          'x-forwarded-for': req.ip ?? '', 'x-forwarded-proto': req.protocol, 'x-forwarded-host': req.hostname };
        for (const h of ['x-requested-with', 'x-captcha-token']) {
          const v = req.headers[h];
          if (typeof v === 'string') headers[h] = v;
        }
        const r = await fetch(`${options.apiOrigin}/api/v1/contact`, { method: 'POST', headers, signal: AbortSignal.timeout(10_000),
          body: Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : '{}' });
        res.status(r.status).setHeader('Cache-Control', 'no-store');
        for (const h of ['content-type', 'retry-after']) {
          const v = r.headers.get(h);
          if (v) res.setHeader(h, v);
        }
        res.send(Buffer.from(await r.arrayBuffer()));
      } catch (e) {
        next(e);
      }
    })();
  });
  return router;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Whether the visitor has a merchant panel session cookie (sent only when the page is opened on the panel's origin).
 * Only its presence is checked — it decides the header's link, never access to anything.
 */
function hasPanelSession(cookieHeader: string | undefined): boolean {
  return (cookieHeader ?? '').split(';').some((c) => /^\s*(__Host-)?shopivo_session=./.test(c));
}

/** Cache-busting version of the page's stylesheet and script. */
function version(...files: string[]): string {
  try {
    const h = createHash('sha256');
    for (const f of files) h.update(readFileSync(f));
    return h.digest('hex').slice(0, 10);
  } catch {
    return '0';
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** The whole document: head (title, description, canonical, Open Graph) around the shared page content. */
export function renderLanding(d: ContactPageData & { page?: LandingPage; cssVersion: string; origin: string }): string {
  const page = d.page ?? 'home';
  const meta = page === 'home' ? { title: LANDING_TITLE, description: LANDING_DESCRIPTION } : PAGE_META[page];
  const path = page === 'home' ? '/' : `/${page}`;
  const body = page === 'cennik' ? pricingBody(d) : page === 'kontakt' ? contactBody(d) : landingBody(d);
  return `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.title)}</title><meta name="description" content="${esc(meta.description)}">
<link rel="canonical" href="${esc(d.origin)}${path}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(meta.title)}">
<meta property="og:description" content="${esc(meta.description)}"><meta property="og:image" content="${esc(d.origin)}/_sklepo/hero.webp">
<meta name="theme-color" content="#ffffff"><link rel="icon" href="/_sklepo/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/_sklepo/landing.css?v=${d.cssVersion}"><script src="/_sklepo/landing.js?v=${d.cssVersion}" defer></script>
</head><body>
${body}
</body></html>`;
}
