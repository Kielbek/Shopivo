import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { icons } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { InvitationInbox } from './invitation-inbox';
import { NotificationFeed } from './notifications.page';

@Component({
  selector: 'sv-notifications-bell',
  imports: [LucideDynamicIcon, RouterLink, NotificationFeed],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative inline-flex',
    '(pointerenter)': 'enter($event)',
    '(pointerleave)': 'leave()',
    '(focusout)': 'onBlur($event)',
  },
  template: `
    <a #trigger [routerLink]="destination()" (click)="close()" [attr.aria-expanded]="open()"
      (keydown.arrowdown)="showFromKeyboard($event)"
      [attr.aria-label]="count() ? 'Powiadomienia (' + count() + ')' : 'Powiadomienia'"
      class="relative flex size-9 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      [class]="tone() === 'light' ? 'text-nav-muted hover:bg-nav-hover hover:text-nav-strong' : 'text-ink-soft hover:bg-hover hover:text-ink'"
      [class.!text-nav-strong]="open() && tone() === 'light'">
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M5.2 9a6.8 6.8 0 0 1 13.6 0c0 2.2.4 3.2 1.4 4.8 1.1 1.8.4 3.4-1.7 3.8a37 37 0 0 1-13 0c-2.1-.4-2.8-2-1.7-3.8C4.8 12.2 5.2 11.2 5.2 9Z" />
        <path d="M9 20.5a3.9 3.9 0 0 0 6 0" />
      </svg>
      @if (count()) {
        <span class="absolute right-0 top-0 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-white"
          [class]="tone() === 'light' ? 'ring-2 ring-[var(--nav-bg)]' : 'ring-2 ring-card'" aria-hidden="true">{{ count() > 99 ? '99+' : count() }}</span>
      }
    </a>
    <div #panel popover="manual" role="region" aria-label="Ostatnie powiadomienia" [class.hidden]="!open()"
      class="fixed m-0 overflow-visible border-0 bg-transparent p-0 pt-2 text-ink"
      style="right:auto; bottom:auto; z-index:100" [style.top.px]="pos().top" [style.left.px]="pos().left" [style.width.px]="pos().width">
      @if (open()) {
        <div class="sv-bell-panel flex flex-col overflow-hidden rounded-[16px] border border-line bg-card shadow-[var(--shadow-pop)]"
          [style.max-height.px]="pos().height">
          <div class="flex shrink-0 items-center gap-2 px-4 py-3.5">
            <h2 class="text-[15px] font-semibold">Powiadomienia</h2>
            @if (count()) {<span class="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">{{ count() }}</span>}
            <button type="button" class="ml-auto grid size-7 place-items-center rounded-full text-ink-muted hover:bg-hover" aria-label="Zamknij podgląd" (click)="close(true)">
              <svg [lucideIcon]="icons.close" [size]="16" />
            </button>
          </div>
          <div class="min-h-0 overflow-y-auto overscroll-contain">
            <sv-notification-feed [compact]="true" (follow)="close()" />
          </div>
          <a class="flex shrink-0 items-center justify-center gap-2 border-t border-line px-4 py-3.5 text-[13px] font-semibold text-primary hover:bg-hover"
            [routerLink]="destination()" (click)="close()">Wszystkie powiadomienia <svg [lucideIcon]="icons.arrowRight" [size]="15" /></a>
        </div>
      }
    </div>
  `,
})
export class NotificationsBell implements OnInit, OnDestroy {
  private readonly inbox = inject(InvitationInbox);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly store = inject(StoreContext, { optional: true });
  private readonly trigger = viewChild.required<ElementRef<HTMLAnchorElement>>('trigger');
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private timer?: ReturnType<typeof setTimeout>;
  protected readonly icons = icons;
  readonly tone = input<'light' | 'dark'>('dark');
  protected readonly destination = computed(() => this.store ? ['/sklep', this.store.tenantId(), 'powiadomienia'] : ['/powiadomienia']);
  protected readonly count = computed(() => this.inbox.items().length + (this.store?.unseen() ?? 0));
  protected readonly open = signal(false);
  protected readonly pos = signal({ top: 0, left: 0, width: 0, height: 0 });

  ngOnInit(): void { void this.inbox.refresh(); }
  ngOnDestroy(): void { clearTimeout(this.timer); }

  protected enter(event: PointerEvent): void {
    if (event.pointerType === 'touch') return;
    clearTimeout(this.timer);
    if (!this.open()) this.timer = setTimeout(() => this.show(), 160);
  }

  protected leave(): void {
    clearTimeout(this.timer);
    if (!this.panel().nativeElement.contains(document.activeElement)) {
      this.timer = setTimeout(() => this.close(), 220);
    }
  }

  protected onBlur(event: FocusEvent): void {
    if (!this.host.nativeElement.contains(event.relatedTarget as Node | null)) this.close();
  }

  protected showFromKeyboard(event: Event): void {
    event.preventDefault();
    this.show();
    const el = this.panel().nativeElement;
    requestAnimationFrame(() => el.querySelector<HTMLElement>('a,button')?.focus());
  }

  private show(): void {
    clearTimeout(this.timer);
    if (this.open()) return;
    this.place();
    this.open.set(true);
    this.panel().nativeElement.showPopover?.();
    void this.inbox.refresh();
    if (this.store && !this.store.activityLoading()) void this.store.refreshActivity();
  }

  protected close(focusTrigger = false): void {
    clearTimeout(this.timer);
    if (!this.open()) return;
    this.open.set(false);
    this.panel().nativeElement.hidePopover?.();
    if (focusTrigger) this.trigger().nativeElement.focus();
  }

  private place(): void {
    const r = this.trigger().nativeElement.getBoundingClientRect();
    const width = Math.min(388, window.innerWidth - 24);
    const left = Math.min(Math.max(12, r.left - 24), window.innerWidth - width - 12);
    this.pos.set({ top: r.bottom, left, width, height: window.innerHeight - r.bottom - 20 });
  }

  @HostListener('document:click', ['$event'])
  protected outside(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  @HostListener('document:keydown.escape')
  protected escape(): void { this.close(this.panel().nativeElement.contains(document.activeElement)); }

  @HostListener('window:resize')
  protected resize(): void { if (this.open()) this.place(); }
}
