/**
 * A printed discount card: the store's logo and name, the value, the code, the conditions that really apply and an
 * optional QR code to the store (the link carries the code, so the store types it in at checkout). One HTML document
 * is used both for the preview (iframe) and for printing, so what the merchant sees is what comes out of the printer.
 */
export type CardDesign = 'classic' | 'dark' | 'color' | 'ticket';
export type CardFormat = 'A6' | 'A4x4' | 'CARD';

export interface CardContent {
  design: CardDesign;
  format: CardFormat;
  /** #rrggbb: monogram, the "Kolor" background and the "Kupon" band. */
  accent: string;
  store: string;
  /** Absolute image URL (store icon / library image), or null: the store's initial. */
  logo: string | null;
  showLogo: boolean;
  value: string;
  caption: string;
  message: string;
  code: string;
  conditions: string[];
  /** Store address shown under the QR code (e.g. "pracownia.sklepoo.pl"), or null. */
  host: string | null;
  /** QR image (data URL), or null: no QR on the card. */
  qr: string | null;
  /** Label above the code; "Twój kod rabatowy" when absent. */
  codeLabel?: string;
}

export const DESIGNS: { id: CardDesign; label: string }[] = [
  { id: 'classic', label: 'Klasyczny' }, { id: 'ticket', label: 'Kupon' }, { id: 'color', label: 'Kolor' }, { id: 'dark', label: 'Ciemny' },
];

export const FORMATS: { id: CardFormat; label: string; hint: string }[] = [
  { id: 'A6', label: 'Ulotka A6', hint: '105 × 148 mm, jedna na stronę — do paczki albo na ladę.' },
  { id: 'A4x4', label: '4 na arkuszu A4', hint: 'Cztery ulotki A6 na kartce A4 z liniami cięcia.' },
  { id: 'CARD', label: 'Karta 85 × 55 mm', hint: 'Format wizytówki, 10 na arkuszu A4 z liniami cięcia.' },
];

export const ACCENTS = ['#1d3fd6', '#141414', '#0f766e', '#b4235a', '#c2410c', '#6d28d9'];

const SIZE: Record<CardFormat, { w: number; h: number }> = { A6: { w: 105, h: 148 }, A4x4: { w: 105, h: 148.5 }, CARD: { w: 85, h: 55 } };

export function cardSizeMm(format: CardFormat): { w: number; h: number } {
  return SIZE[format];
}

