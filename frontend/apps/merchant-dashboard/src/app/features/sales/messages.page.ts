import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, MessagesApi, StoreMessage, StoreMessageFilter, StoreMessageSummary } from '@shopivo/api-client';
import {
  AlertComponent, AvatarComponent, BadgeComponent, ButtonComponent, DatePipe, DialogComponent, EmptyStateComponent, IllustrationComponent, IllustrationName, LoadingComponent,
  PageHeaderComponent, PagerComponent, TabOption, TabsComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { SectionTabsComponent } from '../store/section-tabs';
import { StoreContext } from '../store/store-context';

const EMPTY: Record<StoreMessageFilter, { title: string; text: string; illustration: IllustrationName }> = {
  OPEN: { illustration: 'messages', title: 'Brak wiadomości', text: 'Gdy klient napisze przez formularz na stronie „Kontakt”, wiadomość pojawi się tutaj, a Ty dostaniesz e-mail.' },
  UNREAD: { illustration: 'messages-answered', title: 'Wszystko przeczytane', text: 'Nie ma nowych wiadomości od klientów.' },
  UNANSWERED: { illustration: 'messages-answered', title: 'Na wszystko odpowiedziano', text: 'Żadna wiadomość nie czeka na odpowiedź.' },
  ANSWERED: { illustration: 'messages', title: 'Brak odpowiedzianych wiadomości', text: 'Tu trafią rozmowy, na które już odpowiedziałeś(-aś).' },
  ARCHIVED: { illustration: 'messages-archived', title: 'Archiwum jest puste', text: 'Zarchiwizowane wiadomości znikają z listy, ale zostają tutaj.' },
  ALL: { illustration: 'messages', title: 'Brak wiadomości', text: '' },
};

/**
 * The store's inbox: messages from the contact form on the store's website. The merchant reads them, replies (the reply
 * goes to the customer by e-mail, from the store) and archives finished conversations.
 */
@Component({
  selector: 'sv-messages-page',
  imports: [FormsModule, RouterLink, LucideDynamicIcon, IllustrationComponent, PageHeaderComponent, SectionTabsComponent, TabsComponent, PagerComponent, AlertComponent,
    AvatarComponent, BadgeComponent, ButtonComponent, DialogComponent, EmptyStateComponent, LoadingComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Wiadomości" description="Pytania klientów z formularza kontaktowego w sklepie. Odpowiedź trafia do klienta e-mailem." />
    <sv-section-tabs section="klienci" />

    <div class="mt-5 grid min-h-[560px] overflow-hidden rounded-[var(--radius-card)] border border-line bg-card lg:grid-cols-[380px_minmax(0,1fr)]">
      <!-- List -->
      <section class="flex min-w-0 flex-col border-line lg:border-r" [class.hidden]="!!messageId()" [class.lg:flex]="true" aria-label="Lista wiadomości">
        <div class="space-y-3 border-b border-line p-4">
          <sv-tabs label="Filtr wiadomości" [panels]="false" [tabs]="tabs()" [active]="filter()" (activeChange)="setFilter($any($event))" />
          <div class="relative">
            <svg [lucideIcon]="icons.search" [size]="15" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input class="sv-input !h-9 pl-9 !text-[13px]" type="search" placeholder="Szukaj: nadawca, temat, treść, nr zamówienia" aria-label="Szukaj wiadomości"
              [ngModel]="query()" (ngModelChange)="query.set($event); page.set(0)" />
          </div>
        </div>
        @if (list.isLoading() && !list.value()) {
          <sv-loading variant="table" [rows]="6" />
        } @else if (list.error()) {
          <div class="p-4"><sv-alert tone="error">Nie udało się wczytać wiadomości.</sv-alert></div>
        } @else if (!list.value()?.items?.length) {
          @if (query()) {
            <sv-empty-state icon="search" illustration="search" title="Nic nie znaleziono" [description]="'Brak wiadomości pasujących do „' + query() + '”.'" />
          } @else {
            <sv-empty-state icon="inbox" [illustration]="empty().illustration" [title]="empty().title" [description]="empty().text" />
          }
        } @else {
          <ul class="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
            @for (m of list.value()!.items; track m.id) {
              <li>
                <a [routerLink]="['/sklep', ctx.tenantId(), 'wiadomosci', m.id]" [queryParams]="keep()" [attr.aria-current]="m.id === messageId() ? 'true' : null"
                  class="flex gap-3 px-4 py-3.5 transition-colors hover:bg-hover" [class.bg-primary-soft]="m.id === messageId()">
                  <span class="mt-1.5 size-2 shrink-0 rounded-full" [style.background]="m.readAt ? 'transparent' : 'var(--color-primary)'"
                    [attr.aria-label]="m.readAt ? null : 'Nieprzeczytana'"></span>
                  <span class="min-w-0 flex-1">
                    <span class="flex items-baseline gap-2">
                      <span class="min-w-0 flex-1 truncate text-[13.5px]" [class.font-semibold]="!m.readAt" [class.text-ink]="true">{{ m.name }}</span>
                      <span class="shrink-0 text-[11.5px] text-ink-muted"><time [attr.datetime]="m.createdAt" [title]="m.createdAt | svDate">{{ m.createdAt | svDate: 'relative' }}</time></span>
                    </span>
                    <span class="block truncate text-[13px]" [class]="m.readAt ? 'text-ink-soft' : 'font-medium text-ink'">{{ m.subject || 'Bez tematu' }}</span>
                    <span class="mt-0.5 line-clamp-2 text-[12.5px] leading-5 text-ink-muted">{{ m.preview }}</span>
                    @if (m.repliedAt || m.archivedAt) {
                      <span class="mt-1.5 flex gap-1.5">
                        @if (m.repliedAt) {<sv-badge tone="success">Odpowiedziano</sv-badge>}
                        @if (m.archivedAt) {<sv-badge>W archiwum</sv-badge>}
                      </span>
                    }
                  </span>
                </a>
              </li>
            }
          </ul>
          @if ((list.value()?.totalPages ?? 1) > 1) {
            <div class="border-t border-line px-4 py-2"><sv-pager [(page)]="page" [totalPages]="list.value()?.totalPages ?? 1">{{ list.value()?.totalItems }} wiadomości</sv-pager></div>
          }
        }
      </section>

      <!-- Conversation -->
      <section class="min-w-0 flex-col" [class.hidden]="!messageId()" [class.flex]="!!messageId()" [class.lg:flex]="true" aria-label="Wiadomość">
        @if (!messageId()) {
          <div class="m-auto max-w-xs p-8 text-center">
            <sv-illustration class="mx-auto" [name]="ctx.inbox()?.unread ? 'messages-unread' : ctx.inbox()?.unanswered === 0 ? 'messages-answered' : 'messages'" />
            <p class="mt-3 text-[14px] font-semibold text-ink">Wybierz wiadomość</p>
            <p class="mt-1 text-[13px] text-ink-muted">
              @if (ctx.inbox(); as c) {
                {{ c.unread ? c.unread + ' nieprzeczytanych · ' : '' }}{{ c.unanswered ? c.unanswered + ' bez odpowiedzi' : 'Wszystkie mają odpowiedź' }}
              } @else { Tu zobaczysz całą rozmowę i odpowiesz klientowi. }
            </p>
          </div>
        } @else if (detail.isLoading() && !detail.value()) {
          <sv-loading class="p-6" variant="detail" [rows]="4" label="Wczytywanie wiadomości…" />
        } @else if (detailError(); as e) {
          <div class="p-6">
            <a class="mb-4 inline-flex items-center gap-1 text-[13px] text-ink-soft hover:text-ink lg:hidden" [routerLink]="['/sklep', ctx.tenantId(), 'wiadomosci']" [queryParams]="keep()">
              <svg [lucideIcon]="icons.chevronLeft" [size]="15" />Wszystkie wiadomości</a>
            <sv-alert tone="error">{{ e }}</sv-alert>
          </div>
        } @else if (detail.value(); as m) {
          <header class="flex flex-wrap items-start gap-3 border-b border-line px-5 py-4">
            <a class="-ml-1 rounded-[8px] p-1.5 text-ink-soft hover:bg-hover hover:text-ink lg:hidden" [routerLink]="['/sklep', ctx.tenantId(), 'wiadomosci']" [queryParams]="keep()" aria-label="Wszystkie wiadomości">
              <svg [lucideIcon]="icons.chevronLeft" [size]="18" /></a>
            <div class="min-w-0 flex-1">
              <h2 class="text-[16px] font-semibold text-ink">{{ m.subject || 'Bez tematu' }}</h2>
              <p class="mt-0.5 text-[12.5px] text-ink-muted">Otrzymano {{ m.createdAt | svDate }}</p>
            </div>
            <div class="flex flex-wrap gap-2">
              @if (canWrite) {
                @if (m.archivedAt) {
                  <button sv-button variant="secondary" size="sm" [disabled]="busy()" (click)="archive(m, false)"><svg [lucideIcon]="icons.archiveRestore" />Przywróć</button>
                } @else {
                  <button sv-button variant="secondary" size="sm" [disabled]="busy()" (click)="archive(m, true)"><svg [lucideIcon]="icons.archive" />Archiwizuj</button>
                }
              }
              <button sv-button variant="secondary" size="sm" [disabled]="busy()" (click)="markUnread(m)"><svg [lucideIcon]="icons.mail" />Oznacz jako nieprzeczytaną</button>
              @if (canWrite) {
                <button sv-button variant="secondary" size="sm" [disabled]="busy()" (click)="confirmDelete.set(true)" aria-label="Usuń wiadomość"><svg [lucideIcon]="icons.trash" /></button>
              }
            </div>
          </header>

          <div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
            <!-- Customer -->
            <div class="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[12px] bg-canvas px-4 py-3 text-[13px]">
              <span class="flex min-w-0 items-center gap-2.5"><sv-avatar [name]="m.name" size="sm" /><span class="truncate font-medium text-ink">{{ m.name }}</span></span>
              <a class="sv-link inline-flex items-center gap-1.5" [href]="'mailto:' + m.email"><svg [lucideIcon]="icons.mail" [size]="14" />{{ m.email }}</a>
              @if (m.phone) {<a class="inline-flex items-center gap-1.5 text-ink-soft hover:text-ink" [href]="'tel:' + m.phone"><svg [lucideIcon]="icons.phone" [size]="14" />{{ m.phone }}</a>}
              @if (m.orderNumber) {
                <a class="inline-flex items-center gap-1.5 text-ink-soft hover:text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia']" [queryParams]="{ szukaj: m.orderNumber }"><svg [lucideIcon]="icons.orders" [size]="14" />Zamówienie nr {{ m.orderNumber }}</a>
              }
            </div>

            <article class="max-w-[640px]">
              <p class="mb-1.5 text-[12px] text-ink-muted">{{ m.name }} · {{ m.createdAt | svDate }}</p>
              <div class="whitespace-pre-line break-words rounded-[12] rounded-tl-[4px] border border-line bg-card px-4 py-3 text-[13.5px] leading-6 text-ink">{{ m.message }}</div>
            </article>

            @for (r of m.replies; track r.id) {
              <article class="ml-auto max-w-[640px]">
                <p class="mb-1.5 text-right text-[12px] text-ink-muted">{{ r.sentByName || 'Sklep' }} · {{ r.createdAt | svDate }} · wysłano e-mailem</p>
                <div class="whitespace-pre-line break-words rounded-[12] rounded-tr-[4px] bg-primary-soft px-4 py-3 text-[13.5px] leading-6 text-ink">{{ r.body }}</div>
              </article>
            }
          </div>

          @if (canWrite) {
            <form class="border-t border-line p-4" (ngSubmit)="send(m)">
              <label class="sr-only" for="reply-body">Odpowiedź</label>
              <textarea id="reply-body" name="reply" class="sv-input min-h-[110px] !py-2.5 !text-[13.5px] leading-6" maxlength="5000" rows="4"
                [placeholder]="'Odpowiedz ' + m.name + '…'" [ngModel]="draft()" (ngModelChange)="writeDraft(m.id, $event)" (keydown)="shortcut($event, m)"></textarea>
              @if (replyError(); as e) {<sv-alert tone="error" class="mt-2">{{ e }}</sv-alert>}
              <div class="mt-3 flex flex-wrap items-center gap-3">
                <p class="min-w-0 flex-1 text-[12px] text-ink-muted">Klient dostanie odpowiedź na {{ m.email }} od nazwy sklepu. Jego odpowiedź trafi na adres kontaktowy sklepu.</p>
                <button sv-button type="submit" [disabled]="sending() || draft().trim().length < 2">
                  <svg [lucideIcon]="icons.reply" />{{ sending() ? 'Wysyłanie…' : 'Wyślij odpowiedź' }}</button>
              </div>
            </form>
          }
        }
      </section>
    </div>

    <sv-dialog heading="Usunąć wiadomość?" [open]="confirmDelete()" (closed)="confirmDelete.set(false)">
      <p>Wiadomość i odpowiedzi zostaną usunięte na stałe. Jeśli chcesz tylko schować rozmowę, użyj archiwum.</p>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" (click)="confirmDelete.set(false)">Anuluj</button>
        <button sv-button variant="danger" [disabled]="busy()" (click)="remove()">Usuń</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class MessagesPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(MessagesApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('CUSTOMERS_WRITE');

  /** Route params. */
  readonly messageId = input<string>();
  readonly widok = input<string>();
  /** `?szukaj=` (from a customer or an order): show all of that person's messages. */
  readonly szukaj = input<string>();

  protected readonly filter = signal<StoreMessageFilter>('OPEN');
  protected readonly query = signal('');
  protected readonly page = signal(0);
  protected readonly draft = signal('');
  protected writeDraft(id: string, value: string): void {
    this.draft.set(value);
    if (value) this.ctx.replyDrafts.set(id, value);
    else this.ctx.replyDrafts.delete(id);
  }
  protected readonly sending = signal(false);
  protected readonly busy = signal(false);
  protected readonly replyError = signal<string | null>(null);
  protected readonly confirmDelete = signal(false);
  private readonly reload = signal(0);

  protected readonly tabs = computed<TabOption[]>(() => {
    const c = this.ctx.inbox();
    return [
      { id: 'OPEN', label: 'Wszystkie' },
      { id: 'UNREAD', label: 'Nieprzeczytane', count: c?.unread || undefined },
      { id: 'UNANSWERED', label: 'Bez odpowiedzi', count: c?.unanswered || undefined },
      { id: 'ARCHIVED', label: 'Archiwum' },
    ];
  });
  protected readonly empty = computed(() => EMPTY[this.filter()]);
  /** The list's filter survives opening a message. */
  protected readonly keep = computed(() => (this.filter() === 'OPEN' ? {} : { widok: this.filter() }));

  protected readonly list = rxResource({
    params: () => ({ t: this.ctx.tenantId(), f: this.filter(), q: this.query(), p: this.page(), r: this.reload() }),
    stream: ({ params }) => this.api.list(params.t, params.f, params.q, params.p),
  });
  protected readonly detail = rxResource({
    params: () => (this.messageId() ? { t: this.ctx.tenantId(), id: this.messageId()! } : undefined),
    stream: ({ params }) => this.api.get(params.t, params.id),
  });
  protected readonly detailError = computed(() => {
    const e = this.detail.error();
    if (!e) return null;
    const err = ApiError.from(e);
    return err.status === 404 ? 'Nie znaleziono tej wiadomości — mogła zostać usunięta.' : err.message;
  });

  constructor() {
    effect(() => {
      const w = this.widok();
      if (w && w in EMPTY) this.filter.set(w as StoreMessageFilter);
    });
    effect(() => {
      const q = this.szukaj();
      if (q) untracked(() => { this.query.set(q); this.filter.set('ALL'); this.page.set(0); });
    });
    // Opening a message marks it read: refresh the counters and the dot in the list
    effect(() => {
      const m = this.detail.value();
      if (m && m.id === this.messageId()) {
        this.draft.set(this.ctx.replyDrafts.get(m.id) ?? '');
        this.replyError.set(null);
        void this.ctx.refreshInbox();
        this.patchRow(m);
      }
    });
  }

  protected setFilter(f: StoreMessageFilter): void {
    this.filter.set(f);
    this.page.set(0);
  }

  protected shortcut(e: KeyboardEvent, m: StoreMessage): void {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void this.send(m);
    }
  }

  protected async send(m: StoreMessage): Promise<void> {
    const body = this.draft().trim();
    if (body.length < 2 || this.sending() || this.messageId() !== m.id) return;
    const tenant = this.ctx.tenantId();
    this.sending.set(true);
    this.replyError.set(null);
    try {
      const updated = await firstValueFrom(this.api.reply(tenant, m.id, body));
      if (this.ctx.tenantId() !== tenant) return;
      if (this.ctx.replyDrafts.get(m.id)?.trim() === body) this.ctx.replyDrafts.delete(m.id);
      if (this.messageId() === m.id) {
        this.detail.set(updated);
        this.draft.set(this.ctx.replyDrafts.get(m.id) ?? '');
      }
      this.toast.success('Odpowiedź przekazana do wysyłki do ' + m.email);
      this.reload.update((n) => n + 1);
      void this.ctx.refreshInbox();
    } catch (e) {
      if (this.messageId() === m.id) this.replyError.set(ApiError.from(e).message);
      else this.toast.error('Nie udało się wysłać odpowiedzi. Szkic pozostał w rozmowie.');
    } finally {
      this.sending.set(false);
    }
  }

  protected async archive(m: StoreMessage, value: boolean): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.setArchived(this.ctx.tenantId(), m.id, value));
      this.toast.success(value ? 'Przeniesiono do archiwum' : 'Przywrócono z archiwum');
      await this.backToList();
    });
  }

  protected async markUnread(m: StoreMessage): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.setRead(this.ctx.tenantId(), m.id, false));
      await this.backToList();
    });
  }

  protected async remove(): Promise<void> {
    const id = this.messageId();
    if (!id) return;
    await this.run(async () => {
      await firstValueFrom(this.api.delete(this.ctx.tenantId(), id));
      this.ctx.replyDrafts.delete(id);
      this.confirmDelete.set(false);
      this.toast.success('Wiadomość usunięta');
      await this.backToList();
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await action();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  private async backToList(): Promise<void> {
    await this.router.navigate(['/sklep', this.ctx.tenantId(), 'wiadomosci'], { queryParams: this.keep() });
    this.reload.update((n) => n + 1);
    void this.ctx.refreshInbox();
  }

  /** Updates one row of the loaded list in place (read state) without refetching it. */
  private patchRow(m: StoreMessage): void {
    const page = this.list.value();
    if (!page?.items.some((r) => r.id === m.id && (r.readAt !== m.readAt || r.repliedAt !== m.repliedAt))) return;
    this.list.set({ ...page, items: page.items.map((r): StoreMessageSummary => (r.id === m.id ? { ...r, readAt: m.readAt, repliedAt: m.repliedAt } : r)) });
  }
}
