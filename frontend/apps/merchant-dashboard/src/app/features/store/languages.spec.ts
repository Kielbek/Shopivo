import { normalizeTranslation } from '../catalog/product-translations';
import { LANGUAGE_LABELS, cleanPhrases, languageUrl } from './languages.page';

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
  });
});
