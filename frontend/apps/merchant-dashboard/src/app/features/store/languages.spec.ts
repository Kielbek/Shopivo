import { normalizeTranslation } from '../catalog/product-translations';
import { LANGUAGE_LABELS, cleanPhrases, languagePreviewUrl, languageTitle, languageUrl, progressPercent, progressText } from './languages';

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
