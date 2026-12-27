import { ChangeDetectionStrategy, Component, ElementRef, ViewEncapsulation, afterNextRender, computed, effect, input, output, signal, untracked, viewChild } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { imageLine, richTextHtml } from '@shopivo/shared-models';
import { SelectComponent, SelectOption, icons } from '@shopivo/shared-ui';

type BlockStyle = 'p' | 'h2' | 'h3' | 'blockquote';

/** What the photos and product cards of a blog post show in the editor. `null` product: not in the catalogue any more. */
export interface EditorEmbeds {
  images: Record<string, { url: string; alt: string | null }>;
  products: Record<string, { name: string; price: string; thumbnailUrl: string | null; hidden?: boolean } | null>;
}

/** A photo placed in the text (what its Markdown line holds). */
export interface EmbeddedImage { id: string; alt: string; caption: string; wide: boolean; }

/**
 * Formatted text editor (product descriptions): paragraphs, headings, bold, italic, lists and links, edited like in a
 * word processor. It stores the same small Markdown subset as pages and blog posts — the store renders it escaped, so
 * nothing pasted can inject markup. Pasted text arrives without formatting.
 */
@Component({
  selector: 'sv-rich-text-editor',
  imports: [LucideDynamicIcon, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The content is set with innerHTML: emulated encapsulation would not reach it (the rules are scoped by .sv-rich)
  encapsulation: ViewEncapsulation.None,
  host: { class: 'block' },
  template: `
    <div class="overflow-clip rounded-[10px] border border-line-strong bg-card transition-[border-color,box-shadow] focus-within:border-ink focus-within:shadow-[0_0_0_3px_rgba(15,18,16,0.08)]"
      [class.opacity-60]="disabled()">
      <div class="flex flex-wrap items-center gap-0.5 border-b border-line px-1.5 py-1" [class]="long() ? 'sticky top-0 z-[2] bg-[#F7F8F6]' : 'bg-canvas/60'" role="toolbar" aria-label="Formatowanie tekstu">
        <span class="block w-[124px] [&_button.sv-input]:!border-transparent [&_button.sv-input]:!bg-transparent [&_button.sv-input]:!shadow-none [&_button.sv-input:hover]:!bg-hover"
          (mousedown)="remember()" (focusin)="remember()">
          <sv-select size="sm" ariaLabel="Styl akapitu" [options]="styleOptions()" [value]="block()" [disabled]="disabled()"
            (valueChange)="$event && setBlock($any($event))" />
        </span>
        <span class="mx-1 h-5 w-px bg-line" aria-hidden="true"></span>
        @for (t of tools; track t.cmd) {
          @if ((!t.longOnly || long()) && (!t.blogOnly || embeds())) {
          <button type="button" class="grid size-8 place-items-center rounded-[6px] text-ink-soft hover:bg-hover hover:text-ink disabled:opacity-40"
            [class.bg-hover]="active()[t.cmd]" [class.text-ink]="active()[t.cmd]" [attr.aria-pressed]="active()[t.cmd] ?? false"
            [attr.aria-label]="t.label" [title]="t.label" [disabled]="disabled()" (mousedown)="$event.preventDefault()" (click)="run(t.cmd)">
            @if (t.text) {<span class="text-[14px]" [class]="t.css">{{ t.text }}</span>} @else {<svg [lucideIcon]="icons[t.icon!]" [size]="16" />}
          </button>
          @if (t.sep) {<span class="mx-1 h-5 w-px bg-line" aria-hidden="true"></span>}
          }
        }
      </div>
      @if (linking()) {
        <div class="flex items-center gap-2 border-b border-line px-2 py-1.5">
          <input #linkInput class="sv-input !h-8 flex-1 !text-[13px]" placeholder="https://… albo /produkty" aria-label="Adres linku"
            (keydown.enter)="$event.preventDefault(); addLink(linkInput.value)" (keydown.escape)="linking.set(false)" />
          <button type="button" class="h-8 rounded-[8px] bg-ink px-3 text-[12.5px] font-semibold text-card" (click)="addLink(linkInput.value)">Wstaw</button>
          <button type="button" class="h-8 rounded-[8px] px-2 text-[12.5px] text-ink-soft hover:bg-hover" (click)="linking.set(false)">Anuluj</button>
        </div>
      }
      <div #area class="sv-rich overflow-y-auto text-ink outline-none" [class]="long() ? 'min-h-[460px] px-6 py-5 text-[15px] leading-[1.7]' : 'max-h-[520px] min-h-[180px] px-3.5 py-3 text-[14px] leading-[1.6]'"
        role="textbox" aria-multiline="true" [attr.aria-label]="label()" [attr.contenteditable]="!disabled()" [attr.data-placeholder]="placeholder()"
        (input)="changed()" (keyup)="refresh()" (mouseup)="refresh()" (focus)="refresh()" (paste)="paste($event)" (click)="embedClick($event)"></div>
    </div>
  `,
  styles: `
    .sv-rich:empty::before { content: attr(data-placeholder); color: var(--color-ink-muted); pointer-events: none; }
    .sv-rich :is(h2) { margin: 0.9em 0 0.35em; font-size: 18px; font-weight: 600; line-height: 1.3; }
    .sv-rich :is(h3) { margin: 0.8em 0 0.3em; font-size: 15.5px; font-weight: 600; }
    .sv-rich :is(p) { margin: 0 0 0.7em; }
    .sv-rich :is(ul, ol) { margin: 0 0 0.7em; padding-left: 1.4em; }
    .sv-rich ul { list-style: disc; }
    .sv-rich ol { list-style: decimal; }
    .sv-rich a { color: var(--color-primary-strong); text-decoration: underline; }
    .sv-rich hr { margin: 1.2em 0; border: 0; border-top: 1px solid var(--color-line-strong); }
    .sv-rich > :first-child { margin-top: 0; }
    .sv-rich blockquote { margin: 1em 0; border-left: 3px solid var(--color-ink); padding: 0.15em 0 0.15em 1em; font-size: 1.08em; font-style: italic; color: var(--color-ink-soft); }
    .sv-rich :is(.sv-fig, .sv-prod) { position: relative; margin: 1.1em 0; user-select: none; }
    .sv-rich .sv-fig img { display: block; width: 100%; max-height: 460px; object-fit: contain; border-radius: 10px; background: var(--color-canvas); }
    .sv-rich .sv-fig[data-wide="1"] img { max-height: 520px; object-fit: cover; }
    .sv-rich .sv-fig figcaption { margin-top: 0.45em; font-size: 13px; color: var(--color-ink-soft); text-align: center; }
    .sv-rich .sv-fig figcaption.is-empty { color: var(--color-ink-muted); font-style: italic; }
    .sv-rich .sv-missing { display: grid; place-items: center; height: 140px; border: 1px dashed var(--color-line-strong); border-radius: 10px; color: var(--color-ink-muted); font-size: 13px; }
    .sv-rich .sv-prod { display: flex; align-items: center; gap: 12px; border: 1px solid var(--color-line-strong); border-radius: 12px; padding: 10px 12px; padding-right: 150px; background: var(--color-card); }
    .sv-rich .sv-prod img, .sv-rich .sv-prod .sv-ph { width: 52px; height: 52px; flex: none; border-radius: 8px; object-fit: cover; background: var(--color-canvas); }
    .sv-rich .sv-prod b { display: block; font-size: 14px; font-weight: 600; line-height: 1.3; }
    .sv-rich .sv-prod small { display: block; font-size: 12.5px; color: var(--color-ink-muted); }
    .sv-rich .sv-tools { position: absolute; top: 8px; right: 8px; display: flex; gap: 4px; }
    .sv-rich .sv-prod .sv-tools { top: 50%; transform: translateY(-50%); }
    .sv-rich .sv-tools button { height: 28px; padding: 0 9px; border-radius: 7px; background: rgba(255,255,255,0.94); border: 1px solid var(--color-line-strong); font-size: 12px; font-weight: 500; color: var(--color-ink); box-shadow: 0 1px 2px rgba(0,0,0,0.06); cursor: pointer; }
    .sv-rich .sv-tools button:hover { background: var(--color-card); border-color: var(--color-ink-muted); }
    .sv-rich .sv-tools button:focus-visible { outline: 2px solid var(--color-ink); outline-offset: 1px; }
    .sv-rich .sv-tools button[aria-pressed="true"] { background: var(--color-ink); color: #fff; border-color: var(--color-ink); }
    .sv-rich .sv-tools .sv-danger { color: var(--color-danger-ink); }
    .sv-rich mark.sv-fill { background: #FFF1C2; color: #6B4E00; border-radius: 4px; padding: 1px 3px; box-shadow: inset 0 -1px 0 #E8C25A; }
    .sv-rich mark.sv-fill.is-done { background: none; color: inherit; padding: 0; box-shadow: none; }
  `,
})
export class RichTextEditorComponent {
  readonly value = input('');
  readonly valueChange = output<string>();
  readonly disabled = input(false);
  readonly label = input('Opis');
  readonly placeholder = input('');
  /** Blog posts: photos, product cards and quotes in the text. */
  readonly embeds = input<EditorEmbeds | null>(null);
  /** The merchant wants to add a photo / a product card where the caret is (the page picks it, then calls insert…). */
  readonly imageRequested = output<void>();
  readonly productRequested = output<void>();
  /** "Edytuj" on a photo in the text: the page asks for its description and caption, then calls `updateImage`. */
  readonly imageEdit = output<EmbeddedImage>();

  protected readonly icons = icons;
  /** Long documents (pages, blog posts): a taller writing area that grows with the text, and a divider tool. */
  readonly long = input(false);
  /** Marks the "[Uzupełnij: …]" fields of a page template in the text, so they are easy to spot and replace. */
  readonly fields = input(false);
  protected readonly tools: { cmd: string; label: string; icon?: 'list' | 'listOrdered' | 'link' | 'eraser' | 'minus' | 'image' | 'tag' | 'quote';
    text?: string; css?: string; sep?: boolean; longOnly?: boolean; blogOnly?: boolean }[] = [
    { cmd: 'bold', label: 'Pogrubienie (Ctrl+B)', text: 'B', css: 'font-bold' },
    { cmd: 'italic', label: 'Kursywa (Ctrl+I)', text: 'I', css: 'italic font-serif', sep: true },
    { cmd: 'insertUnorderedList', label: 'Lista punktowana', icon: 'list' },
    { cmd: 'insertOrderedList', label: 'Lista numerowana', icon: 'listOrdered', sep: true },
    { cmd: 'link', label: 'Link', icon: 'link' },
    { cmd: 'insertHorizontalRule', label: 'Linia oddzielająca', icon: 'minus', longOnly: true },
    { cmd: 'removeFormat', label: 'Usuń formatowanie', icon: 'eraser' },
    { cmd: 'quote', label: 'Cytat', icon: 'quote', blogOnly: true },
    { cmd: 'image', label: 'Wstaw zdjęcie', icon: 'image', blogOnly: true },
    { cmd: 'product', label: 'Wstaw kartę produktu', icon: 'tag', blogOnly: true },
  ];
  protected readonly block = signal<BlockStyle>('p');
  protected readonly styleOptions = computed<SelectOption[]>(() => [{ value: 'p', label: 'Akapit' }, { value: 'h2', label: 'Nagłówek' },
    { value: 'h3', label: 'Podtytuł' }, ...(this.embeds() ? [{ value: 'blockquote', label: 'Cytat' }] : [])]);
  protected readonly active = signal<Record<string, boolean>>({});
  protected readonly linking = signal(false);
  private readonly area = viewChild.required<ElementRef<HTMLDivElement>>('area');
  /** The Markdown last sent out (an echo of it must not reset the caret). */
  private emitted: string | null = null;
  private range: Range | null = null;

  constructor() {
    afterNextRender(() => {
      // Enter starts a new paragraph (not a <div>)
      try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* old browsers */ }
      this.render(this.value());
    });
    effect(() => {
      const v = this.value();
      untracked(() => {
        if (v !== this.emitted) this.render(v);
      });
    });
    // Photos and products load after the text: fill the placed blocks in without re-rendering (the caret stays)
    effect(() => {
      this.embeds();
      untracked(() => this.hydrate());
    });
  }

  private render(markdown: string): void {
    const el = this.area()?.nativeElement;
    if (!el) return;
    el.innerHTML = this.html(markdown);
    this.emitted = markdown;
    this.hydrate();
    if (this.fields()) markFields(el);
  }

  /** Selects the n-th field still to fill in (counted in the text's order) and scrolls to it. */
  focusField(n: number): void {
    const el = this.area()?.nativeElement;
    if (!el) return;
    const mark = [...el.querySelectorAll<HTMLElement>('mark.sv-fill')].filter((m) => FIELD_TEST.test(m.textContent ?? ''))[n];
    if (!mark) return;
    el.focus({ preventScroll: true });
    mark.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const range = document.createRange();
    range.selectNodeContents(mark);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    this.refresh();
  }

  /** The Markdown as editor HTML: photos and products become empty, non-editable shells that `hydrate` fills. */
  private html(markdown: string): string {
    if (!this.embeds()) return richTextHtml(markdown);
    const attr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    return richTextHtml(markdown, {
      image: (b) => `<figure class="sv-fig" contenteditable="false" data-img="${attr(b.id)}" data-alt="${attr(b.alt)}" data-caption="${attr(b.caption)}" data-wide="${b.wide ? '1' : ''}"></figure>`,
      product: (id) => `<div class="sv-prod" contenteditable="false" data-product="${attr(id)}"></div>`,
    });
  }

  /** Builds the inside of the photo and product blocks (with DOM APIs: no markup from data). */
  private hydrate(): void {
    const el = this.area()?.nativeElement;
    const embeds = this.embeds();
    if (!el || !embeds) return;
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, text?: string) => {
      const n = Object.assign(document.createElement(tag), props);
      if (text !== undefined) n.textContent = text;
      return n;
    };
    const tool = (act: string, label: string, aria: string, extra: Record<string, string> = {}) => {
      const b = make('button', { type: 'button' }, label);
      b.dataset['act'] = act;
      b.setAttribute('aria-label', aria);
      b.title = aria;
      for (const [k, v] of Object.entries(extra)) b.setAttribute(k, v);
      if (act === 'remove') b.className = 'sv-danger';
      return b;
    };
    for (const fig of el.querySelectorAll<HTMLElement>('figure[data-img]')) {
      const img = embeds.images[fig.dataset['img'] ?? ''];
      const wide = fig.dataset['wide'] === '1';
      const caption = fig.dataset['caption'] ?? '';
      const tools = make('div', { className: 'sv-tools' });
      tools.append(tool('edit', 'Opis i podpis', 'Edytuj opis i podpis zdjęcia'), tool('wide', 'Szeroko', 'Zdjęcie na całą szerokość', { 'aria-pressed': String(wide) }),
        tool('up', '↑', 'Przesuń wyżej'), tool('down', '↓', 'Przesuń niżej'), tool('remove', 'Usuń', 'Usuń zdjęcie z tekstu'));
      fig.replaceChildren(
        img ? make('img', { src: img.url, alt: fig.dataset['alt'] || img.alt || '' }) : make('div', { className: 'sv-missing' }, 'Zdjęcie niedostępne — usuń je z tekstu'),
        make('figcaption', { className: caption ? '' : 'is-empty' }, caption || (fig.dataset['alt'] ? '' : 'Bez opisu — kliknij „Opis i podpis”')),
        tools);
    }
    for (const card of el.querySelectorAll<HTMLElement>('div[data-product]')) {
      const id = card.dataset['product'] ?? '';
      const p = embeds.products[id];
      const text = make('span');
      text.append(make('b', {}, p ? p.name : p === null ? 'Produkt niedostępny' : 'Wczytywanie produktu…'),
        make('small', {}, p ? (p.hidden ? `${p.price} · Produkt nieaktywny — klienci zobaczą kartę, gdy go aktywujesz` : `Karta produktu · ${p.price}`) : p === null ? 'Nie ma go już w katalogu — w sklepie się nie pokaże.' : ''));
      const tools = make('div', { className: 'sv-tools' });
      tools.append(tool('up', '↑', 'Przesuń wyżej'), tool('down', '↓', 'Przesuń niżej'), tool('remove', 'Usuń', 'Usuń kartę produktu'));
      card.replaceChildren(p?.thumbnailUrl ? make('img', { src: p.thumbnailUrl, alt: '' }) : make('span', { className: 'sv-ph' }), text, tools);
    }
  }

  protected embedClick(e: MouseEvent): void {
    const button = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    const block = button?.closest<HTMLElement>('[data-img], [data-product]');
    if (!button || !block || this.disabled()) return;
    e.preventDefault();
    switch (button.dataset['act']) {
      case 'remove': block.remove(); break;
      case 'up': if (block.previousElementSibling) block.previousElementSibling.before(block); break;
      case 'down': if (block.nextElementSibling) block.nextElementSibling.after(block); break;
      case 'wide': block.dataset['wide'] = block.dataset['wide'] === '1' ? '' : '1'; this.hydrate(); break;
      case 'edit':
        this.imageEdit.emit({ id: block.dataset['img']!, alt: block.dataset['alt'] ?? '', caption: block.dataset['caption'] ?? '', wide: block.dataset['wide'] === '1' });
        return;
    }
    this.changed();
  }

  /** Sets a placed photo's description and caption (after the page's dialog). */
  updateImage(id: string, alt: string, caption: string): void {
    for (const fig of this.area().nativeElement.querySelectorAll<HTMLElement>('figure[data-img]')) {
      if (fig.dataset['img'] !== id) continue;
      fig.dataset['alt'] = alt;
      fig.dataset['caption'] = caption;
    }
    this.hydrate();
    this.changed();
  }

  /** Puts a photo after the paragraph with the caret (or at the end). */
  insertImage(image: EmbeddedImage): void {
    this.insertBlock(imageLine(image.id, image.alt, image.caption, image.wide));
  }

  insertProduct(id: string): void {
    this.insertBlock(`[[produkt:${id}]]`);
  }

  private insertBlock(markdown: string): void {
    const area = this.area().nativeElement;
    const tpl = document.createElement('template');
    tpl.innerHTML = this.html(markdown);
    const block = tpl.content.firstElementChild;
    if (!block) return;
    let anchor: Node | null = this.range?.startContainer ?? null;
    while (anchor && anchor.parentNode !== area) anchor = anchor.parentNode;
    if (anchor instanceof HTMLElement && !anchor.textContent?.trim() && !anchor.matches('[data-img], [data-product], hr')) anchor.replaceWith(block);
    else if (anchor) (anchor as ChildNode).after(block);
    else area.append(block);
    // Somewhere to keep writing after the block
    if (!block.nextElementSibling) block.after(Object.assign(document.createElement('p'), { innerHTML: '<br>' }));
    this.range = null;
    this.hydrate();
    this.changed();
    block.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  protected changed(): void {
    // A field whose text was replaced stops being highlighted (only the class changes: the caret stays where it is)
    if (this.fields()) for (const m of this.area().nativeElement.querySelectorAll<HTMLElement>('mark.sv-fill')) m.classList.toggle('is-done', !FIELD_TEST.test(m.textContent ?? ''));
    const md = toMarkdown(this.area().nativeElement);
    this.emitted = md;
    this.valueChange.emit(md);
    this.refresh();
  }

  protected refresh(): void {
    const q = (c: string) => { try { return document.queryCommandState(c); } catch { return false; } };
    this.active.set({ bold: q('bold'), italic: q('italic'), insertUnorderedList: q('insertUnorderedList'), insertOrderedList: q('insertOrderedList'),
      quote: this.blockAt() === 'blockquote' });
    this.block.set(this.blockAt());
  }

  private blockAt(): BlockStyle {
    let node: Node | null = window.getSelection()?.anchorNode ?? null;
    while (node && node !== this.area().nativeElement) {
      if (node instanceof HTMLElement && ['H2', 'H3', 'BLOCKQUOTE'].includes(node.tagName)) return node.tagName.toLowerCase() as BlockStyle;
      node = node.parentNode;
    }
    return 'p';
  }

  protected remember(): void {
    const sel = window.getSelection();
    if (sel?.rangeCount && this.area().nativeElement.contains(sel.anchorNode)) this.range = sel.getRangeAt(0).cloneRange();
  }

  private restore(): void {
    this.area().nativeElement.focus();
    if (this.range) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(this.range);
    }
  }

  protected setBlock(style: BlockStyle): void {
    this.restore();
    document.execCommand('formatBlock', false, style);
    this.changed();
  }

  protected run(cmd: string): void {
    if (cmd === 'image' || cmd === 'product') {
      this.remember();
      if (cmd === 'image') this.imageRequested.emit();
      else this.productRequested.emit();
      return;
    }
    if (cmd === 'quote') {
      this.area().nativeElement.focus();
      document.execCommand('formatBlock', false, this.block() === 'blockquote' ? 'p' : 'blockquote');
      this.changed();
      return;
    }
    if (cmd === 'link') {
      this.remember();
      this.linking.set(true);
      return;
    }
    this.area().nativeElement.focus();
    document.execCommand(cmd);
    this.changed();
  }

  protected addLink(url: string): void {
    const u = url.trim();
    this.linking.set(false);
    if (!/^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(u)) return;
    this.restore();
    if (window.getSelection()?.isCollapsed) document.execCommand('insertText', false, u);
    document.execCommand('createLink', false, u);
    this.changed();
  }

  protected paste(e: ClipboardEvent): void {
    e.preventDefault();
    const text = e.clipboardData?.getData('text/plain') ?? '';
    document.execCommand('insertText', false, text);
  }
}

