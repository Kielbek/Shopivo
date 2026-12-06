import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import {
  Article, ArticleSummary, ContactPageData, LANDING_DESCRIPTION, LANDING_TITLE, LandingData, LandingPage, PAGE_META, PlansResponse,
  INTEGRATION_GUIDES, PLATFORM_FEATURES, featureBody, featureBySlug, featureMeta, platformBody, articleBody, articleJsonLd, guideBySlug, integrationBody, integrationMeta, integrationsBody, blogPageCount, blogPageOf, BLOG_CATEGORIES, articleMissingBody, blogBody, contactBody, faqBody, faqJsonLd, landingBody, pricingBody, templatesBody,
} from '@shopivo/landing';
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

/** Host of the template demos: the reserved `demo` label under the platform domain (no store can take it). */
export function demoHost(platformDomain: string): string {
  return `demo.${platformDomain.toLowerCase()}`;
}

export function isPlatformHost(hostname: string, platformDomain: string): boolean {
  const h = hostname.toLowerCase();
  return h === platformDomain || h === `www.${platformDomain}` || h === 'localhost' || h === '127.0.0.1';
}

const PLANS_TTL_MS = 5 * 60_000;
const ARTICLES_TTL_MS = 60_000;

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

  let articles: { at: number; data: ArticleSummary[] | null } = { at: 0, data: null };
  async function loadArticles(): Promise<ArticleSummary[] | null> {
    if (articles.at && Date.now() - articles.at < ARTICLES_TTL_MS) return articles.data;
    try {
      const r = await fetch(`${options.apiOrigin}/api/v1/blog`, { signal: AbortSignal.timeout(3_000) });
      if (!r.ok) throw new Error(String(r.status));
      articles = { at: Date.now(), data: (await r.json()) as ArticleSummary[] };
    } catch {
      articles = { at: articles.data ? Date.now() - ARTICLES_TTL_MS + 15_000 : 0, data: articles.data };
    }
    return articles.data;
  }

  /** null: no published article at this address; undefined: the API could not answer. */
  async function loadArticle(slug: string): Promise<Article | null | undefined> {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 120) return null;
    try {
      const r = await fetch(`${options.apiOrigin}/api/v1/blog/${slug}`, { signal: AbortSignal.timeout(3_000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as Article;
    } catch {
      return undefined;
    }
  }

  const pages: Record<string, LandingPage> = { '/': 'home', '/cennik': 'cennik', '/kontakt': 'kontakt', '/szablony': 'szablony', '/blog': 'blog', '/faq': 'faq', '/integracje': 'integracje', '/platforma': 'platforma' };
  router.get(['/', '/cennik', '/kontakt', '/szablony', '/blog', '/faq', '/integracje', '/platforma', '/blog/:slug', '/integracje/:guide', '/platforma/:feature'], (req, res, next) => {
    if (!isPlatformHost(req.hostname, options.platformDomain)) return next();
    void (async () => {
      try {
        const host = req.get('host') ?? req.hostname;
        const panelUrl = hostOf(options.panelUrl) === host.toLowerCase() ? '' : options.panelUrl;
        const q = (k: string) => (typeof req.query[k] === 'string' ? (req.query[k] as string) : null);
        // Template demos run on demo.<platform domain> (a reserved store label), same port as this host
        const demoUrl = `${req.protocol}://${demoHost(options.platformDomain)}${/:\d+$/.exec(host)?.[0] ?? ''}`;
        const base = { plans: await loadPlans(), templates, panelUrl, cssVersion, origin: `${req.protocol}://${host}`, signedIn: hasPanelSession(req.headers.cookie), demoUrl };
        let html: string;
        let status = 200;
        if (req.params['feature'] !== undefined) {
          const slug = String(req.params['feature']);
          if (!featureBySlug(slug)) status = 404;
          html = renderLanding({ ...base, page: 'funkcja', feature: slug });
        } else if (req.params['guide'] !== undefined) {
          const slug = String(req.params['guide']);
          if (!guideBySlug(slug)) status = 404;
          html = renderLanding({ ...base, page: 'integracja', guide: slug });
        } else if (req.params['slug'] !== undefined) {
          const article = await loadArticle(String(req.params['slug']));
          if (article === undefined) throw new Error('blog API unavailable');
          if (article === null) {
            status = 404;
            html = renderLanding({ ...base, page: 'artykul' });
          } else {
            html = renderLanding({ ...base, page: 'artykul', article, others: (await loadArticles()) ?? [] });
          }
        } else {
          const page = pages[req.path] ?? 'home';
          html = renderLanding({ ...base, page, topic: q('temat'), filter: q('branza'), category: q('kategoria'), pageNo: q('strona'),
            articles: page === 'blog' ? await loadArticles() : null, captchaSiteKey: page === 'kontakt' ? await captchaSiteKey() : null });
        }
        res.status(status).setHeader('Cache-Control', 'private, no-cache');
        res.type('html').send(html);
      } catch (e) {
        next(e);
      }
    })();
  });

  // Sitemap and robots.txt of the platform's own pages (store hosts get theirs from the backend).
  router.get('/sitemap.xml', (req, res, next) => {
    if (!isPlatformHost(req.hostname, options.platformDomain)) return next();
    void (async () => {
      try {
        const origin = `${req.protocol}://${req.get('host') ?? req.hostname}`;
        const articles = (await loadArticles()) ?? [];
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.type('application/xml').send(platformSitemap(origin, articles));
      } catch (e) {
        next(e);
      }
    })();
  });
  router.get('/robots.txt', (req, res, next) => {
    if (!isPlatformHost(req.hostname, options.platformDomain)) return next();
    res.type('text/plain').send(`User-agent: *\nAllow: /\n\nSitemap: ${req.protocol}://${req.get('host') ?? req.hostname}/sitemap.xml\n`);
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

export type RenderInput = LandingData & {
  page?: LandingPage;
  cssVersion: string;
  origin: string;
  topic?: string | null;
  captchaSiteKey?: string | null;
  filter?: string | null;
  demoUrl?: string | null;
  category?: string | null;
  /** ?strona=… of the blog list. */
  pageNo?: string | null;
  articles?: ArticleSummary[] | null;
  article?: Article;
  /** Slug of /integracje/<slug>. */
  guide?: string;
  /** Slug of /platforma/<slug>. */
  feature?: string;
  others?: ArticleSummary[];
};

/** The platform's pages and published articles (with their last change) for search engines. */
export function platformSitemap(origin: string, articles: ArticleSummary[]): string {
  const x = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const day = (iso: string | null | undefined) => (iso ? `<lastmod>${iso.slice(0, 10)}</lastmod>` : '');
  const urls = ['/', '/platforma', ...PLATFORM_FEATURES.map((f) => `/platforma/${f.slug}`), '/cennik', '/szablony', '/integracje', ...INTEGRATION_GUIDES.map((g) => `/integracje/${g.slug}`), '/blog', '/faq', '/kontakt'].map((p) => `<url><loc>${x(origin + p)}</loc></url>`)
    .concat(articles.map((a) => `<url><loc>${x(`${origin}/blog/${a.slug}`)}</loc>${day(a.updatedAt ?? a.publishedAt)}</url>`));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>\n`;
}

/** The whole document: head (title, description, canonical, Open Graph) around the shared page content. */
export function renderLanding(d: RenderInput): string {
  const page = d.page ?? 'home';
  const a = page === 'artykul' ? d.article : undefined;
  const meta = page === 'home' ? { title: LANDING_TITLE, description: LANDING_DESCRIPTION }
    : page === 'artykul' ? (a ? { title: `${a.seoTitle || a.title} | Sklepo`, description: a.seoDescription || a.excerpt } : { title: 'Nie znaleziono artykułu | Sklepo', description: '' })
      : page === 'integracja' ? integrationMeta(d.guide ?? '')
      : page === 'funkcja' ? featureMeta(d.feature ?? '')
      : PAGE_META[page];
  // A later page of the blog list is its own address (title and canonical name the page)
  const cat = page === 'blog' ? BLOG_CATEGORIES.find((c) => c.slug === d.category)?.slug ?? null : null;
  const blogPage = page === 'blog' ? blogPageOf(d.pageNo, blogPageCount(d.articles ?? null, cat)) : 1;
  const blogQuery = [cat ? `kategoria=${cat}` : '', blogPage > 1 ? `strona=${blogPage}` : ''].filter(Boolean).join('&');
  const path = page === 'home' ? '/' : page === 'integracja' ? `/integracje/${d.guide ?? ''}` : page === 'funkcja' ? `/platforma/${d.feature ?? ''}` : page === 'artykul' ? `/blog/${a?.slug ?? ''}` : page === 'blog' && blogPage > 1 ? `/blog?${blogQuery}` : `/${page}`;
  const image = a?.cover ? `/_sklepo/blog/${a.cover}.webp` : '/_sklepo/hero.webp';
  const body = page === 'cennik' ? pricingBody(d)
    : page === 'kontakt' ? contactBody(d as ContactPageData)
      : page === 'szablony' ? templatesBody(d)
        : page === 'faq' ? faqBody(d)
        : page === 'integracje' ? integrationsBody(d)
        : page === 'platforma' ? platformBody(d)
        : page === 'funkcja' ? featureBody({ ...d, slug: d.feature ?? '' })
        : page === 'integracja' ? integrationBody({ ...d, slug: d.guide ?? '' })
        : page === 'blog' ? blogBody({ ...d, articles: d.articles ?? null, page: d.pageNo })
          : page === 'artykul' ? (a ? articleBody({ ...d, article: a, others: d.others ?? [] }) : articleMissingBody(d))
            : landingBody(d);
  return `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(blogPage > 1 ? meta.title.replace(' | Sklepo', ` — strona ${blogPage} | Sklepo`) : meta.title)}</title>${meta.description ? `<meta name="description" content="${esc(meta.description)}">` : ''}
${(page === 'artykul' ? !!a : page === 'integracja' ? !!guideBySlug(d.guide) : page === 'funkcja' ? !!featureBySlug(d.feature) : true) ? `<link rel="canonical" href="${esc(d.origin)}${esc(path)}">` : '<meta name="robots" content="noindex">'}<meta property="og:type" content="${a ? 'article' : 'website'}"><meta property="og:title" content="${esc(meta.title)}">
<meta property="og:description" content="${esc(meta.description)}"><meta property="og:image" content="${esc(d.origin)}${image}">${a ? `${a.publishedAt ? `<meta property="article:published_time" content="${esc(a.publishedAt)}">` : ''}${a.updatedAt ? `<meta property="article:modified_time" content="${esc(a.updatedAt)}">` : ''}${articleJsonLd(a, d.origin)}` : ''}${page === 'faq' ? faqJsonLd(d) : ''}
<meta name="theme-color" content="#ffffff"><link rel="icon" href="/_sklepo/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/_sklepo/landing.css?v=${d.cssVersion}"><script src="/_sklepo/landing.js?v=${d.cssVersion}" defer></script>
</head><body>
${body}
</body></html>`;
}
