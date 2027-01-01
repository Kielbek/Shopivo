import type { IllustrationName } from '@shopivo/shared-ui';
import { SectionTabsComponent } from '../store/section-tabs';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiError, ReviewsApi } from '@shopivo/api-client';
import { Review, ReviewStatus } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, EmptyStateComponent, LoadingComponent, PagerComponent, PageHeaderComponent,
  TabOption, TabsComponent, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

const STATUS_LABEL: Record<ReviewStatus, string> = { PENDING: 'Treść do moderacji', APPROVED: 'Opublikowana', REJECTED: 'Treść ukryta' };

/** Moderation of product reviews written by verified buyers. */
@Component({
  selector: 'sv-reviews-page',
  imports: [PagerComponent, SectionTabsComponent, FormsModule, RouterLink, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent,
    LoadingComponent, EmptyStateComponent, TabsComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Opinie" description="Opinie klientów, którzy kupili produkt. Gwiazdki widać od razu, treść po Twojej akceptacji." />
    <sv-section-tabs section="produkty" />
    <sv-alert tone="info" class="mt-6">Ukryta treść znika ze sklepu, ale ocena gwiazdkowa zostaje. Ukrywaj tylko treści niezgodne z zasadami (np. obraźliwe, niedotyczące produktu, z danymi osobowymi).
      Ukrywanie opinii tylko dlatego, że są negatywne, jest niedozwoloną praktyką rynkową.</sv-alert>
    <sv-card class="mt-4" [flush]="true">
      <div class="border-b border-line px-5 py-3"><sv-tabs label="Status opinii" [tabs]="tabs" [active]="tab()" (activeChange)="setTab($any($event))" /></div>
      <div role="tabpanel" [id]="'panel-' + tab()" [attr.aria-labelledby]="'tab-' + tab()">
        @if (reviews.isLoading() && !reviews.value()) {
          <sv-loading variant="table" [rows]="6" />
        } @else if (reviews.error()) {
          <div class="p-5"><sv-alert tone="error">Nie udało się wczytać opinii.</sv-alert></div>
        } @else if (!reviews.value()?.items?.length) {
          <sv-empty-state icon="star" [illustration]="empty().ill" [title]="empty().title" [description]="empty().text" />
        } @else {
          <ul>
            @for (r of reviews.value()!.items; track r.id) {
              <li class="border-b border-line px-5 py-4 last:border-b-0">
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span class="text-[15px] tracking-[2px] text-[#F5A524]" [attr.aria-label]="'Ocena ' + r.rating + ' na 5'">{{ '★★★★★'.slice(0, r.rating) }}<span class="text-[#D9DCE3]">{{ '★★★★★'.slice(r.rating) }}</span></span>
                  <span class="font-medium text-ink">{{ r.authorName }}</span>
                  <span class="text-[12px] text-ink-muted">{{ r.createdAt | svDate }}</span>
                  <sv-badge [tone]="r.status === 'APPROVED' ? 'success' : r.status === 'PENDING' ? 'warning' : 'neutral'" class="ml-auto">{{ statusLabel[r.status] }}</sv-badge>
                </div>
                <p class="mt-1 text-[12px] text-ink-muted">{{ r.productName ?? 'Produkt usunięty' }} ·
                  <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', r.orderId]">zamówienie {{ r.orderNumber }}</a></p>
                @if (r.photos?.length) {
              <div class="my-3 flex flex-wrap gap-2">@for (photo of r.photos; track $index) {
                <details><summary class="cursor-zoom-in"><img class="h-20 w-20 rounded object-cover" [src]="'data:image/jpeg;base64,' + photo" alt="Zdjęcie klienta"></summary>
                <img class="max-h-96 max-w-full object-contain" [src]="'data:image/jpeg;base64,' + photo" alt="Powiększone zdjęcie klienta"></details>
              }</div>
            }
            @if (r.body) {<p class="mt-2 whitespace-pre-line text-[14px] text-ink">{{ r.body }}</p>} @else {<p class="mt-2 text-[13px] text-ink-muted">Sama ocena, bez komentarza.</p>}
                @if (r.reply && replying() !== r.id) {
                  <div class="mt-3 rounded-[8px] bg-canvas px-3 py-2 text-[13px]"><p class="text-[12px] font-medium text-ink-muted">Twoja odpowiedź</p><p class="whitespace-pre-line">{{ r.reply }}</p></div>
                }
                @if (replying() === r.id) {
                  <form class="mt-3" (ngSubmit)="saveReply(r)">
                    <label class="sr-only" [for]="'reply-' + r.id">Odpowiedź</label>
                    <textarea [id]="'reply-' + r.id" name="reply" class="sv-input !h-24 py-2" maxlength="2000" [(ngModel)]="replyText"></textarea>
                    <div class="mt-2 flex gap-2">
                      <button sv-button size="sm" type="submit" [loading]="busy() === r.id">Zapisz odpowiedź</button>
                      <button sv-button size="sm" variant="secondary" type="button" (click)="replying.set(null)">Anuluj</button>
                    </div>
                  </form>
                }
                @if (canWrite && replying() !== r.id) {
                  <div class="mt-3 flex flex-wrap gap-2">
                    @if (r.status !== 'APPROVED') {<button sv-button size="sm" [loading]="busy() === r.id" (click)="moderate(r, 'APPROVED')">Opublikuj treść</button>}
                    @if (r.status !== 'REJECTED') {<button sv-button size="sm" variant="secondary" [disabled]="busy() === r.id" (click)="moderate(r, 'REJECTED')">Ukryj treść</button>}
                    <button sv-button size="sm" variant="ghost" (click)="startReply(r)">{{ r.reply ? 'Edytuj odpowiedź' : 'Odpowiedz publicznie' }}</button>
                  </div>
                }
              </li>
            }
          </ul>
        }
      </div>
      <sv-pager [(page)]="page" [totalPages]="reviews.value()?.totalPages ?? 1">Liczba opinii: {{ reviews.value()?.totalItems ?? 0 }}</sv-pager>
    </sv-card>
  `,
})
export class ReviewsPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(ReviewsApi);
  private readonly toast = inject(ToastService);
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly canWrite = this.ctx.can('CONTENT_WRITE');
  protected readonly empty = computed<{ ill: IllustrationName; title: string; text: string }>(() => ({
    PENDING: { ill: 'reviews-pending' as IllustrationName, title: 'Brak treści do moderacji', text: 'Tu trafiają opinie z treścią. Gwiazdki są w sklepie od razu, treść po Twojej akceptacji.' },
    APPROVED: { ill: 'reviews-approved' as IllustrationName, title: 'Brak opublikowanych opinii', text: 'Zaakceptowane opinie widzą klienci na stronach produktów.' },
    REJECTED: { ill: 'reviews-rejected' as IllustrationName, title: 'Brak ukrytych treści', text: 'Ukrywaj tylko treści niezgodne z zasadami — nie dlatego, że są negatywne.' },
  } as Record<string, { ill: IllustrationName; title: string; text: string }>)[this.tab()] ?? { ill: 'reviews', title: 'Brak opinii', text: 'Gdy klient oceni zakupiony produkt, opinia pojawi się tutaj.' });

  protected readonly tabs: TabOption[] = [
    { id: 'PENDING', label: 'Do moderacji' }, { id: 'APPROVED', label: 'Opublikowane' }, { id: 'REJECTED', label: 'Ukryte' }, { id: 'ALL', label: 'Wszystkie' },
  ];
  protected readonly tab = signal<ReviewStatus | 'ALL'>('PENDING');
  protected readonly busy = signal<string | null>(null);
  protected readonly replying = signal<string | null>(null);
  protected replyText = '';
  protected readonly page = signal(0);
  protected readonly reviews = rxResource({
    params: () => ({ t: this.ctx.tenantId(), page: this.page(), status: this.tab() === 'ALL' ? null : (this.tab() as ReviewStatus) }),
    stream: ({ params }) => this.api.list(params.t, params.status, params.page),
  });

  protected setTab(tab: ReviewStatus | 'ALL'): void {
    this.page.set(0);
    this.tab.set(tab);
    this.replying.set(null);
  }

  protected async moderate(r: Review, status: 'APPROVED' | 'REJECTED'): Promise<void> {
    this.busy.set(r.id);
    try {
      await firstValueFrom(this.api.moderate(this.ctx.tenantId(), r.id, status));
      this.toast.success(status === 'APPROVED' ? 'Treść opinii jest widoczna w sklepie.' : 'Treść ukryta. Ocena gwiazdkowa zostaje.');
      if (this.tab() !== 'ALL' && this.page() > 0 && this.reviews.value()?.items.length === 1) this.page.update((p) => p - 1);
      else this.reviews.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }

  protected startReply(r: Review): void {
    this.replyText = r.reply ?? '';
    this.replying.set(r.id);
  }

  protected async saveReply(r: Review): Promise<void> {
    this.busy.set(r.id);
    try {
      await firstValueFrom(this.api.reply(this.ctx.tenantId(), r.id, this.replyText.trim() || null));
      this.toast.success('Zapisano odpowiedź.');
      this.replying.set(null);
      this.reviews.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }
}
