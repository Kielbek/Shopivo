import { describe, expect, it } from 'vitest';
import { Translator, compileLocale, loadLocales, splitLanguage } from './i18n';

const locale = compileLocale('en', 'English', {
  'Dodaj do koszyka': 'Add to cart',
  'Szukaj produktów': 'Search products',
  'Strona {} z {}': 'Page {0} of {1}',
  'Rabat ({})': 'Discount ({0})',
  'Rabat ({}) −{}': 'Discount ({0}) −{1}',
  'Koszyk': 'Cart',
}, { 'Dodano do koszyka': 'Added to cart' });

describe('Translator', () => {
  const tr = new Translator(locale, { 'Nowości': 'New in', 'Koszyk': 'Bag' }, '/en');

  it('translates texts and readable attributes, keeps spacing and unknown texts', () => {
    const html = '<button aria-label="Dodaj do koszyka">\n  Dodaj do koszyka\n</button><p>Ręcznie toczony wazon</p><input placeholder="Szukaj produktów">';
    expect(tr.html(html)).toBe('<button aria-label="Add to cart">\n  Add to cart\n</button><p>Ręcznie toczony wazon</p><input placeholder="Search products">');
  });

  it('fills patterns, the most specific first', () => {
    expect(tr.t('Strona 2 z 5')).toBe('Page 2 of 5');
    expect(tr.t('Rabat (LATO) −10,00 zł')).toBe('Discount (LATO) −10,00 zł');
    expect(tr.t('Rabat (LATO)')).toBe('Discount (LATO)');
  });

  it('translates a heading on two lines as one text', () => {
    const t = new Translator(compileLocale('en', 'English', { 'Piękno w prostocie. Pielęgnacja w Twoim rytmie.': 'Beauty in simplicity. Care at your own pace.' }), null, '/en');
    expect(t.html('<h2>Piękno w prostocie.<br/>Pielęgnacja w Twoim rytmie.</h2>')).toBe('<h2>Beauty in simplicity.<br/>Care at your own pace.</h2>');
  });

  it("prefers the merchant's phrases", () => {
    expect(tr.t('Koszyk')).toBe('Bag');
    expect(tr.html('<h2>Nowości</h2>')).toBe('<h2>New in</h2>');
  });

  it('leaves protected line breaks intact and translates headings only once', () => {
    const t = new Translator(locale, { 'Kup teraz': 'Koszyk', 'Koszyk': 'Bag' }, '/en');
    const keep = '<script>"<i>Kup<br>teraz</i>"</script><!--notranslate--><b>Kup<br>teraz</b><!--/notranslate-->';
    expect(t.html(keep + '<h1>Kup<br>teraz</h1>')).toBe(keep + '<h1>Koszyk</h1>');
    expect(t.url('/en#faq')).toBe('/en#faq');
  });

  it('translates Polish dates', () => {
    expect(tr.t('25 grudnia 2026')).toBe('25 December 2026');
  });

  it('prefixes store links only, sets the page language', () => {
    const html = '<html lang="pl"><a href="/koszyk">x</a><a href="/">x</a><a href="/en/konto">x</a><a href="https://x.pl/a">x</a>'
      + '<link href="/_shop/shared.css?v=1"><img src="/media/a.webp"><a href="/produkt/a.pdf">x</a><form action="/szukaj"></form>';
    expect(tr.html(html)).toBe('<html lang="en"><a href="/en/koszyk">x</a><a href="/en">x</a><a href="/en/konto">x</a><a href="https://x.pl/a">x</a>'
      + '<link href="/_shop/shared.css?v=1"><img src="/media/a.webp"><a href="/produkt/a.pdf">x</a><form action="/en/szukaj"></form>');
  });

  it('leaves scripts, styles, marked parts and what a customer typed alone', () => {
    const html = '<script>var a = "Koszyk";</script><style>/* Koszyk */</style><!--notranslate--><a href="/">Polski</a><!--/notranslate-->'
      + '<textarea placeholder="Koszyk">Koszyk</textarea>';
    expect(tr.html(html)).toBe('<script>var a = "Koszyk";</script><style>/* Koszyk */</style><!--notranslate--><a href="/">Polski</a><!--/notranslate-->'
      + '<textarea placeholder="Bag">Koszyk</textarea>');
  });

  it('escapes translations and reads entities', () => {
    const t = new Translator(compileLocale('en', 'English', { 'Kawa & herbata': 'Coffee & tea' }), null, '/en');
    expect(t.html('<p>Kawa &amp; herbata</p>')).toBe('<p>Coffee &amp; tea</p>');
  });

  it('sends the script its messages and the phrases', () => {
    expect(tr.runtime()).toEqual({ 'Dodano do koszyka': 'Added to cart', 'Nowości': 'New in', 'Koszyk': 'Bag' });
  });
});

describe('splitLanguage', () => {
  it('takes a known prefix off the path', () => {
    expect(splitLanguage('/en/koszyk', ['en'])).toEqual({ language: 'en', path: '/koszyk' });
    expect(splitLanguage('/en', ['en'])).toEqual({ language: 'en', path: '/' });
    expect(splitLanguage('/de/koszyk', ['en'])).toEqual({ language: null, path: '/de/koszyk' });
    expect(splitLanguage('/engine', ['en'])).toEqual({ language: null, path: '/engine' });
  });
});

describe('the English locale', () => {
  it('loads from templates/_shared/locales', () => {
    const en = loadLocales().get('en');
    expect(en?.texts.get('Dodaj do koszyka')).toBe('Add to cart');
    expect(Object.keys(en?.runtime ?? {}).length).toBeGreaterThan(50);
  });
});

describe('arrows and counts', () => {
  it('translates a link written with an arrow and the FAQ count', () => {
    const de = loadLocales().get('de')!;
    const t = new Translator(de, {}, '/de');
    expect(t.t('Napisz do nas →')).toBe('Schreiben Sie uns →');
    expect(t.t('Napisz do nas ↗')).toBe('Schreiben Sie uns ↗');
    expect(t.t('2 pytania')).toBe('2 Fragen');
    expect(t.t('Nieznany tekst →')).toBe('Nieznany tekst →');
  });
});

describe('the other locales', () => {
  const all = loadLocales();

  it('has German, Czech, Slovak and Ukrainian with every English text', () => {
    const en = all.get('en')!;
    for (const code of ['de', 'cs', 'sk', 'uk']) {
      const loc = all.get(code);
      expect(loc, code).toBeTruthy();
      expect(loc!.texts.size, code).toBe(en.texts.size);
      expect(Object.keys(loc!.runtime).length, code).toBe(Object.keys(en.runtime).length);
    }
    expect(all.get('de')?.texts.get('Dodaj do koszyka')).toBe('In den Warenkorb');
  });

  it('writes dates the way each language does', () => {
    expect(new Translator(all.get('de')!, {}, '/de').t('12 marca 2026')).toBe('12. März 2026');
    expect(new Translator(all.get('uk')!, {}, '/uk').t('12 marca 2026')).toBe('12 березня 2026');
  });
});
