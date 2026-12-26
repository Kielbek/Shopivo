import { normalizeTranslation } from '../catalog/product-translations';
import { LANGUAGE_LABELS, cleanPhrases, phraseIssues, languagePreviewUrl, languageTitle, languageUrl, progressPercent, progressText } from './languages';

describe('languages', () => {
  it('keeps only complete phrases, the first of each text', () => {
    expect(cleanPhrases([
      { source: ' Nowości ', target: ' New in ' },
      { source: 'Nowości', target: 'News' },
      { source: 'Wyprzedaż', target: '' },
      { source: '', target: 'Sale' },
    ])).toEqual([{ source: 'Nowości', target: 'New in' }]);
  });

  it('treats blank fields of a product translation as untranslated', () => {
    expect(normalizeTranslation({ name: ' Desk lamp ', description: '  ', seoTitle: null })).toEqual({
      name: 'Desk lamp', description: null, seoTitle: null, seoDescription: null,
    });
  });

  it('names the languages and links the store in them', () => {
    expect(LANGUAGE_LABELS['en']).toBe('angielski');
    expect(languageUrl('sklep.example.pl', 'en')).toBe('https://sklep.example.pl/en');
    expect(languageUrl(null, 'en')).toBeNull();
    expect(languageTitle('de')).toBe('Niemiecki');
    expect(LANGUAGE_LABELS['uk']).toBe('ukraiński');
  });

  it('points the preview link at the store in a language', () => {
    expect(languagePreviewUrl('https://sklep.example.pl/?podglad=abc', 'de')).toBe('https://sklep.example.pl/de?podglad=abc');
    expect(languagePreviewUrl(null, 'de')).toBeNull();
  });

  it('sums up how much is translated', () => {
    const p = { language: 'de', products: 10, productsTranslated: 3, categories: 4, categoriesTranslated: 4, phrases: 0 };
    expect(progressText(p)).toBe('Produkty 3 z 10 · Kategorie 4 z 4');
    expect(progressPercent(p)).toBe(50);
    expect(progressPercent({ ...p, products: 0, productsTranslated: 0, categories: 0, categoriesTranslated: 0 })).toBeNull();
    expect(progressText({ ...p, products: 0, categories: 0 })).toBe('Brak produktów i kategorii do tłumaczenia');
  });
});


describe('template phrase validation', () => {
  it('detects duplicates after whitespace normalization and names the first row', () => {
    const issues = phraseIssues([{ source: 'Twój koszyk', target: 'Cart' }, { source: ' Twój  koszyk ', target: 'Basket' }]);
    expect(issues.get(1)).toContain('wierszu 1');
    expect(issues.size).toBe(1);
  });

  it('allows empty rows but blocks incomplete rows and long translations', () => {
    expect([...phraseIssues([{ source: '', target: '' }, { source: 'X', target: ' ' },
      { source: 'Y', target: 'a'.repeat(1001) }]).keys()]).toEqual([1, 2]);
  });

  it('does not claim the catalogue is ready with a missing item', () => {
    expect(progressPercent({ language: 'de', products: 300, productsTranslated: 299, categories: 0, categoriesTranslated: 0, phrases: 0 })).toBe(99);
  });
});
