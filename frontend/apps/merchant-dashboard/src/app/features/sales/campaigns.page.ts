import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, Campaign, CampaignStatus, CampaignsApi } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, DatePipe, DialogComponent, EmptyStateComponent, LoadingComponent, MenuComponent, MenuItemComponent,
  PageHeaderComponent, ToastService, formatMoney, icons,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { AUDIENCE } from './campaign-text';
import { PlanLock } from '../store/plan-lock';
import { SectionTabsComponent } from '../store/section-tabs';
import { StoreContext } from '../store/store-context';

export const CAMPAIGN_STATUS: Record<CampaignStatus, { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' }> = {
  DRAFT: { label: 'Szkic', tone: 'neutral' },
  SCHEDULED: { label: 'Zaplanowana', tone: 'info' },
  SENDING: { label: 'Wysyłanie', tone: 'info' },
  SENT: { label: 'Wysłana', tone: 'success' },
  CANCELED: { label: 'Zatrzymana', tone: 'warning' },
};

type Tab = 'all' | 'drafts' | 'scheduled' | 'sent';

const TAB_STATUSES: Record<Tab, CampaignStatus[] | null> = {
  all: null, drafts: ['DRAFT'], scheduled: ['SCHEDULED'], sent: ['SENDING', 'SENT', 'CANCELED'],
};

/**
 * E-mail campaigns to confirmed newsletter subscribers, by status: drafts, planned and sent ones with their results
 * (deliveries, people who clicked, orders within seven days of a click). Each row can be copied or deleted.
 */
