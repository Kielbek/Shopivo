import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, booleanAttribute, inject, input, signal } from '@angular/core';

/** Space kept between a floating panel and the trigger or the window edge. */
const GAP = 8;

/**
 * Dropdown menu. Project the trigger content into `[menu-trigger]` and items as
 * `<a sv-menu-item>` / `<button sv-menu-item>`. Closes on outside click, Escape and item activation;
 * arrow keys move focus between items. With `floating`, the panel is placed against the window (position: fixed), so a
 * scrolling container such as a wide table does not clip it; it opens upwards when there is no room below and follows
 * the trigger when the page scrolls.
 */
@Component({
  selector: 'sv-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative inline-block' },
  template: `
    <button type="button" class="flex items-center rounded-[var(--radius-control)] focus-visible:outline-2 focus-visible:outline-primary"
      [class]="triggerClass()" [attr.aria-expanded]="open()" aria-haspopup="menu" [attr.aria-label]="label()"
      (click)="toggle()" (keydown.arrowdown)="openAndFocus($event)">
      <ng-content select="[menu-trigger]" />
    </button>
    @if (open()) {
      <!-- a single panel: with a second default slot in another branch the items would be projected there -->
      <div role="menu" [attr.aria-label]="label()" (click)="onPanelClick($event)" (keydown)="onKey($event)"
        class="min-w-[220px] rounded-[12px] border border-line bg-card p-1.5 text-ink shadow-[var(--shadow-pop)]"
        [class.fixed]="!!place()" [class.z-50]="!!place()" [class.absolute]="!place()" [class.z-40]="!place()"
        [class.mt-2]="!place() && side() === 'bottom'" [class.bottom-full]="!place() && side() === 'top'"
        [class.mb-2]="!place() && side() === 'top'" [class.right-0]="!place() && align() === 'end'"
        [class.left-0]="!place() && align() === 'start'"
        [style.top.px]="place()?.top" [style.bottom.px]="place()?.bottom" [style.left.px]="place()?.left" [style.right.px]="place()?.right">
        <ng-content />
      </div>
    }
  `,
})
export class MenuComponent implements OnDestroy {
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly label = input.required<string>();
  readonly align = input<'start' | 'end'>('end');
  /** Where the panel opens (`top` for menus at the foot of the navigation). */
  readonly side = input<'top' | 'bottom'>('bottom');
  readonly triggerClass = input('');
  /** Place the panel against the window instead of inside the page flow (for menus in tables and scrolling areas). */
  readonly floating = input(false, { transform: booleanAttribute });
  protected readonly open = signal(false);
  protected readonly place = signal<{ top: number | null; bottom: number | null; left: number | null; right: number | null } | null>(null);

  toggle(): void {
    if (this.open()) this.close();
    else this.show();
  }

  close(): void {
    if (this.place()) document.removeEventListener('scroll', this.follow, true);
    this.open.set(false);
    this.place.set(null);
  }

  private show(): void {
    if (this.floating()) {
      this.position();
      document.addEventListener('scroll', this.follow, true);
    }
    this.open.set(true);
  }

  /** Places a floating panel next to the trigger; it opens upwards when the space below is too short. */
  private position(): void {
    const r = ((this.host.nativeElement as HTMLElement).querySelector('button') as HTMLElement).getBoundingClientRect();
    // a menu of a few items is about 200 px high
    const up = window.innerHeight - r.bottom < 220 && r.top > window.innerHeight - r.bottom;
    // keep the whole panel (at least 220 px wide) inside the window on both sides
    const W = window.innerWidth, width = 220;
    this.place.set({
      top: up ? null : r.bottom + GAP, bottom: up ? window.innerHeight - r.top + GAP : null,
      left: this.align() === 'start' ? Math.max(GAP, Math.min(r.left, W - width - GAP)) : null,
      right: this.align() === 'end' ? Math.max(GAP, Math.min(W - r.right, W - width - GAP)) : null,
    });
  }

  /** Scrolling (the page or a container such as the table) moves the trigger: the panel follows it, and closes once
   *  the trigger has left the window. Scrolling inside the panel itself is ignored. */
  private readonly follow = (e: Event): void => {
    const host = this.host.nativeElement as HTMLElement;
    if (e.target instanceof Node && host.querySelector('[role=menu]')?.contains(e.target)) return;
    const r = (host.querySelector('button') as HTMLElement).getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) this.close();
    else this.position();
  };

  ngOnDestroy(): void {
    document.removeEventListener('scroll', this.follow, true);
  }

  @HostListener('window:resize')
  protected onResize(): void {
    if (this.place()) this.close();
  }

  protected openAndFocus(event: Event): void {
    event.preventDefault();
    this.show();
    queueMicrotask(() => this.items()[0]?.focus());
  }

  protected onPanelClick(event: Event): void {
    if ((event.target as HTMLElement).closest('[sv-menu-item]')) {
      this.close();
    }
  }

  protected onKey(event: KeyboardEvent): void {
    const items = this.items();
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(index + 1) % items.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    }
  }

  private items(): HTMLElement[] {
    return Array.from((this.host.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[sv-menu-item]'));
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !(this.host.nativeElement as HTMLElement).contains(event.target as Node)) {
      this.close();
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.open()) {
      this.close();
      ((this.host.nativeElement as HTMLElement).querySelector('button') as HTMLElement | null)?.focus();
    }
  }
}

@Component({
  selector: 'a[sv-menu-item], button[sv-menu-item]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'menuitem',
    class: 'flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] text-ink-soft ' +
      'hover:bg-hover hover:text-ink focus:bg-hover focus:text-ink focus:outline-none [&_svg]:size-4 [&_svg]:text-ink-muted',
    '[class.font-medium]': 'active()',
    '[class.text-ink]': 'active()',
  },
  template: `<ng-content />`,
})
export class MenuItemComponent {
  readonly active = input(false);
}

