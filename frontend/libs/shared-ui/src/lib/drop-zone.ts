import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { icons } from './icons';

/**
 * Wraps a card that takes files. While a file is dragged over the page, the rest of the page blurs and the wrapped card
 * becomes the drop target (dashed frame, title, hint), the same way as the product photos. A file dropped elsewhere is
 * ignored instead of being opened by the browser.
 */
@Component({
  selector: 'sv-drop-zone',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    '[class.z-[60]]': 'active()',
    '(document:dragenter)': 'docEnter($event)',
    '(document:dragover)': 'docOver($event)',
    '(document:dragleave)': 'docLeave($event)',
    '(document:drop)': 'docDrop($event)',
  },
  template: `
    <ng-content />
    @if (active()) {
      @if (backdrop()) {<div class="fixed inset-0 z-[-1] bg-ink/15 backdrop-blur-[3px]" aria-hidden="true" (dragover)="$event.preventDefault()" (drop)="drop($event)"></div>}
      <div class="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-[var(--radius-card,14px)] border-2 border-dashed border-primary
        bg-card px-4 text-center"
        (dragenter)="over.set(true)" (dragleave)="over.set(false)" (dragover)="$event.preventDefault()" (drop)="drop($event)">
        <span class="pointer-events-none absolute inset-0 rounded-[inherit] bg-primary-soft transition-opacity" [class.opacity-70]="!over()" aria-hidden="true"></span>
        <span class="pointer-events-none relative flex size-12 items-center justify-center rounded-full bg-card text-primary shadow-sm transition-transform"
          [class.scale-110]="over()"><svg [lucideIcon]="icons.upload" [size]="22" /></span>
        <p class="pointer-events-none relative mt-3 text-[15px] font-semibold text-ink">{{ title() }}</p>
        @if (hint()) {<p class="pointer-events-none relative mt-1 max-w-64 text-[12px] text-ink-muted">{{ hint() }}</p>}
      </div>
    }
  `,
})
export class DropZoneComponent {
  readonly title = input('Upuść plik tutaj');
  readonly hint = input('');
  readonly disabled = input(false);
  /**
   * Blurs the rest of the page. With two zones on one page, only the first in the page gets it: a later zone is
   * painted above that backdrop and stays sharp, while its own backdrop would blur the first one.
   */
  readonly backdrop = input(true);
  /** Files dropped on the card. */
  readonly files = output<File[]>();

  protected readonly icons = icons;
  protected readonly active = signal(false);
  protected readonly over = signal(false);
  private depth = 0;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private static hasFiles(e: DragEvent): boolean {
    return !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
  }

  protected docEnter(e: DragEvent): void {
    if (!DropZoneComponent.hasFiles(e) || this.disabled()) return;
    this.depth++;
    if (this.active()) return;
    this.active.set(true);
    // The zone that blurs the page must be in view, or a file dragged in only shows a blurred page.
    if (this.backdrop()) this.host.nativeElement.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }

  protected docOver(e: DragEvent): void {
    if (DropZoneComponent.hasFiles(e) && !this.disabled()) e.preventDefault();
  }

  protected docLeave(e: DragEvent): void {
    if (!DropZoneComponent.hasFiles(e)) return;
    this.depth = Math.max(0, this.depth - 1);
    if (this.depth === 0) this.reset();
  }

  protected docDrop(e: DragEvent): void {
    if (DropZoneComponent.hasFiles(e)) e.preventDefault();
    this.reset();
  }

  protected drop(e: DragEvent): void {
    e.preventDefault();
    e.stopPropagation();
    this.reset();
    const list = Array.from(e.dataTransfer?.files ?? []);
    if (list.length && !this.disabled()) this.files.emit(list);
  }

  private reset(): void {
    this.depth = 0;
    this.active.set(false);
    this.over.set(false);
  }
}
