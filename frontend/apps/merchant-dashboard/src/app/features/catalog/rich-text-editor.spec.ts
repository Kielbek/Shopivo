import { parseRichText, plainText, richTextHtml } from '@shopivo/shared-models';
import { toMarkdown } from './rich-text-editor';

describe('rich text editor', () => {
  const md = (html: string) => {
    const el = document.createElement('div');
    el.innerHTML = html;
    return toMarkdown(el);
  };

  it('turns what the editor produces into the Markdown subset', () => {
    expect(md('<h2>Wymiary</h2><p>Wysokość <b>20 cm</b>, <i>miękki</i></p><ul><li>pluszowy</li><li>do prania</li></ul>'))
      .toBe('## Wymiary\n\nWysokość **20 cm**, *miękki*\n\n- pluszowy\n- do prania');
    expect(md('<ol><li>raz</li><li>dwa</li></ol><p><a href="https://example.com">link</a> <a href="javascript:x">zły</a></p>'))
      .toBe('1. raz\n2. dwa\n\n[link](https://example.com) zły');
    expect(md('Tekst bez akapitu<div>druga linia</div>')).toBe('Tekst bez akapitu\n\ndruga linia');
    // Chrome puts a list started in a paragraph inside it
    expect(md('<p>Cechy:</p><p><ul><li>miękki</li><li>lekki</li></ul></p>')).toBe('Cechy:\n\n- miękki\n- lekki');
  });

  it('round-trips through the store rendering', () => {
    const source = '## Opis\n\nMiękki **pingwin**\n\n- 20 cm\n- 150 g';
    expect(md(richTextHtml(source))).toBe(source);
  });

  const ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
  const PID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c';

  it('parses quotes, photos and product cards of blog posts', () => {
    const blocks = parseRichText(`Wstęp\n\n> Pierwsza linia\n> druga **ważna**\n\n![Miś w czapce](image:${ID} "Fot. sklep"){szeroko}\n\n[[produkt:${PID}]]\n\n![zły](image:nie-uuid)`);
    expect(blocks.map((b) => b.type)).toEqual(['p', 'quote', 'image', 'product', 'p']);
    expect(blocks[2]).toEqual({ type: 'image', id: ID, alt: 'Miś w czapce', caption: 'Fot. sklep', wide: true });
    expect(blocks[3]).toEqual({ type: 'product', id: PID });
    expect(plainText(`![a](image:${ID})\n\n> cytat\n\n[[produkt:${PID}]]\n\ntekst`)).toBe('cytat tekst');
    // Without embeds photos and products are left out (product descriptions); quotes stay escaped
    expect(richTextHtml(`> <b>x</b>\n\n![a](image:${ID})`)).toBe('<blockquote>&lt;b&gt;x&lt;/b&gt;</blockquote>');
  });

  it('turns photos, product cards and quotes back into Markdown', () => {
    expect(md(`<p>Tekst</p><figure data-img="${ID}" data-alt="Miś [mały]" data-caption='Podpis "x"' data-wide="1"><img src="x"><figcaption>Podpis</figcaption></figure>`
      + `<div data-product="${PID}"><b>Miś</b></div><blockquote>Mądre słowa<br>autor</blockquote><blockquote><p>raz</p><p>dwa</p></blockquote>`))
      .toBe(`Tekst\n\n![Miś  mały](image:${ID} "Podpis  x"){szeroko}\n\n[[produkt:${PID}]]\n\n> Mądre słowa\n> autor\n\n> raz\n> dwa`);
    const source = `## Tytuł\n\n> Cytat\n\n![Opis](image:${ID})\n\n[[produkt:${PID}]]\n\nKoniec`;
    const html = richTextHtml(source, {
      image: (b) => `<figure data-img="${b.id}" data-alt="${b.alt}" data-caption="${b.caption}" data-wide=""></figure>`,
      product: (id) => `<div data-product="${id}"></div>`,
    });
    expect(md(html)).toBe(source);
  });
});
