import { richTextHtml } from '@shopivo/shared-models';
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
});
