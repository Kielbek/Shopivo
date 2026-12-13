import { CampaignAudience } from '@shopivo/api-client';

/** One piece of a line in the e-mail: plain, bold, or a link. Mirrors the server's formatting of the body. */
export interface Segment {
  text: string;
  bold: boolean;
  href: string | null;
}

/** `**bold**` and `[text](address)` — the only formatting a campaign body has. */
const MARKUP = /\*\*(.+?)\*\*|\[([^\]\n]{1,200})\]\(([^)\s]{1,500})\)/g;

/** A store page (`/…`) or a secure address (`https://…`), as the server accepts. */
export function validLink(url: string): boolean {
  return url.length <= 500 && ((url.startsWith('/') && !url.startsWith('//')) || url.toLowerCase().startsWith('https://'));
}

/** Blank lines split paragraphs; single line breaks stay inside a paragraph (as the e-mail renders it). */
export function paragraphs(body: string): string[][] {
  return body.split(/\n\s*\n/).map((p) => p.split('\n').map((l) => l.trim()).filter(Boolean)).filter((p) => p.length);
}

export function segments(line: string): Segment[] {
  const out: Segment[] = [];
  let at = 0;
  for (const m of line.matchAll(MARKUP)) {
    const start = m.index ?? 0;
    if (start > at) out.push({ text: line.slice(at, start), bold: false, href: null });
    if (m[1] !== undefined) out.push({ text: m[1], bold: true, href: null });
    else if (validLink(m[3])) out.push({ text: m[2], bold: false, href: m[3] });
    else out.push({ text: m[0], bold: false, href: null });
    at = start + m[0].length;
  }
  if (at < line.length) out.push({ text: line.slice(at), bold: false, href: null });
  return out;
}

/** Paragraphs → lines → segments. */
export function formatted(body: string): Segment[][][] {
  return paragraphs(body).map((p) => p.map(segments));
}

/** The first link in the body the server would refuse, as a message to show next to the text. */
export function bodyLinkError(body: string): string | null {
  for (const m of body.matchAll(MARKUP)) {
    if (m[3] !== undefined && !validLink(m[3])) return `Link „${m[2]}” musi prowadzić do strony sklepu (/…) albo zaczynać się od https://`;
  }
  return null;
}

/** Spots a template left for the merchant to fill in: «…». */
export const PLACEHOLDER = /«[^»]*»/g;

export function placeholders(...texts: string[]): number {
  return texts.reduce((n, t) => n + (t.match(PLACEHOLDER)?.length ?? 0), 0);
}

/** Text without the markup, for the inbox snippet and word count. */
export function plain(body: string): string {
  return body.replace(MARKUP, (_m, bold?: string, text?: string) => bold ?? text ?? '');
}

/** "1 subskrybent", "3 subskrybentów"… as Polish counts it. */
export function subscribersLabel(n: number): string {
  const tens = n % 100;
  const ones = n % 10;
  if (n === 1) return '1 subskrybent';
  if (ones >= 2 && ones <= 4 && (tens < 12 || tens > 14)) return `${n} subskrybenci`;
  return `${n} subskrybentów`;
}

export const AUDIENCE: Record<CampaignAudience, { label: string; description: string }> = {
  ALL: { label: 'Wszyscy subskrybenci', description: 'Każdy, kto potwierdził zapis' },
  CUSTOMERS: { label: 'Klienci', description: 'Złożyli co najmniej jedno zamówienie' },
  NON_CUSTOMERS: { label: 'Jeszcze nie kupili', description: 'Zapisani, bez żadnego zamówienia' },
  CATEGORY_BUYERS: { label: 'Kupili z kategorii', description: 'Zamówili produkt z wybranej kategorii' },
};

export interface CampaignTemplate {
  key: string;
  label: string;
  description: string;
  icon: 'pages' | 'sparkles' | 'discount' | 'legal';
  subject: string;
  heading: string;
  body: string;
  buttonLabel: string;
  buttonUrl: string;
}

/**
 * Starting points with the usual structure. Anything specific to the store is left as «…» for the merchant to write —
 * the panel does not send a campaign that still has one.
 */
export const TEMPLATES: CampaignTemplate[] = [
  { key: 'blank', label: 'Pusta', description: 'Zacznij od zera', icon: 'pages', subject: '', heading: '', body: '', buttonLabel: '', buttonUrl: '' },
  {
    key: 'new', label: 'Nowości', description: 'Nowe produkty w sklepie', icon: 'sparkles',
    subject: 'Nowości w sklepie', heading: 'Właśnie dotarły nowości',
    body: 'Dzień dobry,\n\nw sklepie pojawiły się nowe produkty. «Napisz w 1–2 zdaniach, co nowego i dla kogo.»\n\n'
      + 'Poniżej kilka z nich — resztę znajdziesz w sklepie.',
    buttonLabel: 'Zobacz nowości', buttonUrl: '/produkty',
  },
  {
    key: 'sale', label: 'Promocja', description: 'Produkty w obniżonych cenach', icon: 'discount',
    subject: '«Czego dotyczy promocja» — sprawdź ceny', heading: 'Promocja w sklepie',
    body: 'Dzień dobry,\n\n«Napisz, czego dotyczy promocja i do kiedy trwa.»\n\n'
      + 'Wszystkie produkty w promocji znajdziesz pod przyciskiem poniżej.',
    buttonLabel: 'Zobacz promocje', buttonUrl: '/produkty?promocje=tak',
  },
  {
    key: 'guide', label: 'Poradnik', description: 'Wskazówki i artykuł z bloga', icon: 'legal',
    subject: '«Temat poradnika»', heading: '«Tytuł poradnika»',
    body: 'Dzień dobry,\n\n«Jedno zdanie wstępu: jaki problem rozwiązuje ten poradnik.»\n\n'
      + '**1. «Pierwsza wskazówka»**\n«Krótkie wyjaśnienie.»\n\n**2. «Druga wskazówka»**\n«Krótkie wyjaśnienie.»\n\n'
      + 'Więcej przeczytasz na naszym blogu.',
    buttonLabel: 'Czytaj na blogu', buttonUrl: '/blog',
  },
];
