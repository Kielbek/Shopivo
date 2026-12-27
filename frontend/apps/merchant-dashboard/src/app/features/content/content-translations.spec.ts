import { describe, expect, it } from 'vitest';
import { missingTitle, normalizeContentTranslation } from './content-translations';

describe('content translations', () => {
  it('keeps blank fields as null, trimmed', () => {
    expect(normalizeContentTranslation({ title: '  AGB ', excerpt: ' ', body: '## Allgemeines\n', seoTitle: '', seoDescription: null }))
      .toEqual({ title: 'AGB', excerpt: null, body: '## Allgemeines', seoTitle: null, seoDescription: null });
  });

  it('asks for a title when other fields are filled', () => {
    expect(missingTitle(normalizeContentTranslation({ body: 'Text' }))).toBe(true);
    expect(missingTitle(normalizeContentTranslation({ title: 'AGB', body: 'Text' }))).toBe(false);
    // Nothing filled: the page simply stays Polish in that language
    expect(missingTitle(normalizeContentTranslation({}))).toBe(false);
  });
});