@Component({
  selector: 'sv-campaigns-page',
  imports: [PlanLock, SectionTabsComponent, RouterLink, LucideDynamicIcon, PageHeaderComponent, AlertComponent, BadgeComponent, ButtonComponent,
    EmptyStateComponent, LoadingComponent, DatePipe, DialogComponent, MenuComponent, MenuItemComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Kampanie e-mail" description="Wiadomości do osób, które potwierdziły zapis na newsletter.">
      @if (canWrite) {<a sv-button [routerLink]="['nowa']"><svg [lucideIcon]="icons.plus" />Nowa kampania</a>}
    </sv-page-header>
    <sv-section-tabs section="klienci" />
    <sv-plan-lock class="mt-6 block" feature="marketing.tools" text="Możesz przeglądać kampanie, ale tworzenie i wysyłka wymagają wyższego planu." />

    @if (!canWrite) {
      <sv-alert class="mt-6">Twoja rola nie obejmuje marketingu.</sv-alert>
    } @else if (data.isLoading() && !data.value()) {
      <sv-loading class="mt-6" variant="table" [rows]="4" />
    } @else if (data.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać kampanii.</sv-alert>
    } @else {
      <p class="mt-6 text-[13px] text-ink-soft">
        Odbiorcy teraz: <strong class="tabular-nums text-ink">{{ data.value()!.audience }}</strong> potwierdzonych adresów.
        <a class="text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'newsletter']">Lista subskrybentów</a>
      </p>
      @if (!data.value()!.campaigns.length) {
        <div class="mt-4 rounded-[12px] border border-line bg-card">
          <sv-empty-state icon="mail" illustration="newsletter" title="Nie masz jeszcze kampanii"
            description="Napisz o nowościach, promocji albo poradniku. Każda wiadomość ma link do wypisania się, a wysyłamy ją tylko do potwierdzonych adresów.">
            <a sv-button class="mt-4" [routerLink]="['nowa']">Napisz pierwszą kampanię</a>
          </sv-empty-state>
        </div>
      } @else {
        <div class="mt-4 flex gap-1 overflow-x-auto border-b border-line" role="tablist" aria-label="Status kampanii">
          @for (t of tabs; track t.key) {
            <button type="button" role="tab" [attr.aria-selected]="tab() === t.key" class="-mb-px shrink-0 border-b-2 px-3 py-2 text-[13px] font-medium transition-colors"
              [class]="tab() === t.key ? 'border-ink text-ink' : 'border-transparent text-ink-soft hover:text-ink'" (click)="tab.set(t.key)">
              {{ t.label }} <span class="ml-1 rounded-full bg-canvas px-1.5 text-[11.5px] tabular-nums text-ink-muted">{{ counts()[t.key] }}</span>
            </button>
          }
        </div>
        @if (!shown().length) {
          <p class="rounded-b-[12px] border border-t-0 border-line bg-card px-4 py-10 text-center text-[13px] text-ink-muted">Brak kampanii w tej grupie.</p>
        } @else {
          <div class="relative overflow-x-auto rounded-b-[12px] border border-t-0 border-line bg-card">
            <table class="w-full min-w-[860px] text-left text-[13px]">
              <thead class="border-b border-line bg-canvas/60 text-[12px] text-ink-muted">
                <tr><th scope="col" class="px-4 py-2.5 font-medium">Temat</th><th scope="col" class="px-4 py-2.5 font-medium">Status</th>
                  <th scope="col" class="px-4 py-2.5 text-right font-medium">Wysłano</th>
                  <th scope="col" class="px-4 py-2.5 text-right font-medium" title="Osoby, które kliknęły link">Kliknęli</th>
                  <th scope="col" class="px-4 py-2.5 text-right font-medium" title="Zamówienia w ciągu 7 dni od kliknięcia">Zamówienia</th>
                  <th scope="col" class="px-4 py-2.5 font-medium">Data</th><th scope="col" class="w-12 px-2 py-2.5"><span class="sr-only">Akcje</span></th></tr>
              </thead>
              <tbody>
                @for (c of shown(); track c.id) {
                  <tr class="cursor-pointer border-b border-line last:border-0 hover:bg-hover" (click)="open(c)">
                    <td class="max-w-[320px] px-4 py-3"><a [routerLink]="[c.id]" class="block truncate font-medium text-ink hover:underline" (click)="$event.stopPropagation()">{{ c.subject }}</a>
                      <span class="block truncate text-[12px] text-ink-muted">{{ audience[c.audience ?? 'ALL'].label }}</span></td>
                    <td class="px-4 py-3"><sv-badge [tone]="status[c.status].tone">{{ status[c.status].label }}</sv-badge></td>
                    <td class="px-4 py-3 text-right tabular-nums text-ink-soft">
                      @if (c.status === 'DRAFT' || c.status === 'SCHEDULED') {—} @else {{{ c.sentCount }} / {{ c.recipientsCount }}@if (c.failedCount) {<span class="text-danger-ink"> · {{ c.failedCount }} błędów</span>}}
                    </td>
                    <td class="px-4 py-3 text-right tabular-nums">
                      @if (c.stats; as st) {{{ st.clickers }}@if (c.sentCount) {<span class="text-ink-muted"> · {{ percent(st.clickers, c.sentCount) }}</span>}} @else {<span class="text-ink-muted">—</span>}
                    </td>
                    <td class="px-4 py-3 text-right tabular-nums">
                      @if (c.stats; as st) {{{ st.orders }}@if (st.orders) {<span class="block text-[12px] text-ink-muted">{{ money(st.revenueMinor) }}</span>}} @else {<span class="text-ink-muted">—</span>}
                    </td>
                    <td class="px-4 py-3 whitespace-nowrap text-ink-muted">
                      @if (c.status === 'SCHEDULED' && c.scheduledAt) {<span class="text-ink-soft">wyślemy {{ c.scheduledAt | svDate }}</span>}
                      @else {{{ (c.sentAt ?? c.sendingAt ?? c.updatedAt) | svDate }}}</td>
                    <td class="px-2 py-3 text-right" (click)="$event.stopPropagation()">
                      <sv-menu floating [label]="'Akcje: ' + c.subject" triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-hover hover:text-ink">
                        <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
                        <button sv-menu-item type="button" (click)="duplicate(c)"><svg [lucideIcon]="icons.copy" />Duplikuj</button>
                        @if (c.status !== 'SENDING') {
                          <button sv-menu-item type="button" class="!text-danger-ink" (click)="deleting.set(c)"><svg [lucideIcon]="icons.trash" />Usuń</button>
                        }
                      </sv-menu>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
        <p class="mt-3 text-[12px] text-ink-muted">Zamówienia: złożone z adresu, który kliknął link w kampanii, w ciągu 7 dni od pierwszego kliknięcia (bez anulowanych).</p>
      }
    }

    <sv-dialog heading="Usunąć kampanię?" [open]="!!deleting()" (closed)="deleting.set(null)">
      <p class="text-[13.5px] text-ink-soft">„{{ deleting()?.subject }}” zniknie z listy razem ze zdjęciem@if (deleting()?.stats) { i wynikami}.
        Wysłanych wiadomości to nie cofnie. Tej operacji nie da się odwrócić.</p>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="deleting.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="remove()">Usuń</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class CampaignsPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CampaignsApi);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly status = CAMPAIGN_STATUS;
  protected readonly canWrite = this.ctx.can('MARKETING_WRITE');
  protected readonly data = rxResource({ params: () => (this.canWrite ? this.ctx.tenantId() : undefined), stream: ({ params }) => this.api.list(params) });
  private readonly toast = inject(ToastService);
  protected readonly audience = AUDIENCE;
  protected readonly money = formatMoney;
  protected readonly tab = signal<Tab>('all');
  protected readonly deleting = signal<Campaign | null>(null);
  protected readonly busy = signal(false);
  protected readonly tabs: { key: Tab; label: string }[] = [
    { key: 'all', label: 'Wszystkie' }, { key: 'drafts', label: 'Szkice' }, { key: 'scheduled', label: 'Zaplanowane' }, { key: 'sent', label: 'Wysłane' },
  ];
  protected readonly counts = computed(() => {
    const list = this.data.value()?.campaigns ?? [];
    return Object.fromEntries(this.tabs.map((t) => [t.key, list.filter((c) => matches(c, t.key)).length])) as Record<Tab, number>;
  });
  protected readonly shown = computed(() => (this.data.value()?.campaigns ?? []).filter((c) => matches(c, this.tab())));

  protected percent(part: number, of: number): string {
    return `${new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 }).format((100 * part) / of)}%`;
  }

  protected async duplicate(c: Campaign): Promise<void> {
    try {
      const copy = await firstValueFrom(this.api.duplicate(this.ctx.tenantId(), c.id));
      this.toast.success('Utworzono kopię kampanii.');
      void this.router.navigate(['/sklep', this.ctx.tenantId(), 'newsletter', 'kampanie', copy.id]);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }

  protected async remove(): Promise<void> {
    const c = this.deleting();
    if (!c) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.delete(this.ctx.tenantId(), c.id));
      this.toast.success('Usunięto kampanię.');
      this.deleting.set(null);
      this.data.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected open(c: Campaign): void {
    void this.router.navigate(['/sklep', this.ctx.tenantId(), 'newsletter', 'kampanie', c.id]);
  }
}

function matches(c: Campaign, tab: Tab): boolean {
  const statuses = TAB_STATUSES[tab];
  return !statuses || statuses.includes(c.status);
}
