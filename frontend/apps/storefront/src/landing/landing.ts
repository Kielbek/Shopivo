import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import {
  Article, ArticleSummary, ContactPageData, LANDING_DESCRIPTION, LANDING_TITLE, LandingData, LandingPage, PAGE_META, PlansResponse,
  articleBody, articleJsonLd, blogPageCount, blogPageOf, BLOG_CATEGORIES, missingBody, blogBody, contactBody, faqBody, faqJsonLd, landingBody, pricingBody, templatesBody,
  audiences, Audience, audienceBody, capabilities, Capability, capabilityBody, helpPage, helpPaths, SERVICES, TEMPLATES, featuresBody, integrationBody, integrationsBody, templateBody,
  LEGAL_PAGES, PlatformOperator, isLegalPage, legalBody,
} from '@shopivo/landing';
import { loadAll } from '../engine/template-package';

/**
 * Sklepoo's own home page (content: @shopivo/landing), on the platform's main domain (`<platform-domain>`, `www.<platform-domain>`; `localhost` in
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
  const cssVersion = version(join(options.staticDir, '_sklepo', 'landing.css'), join(options.staticDir, '_sklepo', 'landing-nav.css'), join(options.staticDir, '_sklepo', 'landing-sections.css'), join(options.staticDir, '_sklepo', 'landing.js'));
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

  let operator: { at: number; data: PlatformOperator | null } = { at: 0, data: null };
  /** Who runs the platform, for its legal documents (configuration on the backend; missing values are marked on the page). */
  async function loadOperator(): Promise<PlatformOperator | null> {
    if (operator.at && Date.now() - operator.at < PLANS_TTL_MS) return operator.data;
    try {
      const r = await fetch(`${options.apiOrigin}/api/v1/legal/operator`, { signal: AbortSignal.timeout(3_000) });
      if (!r.ok) throw new Error(String(r.status));
      operator = { at: Date.now(), data: (await r.json()) as PlatformOperator };
    } catch {
      operator = { at: Date.now() - PLANS_TTL_MS + 30_000, data: operator.data };
    }
    return operator.data;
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

  const pages: Record<string, LandingPage> = { '/': 'home', '/cennik': 'cennik', '/kontakt': 'kontakt', '/szablony': 'szablony', '/blog': 'blog', '/faq': 'faq', '/pomoc': 'pomoc', '/integracje': 'integracje', '/funkcje': 'funkcje',
    ...Object.fromEntries(LEGAL_PAGES.map((p) => [`/${p}`, p])) };
  router.get([...Object.keys(pages), ...audiences.map(a => a.path), '/funkcje/:featureSlug', '/pomoc/:helpGroup', '/pomoc/:helpGroup/:helpArticle', '/blog/:slug', '/szablony/:templateCode', '/integracje/:serviceCode'], (req, res, next) => {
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
        const audience = audiences.find(a => a.path === req.path.toLowerCase().replace(/\/$/, ''));
        if (audience) {
          html = renderLanding({ ...base, page: 'funkcje', audience });
        } else if (req.params['featureSlug'] !== undefined) {
          const feature = capabilities.find(c => c.slug === req.params['featureSlug']);
          if (!feature) status = 404;
          html = renderLanding({ ...base, page: 'funkcje', feature: feature ?? null });
        } else if (req.params['helpGroup'] || /^\/pomoc\/?$/i.test(req.path)) {
          const help = helpPage(base, req.params['helpGroup']?.toString(), req.params['helpArticle']?.toString(), q('q'), q('typ'), q('widok'));
          if (help.missing) status = 404;
          html = renderLanding({ ...base, page: 'pomoc', help });
        } else if (req.params['templateCode'] !== undefined) {
          const template = templates.find(t => t.code === req.params['templateCode']);
          if (!template) status = 404;
          html = renderLanding({ ...base, page: 'szablony', template: template ?? null });
        } else if (req.params['serviceCode'] !== undefined) {
          const service = SERVICES.find(s => s.icon === req.params['serviceCode']);
          if (!service) status = 404;
          html = renderLanding({ ...base, page: 'integracje', service: service ?? null });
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
          const page = pages[req.path.replace(/\/$/, '') || '/'] ?? 'home';
          html = renderLanding({ ...base, page, topic: q('temat'), guideRef: q('poradnik'), filter: q('branza'), category: q('kategoria'), pageNo: q('strona'),
            articles: page === 'blog' ? await loadArticles() : null, captchaSiteKey: page === 'kontakt' ? await captchaSiteKey() : null,
            operator: isLegalPage(page) ? await loadOperator() : null });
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
        res.type('application/xml').send(platformSitemap(origin, articles, templates));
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
  // Keep store hosts, API requests and asset paths available to the following routers.
  router.get(/.*/, (req, res, next) => {
    if (!isPlatformHost(req.hostname, options.platformDomain) || !req.accepts('html')
      || /^\/(?:api|_sklepo|_shop|_t|\.well-known)(?:\/|$)/.test(req.path)
      || /\.(?:js|css|map|json|ico|webp|svg|png|jpe?g|woff2?|xml|txt)$/i.test(req.path)) return next();
    const host = req.get('host') ?? req.hostname;
    res.status(404).set('Cache-Control', 'private, no-cache').type('html').send(renderLanding({
      notFound: true, plans: null, templates, cssVersion, signedIn: hasPanelSession(req.headers.cookie),
      origin: `${req.protocol}://${host}`, panelUrl: hostOf(options.panelUrl) === host.toLowerCase() ? '' : options.panelUrl,
    }));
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
  notFound?: boolean;
  audience?: Audience;
  feature?: Capability | null;
  help?: ReturnType<typeof helpPage>;
  /** Undefined for a listing, null when the requested item does not exist. */
  template?: LandingData['templates'][number] | null;
  service?: typeof SERVICES[number] | null;
  cssVersion: string;
  origin: string;
  topic?: string | null;
  guideRef?: string | null;
  captchaSiteKey?: string | null;
  filter?: string | null;
  demoUrl?: string | null;
  category?: string | null;
  /** ?strona=… of the blog list. */
  pageNo?: string | null;
  articles?: ArticleSummary[] | null;
  article?: Article;
  others?: ArticleSummary[];
};

/** The platform's pages and published articles (with their last change) for search engines. */
export function platformSitemap(origin: string, articles: ArticleSummary[], templates = TEMPLATES): string {
  const x = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const day = (iso: string | null | undefined) => (iso ? `<lastmod>${iso.slice(0, 10)}</lastmod>` : '');
  const urls = ['/', '/cennik', '/szablony', '/blog', '/faq', '/pomoc', ...helpPaths, '/kontakt', '/funkcje', '/integracje',
    ...audiences.map(a => a.path), ...capabilities.map(c => `/funkcje/${c.slug}`), ...templates.map(t => `/szablony/${t.code}`), ...SERVICES.map(s => `/integracje/${s.icon}`),
    ...LEGAL_PAGES.map((p) => `/${p}`)].map((p) => `<url><loc>${x(origin + p)}</loc></url>`)
    .concat(articles.map((a) => `<url><loc>${x(`${origin}/blog/${a.slug}`)}</loc>${day(a.updatedAt ?? a.publishedAt)}</url>`));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>\n`;
}

function featureBreadcrumbs(feature: Capability, origin: string): string {
  const trail = [['Strona główna', '/'], ['Funkcje', '/funkcje'], [feature.label, `/funkcje/${feature.slug}`]];
  const data = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: trail.map(([name, path], i) => ({
      '@type': 'ListItem', name, position: i + 1, item: origin + path,
    })),
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

/** The whole document: head (title, description, canonical, Open Graph) around the shared page content. */
export function renderLanding(d: RenderInput): string {
  const page = d.page ?? 'home';
  const a = page === 'artykul' ? d.article : undefined;
  const template = page === 'szablony' ? d.template : undefined;
  const service = page === 'integracje' ? d.service : undefined;
  const help = page === 'pomoc' ? d.help ?? helpPage(d) : undefined;
  const audience = page === 'funkcje' ? d.audience : undefined;
  const feature = page === 'funkcje' ? d.feature : undefined;
  const missing = d.notFound || feature === null || help?.missing || template === null || service === null;
  const meta = missing ? { title: 'Nie znaleziono strony | Sklepoo', description: '' }
    : audience ? { title: `${audience.title} | Sklepoo`, description: audience.intro }
    : feature ? { title: `${feature.seoTitle} | Sklepoo`, description: feature.summary }
    : template ? { title: `${template.name} — szablon sklepu | Sklepoo`, description: template.description }
    : service ? { title: `${service.name} — ${service.group.title} | Sklepoo`, description: service.description }
    : help ? help.meta
    : page === 'home' ? { title: LANDING_TITLE, description: LANDING_DESCRIPTION }
    : page === 'artykul' ? (a ? { title: `${a.seoTitle || a.title} | Sklepoo`, description: a.seoDescription || a.excerpt } : { title: 'Nie znaleziono artykułu | Sklepoo', description: '' })
      : PAGE_META[page];
  // A later page of the blog list is its own address (title and canonical name the page)
  const cat = page === 'blog' ? BLOG_CATEGORIES.find((c) => c.slug === d.category)?.slug ?? null : null;
  const blogPage = page === 'blog' ? blogPageOf(d.pageNo, blogPageCount(d.articles ?? null, cat)) : 1;
  const blogQuery = [cat ? `kategoria=${cat}` : '', blogPage > 1 ? `strona=${blogPage}` : ''].filter(Boolean).join('&');
  const path = audience ? audience.path : feature ? `/funkcje/${feature.slug}` : help ? help.path : template ? `/szablony/${template.code}` : service ? `/integracje/${service.icon}` : page === 'home' ? '/' : page === 'artykul' ? `/blog/${a?.slug ?? ''}` : page === 'blog' && blogPage > 1 ? `/blog?${blogQuery}` : `/${page}`;
  const image = audience ? `/_sklepo/niche/${audience.photo}.webp` : feature ? `/_sklepo/studio/${feature.slug}.webp` : template ? `/_sklepo/szablony/${esc(template.code)}.webp`
    : service ? `/_sklepo/integrations/${service.icon}.webp`
    : help ? '/_sklepo/studio/help.webp'
    : page === 'funkcje' ? '/_sklepo/studio/features.webp' : page === 'kontakt' ? '/_sklepo/studio/contact.webp'
    : a?.cover ? `/_sklepo/blog/${a.cover}.webp` : '/_sklepo/hero.webp';
  const body = missing ? missingBody(d, page) : audience ? audienceBody(d, audience) : help ? help.body : page === 'cennik' ? pricingBody(d)
    : page === 'kontakt' ? contactBody(d as ContactPageData)
      : page === 'szablony' ? (template ? templateBody(d, template) : templatesBody(d))
      : page === 'integracje' ? (service ? integrationBody(d, service.icon) : integrationsBody(d))
      : page === 'funkcje' ? (feature ? capabilityBody(d, feature) : featuresBody(d))
        : page === 'faq' ? faqBody(d)
        : isLegalPage(page) ? legalBody(d, page)
        : page === 'blog' ? blogBody({ ...d, articles: d.articles ?? null, page: d.pageNo })
          : page === 'artykul' ? (a ? articleBody({ ...d, article: a, others: d.others ?? [] }) : missingBody(d, page))
            : landingBody(d);
  return `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(blogPage > 1 ? meta.title.replace(' | Sklepoo', ` — strona ${blogPage} | Sklepoo`) : meta.title)}</title>${meta.description ? `<meta name="description" content="${esc(meta.description)}">` : ''}
${!missing && !help?.search && (a || page !== 'artykul') ? `<link rel="canonical" href="${esc(d.origin)}${esc(path)}">` : '<meta name="robots" content="noindex">'}<meta property="og:type" content="${a ? 'article' : 'website'}"><meta property="og:title" content="${esc(meta.title)}">
<meta property="og:description" content="${esc(meta.description)}"><meta property="og:image" content="${esc(d.origin)}${image}">${a ? `${a.publishedAt ? `<meta property="article:published_time" content="${esc(a.publishedAt)}">` : ''}${a.updatedAt ? `<meta property="article:modified_time" content="${esc(a.updatedAt)}">` : ''}${articleJsonLd(a, d.origin)}` : ''}${page === 'faq' ? faqJsonLd(d) : ''}${feature ? featureBreadcrumbs(feature, d.origin) : ''}
<meta name="theme-color" content="#ffffff"><link rel="icon" href="/_sklepo/favicon.ico?v=2" sizes="32x32"><link rel="icon" href="/_sklepo/favicon.svg?v=2" type="image/svg+xml"><link rel="apple-touch-icon" href="/_sklepo/apple-touch-icon.png?v=2">
<link rel="stylesheet" href="/_sklepo/landing.css?v=${d.cssVersion}"><link rel="stylesheet" href="/_sklepo/landing-nav.css?v=${d.cssVersion}"><link rel="stylesheet" href="/_sklepo/landing-sections.css?v=${d.cssVersion}"><script src="/_sklepo/landing.js?v=${d.cssVersion}" defer></script>
</head><body>
${body}
</body></html>`;
}
