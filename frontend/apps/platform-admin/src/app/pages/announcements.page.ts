import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AdminAnnouncement, AdminAnnouncementsApi, AnnouncementStatus, SessionStore } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, EmptyStateComponent, LoadingComponent, PageHeaderComponent,
  icons, rxResource } from '@shopivo/shared-ui';

export const ANNOUNCEMENT_STATUS: Record<AnnouncementStatus, { label: string; tone: 'success' | 'info' | 'neutral' }> = {
  ACTIVE: { label: 'Wyświetlany', tone: 'success' },
  SCHEDULED: { label: 'Zaplanowany', tone: 'info' },
  ENDED: { label: 'Zakończony', tone: 'neutral' },
};

/** Who an announcement is for, in a few words. */
export function audienceLabel(a: Pick<AdminAnnouncement, 'audience' | 'planCodes' | 'stores'>, planNames: Record<string, string> = {}): string {
  if (a.audience === 'PLANS') return 'Plany: ' + a.planCodes.map((c) => planNames[c] ?? c).join(', ');
  if (a.audience === 'STORES') return a.stores.length === 1 ? a.stores[0].name : `${a.stores.length} wybranych sklepów`;
  return 'Wszystkie sklepy';
}

/** Announcements for merchants: bars above the merchant panel's pages. */
@Component({
  selector: 'sv-admin-announcements',
  imports: [RouterLink, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent,
    LoadingComponent, EmptyStateComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Komunikaty" description="Paski nad stronami panelu sklepu: planowane przerwy, nowe funkcje, zmiany w regulaminie. Dla wszystkich sklepów, wybranych planów albo wybranych sklepów.">
      @if (isAdmin) {<a sv-button routerLink="/komunikaty/nowy"><svg [lucideIcon]="icons.plus" />Nowy komunikat</a>}
    </sv-page-header>

    <sv-card class="mt-6" [flush]="true">
      @if (list.isLoading() && !list.value()) {
        <sv-loading variant="table" [rows]="5" />
      } @else if (list.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać komunikatów.</sv-alert></div>
      } @else if (!list.value()?.length) {
        <sv-empty-state icon="bell" title="Brak komunikatów" description="Komunikat pojawi się sprzedawcom nad każdą stroną panelu sklepu w wybranym okresie." />
      } @else {
        <div class="overflow-x-auto">
          <table class="sv-table min-w-[860px] table-fixed">
            <colgroup><col /><col class="w-[200px]" /><col class="w-[190px]" /><col class="w-[110px]" /><col class="w-[120px]" /></colgroup>
            <thead><tr><th scope="col">Komunikat</th><th scope="col">Odbiorcy</th><th scope="col">Okres</th><th scope="col" class="text-right">Zamknięte</th><th scope="col">Status</th></tr></thead>
            <tbody>
              @for (a of list.value(); track a.id) {
                <tr class="cursor-pointer hover:bg-row-hover" (click)="open(a)">
                  <td>
                    <a class="flex min-w-0 items-start gap-2 font-medium text-ink hover:underline" [routerLink]="['/komunikaty', a.id]" (click)="$event.stopPropagation()">
                      <span class="mt-[7px] size-1.5 shrink-0 rounded-full" [class]="a.tone === 'WARNING' ? 'bg-warning-ink' : 'bg-info-ink'"
                        [attr.aria-label]="a.tone === 'WARNING' ? 'Ważne' : 'Informacja'"></span>
                      <span class="truncate">{{ a.title }}</span>
                    </a>
                    <p class="truncate pl-3.5 text-[12.5px] text-ink-muted">{{ a.body }}</p>
                  </td>
                  <td>
                    <p class="truncate">{{ audience(a) }}</p>
                    <p class="text-[12.5px] text-ink-muted">{{ a.reach }} {{ storesWord(a.reach) }}</p>
                  </td>
                  <td class="text-[13px]">
                    <p class="whitespace-nowrap">od {{ a.startsAt | svDate }}</p>
                    <p class="whitespace-nowrap text-ink-muted">{{ a.endsAt ? 'do ' : 'bez daty końca' }}{{ a.endsAt ? (a.endsAt | svDate) : '' }}</p>
                  </td>
                  <td class="text-right tabular-nums">{{ a.dismissible ? a.dismissals : '—' }}</td>
                  <td><sv-badge [tone]="status[a.status].tone">{{ status[a.status].label }}</sv-badge></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </sv-card>
    <p class="mt-3 text-[12.5px] text-ink-muted">„Zamknięte” to liczba osób, które ukryły komunikat w swoim panelu. Każda osoba z zespołu sklepu zamyka go dla siebie.</p>
  `,
})
export class AnnouncementsPage {
  private readonly api = inject(AdminAnnouncementsApi);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly status = ANNOUNCEMENT_STATUS;
  protected readonly isAdmin = inject(SessionStore).isPlatformAdmin();
  protected readonly list = rxResource({ stream: () => this.api.list() });

  protected audience(a: AdminAnnouncement): string {
    return audienceLabel(a);
  }

  protected storesWord(n: number): string {
    if (n === 1) return 'sklep';
    const d = n % 10, t = n % 100;
    return d >= 2 && d <= 4 && (t < 12 || t > 14) ? 'sklepy' : 'sklepów';
  }

  protected open(a: AdminAnnouncement): void {
    void this.router.navigate(['/komunikaty', a.id]);
  }
}
