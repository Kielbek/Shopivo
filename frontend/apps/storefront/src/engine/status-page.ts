import { escapeHtml } from './renderer';
import { faviconLinks } from './favicon';

/**
 * Pages outside any template: the store is still being prepared, there is no store at this address, or the store
 * cannot be reached right now. Plain, self-contained HTML (no scripts) in neutral colours.
 */
export type StatusKind = 'closed' | 'no_store' | 'not_found' | 'unavailable' | 'paused' | 'ended';

/** The seller's contact details and the pages still open, shown when the store takes no orders. */
export interface StatusDetails {
  email?: string | null;
  phone?: string | null;
  companyName?: string | null;
  links?: { title: string; path: string }[];
}

const TEXTS: Record<StatusKind, { status: number; title: string; text: string }> = {
  closed: { status: 200, title: '', text: 'Sklep jest w przygotowaniu. Zajrzyj tu wkrótce.' },
  no_store: { status: 404, title: 'Nie znaleziono sklepu', text: 'Sprawdź adres strony.' },
  not_found: { status: 404, title: 'Nie znaleziono strony', text: 'Ta strona nie istnieje albo została przeniesiona.' },
  unavailable: { status: 503, title: 'Sklep jest chwilowo niedostępny', text: 'Spróbuj ponownie za kilka minut.' },
  // The subscription ended: no new orders, customers of past orders are still served
  paused: { status: 503, title: '', text: 'Sklep nie przyjmuje teraz zamówień. Jeśli masz u nas zamówienie, sprawdź je na swoim koncie, zgłoś zwrot lub napisz do nas.' },
  // … and later only the seller's contact details remain
  ended: { status: 410, title: '', text: 'Sklep jest nieczynny. W sprawie złożonych zamówień, zwrotów i reklamacji skontaktuj się ze sprzedawcą.' },
};

/** `favicon`: the store's own browser icon on the "being prepared" page (the store exists, so it has its icon). */
export function statusPage(kind: StatusKind, storeName?: string, favicon?: Record<string, string> | null,
  details?: StatusDetails): { status: number; html: string } {
  const t = TEXTS[kind];
  const title = (kind === 'closed' || kind === 'paused' || kind === 'ended') && storeName ? storeName : t.title || 'Sklep';
  const contact = [
    details?.email ? `<a href="mailto:${escapeHtml(details.email)}">${escapeHtml(details.email)}</a>` : '',
    details?.phone ? `<a href="tel:${escapeHtml(details.phone.replace(/[^+\d]/g, ''))}">${escapeHtml(details.phone)}</a>` : '',
  ].filter(Boolean);
  // Only site-relative links (the store's own pages)
  const links = (details?.links ?? []).filter((l) => l.path.startsWith('/') && !l.path.startsWith('//'));
  const extra = (contact.length ? `<p class="c">${contact.join('<br>')}</p>` : '')
    + (details?.companyName ? `<p class="s">${escapeHtml(details.companyName)}</p>` : '')
    + (links.length ? `<nav>${links.map((l) => `<a href="${escapeHtml(l.path)}">${escapeHtml(l.title)}</a>`).join('')}</nav>` : '');
  const html = `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(title)}</title>${faviconLinks(favicon)}
<style>
:root{color-scheme:light dark;--bg:#f6f5f2;--ink:#1d1d1b;--muted:#6b6b66}
@media(prefers-color-scheme:dark){:root{--bg:#141413;--ink:#f3f2ee;--muted:#a3a39c}}
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{display:grid;place-items:center;padding:24px;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center}
main{max-width:30rem}h1{margin:0;font-size:clamp(26px,5vw,34px);font-weight:600;letter-spacing:-.02em}p{margin:12px 0 0;color:var(--muted)}
a{color:var(--ink)}p.c{margin-top:22px;color:var(--ink);line-height:1.8}p.s{font-size:14px}
nav{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 20px;margin-top:28px;padding-top:20px;border-top:1px solid color-mix(in srgb,var(--muted) 30%,transparent);font-size:14px}
</style></head>
<body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(t.text)}</p>${extra}</main></body></html>`;
  return { status: t.status, html };
}
