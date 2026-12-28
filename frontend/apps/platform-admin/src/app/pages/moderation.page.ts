import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminModerationApi, StoreSignals } from '@shopivo/api-client';
import {
  AlertComponent, CardComponent, DatePipe, EmptyStateComponent, LoadingComponent, PageHeaderComponent, TabsComponent,
  formatNumber, rxResource } from '@shopivo/shared-ui';
import { MODERATION_KIND, rulesText, signalText } from './moderation-labels';

/** Stores the platform team should look at, and the latest decisions. */
@Component({
  selector: 'sv-admin-moderation',
  imports: [RouterLink, PageHeaderComponent, CardComponent, AlertComponent, LoadingComponent, EmptyStateComponent, TabsComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Moderacja" description="Sklepy, które warto sprawdzić: nowe, bez dokumentów prawnych albo z dużą liczbą zwrotów lub anulowań. Decyzję i notatki zapisujesz na karcie sklepu." />

    <sv-tabs class="mt-6" label="Widok" [panels]="false" [tabs]="tabs()" [(active)]="tab" />

    <sv-card class="mt-3" [flush]="true">
      @if (data.isLoading() && !data.value()) {
        <sv-loading variant="table" [rows]="5" />
      } @else if (data.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać listy.</sv-alert></div>
      } @else if (data.value(); as d) {
        @if (tab() === 'queue') {
          @if (!d.queue.length) {
            <sv-empty-state icon="shieldCheck" title="Nic do sprawdzenia" description="Żaden aktywny sklep nie spełnia teraz warunków z opisu pod listą." />
          } @else {
            <div class="overflow-x-auto">
              <table class="sv-table min-w-[820px] table-fixed">
                <colgroup><col class="w-[260px]" /><col /><col class="w-[120px]" /><col class="w-[200px]" /></colgroup>
                <thead><tr><th scope="col">Sklep</th><th scope="col">Do sprawdzenia</th><th scope="col" class="text-right">Zamówienia</th><th scope="col">Ostatnia decyzja</th></tr></thead>
                <tbody>
                  @for (s of d.queue; track s.tenantId) {
                    <tr class="cursor-pointer align-top hover:bg-row-hover" (click)="open(s)">
                      <td>
                        <a class="block truncate font-medium text-ink hover:underline" [routerLink]="['/sklepy', s.tenantId]" (click)="$event.stopPropagation()">{{ s.storeName }}</a>
                        <p class="text-[12.5px] text-ink-muted">{{ s.publishedAt ? 'Opublikowany ' + (s.publishedAt | svDate: 'date') : 'Nieopublikowany' }}</p>
                      </td>
                      <td>
                        <ul class="grid gap-1">
                          @for (code of s.signals; track code) {
                            @let t = text(code, s);
                            <li class="min-w-0"><span class="font-medium text-ink">{{ t.label }}</span><span class="ml-1 text-ink-muted">· {{ t.detail }}</span></li>
                          }
                        </ul>
                      </td>
                      <td class="text-right tabular-nums">
                        {{ num(s.orders) }}
                        <p class="text-[12.5px] text-ink-muted">{{ d.thresholds.windowDays }} dni</p>
                      </td>
                      <td class="text-[13px]">
                        @if (s.lastDecision; as last) {
                          <p>{{ kind[last.kind] }}</p>
                          <p class="text-ink-muted">{{ last.at | svDate: 'date' }}</p>
                        } @else {
                          <span class="text-ink-muted">Jeszcze nie sprawdzany</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        } @else {
          @if (!d.recent.length) {
            <sv-empty-state icon="history" title="Brak decyzji" description="Decyzje zapisane na kartach sklepów pojawią się tutaj." />
          } @else {
            <ul class="divide-y divide-line">
              @for (r of d.recent; track r.createdAt + r.tenantId) {
                <li class="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                  <div class="min-w-0">
                    <p><a class="font-medium text-ink hover:underline" [routerLink]="['/sklepy', r.tenantId]">{{ r.storeName }}</a>
                      <span class="text-ink-soft"> · {{ kind[r.kind] }}</span></p>
                    @if (r.body) {<p class="mt-0.5 line-clamp-2 whitespace-pre-line text-[13px] text-ink-muted">{{ r.body }}</p>}
                  </div>
                  <p class="shrink-0 text-[12.5px] text-ink-muted sm:text-right">{{ r.createdAt | svDate }}@if (r.createdByName) {<br class="hidden sm:inline" /><span class="sm:hidden"> · </span>{{ r.createdByName }}}</p>
                </li>
              }
            </ul>
          }
        }
      }
    </sv-card>
    @if (data.value(); as d) {
      <p class="mt-3 text-[12.5px] leading-relaxed text-ink-muted">{{ rules(d.thresholds) }} Zgłoszeń od klientów i obciążeń zwrotnych platforma na razie nie zbiera.</p>
    }
  `,
})
export class ModerationPage {
  private readonly api = inject(AdminModerationApi);
  private readonly router = inject(Router);
  protected readonly kind = MODERATION_KIND;
  protected readonly tab = signal('queue');
  protected readonly data = rxResource({ stream: () => this.api.queue() });
  protected readonly tabs = computed(() => [
    { id: 'queue', label: 'Do sprawdzenia', count: this.data.value()?.queue.length },
    { id: 'recent', label: 'Ostatnie decyzje' },
  ]);
  protected readonly rules = rulesText;
  protected readonly num = (v: number) => formatNumber(v);

  protected text(code: StoreSignals['signals'][number], s: StoreSignals) {
    return signalText(code, s, this.data.value()!.thresholds);
  }

  protected open(s: StoreSignals): void {
    void this.router.navigate(['/sklepy', s.tenantId]);
  }
}