/** The editor's content as the Markdown subset (only what the store can show survives). */
const FIELD = /\[uzupełnij[^\]]*\]/gi;
const FIELD_TEST = /\[uzupełnij[^\]]*\]/i;

/** Wraps each "[Uzupełnij: …]" of the text in a highlight (marks carry no Markdown: they turn back into plain text). */
function markFields(root: HTMLElement): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) if (FIELD_TEST.test(walker.currentNode.textContent ?? '')) nodes.push(walker.currentNode as Text);
  for (const node of nodes) {
    const text = node.textContent ?? '';
    const parts = document.createDocumentFragment();
    let last = 0;
    for (const m of text.matchAll(FIELD)) {
      if (m.index! > last) parts.append(text.slice(last, m.index));
      const mark = document.createElement('mark');
      mark.className = 'sv-fill';
      mark.textContent = m[0];
      parts.append(mark);
      last = m.index! + m[0].length;
    }
    if (last < text.length) parts.append(text.slice(last));
    node.replaceWith(parts);
  }
}

export function toMarkdown(root: HTMLElement): string {
  const inline = (n: Node): string => {
    if (n.nodeType === Node.TEXT_NODE) return (n.textContent ?? '').replace(/ /g, ' ');
    if (!(n instanceof HTMLElement)) return '';
    const inner = [...n.childNodes].map(inline).join('');
    switch (n.tagName) {
      case 'BR': return '\n';
      case 'B': case 'STRONG': return inner.trim() ? `**${inner}**` : inner;
      case 'I': case 'EM': return inner.trim() ? `*${inner}*` : inner;
      case 'A': {
        const href = n.getAttribute('href') ?? '';
        return /^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(href) && inner.trim() ? `[${inner}](${href})` : inner;
      }
      default: return inner;
    }
  };
  const line = (n: Node) => inline(n).replace(/\n+$/, '').split('\n').map((l) => l.trimEnd()).join('\n').trim();
  const blocks: string[] = [];
  let loose: Node[] = [];
  const flush = () => {
    const t = loose.map(inline).join('').trim();
    if (t) blocks.push(t);
    loose = [];
  };
  for (const n of [...root.childNodes]) {
    if (n instanceof HTMLElement && n.dataset['img'] !== undefined && n.tagName === 'FIGURE') {
      flush();
      if (/^[0-9a-fA-F-]{36}$/.test(n.dataset['img'])) blocks.push(imageLine(n.dataset['img'], n.dataset['alt'] ?? '', n.dataset['caption'] ?? '', n.dataset['wide'] === '1'));
      continue;
    }
    if (n instanceof HTMLElement && n.dataset['product'] !== undefined) {
      flush();
      if (/^[0-9a-fA-F-]{36}$/.test(n.dataset['product'])) blocks.push(`[[produkt:${n.dataset['product']}]]`);
      continue;
    }
    if (n instanceof HTMLElement && n.tagName === 'BLOCKQUOTE') {
      flush();
      const inner = n.querySelector(':scope > :is(p, div, h1, h2, h3, h4, ul, ol)') ? toMarkdown(n) : line(n);
      const lines = inner.split('\n').map((l) => l.replace(/^#{1,3}\s+/, '').trim()).filter(Boolean);
      if (lines.length) blocks.push(lines.map((l) => `> ${l}`).join('\n'));
      continue;
    }
    if (n instanceof HTMLElement && ['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'HR'].includes(n.tagName)) {
      flush();
      // Browsers sometimes nest blocks (a list inside a paragraph): such a wrapper is only a container
      if ((n.tagName === 'P' || n.tagName === 'DIV') && n.querySelector(':scope > :is(p, div, h1, h2, h3, h4, ul, ol, hr, blockquote, figure)')) {
        const inner = toMarkdown(n);
        if (inner) blocks.push(inner);
        continue;
      }
      if (n.tagName === 'HR') { blocks.push('---'); continue; }
      if (n.tagName === 'UL' || n.tagName === 'OL') {
        const items = [...n.children].filter((li) => li.tagName === 'LI').map((li, i) => `${n.tagName === 'OL' ? `${i + 1}.` : '-'} ${line(li).replace(/\n/g, ' ')}`)
          .filter((l) => !/^(-|\d+\.)\s*$/.test(l));
        if (items.length) blocks.push(items.join('\n'));
        continue;
      }
      const text = line(n);
      if (!text) continue;
      blocks.push(n.tagName === 'H1' || n.tagName === 'H2' ? `## ${text.replace(/\n/g, ' ')}` : n.tagName === 'H3' || n.tagName === 'H4' ? `### ${text.replace(/\n/g, ' ')}` : text);
    } else {
      loose.push(n);
    }
  }
  flush();
  return blocks.join('\n\n');
}
