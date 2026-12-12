/**
 * The small Markdown subset used for pages and blog posts. Parsed into plain data and rendered with Angular bindings —
 * never as HTML — so merchant content cannot inject markup or scripts. Supported: `## heading`, `### heading`,
 * paragraphs, `- list`, `1. list`, `---`, `**bold**`, `*italic*`, `[text](url)` with http(s), mailto, tel or
 * store-relative URLs (anything else stays plain text). Blog posts add `> quote` lines, a photo of the post on its own line
 * (`![alt](image:<id> "caption"){szeroko}` — caption and `{szeroko}` optional) and a product card (`[[produkt:<id>]]`);
 * those carry ids only, the caller resolves them to the post's own photos and the store's products.
 */
export interface Inline {
  text: string;
  bold?: boolean;
  italic?: boolean;
  /** Store-relative path (router link). */
  route?: string;
  /** External link (new tab). */
  href?: string;
  br?: boolean;
}

export type Block =
  | { type: 'h2' | 'h3' | 'p'; inlines: Inline[] }
  | { type: 'ul' | 'ol'; items: Inline[][] }
  | { type: 'hr' }
  | { type: 'quote'; inlines: Inline[] }
  | { type: 'image'; id: string; alt: string; caption: string; wide: boolean }
  | { type: 'product'; id: string };

export const RICH_IMAGE = /^!\[([^\]\n]*)\]\(image:([0-9a-fA-F-]{36})(?:\s+"([^"\n]*)")?\)(\{szeroko\})?\s*$/;
export const RICH_PRODUCT = /^\[\[produkt:([0-9a-fA-F-]{36})\]\]\s*$/;

/** The Markdown line of a photo (the inverse of the parser). Quotes and brackets that would break the line are dropped. */
export function imageLine(id: string, alt: string, caption = '', wide = false): string {
  const a = alt.replace(/[\[\]\n]/g, ' ').trim();
  const c = caption.replace(/["\n]/g, ' ').trim();
  return `![${a}](image:${id}${c ? ` "${c}"` : ''})${wide ? '{szeroko}' : ''}`;
}

const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;

export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of source.matchAll(INLINE)) {
    if (m.index! > last) out.push({ text: source.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ text: m[1], bold: true });
    else if (m[2] !== undefined) out.push({ text: m[2], italic: true });
    else out.push(link(m[3], m[4]));
    last = m.index! + m[0].length;
  }
  if (last < source.length) out.push({ text: source.slice(last) });
  return out;
}

function link(text: string, url: string): Inline {
  if (/^\/(?!\/)/.test(url) && !/[\\]/.test(url)) return { text, route: url };
  if (/^(https?:\/\/|mailto:|tel:)/i.test(url)) return { text, href: url };
  return { text: `${text} (${url})` };
}

export function parseRichText(source: string | null | undefined): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { type: 'ul' | 'ol'; items: Inline[][] } | null = null;
  const flushParagraph = () => {
    if (!paragraph.length) return;
    const inlines: Inline[] = [];
    paragraph.forEach((line, i) => {
      if (i > 0) inlines.push({ text: '', br: true });
      inlines.push(...parseInline(line));
    });
    blocks.push({ type: 'p', inlines });
    paragraph = [];
  };
  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };
  let quote: string[] = [];
  const flushQuote = () => {
    if (!quote.length) return;
    const inlines: Inline[] = [];
    quote.forEach((line, i) => {
      if (i > 0) inlines.push({ text: '', br: true });
      inlines.push(...parseInline(line));
    });
    blocks.push({ type: 'quote', inlines });
    quote = [];
  };
  for (const raw of (source ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const quoted = /^>\s?(.*)$/.exec(line);
    const image = RICH_IMAGE.exec(line);
    const product = RICH_PRODUCT.exec(line);
    if (!quoted) flushQuote();
    if (!line.trim()) {
      flushParagraph();
      flushList();
    } else if (quoted) {
      flushParagraph();
      flushList();
      if (quoted[1].trim()) quote.push(quoted[1].trim());
    } else if (image || product) {
      flushParagraph();
      flushList();
      blocks.push(image
        ? { type: 'image', id: image[2].toLowerCase(), alt: image[1].trim(), caption: (image[3] ?? '').trim(), wide: !!image[4] }
        : { type: 'product', id: product![1].toLowerCase() });
    } else if (heading) {
      flushParagraph();
      flushList();
      blocks.push({ type: heading[1].length === 3 ? 'h3' : 'h2', inlines: parseInline(heading[2]) });
    } else if (/^-{3,}$/.test(line.trim())) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'hr' });
    } else if (bullet || numbered) {
      flushParagraph();
      const type = bullet ? 'ul' : 'ol';
      if (!list || list.type !== type) {
        flushList();
        list = { type, items: [] };
      }
      list.items.push(parseInline((bullet ?? numbered)![1]));
    } else if (list && /^\s{2,}\S/.test(raw)) {
      // Indented continuation of the previous list item.
      list.items[list.items.length - 1].push({ text: ' ' }, ...parseInline(line.trim()));
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  flushQuote();
  return blocks;
}

/** Plain text (for meta descriptions and excerpts). */
export function plainText(source: string | null | undefined, max = 300): string {
  const text = (source ?? '')
    .split('\n').filter((l) => !RICH_IMAGE.test(l.trimEnd()) && !RICH_PRODUCT.test(l.trimEnd())).join('\n')
    .replace(/^>\s?/gm, '')
    .replace(/^#{1,3}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*?([^*]+)\*\*?/g, '$1')
    .replace(/^\s*([-*•]|\d+[.)])\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text;
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

function inlinesHtml(inlines: Inline[]): string {
  return inlines.map((i) => {
    if (i.br) return '<br>';
    let t = escapeHtml(i.text);
    if (i.bold) t = `<strong>${t}</strong>`;
    if (i.italic) t = `<em>${t}</em>`;
    if (i.route) return `<a href="${escapeHtml(i.route)}">${t}</a>`;
    if (i.href) return `<a href="${escapeHtml(i.href)}" target="_blank" rel="noopener nofollow">${t}</a>`;
    return t;
  }).join('');
}

/** What photo and product lines show as HTML; without it they are left out. */
export interface RichEmbeds {
  image?: (b: { id: string; alt: string; caption: string; wide: boolean }) => string;
  product?: (id: string) => string;
}

/**
 * The Markdown subset as HTML. Every text is escaped and only the parser's allow-listed links get an href, so the
 * result is safe to insert (product descriptions in the store, the editor in the panel). Photos and product cards
 * appear only through `embeds`, whose output the caller must escape.
 */
export function richTextHtml(source: string | null | undefined, embeds: RichEmbeds = {}): string {
  return parseRichText(source).map((b) => {
    switch (b.type) {
      case 'hr': return '<hr>';
      case 'quote': return `<blockquote>${inlinesHtml(b.inlines)}</blockquote>`;
      case 'image': return embeds.image?.(b) ?? '';
      case 'product': return embeds.product?.(b.id) ?? '';
      case 'ul': case 'ol': return `<${b.type}>${b.items.map((it) => `<li>${inlinesHtml(it)}</li>`).join('')}</${b.type}>`;
      default: return `<${b.type}>${inlinesHtml(b.inlines)}</${b.type}>`;
    }
  }).join('');
}