export function escapeHtml(v: string): string {
  return v.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

/** Dark text on a light accent, white on a dark one (WCAG relative luminance). */
export function inkOn(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#ffffff';
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#141414' : '#ffffff';
}

function safeColor(hex: string): string {
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex : ACCENTS[0];
}

function safeUrl(src: string | null): string | null {
  if (!src) return null;
  return /^(https?:|data:image\/)/i.test(src) ? src : null;
}

function brand(c: CardContent, small: boolean): string {
  if (!c.showLogo) return `<div class="brand"><span class="name">${escapeHtml(c.store)}</span></div>`;
  const logo = safeUrl(c.logo);
  const mark = logo
    ? `<img class="logo" src="${escapeHtml(logo)}" alt="" />`
    : `<span class="mono" aria-hidden="true">${escapeHtml((c.store.trim()[0] ?? 'S').toUpperCase())}</span>`;
  return `<div class="brand${small ? ' sm' : ''}">${mark}<span class="name">${escapeHtml(c.store)}</span></div>`;
}

function one(c: CardContent): string {
  const qr = safeUrl(c.qr);
  if (c.format === 'CARD') {
    return `<article class="card fmt-card d-${c.design}">
      <div class="top">${brand(c, true)}<p class="val">${escapeHtml(c.value)}${c.caption ? ` <span class="cap">${escapeHtml(c.caption)}</span>` : ''}</p></div>
      <div class="bottom"><div><span class="lbl">Kod rabatowy</span><span class="code">${escapeHtml(c.code)}</span>
        ${c.conditions.length ? `<span class="cond1">${escapeHtml(c.conditions.join(' · '))}</span>` : ''}</div>
        ${qr ? `<img class="qr" src="${qr}" alt="" />` : ''}</div>
    </article>`;
  }
  const conditions = c.conditions.length ? `<ul class="cond">${c.conditions.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>` : '';
  const qrBox = qr ? `<div class="qrbox"><img class="qr" src="${qr}" alt="" />${c.host ? `<span class="host">${escapeHtml(c.host)}</span>` : ''}</div>`
    : c.host ? `<div class="qrbox"><span class="host">${escapeHtml(c.host)}</span></div>` : '';
  return `<article class="card fmt-a6 d-${c.design}">
    <div class="head">${brand(c, false)}</div>
    <div class="hero"><p class="val">${escapeHtml(c.value)}</p>${c.caption ? `<p class="cap">${escapeHtml(c.caption)}</p>` : ''}</div>
    ${c.design === 'ticket' ? '<div class="perf" aria-hidden="true"><i></i><b></b><i></i></div>' : ''}
    <div class="body">
      <div class="codebox"><span class="lbl">${escapeHtml(c.codeLabel ?? 'Twój kod rabatowy')}</span><span class="code">${escapeHtml(c.code)}</span></div>
      ${c.message ? `<p class="msg">${escapeHtml(c.message)}</p>` : ''}
      <div class="foot">${conditions}${qrBox}</div>
    </div>
  </article>`;
}

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#fff}
body{font-family:Inter,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#141414;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.card{position:relative;overflow:hidden;display:flex;flex-direction:column;background:var(--bg);color:var(--ink)}
.fmt-a6{width:var(--w);height:var(--h);padding:9mm 8.5mm 8mm}
.brand{display:flex;align-items:center;gap:2.6mm;min-width:0}
.brand .logo{height:9mm;max-width:28mm;object-fit:contain}
.brand .mono{display:grid;place-items:center;width:9mm;height:9mm;border-radius:50%;background:var(--mono-bg);color:var(--mono-ink);font-weight:700;font-size:4.2mm}
.brand .name{font-weight:650;font-size:4mm;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.brand.sm .logo,.brand.sm .mono{height:6.5mm;width:auto;min-width:6.5mm;font-size:3.2mm}
.brand.sm .name{font-size:3.2mm}
.hero{margin-top:auto;padding-top:8mm}
.fmt-a6 .val{font-size:17mm;font-weight:750;line-height:.95;letter-spacing:-.04em}
.fmt-a6 .cap{margin-top:2.5mm;font-size:4.4mm;font-weight:500;color:var(--soft)}
.body{margin-top:7mm}
.codebox{display:flex;flex-direction:column;gap:1.2mm;padding:3.6mm 4mm;border:.35mm dashed var(--line);border-radius:2.5mm;background:var(--code-bg)}
.lbl{font-size:2.7mm;color:var(--soft)}
.code{font-family:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-weight:700;font-size:6.2mm;letter-spacing:.06em;word-break:break-all}
.msg{margin-top:3.6mm;font-size:3.2mm;line-height:1.45;color:var(--soft)}
.foot{display:flex;align-items:flex-end;justify-content:space-between;gap:4mm;margin-top:4.5mm}
.cond{list-style:none;font-size:2.7mm;line-height:1.55;color:var(--soft)}
.cond li::before{content:"·";margin-right:1.4mm}
.qrbox{display:flex;flex-direction:column;align-items:flex-end;gap:1.2mm;margin-left:auto;text-align:right}
.qr{width:19mm;height:19mm;border-radius:1.2mm;background:#fff;padding:1mm}
.host{font-size:2.6mm;color:var(--soft);max-width:42mm;word-break:break-all}
/* designs */
.d-classic{--bg:#fff;--ink:#141414;--soft:#5b616b;--line:#b9bec6;--code-bg:#f6f5f2;--mono-bg:var(--accent);--mono-ink:var(--accent-ink);box-shadow:inset 0 0 0 .3mm #e3e4e7}
.d-dark{--bg:#141414;--ink:#fff;--soft:#b9bcc2;--line:#5a5d63;--code-bg:#1f2022;--mono-bg:#fff;--mono-ink:#141414}
.d-color{--bg:var(--accent);--ink:var(--accent-ink);--soft:var(--accent-ink);--line:var(--accent-ink);--code-bg:transparent;--mono-bg:var(--accent-ink);--mono-ink:var(--accent)}
.d-color .cap,.d-color .msg,.d-color .cond,.d-color .lbl,.d-color .host{opacity:.82}
.d-color .codebox{background:rgba(255,255,255,.12)}
.d-ticket{--bg:#fff;--ink:#141414;--soft:#5b616b;--line:#b9bec6;--code-bg:#f6f5f2;--mono-bg:var(--accent-ink);--mono-ink:var(--accent);box-shadow:inset 0 0 0 .3mm #e3e4e7}
.fmt-a6.d-ticket{padding:0}
.fmt-a6.d-ticket .head,.fmt-a6.d-ticket .hero{background:var(--accent);color:var(--accent-ink);padding-left:8.5mm;padding-right:8.5mm}
.fmt-a6.d-ticket .head{padding-top:9mm;padding-bottom:2mm}
.fmt-a6.d-ticket .hero{margin-top:-.5mm;flex:1;display:flex;flex-direction:column;justify-content:flex-end;padding-bottom:7mm}
.fmt-a6.d-ticket .hero .cap{color:var(--accent-ink);opacity:.85}
.fmt-a6.d-ticket .body{margin-top:0;padding:6mm 8.5mm 8mm}
.perf{position:relative;height:0;border-top:.4mm dashed #c9ccd1}
.perf i{position:absolute;top:-3mm;width:6mm;height:6mm;border-radius:50%;background:#fff;box-shadow:inset 0 0 0 .3mm #e3e4e7}
.perf i:first-child{left:-3mm}.perf i:last-child{right:-3mm}
/* 85 × 55 card */
.fmt-card{width:85mm;height:55mm;padding:5mm 5.5mm;justify-content:space-between}
.fmt-card .top{display:flex;flex-direction:column;gap:2.5mm}
.fmt-card .val{font-size:8.5mm;font-weight:750;letter-spacing:-.03em;line-height:1}
.fmt-card .val .cap{font-size:3mm;font-weight:500;letter-spacing:0;color:var(--soft)}
.fmt-card .bottom{display:flex;align-items:flex-end;justify-content:space-between;gap:3mm}
.fmt-card .bottom>div{display:flex;flex-direction:column;gap:.8mm;min-width:0}
.fmt-card .code{font-size:4.4mm}
.fmt-card .lbl,.fmt-card .cond1{font-size:2.3mm;color:var(--soft)}
.fmt-card .qr{width:15mm;height:15mm}
.fmt-card.d-ticket .top{margin:-5mm -5.5mm 0;padding:5mm 5.5mm 3mm;background:var(--accent);color:var(--accent-ink)}
.fmt-card.d-ticket .top .cap{color:var(--accent-ink);opacity:.85}
/* sheets */
.sheet{display:grid;page-break-after:always;break-after:page}
.sheet:last-child{page-break-after:auto;break-after:auto}
.sheet-a4x4{width:210mm;height:297mm;grid-template-columns:105mm 105mm;grid-template-rows:148.5mm 148.5mm}
.sheet-card{width:210mm;height:297mm;padding:11mm 20mm;grid-template-columns:85mm 85mm;grid-template-rows:repeat(5,55mm)}
.sheet>.cell{position:relative;outline:.15mm dashed #c9ccd1;outline-offset:-.075mm}
.preview body{display:grid;place-items:center;min-height:100vh;background:transparent}
.preview html{background:transparent}
`;

/** Cards per printed sheet in a format. */
export function perSheet(format: CardFormat): number {
  return format === 'A6' ? 1 : format === 'A4x4' ? 4 : 10;
}

function documentOf(c: CardContent, cards: string[], preview: boolean): string {
  const accent = safeColor(c.accent);
  const size = SIZE[c.format];
  const vars = `--accent:${accent};--accent-ink:${inkOn(accent)};--w:${size.w}mm;--h:${size.h}mm`;
  let body: string;
  let page: string;
  if (preview) {
    body = cards[0] ?? '';
    page = '';
  } else if (c.format === 'A6') {
    body = cards.map((card) => `<div class="sheet">${card}</div>`).join('');
    page = '@page{size:105mm 148mm;margin:0}';
  } else {
    const per = perSheet(c.format);
    const cls = c.format === 'A4x4' ? 'sheet-a4x4' : 'sheet-card';
    const sheets: string[] = [];
    for (let i = 0; i < cards.length; i += per) {
      // the last sheet keeps its grid: empty cells stay blank (no cut lines)
      const cells = Array.from({ length: per }, (_, k) => (cards[i + k] ? `<div class="cell">${cards[i + k]}</div>` : '<div class="cell blank"></div>'));
      sheets.push(`<div class="sheet ${cls}">${cells.join('')}</div>`);
    }
    body = sheets.join('');
    page = '@page{size:A4;margin:0}';
  }
  return `<!doctype html><html lang="pl"${preview ? ' class="preview"' : ''}><head><meta charset="utf-8"><title>Karta rabatowa ${escapeHtml(c.code)}</title>
<style>${page}:root{${vars}}${CSS}.cell.blank{outline:none}${preview ? 'html,body{background:transparent}body{display:flex;align-items:center;justify-content:center;min-height:100vh}' : ''}</style></head>
<body>${body}</body></html>`;
}

/** The full document: `preview` = one card for the panel; otherwise `copies` cards (A6) or sheets (A4) with the same code. */
export function cardDocument(c: CardContent, preview: boolean, copies = 1): string {
  const accent = safeColor(c.accent);
  const card = one({ ...c, accent });
  const n = preview ? 1 : Math.max(1, copies) * perSheet(c.format);
  return documentOf(c, Array.from({ length: n }, () => card), preview);
}

/** One card per single-use code (each with its own QR link), laid out in the chosen format. */
export function uniqueCardsDocument(c: CardContent, items: { code: string; qr: string | null }[]): string {
  const accent = safeColor(c.accent);
  return documentOf(c, items.map((it) => one({ ...c, accent, code: it.code, qr: it.qr })), false);
}
