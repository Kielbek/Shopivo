import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { templatesDir } from './template-package';

/**
 * A store in another language (/en/…): the page is rendered from the same Polish templates and its texts are swapped
 * for the language's (templates/_shared/locales/<code>.json), the merchant's own phrases first (Ustawienia → Języki).
 * Products and categories come translated from the API already. Internal links get the language prefix.
 */
export interface Locale {
  language: string;
  name: string;
  texts: Map<string, string>;
  /** Texts with values in them ("Strona {} z {}" → "Page {0} of {1}"). */
  patterns: { re: RegExp; out: string }[];
  /** Messages of the shop script (toasts, form errors, the cookie banner, the API's errors), sent with the page. */
  runtime: Record<string, string>;
}

/** Languages a store may add, by code: their own names (the switch shows them untranslated). */
export const LANGUAGE_NAMES: Record<string, string> = { pl: 'Polski', en: 'English', de: 'Deutsch', cs: 'Čeština', sk: 'Slovenčina', uk: 'Українська' };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ARROW_AFTER = /^(.*\S)\s*([→↗↘›»]+)$/;
const ARROW_BEFORE = /^([←‹«]+)\s*(\S.*)$/;

export function compileLocale(language: string, name: string, texts: Record<string, string>, runtime: Record<string, string> = {}): Locale {
  const plain = new Map<string, string>();
  const patterns: Locale['patterns'] = [];
  for (const [pl, out] of Object.entries(texts)) {
    if (pl.includes('{}')) {
      const re = new RegExp('^' + pl.split('{}').map(escapeRe).join('(.+?)') + '$');
      patterns.push({ re, out });
    } else {
      plain.set(pl, out);
    }
  }
  // the most specific first: more fixed text before less ("Rabat ({}) −{}" before "Rabat ({})")
  patterns.sort((a, b) => b.re.source.replace(/\(\.\+\?\)/g, '').length - a.re.source.replace(/\(\.\+\?\)/g, '').length);
  return { language, name, texts: plain, patterns, runtime };
}

/** The languages the templates are translated into, by code. */
export function loadLocales(root: string | null = templatesDir()): Map<string, Locale> {
  const out = new Map<string, Locale>();
  const dir = root ? join(root, '_shared', 'locales') : '';
  if (!dir || !existsSync(dir)) return out;
  for (const file of readdirSync(dir)) {
    if (!/^[a-z]{2}\.json$/.test(file)) continue;
    const data = JSON.parse(readFileSync(join(dir, file), 'utf8')) as { language: string; name: string; texts: Record<string, string>; runtime?: Record<string, string> };
    out.set(data.language, compileLocale(data.language, data.name, data.texts, data.runtime));
  }
  return out;
}

/** Month names as they follow a day ("12 March", "12. März", "12. března"), and how a day and month are written. */
const MONTHS: Record<string, string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  cs: ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'],
  sk: ['januára', 'februára', 'marca', 'apríla', 'mája', 'júna', 'júla', 'augusta', 'septembra', 'októbra', 'novembra', 'decembra'],
  uk: ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'],
};
const DAY_DOT = new Set(['de', 'cs', 'sk']);
const PL_MONTHS = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const DATE_RE = new RegExp(`\\b(\\d{1,2}) (${PL_MONTHS.join('|')})( \\d{4})?`, 'g');
const DATE_RE_ONE = new RegExp(DATE_RE.source);

const decode = (s: string) => s.replace(/&nbsp;/g, '\u00a0').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const encode = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Translates single texts (titles, messages): the merchant's phrase, the template's translation, or the text itself. */
export class Translator {
  private readonly phrases: Map<string, string>;

  constructor(readonly locale: Locale, phrases: Record<string, string> | null | undefined, readonly prefix: string) {
    this.phrases = new Map(Object.entries(phrases ?? {}).map(([k, v]) => [k.replace(/\s+/g, ' ').trim(), v]));
  }

  /** A plain (decoded) text, or null when there is no translation. */
  lookup(text: string): string | null {
    const key = text.replace(/[\s\u00a0]+/g, ' ').trim();
    if (!key) return null;
    const own = this.phrases.get(key) ?? this.locale.texts.get(key);
    if (own !== undefined) return own;
    for (const p of this.locale.patterns) {
      const m = p.re.exec(key);
      if (m) return p.out.replace(/\{(\d)\}/g, (_, i: string) => this.lookup(m[Number(i) + 1]) ?? m[Number(i) + 1]);
    }
    const months = MONTHS[this.locale.language];
    if (months && DATE_RE_ONE.test(key)) {
      const dot = DAY_DOT.has(this.locale.language) ? '.' : '';
      return key.replace(DATE_RE, (_, d: string, m: string, y: string | undefined) => `${d}${dot} ${months[PL_MONTHS.indexOf(m)]}${y ?? ''}`);
    }
    // a link written with an arrow ("Napisz do nas →", "← Wróć"): the words are translated, the arrow stays
    const after = ARROW_AFTER.exec(key);
    const words = after ? after[1] : ARROW_BEFORE.exec(key)?.[2];
    if (words) {
      const inner = this.lookup(words);
      if (inner !== null) return key.replace(words, inner);
    }
    return null;
  }

