import { ChangeDetectionStrategy, Component, ElementRef, ViewEncapsulation, afterNextRender, effect, input, output, signal, untracked, viewChild } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { richTextHtml } from '@shopivo/shared-models';
import { icons } from '@shopivo/shared-ui';

type BlockStyle = 'p' | 'h2' | 'h3';

/**
 * Formatted text editor (product descriptions): paragraphs, headings, bold, italic, lists and links, edited like in a
 * word processor. It stores the same small Markdown subset as pages and blog posts — the store renders it escaped, so
 * nothing pasted can inject markup. Pasted text arrives without formatting.
 */
@Component({
  selector: 'sv-rich-text-editor',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The content is set with innerHTML: emulated encapsulation would not reach it (the rules are scoped by .sv-rich)
  encapsulation: ViewEncapsulation.None,
  host: { class: 'block' },
  template: `
    <div class="overflow-clip rounded-[10px] border border-line-strong bg-card transition-[border-color,box-shadow] focus-within:border-ink focus-within:shadow-[0_0_0_3px_rgba(15,18,16,0.08)]"
      [class.opacity-60]="disabled()">
      <div class="flex flex-wrap items-center gap-0.5 border-b border-line px-1.5 py-1" [class]="long() ? 'sticky top-0 z-[2] bg-[#F7F8F6]' : 'bg-canvas/60'" role="toolbar" aria-label="Formatowanie tekstu">
        <select class="h-8 rounded-[6px] border-0 bg-transparent pl-2 pr-7 text-[13px] text-ink hover:bg-hover focus:outline-none" aria-label="Styl akapitu"
          [disabled]="disabled()" [value]="block()" (mousedown)="remember()" (change)="setBlock($any($event.target).value)">
          <option value="p">Akapit</option><option value="h2">Nagłówek</option><option value="h3">Podtytuł</option>
        </select>
        <span class="mx-1 h-5 w-px bg-line" aria-hidden="true"></span>
        @for (t of tools; track t.cmd) {
          @if (!t.longOnly || long()) {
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
          <button type="button" class="h-8 rounded-[8px] bg-ink px-3 text-[12.5px] font-semibold text-white" (click)="addLink(linkInput.value)">Wstaw</button>
          <button type="button" class="h-8 rounded-[8px] px-2 text-[12.5px] text-ink-soft hover:bg-hover" (click)="linking.set(false)">Anuluj</button>
        </div>
      }
      <div #area class="sv-rich overflow-y-auto text-ink outline-none" [class]="long() ? 'min-h-[460px] px-6 py-5 text-[15px] leading-[1.7]' : 'max-h-[520px] min-h-[180px] px-3.5 py-3 text-[14px] leading-[1.6]'"
        role="textbox" aria-multiline="true" [attr.aria-label]="label()" [attr.contenteditable]="!disabled()" [attr.data-placeholder]="placeholder()"
        (input)="changed()" (keyup)="refresh()" (mouseup)="refresh()" (focus)="refresh()" (paste)="paste($event)"></div>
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
  `,
})
export class RichTextEditorComponent {
  readonly value = input('');
  readonly valueChange = output<string>();
  readonly disabled = input(false);
  readonly label = input('Opis');
  readonly placeholder = input('');

  protected readonly icons = icons;
  /** Long documents (pages, blog posts): a taller writing area that grows with the text, and a divider tool. */
  readonly long = input(false);
  protected readonly tools: { cmd: string; label: string; icon?: 'list' | 'listOrdered' | 'link' | 'eraser' | 'minus'; text?: string; css?: string; sep?: boolean; longOnly?: boolean }[] = [
    { cmd: 'bold', label: 'Pogrubienie (Ctrl+B)', text: 'B', css: 'font-bold' },
    { cmd: 'italic', label: 'Kursywa (Ctrl+I)', text: 'I', css: 'italic font-serif', sep: true },
    { cmd: 'insertUnorderedList', label: 'Lista punktowana', icon: 'list' },
    { cmd: 'insertOrderedList', label: 'Lista numerowana', icon: 'listOrdered', sep: true },
    { cmd: 'link', label: 'Link', icon: 'link' },
    { cmd: 'insertHorizontalRule', label: 'Linia oddzielająca', icon: 'minus', longOnly: true },
    { cmd: 'removeFormat', label: 'Usuń formatowanie', icon: 'eraser' },
  ];
  protected readonly block = signal<BlockStyle>('p');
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
  }

  private render(markdown: string): void {
    const el = this.area()?.nativeElement;
    if (!el) return;
    el.innerHTML = richTextHtml(markdown);
    this.emitted = markdown;
  }

  protected changed(): void {
    const md = toMarkdown(this.area().nativeElement);
    this.emitted = md;
    this.valueChange.emit(md);
    this.refresh();
  }

  protected refresh(): void {
    const q = (c: string) => { try { return document.queryCommandState(c); } catch { return false; } };
    this.active.set({ bold: q('bold'), italic: q('italic'), insertUnorderedList: q('insertUnorderedList'), insertOrderedList: q('insertOrderedList') });
    const sel = window.getSelection();
    let node: Node | null = sel?.anchorNode ?? null;
    let style: BlockStyle = 'p';
    while (node && node !== this.area().nativeElement) {
      if (node instanceof HTMLElement && (node.tagName === 'H2' || node.tagName === 'H3')) { style = node.tagName.toLowerCase() as BlockStyle; break; }
      node = node.parentNode;
    }
    this.block.set(style);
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
    if (n instanceof HTMLElement && ['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'HR', 'BLOCKQUOTE'].includes(n.tagName)) {
      flush();
      // Browsers sometimes nest blocks (a list inside a paragraph): such a wrapper is only a container
      if ((n.tagName === 'P' || n.tagName === 'DIV' || n.tagName === 'BLOCKQUOTE') && n.querySelector(':scope > :is(p, div, h1, h2, h3, h4, ul, ol, hr)')) {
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
