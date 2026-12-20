import { escapeHtml } from './renderer';
import { faviconLinks } from './favicon';

/**
 * Pages outside any template: the store is still being prepared, there is no store at this address, or the store
 * cannot be reached right now. Plain, self-contained HTML (no scripts) in neutral colours.
 */
export type StatusKind = 'closed' | 'no_store' | 'not_found' | 'unavailable';

const TEXTS: Record<StatusKind, { status: number; title: string; text: string }> = {
  closed: { status: 200, title: '', text: 'Sklep jest w przygotowaniu. Zajrzyj tu wkrótce.' },
  no_store: { status: 404, title: 'Nie znaleziono sklepu', text: 'Sprawdź adres strony.' },
  not_found: { status: 404, title: 'Nie znaleziono strony', text: 'Ta strona nie istnieje albo została przeniesiona.' },
  unavailable: { status: 503, title: 'Sklep jest chwilowo niedostępny', text: 'Spróbuj ponownie za kilka minut.' },
};

/** `favicon`: the store's own browser icon on the "being prepared" page (the store exists, so it has its icon). */
export function statusPage(kind: StatusKind, storeName?: string, favicon?: Record<string, string> | null): { status: number; html: string } {
  const t = TEXTS[kind];
  const title = kind === 'closed' && storeName ? storeName : t.title;
  const html = `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(title)}</title>${faviconLinks(favicon)}
<style>
:root{color-scheme:light dark;--bg:#f6f5f2;--ink:#1d1d1b;--muted:#6b6b66}
@media(prefers-color-scheme:dark){:root{--bg:#141413;--ink:#f3f2ee;--muted:#a3a39c}}
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{display:grid;place-items:center;padding:24px;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center}
main{max-width:28rem}h1{margin:0;font-size:clamp(26px,5vw,34px);font-weight:600;letter-spacing:-.02em}p{margin:12px 0 0;color:var(--muted)}
</style></head>
<body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(t.text)}</p></main></body></html>`;
  return { status: t.status, html };
}
