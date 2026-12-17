import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { RouterLink } from '@angular/router';
import { StoreActivityItem, StoreActivityKind } from '@shopivo/api-client';
import { DatePipe, MoneyPipe, icons } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';

const LOOK: Record<StoreActivityKind, { icon: keyof typeof icons; tint: string }> = {
  ORDER: { icon: 'orders', tint: 'bg-primary-soft text-primary-strong' },
  MESSAGE: { icon: 'inbox', tint: 'bg-[#e8f1fd] text-[#1d4ed8]' },
  RETURN: { icon: 'refresh', tint: 'bg-[#fdf0e6] text-[#b45309]' },
  PAYMENT_FAILED: { icon: 'alert', tint: 'bg-[#fdecec] text-danger-ink' },
  LOW_STOCK: { icon: 'inventory', tint: 'bg-[#fff6db] text-[#a16207]' },
};
import { InvitationCard } from './invitation-card';
import { InvitationInbox } from './invitation-inbox';

const PANEL_WIDTH = 380;
const GUTTER = 12;

/**
 * Notification bell with an unread badge; opens a panel with pending team invitations. The panel is positioned
 * `fixed` under the button, so it works both in the dark navigation sidebar and in the top bars.
 */
@Component({
  selector: 'sv-notifications-bell',
  imports: [LucideDynamicIcon, InvitationCard, RouterLink, DatePipe, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative inline-flex' },
  template: `
    <button #trigger type="button" (click)="toggle()" aria-haspopup="dialog" [attr.aria-expanded]="open()"
      [attr.aria-label]="count() ? 'Powiadomienia (' + count() + ')' : 'Powiadomienia'"
      class="relative flex size-9 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      [class]="tone() === 'light' ? 'text-nav-muted hover:bg-nav-hover hover:text-nav-strong' : 'text-ink-soft hover:bg-hover hover:text-ink'"
      [class.!text-nav-strong]="open() && tone() === 'light'">
      <svg [lucideIcon]="icons.bell" [size]="18" />
      @if (count()) {
        <span class="absolute right-0.5 top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-danger-ink px-1 text-[10.5px] font-semibold leading-none text-white"
          [class]="tone() === 'light' ? 'ring-2 ring-[var(--nav-bg)]' : 'ring-2 ring-card'" aria-hidden="true">{{ count() > 9 ? '9+' : count() }}</span>
      }
    </button>
    <!-- Top layer (popover): never clipped or covered by the navigation column's stacking context. -->
    <div #panel popover="manual" role="dialog" aria-label="Powiadomienia" [class.hidden]="!open()"
      class="m-0 overflow-hidden rounded-[14px] border border-line bg-card p-0 text-ink shadow-[var(--shadow-pop)]"
      style="position: fixed; right: auto; bottom: auto;"
      [style.top.px]="pos().top" [style.left.px]="pos().left" [style.width.px]="pos().width">
    @if (open()) {
        <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div class="min-w-0">
            <p class="text-[14px] font-semibold leading-tight">Powiadomienia</p>
            <p class="mt-0.5 text-[12px] text-ink-muted">{{ store ? 'Ostatnie 14 dni w Twoim sklepie' : 'Zaproszenia do zespołów sklepów' }}</p>
          </div>
          @if (count()) {<span class="shrink-0 rounded-full bg-primary-soft px-2 py-0.5 text-[11.5px] font-medium text-primary-strong">Nowe: {{ count() }}</span>}
          <button type="button" class="-mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-hover hover:text-ink"
            aria-label="Zamknij powiadomienia" (click)="close(true)"><svg [lucideIcon]="icons.close" [size]="16" /></button>
        </div>
        @if (inbox.items().length) {
          <p class="border-b border-line bg-page px-4 py-1.5 text-[11.5px] font-medium uppercase tracking-wide text-ink-muted">Zaproszenia do zespołów</p>
          <ul class="max-h-[240px] divide-y divide-line overflow-y-auto border-b border-line">
            @for (inv of inbox.items(); track inv.id) {
              <li class="px-4 py-3.5"><sv-invitation-card [inv]="inv" (done)="afterAction()" /></li>
            }
          </ul>
        }
        @if (store) {
          @if (feed().length) {
            <ul class="max-h-[min(420px,60vh)] divide-y divide-line overflow-y-auto">
              @for (a of feed(); track a.id) {
                <li>
                  <a [routerLink]="link(a)" [queryParams]="a.kind === 'RETURN' ? { sprawa: a.ref } : null" (click)="close()" class="flex gap-3 px-4 py-3 hover:bg-hover focus-visible:bg-hover focus-visible:outline-none">
                    <span class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full" [class]="look[a.kind].tint">
                      <svg [lucideIcon]="icons[look[a.kind].icon]" [size]="15" />
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="flex items-baseline gap-2">
                        <span class="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{{ a.title }}</span>
                        @if (isNew(a)) {<span class="size-2 shrink-0 rounded-full bg-primary" aria-label="nowe"></span>}
                      </span>
                      <span class="mt-0.5 block truncate text-[12.5px] text-ink-soft">{{ a.detail }}</span>
                      <span class="mt-0.5 block text-[11.5px] text-ink-muted" [title]="a.at | svDate">{{ a.at | svDate: 'relative' }}@if (a.amountMinor !== null) { · <span class="tabular-nums">{{ a.amountMinor | svMoney: a.currency ?? 'PLN' }}</span>}</span>
                    </span>
                  </a>
                </li>
              }
            </ul>
          } @else if (!inbox.items().length) {
            <div class="flex flex-col items-center px-6 pb-8 pt-7 text-center">
              @if (store.activity() !== null) {
                <span class="relative flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary-strong ring-[6px] ring-primary-soft/40" aria-hidden="true">
                  <svg [lucideIcon]="icons.bellCheck" [size]="24" />
                </span>
                <p class="mt-4 text-[14px] font-semibold text-ink">Jesteś na bieżąco</p>
                <p class="mt-1 max-w-[280px] text-[12.5px] leading-relaxed text-ink-muted">Tu pojawią się nowe zamówienia, wiadomości od klientów, zwroty, nieudane płatności i kończące się produkty.</p>
              } @else {
                <span class="flex size-14 items-center justify-center rounded-full bg-page" aria-hidden="true"><span class="size-5 animate-spin rounded-full border-2 border-line border-t-primary"></span></span>
                <p class="mt-4 text-[13px] text-ink-muted">Wczytywanie…</p>
              }
            </div>
          }
        } @else if (!inbox.items().length) {
          <div class="flex flex-col items-center px-6 pb-8 pt-7 text-center">
            @if (inbox.loaded()) {
              <span class="relative flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary-strong ring-[6px] ring-primary-soft/40" aria-hidden="true">
                <svg [lucideIcon]="icons.bellCheck" [size]="24" />
              </span>
              <p class="mt-4 text-[14px] font-semibold text-ink">Jesteś na bieżąco</p>
              <p class="mt-1 max-w-[270px] text-[12.5px] leading-relaxed text-ink-muted">Nie masz nowych powiadomień. Gdy ktoś zaprosi Cię do zespołu swojego sklepu, zaproszenie pojawi się tutaj i w Twojej skrzynce e-mail.</p>
            } @else {
              <span class="flex size-14 items-center justify-center rounded-full bg-page" aria-hidden="true"><span class="size-5 animate-spin rounded-full border-2 border-line border-t-primary"></span></span>
              <p class="mt-4 text-[13px] text-ink-muted">Wczytywanie…</p>
            }
          </div>
        }
    }
    </div>
  `,
})
export class NotificationsBell implements OnInit {
  protected readonly inbox = inject(InvitationInbox);
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly icons = icons;
  /** `light` on the dark navigation, `dark` on white bars. */
  readonly tone = input<'light' | 'dark'>('dark');

  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  protected readonly open = signal(false);
  protected readonly pos = signal({ top: 0, left: 0, width: PANEL_WIDTH });
  /** Set inside a store: the bell then also shows the store's activity. */
  protected readonly store = inject(StoreContext, { optional: true });
  protected readonly look = LOOK;
  protected readonly feed = computed(() => this.store?.activity() ?? []);
  protected readonly count = computed(() => this.inbox.items().length + (this.store?.unseen() ?? 0));
  /** "New" dots stay as they were when the panel opened (opening it marks everything as seen). */
  private readonly seenBefore = signal(0);

  protected isNew(a: StoreActivityItem): boolean {
    return Date.parse(a.at) > this.seenBefore();
  }

  protected link(a: StoreActivityItem): unknown[] {
    const base = ['/sklep', this.store!.tenantId()];
    switch (a.kind) {
      case 'ORDER': case 'PAYMENT_FAILED': return [...base, 'zamowienia', a.ref];
      case 'MESSAGE': return [...base, 'wiadomosci', a.ref];
      case 'RETURN': return [...base, 'zwroty'];
      case 'LOW_STOCK': return [...base, 'produkty', a.ref];
      default: return base;
    }
  }

  ngOnInit(): void {
    void this.inbox.refresh();
  }

  protected toggle(): void {
    if (this.open()) {
      this.close();
      return;
    }
    this.place();
    this.open.set(true);
    (this.panel().nativeElement as HTMLElement & { showPopover?: () => void }).showPopover?.();
    void this.inbox.refresh(true);
    if (this.store) {
      this.seenBefore.set(this.store.seenAt());
      void this.store.refreshActivity();
      this.store.markActivitySeen();
    }
  }

  protected close(focusTrigger = false): void {
    this.open.set(false);
    const el = this.panel().nativeElement as HTMLElement & { hidePopover?: () => void };
    try {
      if (el.matches(':popover-open')) el.hidePopover?.();
    } catch { /* no Popover API: the panel is simply hidden by [class.hidden] */ }
    if (focusTrigger) this.trigger().nativeElement.focus();
  }

  protected afterAction(): void {
    if (!this.inbox.items().length) this.close();
  }

  /** Under the button, right-aligned to it where possible, always inside the viewport. */
  private place(): void {
    const r = this.trigger().nativeElement.getBoundingClientRect();
    const width = Math.min(PANEL_WIDTH, window.innerWidth - 2 * GUTTER);
    const left = Math.min(Math.max(GUTTER, r.right - width), window.innerWidth - width - GUTTER);
    this.pos.set({ top: r.bottom + 8, left, width });
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(e: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.close();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.open()) this.close(true);
  }

  @HostListener('window:resize')
  protected onResize(): void {
    if (this.open()) this.place();
  }
}
