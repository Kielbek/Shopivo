import { ChangeDetectionStrategy, Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApi, AdminBillingApi, AdminModerationApi, ApiError, SessionStore } from '@shopivo/api-client';
import { STORE_ROLE_LABELS, SUBSCRIPTION_STATUS_LABELS } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, DialogComponent, LoadingComponent, MoneyPipe,
  StatCardComponent, ToastService, formatMoney, formatNumber, rxResource } from '@shopivo/shared-ui';
import { catchError, firstValueFrom, of } from 'rxjs';
import { StoreModerationCard } from './store-moderation.card';

const DOMAIN_STATUS: Record<string, string> = {
  PENDING_VERIFICATION: 'Czeka na DNS', VERIFIED: 'Zweryfikowana', ACTIVE: 'Aktywna', FAILED: 'Błąd',
};

/** One store as the platform staff see it: who runs it, what it sells, its plan, team, domains and recent events. */
@Component({
  selector: 'sv-admin-tenant-detail',
  imports: [FormsModule, RouterLink, AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, DialogComponent,
    LoadingComponent, MoneyPipe, StatCardComponent, StoreModerationCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/sklepy" class="text-[13px] text-ink-muted hover:text-ink">← Sklepy</a>
    @if (details.isLoading() && !details.value()) {
      <sv-loading class="mt-6 block" variant="table" [rows]="6" />
    } @else if (details.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać sklepu.</sv-alert>
    } @else if (details.value(); as d) {
      <header class="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="text-[22px] font-semibold tracking-tight text-ink">{{ d.row.tenant.name }}</h1>
            @if (d.row.tenant.status === 'ACTIVE') {<sv-badge tone="success">Aktywny</sv-badge>}
            @else if (d.row.tenant.status === 'SUSPENDED') {<sv-badge tone="danger">Zawieszony</sv-badge>}
            @else {<sv-badge>Zamknięty</sv-badge>}
          </div>
          <p class="mt-1 text-ink-muted">{{ d.row.store?.primaryHostname ?? 'Bez adresu' }} · utworzony {{ d.row.tenant.createdAt | svDate: 'date' }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          @if (d.storeUrl) {<a sv-button variant="secondary" [href]="d.storeUrl" target="_blank" rel="noopener">Otwórz sklep</a>}
          @if (isAdmin) {
            @if (d.row.tenant.status === 'ACTIVE') {<button sv-button variant="danger" type="button" (click)="suspendOpen.set(true)">Zawieś</button>}
            @else if (d.row.tenant.status === 'SUSPENDED') {<button sv-button type="button" [loading]="busy()" (click)="reactivate()">Przywróć</button>}
          }
        </div>
      </header>
      @if (d.row.tenant.status === 'SUSPENDED' && d.row.tenant.suspendedReason) {
        <sv-alert tone="error" class="mt-4">Powód zawieszenia: {{ d.row.tenant.suspendedReason }}</sv-alert>
      }

      <div class="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <sv-stat-card label="Produkty" icon="tag" tone="blue" [value]="num(d.facts.counts.products)"
          [caption]="num(d.facts.counts.activeProducts) + ' aktywnych'" />
        <sv-stat-card label="Zamówienia" icon="basket" tone="green" [value]="num(d.facts.counts.orders)"
          [caption]="num(d.facts.counts.orders30d) + ' w ostatnich 30 dniach'" />
        <sv-stat-card label="Sprzedaż (30 dni)" icon="trending" tone="violet" [value]="money(d.facts.counts.revenue30dMinor, d.facts.counts.currency)"
          caption="Opłacone, bez anulowanych" />
        <sv-stat-card label="Klienci" icon="users" tone="orange" [value]="num(d.facts.counts.customers)"
          [caption]="d.facts.counts.lastOrderAt ? 'Ostatnie zamówienie ' + (d.facts.counts.lastOrderAt | svDate: 'date') : 'Brak zamówień'" />
      </div>

      <div class="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div class="grid min-w-0 content-start gap-4">
          <sv-admin-store-moderation [tenantId]="d.row.tenant.id" [storeName]="d.row.tenant.name" (changed)="audit.reload()" />

          <sv-card heading="Zespół" [subheading]="d.facts.team.length + ' ' + (d.facts.team.length === 1 ? 'osoba' : 'osób')" [flush]="true">
            <div class="overflow-x-auto px-3 pb-3 sm:px-5"><table class="sv-table min-w-[520px]">
              <thead><tr><th scope="col">Osoba</th><th scope="col">Rola</th><th scope="col">Od</th></tr></thead>
              <tbody>
                @for (m of d.facts.team; track m.userId) {
                  <tr>
                    <td><p class="font-medium">{{ fullName(m.firstName, m.lastName) || m.email }}</p><p class="text-ink-muted">{{ m.email }}</p></td>
                    <td>{{ roles[m.role] ?? m.role }}@if (m.status === 'DISABLED') {<span class="text-ink-muted"> · wyłączony</span>}</td>
                    <td class="whitespace-nowrap text-ink-soft">{{ m.since | svDate: 'date' }}</td>
                  </tr>
                }
              </tbody>
            </table></div>
          </sv-card>

          <sv-card heading="Ostatnie zdarzenia" subheading="Dziennik zmian w sklepie" [flush]="true">
            @if (audit.value()?.items?.length) {
              <ul class="divide-y divide-line px-5 pb-2">
                @for (e of audit.value()!.items; track e.id) {
                  <li class="flex items-center justify-between gap-3 py-2.5">
                    <span class="min-w-0 truncate font-mono text-[12px]">{{ e.action }}</span>
                    <time class="shrink-0 text-[12px] text-ink-muted">{{ e.createdAt | svDate }}</time>
                  </li>
                }
              </ul>
            } @else if (!audit.isLoading()) {
              <p class="px-5 pb-5 text-ink-muted">Brak zdarzeń.</p>
            }
          </sv-card>
        </div>

        <div class="grid min-w-0 content-start gap-4">
          <sv-card heading="Subskrypcja">
            @if (sub.value(); as s) {
              <dl class="grid min-w-0 grid-cols-1 gap-2.5">
                <div class="flex min-w-0 justify-between gap-3"><dt class="shrink-0 text-ink-muted">Plan</dt><dd class="font-medium">{{ s.summary.planName }}</dd></div>
                <div class="flex min-w-0 justify-between gap-3"><dt class="shrink-0 text-ink-muted">Status</dt><dd>{{ statusLabels[s.summary.status] }}</dd></div>
                @if (s.summary.status === 'TRIALING' && s.summary.trialEndsAt) {
                  <div class="flex min-w-0 justify-between gap-3"><dt class="shrink-0 text-ink-muted">Próba do</dt><dd>{{ s.summary.trialEndsAt | svDate: 'date' }}</dd></div>
                } @else if (s.summary.currentPeriodEnd) {
                  <div class="flex min-w-0 justify-between gap-3"><dt class="shrink-0 text-ink-muted">Okres do</dt><dd>{{ s.summary.currentPeriodEnd | svDate: 'date' }}</dd></div>
                }
                <div class="flex min-w-0 justify-between gap-3"><dt class="shrink-0 text-ink-muted">Miesięcznie netto</dt><dd class="tabular-nums">{{ s.summary.monthlyNetMinor | svMoney }}</dd></div>
                @if (s.summary.unpaidTotalMinor > 0) {
                  <div class="flex min-w-0 justify-between gap-3"><dt class="shrink-0 text-ink-muted">Do zapłaty</dt><dd class="font-medium text-danger tabular-nums">{{ s.summary.unpaidTotalMinor | svMoney }}</dd></div>
                }
              </dl>
              <a routerLink="/subskrypcje" [queryParams]="{ sklep: d.row.tenant.id }" class="mt-4 inline-block text-[13px] text-primary-strong hover:underline">Zarządzaj subskrypcją</a>
            } @else if (sub.isLoading()) {
              <sv-loading [rows]="3" />
            } @else {
              <p class="text-ink-muted">Brak subskrypcji.</p>
            }
          </sv-card>

          <sv-card heading="Dane sklepu">
            <dl class="grid min-w-0 grid-cols-1 gap-2.5">
              <div class="flex min-w-0 justify-between gap-3"><dt class="shrink-0 text-ink-muted">Właściciel</dt><dd class="min-w-0 truncate text-right">{{ d.row.owner?.email ?? '—' }}</dd></div>
              <div class="flex min-w-0 justify-between gap-3"><dt class="shrink-0 text-ink-muted">Kontakt</dt><dd class="min-w-0 truncate text-right">{{ d.row.store?.contactEmail || '—' }}</dd></div>
              <div class="flex min-w-0 justify-between gap-3"><dt class="shrink-0 text-ink-muted">Adres w Sklepoo</dt><dd class="min-w-0 truncate font-mono text-[12px]">{{ d.row.store?.slug ?? '—' }}</dd></div>
              <div class="flex min-w-0 justify-between gap-3"><dt class="shrink-0 text-ink-muted">Waluta i język</dt><dd class="min-w-0 truncate">{{ d.row.store?.defaultCurrency ?? '—' }} · {{ d.row.store?.defaultLocale ?? '—' }}</dd></div>
              <div class="flex min-w-0 justify-between gap-3"><dt class="shrink-0 text-ink-muted">Identyfikator</dt><dd class="min-w-0 truncate font-mono text-[12px]">{{ d.row.tenant.id.slice(0, 8) }}</dd></div>
            </dl>
          </sv-card>

          <sv-card heading="Domeny">
            @if (!d.facts.domains.length) {<p class="text-ink-muted">Brak domen.</p>}
            <ul class="grid min-w-0 grid-cols-1 gap-2.5">
              @for (dom of d.facts.domains; track dom.hostname) {
                <li class="flex min-w-0 items-center justify-between gap-3">
                  <span class="min-w-0 truncate" [title]="dom.hostname">{{ dom.hostname }}@if (dom.primary) {<span class="text-ink-muted"> · główna</span>}</span>
                  <span class="shrink-0 text-[12px] text-ink-muted">{{ dom.type === 'CUSTOM' ? (domainStatus[dom.status] ?? dom.status) : 'Sklepoo' }}</span>
                </li>
              }
            </ul>
          </sv-card>
        </div>
      </div>

      <sv-dialog heading="Zawiesić sklep?" [open]="suspendOpen()" (closed)="suspendOpen.set(false)">
        Zespół sklepu „{{ d.row.tenant.name }}” straci dostęp do panelu. Podaj powód — trafi do historii moderacji i dziennika zdarzeń.
        <label for="reason" class="sv-label mt-4">Powód</label>
        <textarea id="reason" class="sv-input mt-1.5" rows="3" maxlength="500" [(ngModel)]="reason"></textarea>
        <ng-container dialog-actions>
          <button sv-button variant="secondary" (click)="suspendOpen.set(false)">Anuluj</button>
          <button sv-button variant="danger" [disabled]="!reason.trim()" [loading]="busy()" (click)="suspend()">Zawieś sklep</button>
        </ng-container>
      </sv-dialog>
    }
  `,
})
export class TenantDetailPage {
  readonly id = input.required<string>();
  private readonly api = inject(AdminApi);
  private readonly billing = inject(AdminBillingApi);
  private readonly moderationApi = inject(AdminModerationApi);
  private readonly moderation = viewChild(StoreModerationCard);
  private readonly toast = inject(ToastService);
  protected readonly isAdmin = inject(SessionStore).isPlatformAdmin();
  protected readonly roles = STORE_ROLE_LABELS;
  protected readonly statusLabels = SUBSCRIPTION_STATUS_LABELS;
  protected readonly domainStatus = DOMAIN_STATUS;
  protected readonly busy = signal(false);
  protected readonly suspendOpen = signal(false);
  protected reason = '';

  protected readonly details = rxResource({ params: () => this.id(), stream: ({ params }) => this.api.tenantDetails(params) });
  protected readonly sub = rxResource({ params: () => this.id(), stream: ({ params }) => this.billing.subscription(params).pipe(catchError(() => of(undefined))) });
  protected readonly audit = rxResource({ params: () => this.id(), stream: ({ params }) => this.api.auditLogs(0, params, 8) });
  protected readonly name = computed(() => this.details.value()?.row.tenant.name ?? '');

  protected readonly num = (v: number) => formatNumber(v);
  protected readonly money = (v: number, currency: string) => formatMoney(v, currency);
  protected fullName(first: string | null, last: string | null): string {
    return [first, last].filter(Boolean).join(' ');
  }

  protected async suspend(): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.moderationApi.decide(this.id(), 'SUSPENDED', this.reason.trim()));
      this.toast.success(`Zawieszono sklep „${this.name()}”.`);
      this.suspendOpen.set(false);
      this.reason = '';
      this.details.reload();
      this.audit.reload();
      this.moderation()?.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async reactivate(): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.reactivateTenant(this.id()));
      this.toast.success(`Przywrócono sklep „${this.name()}”.`);
      this.details.reload();
      this.audit.reload();
      this.moderation()?.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
