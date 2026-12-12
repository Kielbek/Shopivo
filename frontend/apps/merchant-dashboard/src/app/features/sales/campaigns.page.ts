import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { Campaign, CampaignStatus, CampaignsApi } from '@shopivo/api-client';
import { AlertComponent, BadgeComponent, ButtonComponent, DatePipe, EmptyStateComponent, LoadingComponent, PageHeaderComponent, icons } from '@shopivo/shared-ui';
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

/** E-mail campaigns to confirmed newsletter subscribers: drafts and what was sent, with delivery counts. */
@Component({
  selector: 'sv-campaigns-page',
  imports: [PlanLock, SectionTabsComponent, RouterLink, LucideDynamicIcon, PageHeaderComponent, AlertComponent, BadgeComponent, ButtonComponent,
    EmptyStateComponent, LoadingComponent, DatePipe],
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
        <div class="mt-4 overflow-x-auto rounded-[12px] border border-line bg-card">
          <table class="w-full min-w-[680px] text-left text-[13px]">
            <thead class="border-b border-line bg-canvas/60 text-[12px] text-ink-muted">
              <tr><th scope="col" class="px-4 py-2.5 font-medium">Temat</th><th scope="col" class="px-4 py-2.5 font-medium">Status</th>
                <th scope="col" class="px-4 py-2.5 text-right font-medium">Wysłano</th><th scope="col" class="px-4 py-2.5 font-medium">Data</th></tr>
            </thead>
            <tbody>
              @for (c of data.value()!.campaigns; track c.id) {
                <tr class="cursor-pointer border-b border-line last:border-0 hover:bg-hover" (click)="open(c)">
                  <td class="px-4 py-3"><a [routerLink]="[c.id]" class="font-medium text-ink hover:underline" (click)="$event.stopPropagation()">{{ c.subject }}</a></td>
                  <td class="px-4 py-3"><sv-badge [tone]="status[c.status].tone">{{ status[c.status].label }}</sv-badge></td>
                  <td class="px-4 py-3 text-right tabular-nums text-ink-soft">
                    @if (c.status === 'DRAFT' || c.status === 'SCHEDULED') {—} @else {{{ c.sentCount }} / {{ c.recipientsCount }}@if (c.failedCount) {<span class="text-danger-ink"> · {{ c.failedCount }} błędów</span>}}
                  </td>
                  <td class="px-4 py-3 whitespace-nowrap text-ink-muted">
                    @if (c.status === 'SCHEDULED' && c.scheduledAt) {<span class="text-ink-soft">wyślemy {{ c.scheduledAt | svDate }}</span>}
                    @else {{{ (c.sentAt ?? c.sendingAt ?? c.updatedAt) | svDate }}}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    }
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

  protected open(c: Campaign): void {
    void this.router.navigate(['/sklep', this.ctx.tenantId(), 'newsletter', 'kampanie', c.id]);
  }
}
