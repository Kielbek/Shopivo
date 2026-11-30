import { ChangeDetectionStrategy, Component, Directive, ElementRef, inject, input } from '@angular/core';

/**
 * Keyboard shortcuts for a list (put on the element holding the rows; rows carry `data-row` and `tabindex="0"`):
 * J / K — next / previous row, Enter — open it (the row's click), X — tick its checkbox. Ignored while typing or in a dialog.
 */
@Directive({ selector: '[svListKeys]', host: { '(document:keydown)': 'onKey($event)' } })
export class ListKeysDirective {
  private readonly host = inject(ElementRef<HTMLElement>);

  protected onKey(e: KeyboardEvent): void {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]') || document.querySelector('dialog[open]')) return;
    const rows = [...(this.host.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-row]')];
    if (!rows.length) return;
    const current = rows.indexOf(document.activeElement as HTMLElement);
    const key = e.key.toLowerCase();
    if (key === 'j' || key === 'k') {
      e.preventDefault();
      const next = current < 0 ? (key === 'j' ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, current + (key === 'j' ? 1 : -1)));
      rows[next].focus();
      rows[next].scrollIntoView({ block: 'nearest' });
    } else if (current >= 0 && e.key === 'Enter' && target === rows[current]) {
      e.preventDefault();
      rows[current].click();
    } else if (current >= 0 && key === 'x') {
      const box = rows[current].querySelector<HTMLInputElement>('input[type="checkbox"]');
      if (box) {
        e.preventDefault();
        box.click();
      }
    }
  }
}

/** The shortcuts, shown under a list. */
@Component({
  selector: 'sv-list-keys-hint',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hidden items-center gap-3 text-[12px] text-ink-muted lg:flex' },
  template: `
    <span><kbd class="kbd">J</kbd> <kbd class="kbd">K</kbd> wiersze</span>
    <span><kbd class="kbd">Enter</kbd> otwórz</span>
    @if (select()) {<span><kbd class="kbd">X</kbd> zaznacz</span>}
  `,
  styles: `.kbd { display: inline-grid; min-width: 20px; height: 20px; place-items: center; padding: 0 5px; border: 1px solid var(--color-line-strong);
    border-bottom-width: 2px; border-radius: 5px; background: var(--color-card); font: 600 11px/1 var(--font-sans); color: var(--color-ink-soft); }`,
})
export class ListKeysHintComponent {
  readonly select = input(false);
}
