import type { StorePhrase, TranslationProgress } from '@shopivo/api-client';

/** Names of the languages a store can sell in, as the panel shows them (in Polish, lower case as in a sentence). */
export const LANGUAGE_LABELS: Record<string, string> = {
  pl: 'polski', en: 'angielski', de: 'niemiecki', cs: 'czeski', sk: 'słowacki', uk: 'ukraiński',
};

/** Names in the language itself, as customers see them in the store's language switch. */
export const NATIVE_NAMES: Record<string, string> = {
  pl: 'Polski', en: 'English', de: 'Deutsch', cs: 'Čeština', sk: 'Slovenčina', uk: 'Українська',
};

/** The name as a heading: "Niemiecki". */
export function languageTitle(code: string): string {
  const l = LANGUAGE_LABELS[code] ?? code;
  return l.charAt(0).toUpperCase() + l.slice(1);
}

/** The phrases worth saving: both sides filled, the first of each source kept. */
export function cleanPhrases(rows: StorePhrase[]): StorePhrase[] {
  const seen = new Set<string>();
  const out: StorePhrase[] = [];
  for (const r of rows) {
    const source = phraseKey(r.source);
    const target = r.target.trim();
    if (!source || !target || seen.has(source)) continue;
    seen.add(source);
    out.push({ source, target });
  }
  return out;
}

/** "https://sklep.pl/de": the store in a language. */
export function languageUrl(host: string | null | undefined, language: string): string | null {
  return host ? `https://${host}/${language}` : null;
}

/** The preview link (with its token) pointed at the store's home page in a language. */
export function languagePreviewUrl(previewLink: string | null | undefined, language: string): string | null {
  if (!previewLink) return null;
  const url = new URL(previewLink);
  url.pathname = `/${language}`;
  return url.toString();
}

/** Percentage of the catalogue translated (products and categories together); null with nothing to translate. */
export function progressPercent(p: TranslationProgress | null | undefined): number | null {
  if (!p) return null;
  const total = p.products + p.categories;
  if (!total) return null;
  const done = p.productsTranslated + p.categoriesTranslated;
  return done >= total ? 100 : Math.min(99, Math.round((done / total) * 100));
}

/** "Produkty 3 z 10 · Kategorie 2 z 4". */
export function progressText(p: TranslationProgress): string {
  const parts: string[] = [];
  if (p.products) parts.push(`Produkty ${p.productsTranslated} z ${p.products}`);
  if (p.categories) parts.push(`Kategorie ${p.categoriesTranslated} z ${p.categories}`);
  return parts.length ? parts.join(' · ') : 'Brak produktów i kategorii do tłumaczenia';
}

export function phraseKey(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function phraseIssues(rows: StorePhrase[]): Map<number, string> {
  const issues = new Map<number, string>();
  const first = new Map<string, number>();
  rows.forEach((row, i) => {
    const source = phraseKey(row.source);
    const target = row.target.trim();
    if (!source && !target) return;
    if (!source || !target) issues.set(i, source ? 'Dodaj tłumaczenie.' : 'Dodaj polski tekst.');
    if (source.length > 500 || target.length > 1000) issues.set(i, 'Limit to 500 znaków źródła i 1000 tłumaczenia.');
    if (!source) return;
    const previous = first.get(source);
    if (previous !== undefined) issues.set(i, `Ten tekst jest już w wierszu ${previous + 1}.`);
    else first.set(source, i);
  });
  return issues;
}