  /** What the shop script needs: its own messages and the merchant's phrases. */
  runtime(): Record<string, string> {
    return { ...this.locale.runtime, ...Object.fromEntries(this.phrases) };
  }

  t(text: string): string {
    return this.lookup(text) ?? text;
  }

  /** An internal page path with the language prefix ("/koszyk" → "/en/koszyk"); anything else as it is. */
  url(path: string): string {
    if (!/^\/(?!\/)/.test(path) || NOT_PAGES.test(path) || path === this.prefix || path.startsWith(this.prefix + '/') || path.startsWith(this.prefix + '?') || path.startsWith(this.prefix + '#')) return path;
    return path === '/' ? this.prefix : this.prefix + path;
  }

  /** The whole page: texts and readable attributes translated, internal links prefixed, <html lang> set. */
  html(html: string): string {
    return this.tokens(html);
  }

  /**
   * A heading written on two lines ("Piękno w prostocie.<br/>Pielęgnacja w Twoim rytmie.") is one text: translated as a
   * whole, the line break kept after the same share of words.
   */
  private heading(a: string, br: string, b: string): string {
    const source = decode(a + ' ' + b);
    const whole = this.lookup(source);
    if (whole === null) return this.text(a) + br + this.text(b);
    const words = whole.split(' ');
    if (words.length < 2) return encode(whole);
    const share = decode(a).trim().split(/\s+/).length / source.trim().split(/\s+/).length;
    const at = Math.min(words.length - 1, Math.max(1, Math.round(words.length * share)));
    return encode(words.slice(0, at).join(' ')) + br + encode(words.slice(at).join(' '));
  }

  private tokens(html: string): string {
    return html.replace(TOKENS, (token: string, keep: string | undefined, tag: string | undefined, first?: string, br?: string, last?: string) => {
      // a textarea: its attributes (placeholder) translated, the customer's own text kept
      if (keep !== undefined) return token.startsWith('<textarea') ? token.replace(/^<textarea\b[^>]*>/, (open) => this.tag(open)) : token;
      if (tag !== undefined) return this.tag(tag);
      if (first && br && last) return this.heading(first, br, last);
      return this.text(token);
    });
  }

  private text(raw: string): string {
    if (!/[A-Za-zÀ-ž]/.test(raw)) return raw;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw)!;
    const found = this.lookup(decode(m[2]));
    return found === null ? raw : m[1] + encode(found) + m[3];
  }

  private tag(tag: string): string {
    let out = tag.replace(ATTRS, (all: string, name: string, value: string) => {
      const found = /[A-Za-zÀ-ž]/.test(value) ? this.lookup(decode(value)) : null;
      return found === null ? all : ` ${name}="${encode(found)}"`;
    });
    out = out.replace(LINKS, (all: string, name: string, value: string) => {
      const prefixed = this.url(decode(value));
      return prefixed === decode(value) ? all : ` ${name}="${encode(prefixed)}"`;
    });
    if (/^<html\b/i.test(out)) out = out.replace(/\slang="[^"]*"/, ` lang="${this.locale.language}"`);
    return out;
  }
}

/** Kept as they are: marked parts (the language switch), scripts, styles, comments, a textarea's own text. */
const TOKENS = /(<!--notranslate-->[\s\S]*?<!--\/notranslate-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->|<textarea\b[^>]*>[\s\S]*?<\/textarea>)|(<[^>]+>)|([^<]+)(<br\s*\/?>)([^<]+)|[^<]+/g;
const ATTRS = /\s(placeholder|aria-label|title|alt|data-busy-label|data-on|data-off|data-done|data-aria-on|data-aria-off|data-label|data-default-label|data-submit-label|data-shop-cart-label|data-shop-fav-label)="([^"]*)"/g;
const LINKS = /\s(href|action|data-then)="([^"]*)"/g;
/** Not store pages: files, the API, the engine's own endpoints. */
const NOT_PAGES = /^\/(_shop|_t|api|media|uploads|assets|favicon|robots|sitemap)\b|\.[a-z0-9]{1,8}(\?|#|$)/i;

/** "/en/koszyk" → { language: "en", path: "/koszyk" }; a path without a known prefix → language null. */
export function splitLanguage(path: string, languages: Iterable<string>): { language: string | null; path: string } {
  const m = /^\/([a-z]{2})(\/.*)?$/.exec(path);
  if (m && [...languages].includes(m[1])) return { language: m[1], path: m[2] || '/' };
  return { language: null, path };
}
