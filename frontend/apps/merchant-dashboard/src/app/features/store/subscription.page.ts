import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, BillingApi } from '@shopivo/api-client';
import {
  BillingInterval, CHARGE_KIND_LABELS, CHARGE_STATUS_LABELS, Charge, ChargeStatus, Plan, PlanPrice, SUBSCRIPTION_EVENT_LABELS,
  SUBSCRIPTION_STATUS_LABELS, SubscriptionStatus, formatEntitlement,
} from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, BadgeTone, ButtonComponent, CardComponent, DatePipe, DialogComponent, EmptyStateComponent,
  FieldComponent, LoadingComponent, MoneyPipe, TabOption, TabsComponent, ToastService, formatMoney, isSafeRedirectUrl,
  formatNumber, icons, rxResource, PageHeaderComponent } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from './store-context';

const STATUS_TONE: Record<SubscriptionStatus, BadgeTone> = {
  TRIALING: 'info', ACTIVE: 'success', PAST_DUE: 'warning', CANCELED: 'neutral', EXPIRED: 'danger',
};
const CHARGE_TONE: Record<ChargeStatus, BadgeTone> = { OPEN: 'warning', PAID: 'success', FAILED: 'danger', VOID: 'neutral' };

/** Entitlements shown on plan cards, in this order. */
const HIGHLIGHTS = ['products.max', 'staff.max', 'storage.max_mb', 'orders.monthly.fair_use', 'domains.custom', 'marketing.tools',
  'integrations.external', 'analytics.advanced', 'ai.monthly_credits', 'support.priority'];

type Dialog =
  | { kind: 'checkout'; plan: Plan; price: PlanPrice }
  | { kind: 'change'; plan: Plan; price: PlanPrice; immediate: boolean }
  | { kind: 'cancel' };

@Component({
  selector: 'sv-subscription-page',
  imports: [PageHeaderComponent, FormsModule, LucideDynamicIcon, CardComponent, BadgeComponent, ButtonComponent, AlertComponent,
    LoadingComponent, EmptyStateComponent, TabsComponent, DialogComponent, FieldComponent, DatePipe, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `

    <sv-page-header title="Plan i rozliczenia" description="Twój plan, limity i historia płatności za Sklepoo." class="mb-6" />
    @if (confirming()) {
      <sv-alert tone="info" heading="Czekamy na potwierdzenie płatności" class="mt-6">
        Operator płatności przekazuje nam potwierdzenie zwykle w ciągu kilku sekund. Ta strona odświeży się sama.
      </sv-alert>
    }

    @if (sub.isLoading() && !sub.hasValue()) {
      <sv-loading class="mt-2" variant="detail" label="Wczytywanie subskrypcji…" />
    } @else if (sub.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać subskrypcji. <button class="underline" (click)="sub.reload()">Spróbuj ponownie</button></sv-alert>
    } @else if (sub.value(); as s) {
      @if (!s.paymentsAvailable && canManage) {
        <sv-alert tone="warning" class="mt-4">Płatności za subskrypcje są chwilowo niedostępne. Spróbuj później lub skontaktuj się z obsługą Sklepoo.</sv-alert>
      }
      @if (!canManage) {
        <sv-alert tone="info" class="mt-4">Subskrypcją zarządza właściciel sklepu.</sv-alert>
      }
      @if (s.unpaidCharges.length) {
        <div class="mb-4 space-y-2">
          @for (c of s.unpaidCharges; track c.id) {
            <div class="flex flex-col gap-3 rounded-[var(--radius-control)] bg-amber-50 border border-amber-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div class="min-w-0 text-[13px]">
                <p class="font-medium text-ink">{{ kindLabels[c.kind] }} — {{ c.plan?.name }} · {{ c.totalMinor | svMoney }} brutto</p>
                <p class="text-ink-muted">{{ c.number }} · okres {{ c.periodStart | svDate: 'date' }} – {{ c.periodEnd | svDate: 'date' }}
                  @if (c.status === 'FAILED') {<span class="text-danger-ink"> · poprzednia próba nieudana</span>}</p>
              </div>
              @if (canManage) {
                <button sv-button size="sm" class="shrink-0" [loading]="paying() === c.id" [disabled]="!s.paymentsAvailable || !!paying() || confirming()" (click)="pay(c)">
                  <svg [lucideIcon]="icons.payments" />Zapłać
                </button>
              }
            </div>
          }
        </div>
      }

      <sv-tabs label="Plan i rozliczenia" [tabs]="tabs" [(active)]="tab" />
      @if (tab() === 'plan') {
        <div role="tabpanel" id="panel-plan" aria-labelledby="tab-plan" class="mt-4 grid gap-4">
          <section class="sv-card">
            <div class="row pad">
              <div class="flex items-center gap-3">
                <span class="symbol"><svg [lucideIcon]="icons.payments" [size]="23" /></span>
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-[18px] font-semibold text-ink">Plan {{ s.plan?.name }}</h2>
                  <sv-badge [tone]="statusTone[s.status]">{{ statusLabels[s.status] }}</sv-badge>
                  @if (s.access === 'READ_ONLY') {<sv-badge tone="danger">Tylko do odczytu</sv-badge>}
                </div>
              </div>
              <button sv-button size="sm" [variant]="compare() ? 'secondary' : 'primary'"
                [attr.aria-expanded]="compare()" (click)="compare.set(!compare())">
                {{ compare() ? 'Wróć do limitów' : !canManage ? 'Porównaj plany' : s.status === 'ACTIVE' ? 'Zmień plan' : 'Wybierz plan' }}
              </button>
            </div>
            <dl class="facts pad">
              @if (s.price && s.status !== 'TRIALING') {
                <div><dt>Cena planu netto</dt><dd>{{ s.price.amountMinor | svMoney }} / {{ s.interval === 'YEAR' ? 'rok' : 'mies.' }}</dd></div>
                <div><dt>Z VAT ({{ vatPercent() }}%)</dt><dd>{{ gross(s.price.amountMinor) }}</dd></div>
              }
              @if (s.status === 'TRIALING') {
                <div><dt class="text-ink-muted">Koniec okresu próbnego</dt><dd class="mt-0.5 font-medium text-ink">{{ s.trialEndsAt | svDate: 'date' }}</dd></div>
              }
              @if (s.currentPeriodEnd && (s.status === 'ACTIVE' || s.status === 'PAST_DUE')) {
                <div><dt class="text-ink-muted">{{ s.cancelAtPeriodEnd ? 'Aktywna do' : 'Następne odnowienie' }}</dt><dd class="mt-0.5 font-medium text-ink">{{ s.currentPeriodEnd | svDate: 'date' }}</dd></div>
              }
              @if (s.status === 'PAST_DUE') {
                <div><dt class="text-ink-muted">Sklep działa do</dt><dd class="mt-0.5 font-medium text-warning-ink">{{ s.graceUntil | svDate: 'date' }}</dd></div>
              }
            </dl>
            <div class="note">
              <p class="max-w-2xl text-[13px] leading-5 text-ink-soft">{{ summary() }}</p>
              @if (s.pendingPlan) {
                <p class="mt-2 flex items-center gap-1.5 text-[13px] text-ink-soft">
                  <svg [lucideIcon]="icons.calendar" [size]="15" class="text-ink-muted" />
                  Od {{ s.currentPeriodEnd | svDate: 'date' }} plan zmieni się na <strong class="font-medium text-ink">{{ s.pendingPlan.name }}</strong>.
                </p>
              }
              @if (s.coupon) {
                <p class="mt-2 flex items-center gap-1.5 text-[13px] text-ink-soft">
                  <svg [lucideIcon]="icons.discount" [size]="15" class="text-ink-muted" />Kod rabatowy {{ s.coupon.code }}
                </p>
              }
            </div>
          </section>
          @if (compare()) {
            <div class="mt-1 flex flex-wrap items-center justify-between gap-3">
              <h2 class="text-[15px] font-semibold text-ink">Porównanie planów</h2>
              <sv-tabs label="Okres rozliczeniowy" [panels]="false" [tabs]="intervals" [(active)]="interval" />
            </div>

            @if (plans.isLoading() && !plans.hasValue()) {
              <sv-loading />
            } @else if (plans.error()) {
              <sv-alert tone="error">Nie udało się pobrać ofert. <button class="underline" (click)="plans.reload()">Spróbuj ponownie</button></sv-alert>
            } @else if (plans.value(); as p) {
              <div class="offers">
                @for (plan of p.plans; track plan.id) {
                  @let price = priceFor(plan);
                  @let current = isCurrent(plan);
                  <section class="sv-card flex flex-col p-5" [class.ring-2]="current" [class.ring-primary]="current"
                    [attr.aria-label]="'Plan ' + plan.name">
                    <div class="flex items-center justify-between gap-2">
                      <h3 class="text-[16px] font-semibold text-ink">{{ plan.name }}</h3>
                      @if (current) {<sv-badge tone="brand">Twój plan</sv-badge>}
                      @else if (s.pendingPlan?.id === plan.id) {<sv-badge tone="brand">Od następnego okresu</sv-badge>}
                    </div>
                    @if (plan.description) {<p class="mt-1 min-h-10 text-[13px] leading-5 text-ink-muted">{{ plan.description }}</p>}
                    @if (price) {
                      <p class="mt-4 flex items-baseline gap-1">
                        <span class="text-[26px] font-semibold tracking-[-0.02em] text-ink tabular-nums">{{ price.monthlyAmountMinor | svMoney }}</span>
                        <span class="text-[13px] text-ink-muted">netto / mies.</span>
                      </p>
                      <p class="text-[12px] text-ink-muted">
                        @if (price.interval === 'YEAR') {Rocznie {{ price.amountMinor | svMoney }} netto · {{ gross(price.amountMinor) }} z VAT}
                        @else {{{ gross(price.amountMinor) }} z VAT}
                      </p>
                    } @else {
                      <p class="mt-4 text-[13px] text-ink-muted">Niedostępny w tym okresie rozliczeniowym.</p>
                    }
                    <ul class="mt-4 flex-1 space-y-2 border-t border-line pt-4 text-[13px]">
                      @for (key of highlights; track key) {
                        @if (definition(key); as d) {
                          @let v = plan.entitlements[key];
                          <li class="flex items-start gap-2" [class.text-ink-muted]="d.kind === 'FEATURE' && v !== 'true'">
                            <svg [lucideIcon]="d.kind === 'FEATURE' && v !== 'true' ? icons.close : icons.check" [size]="15"
                              [class]="'mt-0.5 shrink-0 ' + (d.kind === 'FEATURE' && v !== 'true' ? 'text-ink-muted' : 'text-success-ink')" />
                            <span>
                              @if (d.kind === 'FEATURE') {{{ d.label }}}
                              @else {{{ d.label }}: <strong class="font-medium text-ink">{{ format(d.kind, v, key) }}</strong>}
                            </span>
                          </li>
                        }
                      }
                    </ul>
                    @if (canManage && price) {
                      <div class="mt-5">
                        @switch (actionFor(plan)) {
                          @case ('current') {<button sv-button variant="secondary" [block]="true" [disabled]="true">Obecny plan</button>}
                          @case ('checkout') {
                            <button sv-button [block]="true" [disabled]="!s.paymentsAvailable" (click)="openCheckout(plan, price)">Wybierz {{ plan.name }}</button>
                          }
                          @case ('change') {
                            <button sv-button variant="secondary" [block]="true" [disabled]="!s.paymentsAvailable && isUpgrade(plan, price)"
                              (click)="openChange(plan, price)">{{ s.plan?.id === plan.id ? 'Zmień okres rozliczeniowy' : 'Wybierz ' + plan.name }}</button>
                          }
                          @case ('blocked') {<button sv-button variant="secondary" [block]="true" [disabled]="true">Najpierw opłać zaległość</button>}
                        }
                      </div>
                    }
                  </section>
                }
              </div>
              <p class="mt-3 text-[12px] text-ink-muted">
                Limity oznaczone jako „uczciwe użytkowanie” nigdy nie blokują sklepu ani zakupów Twoich klientów — po ich
                przekroczeniu poinformujemy Cię i zaproponujemy wyższy plan.
              </p>
            }
          } @else {
            <sv-card heading="Wykorzystanie w tym miesiącu">
              @if (!s.usage.length) {
                <p class="text-[13px] text-ink-muted">Dane o wykorzystaniu pojawią się po pierwszej aktualizacji.</p>
              } @else {
                <ul class="grid gap-5">
                  @for (u of s.usage; track u.metric) {
                    <li>
                      <div class="flex items-baseline justify-between gap-3 text-[13px]">
                        <span class="text-ink-soft">{{ u.label }}@if (u.fairUse) {<span class="text-ink-muted"> · limit orientacyjny</span>}</span>
                        <span class="shrink-0 whitespace-nowrap font-medium tabular-nums text-ink">{{ number(u.value) }} / {{ u.limit === -1 ? 'bez limitu' : number(u.limit) }}</span>
                      </div>
                      @if (u.limit > 0) {
                        <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas" role="progressbar" [attr.aria-valuenow]="u.value > u.limit ? u.limit : u.value"
                          aria-valuemin="0" [attr.aria-valuemax]="u.limit" [attr.aria-label]="u.label">
                          <div class="h-full rounded-full" [class]="u.value > u.limit ? 'bg-warning' : 'bg-primary'"
                            [style.width.%]="percent(u.value, u.limit)"></div>
                        </div>
                      }
                    </li>
                  }
                </ul>
              }
            </sv-card>

            @if (s.entitlements.length) {
              <details class="sv-card">
                <summary class="cursor-pointer p-5 text-[14px] font-medium">Funkcje i limity planu {{ s.plan?.name }}</summary>
                <dl class="px-5 pb-4 divide-y divide-line text-[13px]">
                  @for (e of s.entitlements; track e.key) {
                    <div class="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                      <dt class="text-ink-soft">{{ e.label }}</dt>
                      <dd class="flex items-center gap-2 font-medium text-ink">
                        @if (e.overridden) {<sv-badge tone="brand">indywidualnie</sv-badge>}
                        {{ format(e.kind, e.value, e.key) }}
                      </dd>
                    </div>
                  }
                </dl>
              </details>
            }
            @if (canManage && (s.status === 'ACTIVE' || s.status === 'TRIALING' || s.status === 'PAST_DUE')) {
              <div class="flex justify-end">
                @if (s.cancelAtPeriodEnd) {
                  <button sv-button variant="secondary" size="sm" [loading]="busy()" (click)="resume()">Wznów subskrypcję</button>
                } @else {
                  <button sv-button variant="ghost" size="sm" (click)="dialog.set({ kind: 'cancel' })">
                    {{ s.status === 'TRIALING' ? 'Nie kontynuuj po okresie próbnym' : 'Zakończ subskrypcję' }}
                  </button>
                }
              </div>
            }

          }
        </div>
      }

      @if (tab() === 'payments') {
        <div role="tabpanel" id="panel-payments" aria-labelledby="tab-payments" class="sv-card mt-4">
          <div class="row pad">
            <h2>Płatności i faktury</h2>
            @if (charges.hasValue() && charges.value()?.length) {
              <select aria-label="Filtr płatności" class="rounded-full border border-line px-3 py-1.5" [ngModel]="filter()" (ngModelChange)="filter.set($event)">
                <option value="all">Wszystkie płatności</option>
                <option value="due">Do zapłaty</option>
                <option value="paid">Opłacone</option>
                <option value="invoice">Z fakturą</option>
              </select>
            }
          </div>
          @if (!canManage) {
            <p class="pad">Płatności są dostępne dla właściciela sklepu.</p>
          } @else if (charges.error()) {
            <sv-alert tone="error">Nie udało się pobrać płatności. <button class="underline" (click)="charges.reload()">Spróbuj ponownie</button></sv-alert>
          } @else if (charges.isLoading()) {
            <sv-loading />
          } @else if (!charges.value()?.length) {
            <sv-empty-state icon="receipt" illustration="receipts" title="Brak płatności" description="Tu pojawią się płatności za subskrypcję." />
          } @else {
            @for (c of filtered(); track c.id) {
              <article class="charge pad">
                <div><strong>{{ kindLabels[c.kind] }} · {{ c.plan?.name }}</strong>
                  <small>{{ c.number }}</small>
                  <small>{{ c.periodStart | svDate: 'date' }} – {{ c.periodEnd | svDate: 'date' }}</small>
                </div>
                <div><strong>{{ c.totalMinor | svMoney }}</strong><small>brutto</small>
                  @if (c.discountMinor > 0) {<span class="block text-[11px] text-ink-muted">rabat {{ c.discountMinor | svMoney }} netto</span>}

                </div>
                <div><sv-badge [tone]="chargeTone[c.status]">{{ chargeLabels[c.status] }}</sv-badge>
                  @if (c.paidAt) { <small>{{ c.paidAt | svDate: 'date' }}</small> }
                </div>
                <div>
                  @switch (c.invoiceStatus) {
                    @case ('ISSUED') {
                      @if (c.invoiceUrl) {<a class="inline-flex items-center gap-1 font-medium text-primary-strong hover:underline" [href]="c.invoiceUrl" target="_blank" rel="noopener noreferrer">{{ c.invoiceNumber || 'Otwórz fakturę' }}<svg [lucideIcon]="icons.external" [size]="14" /></a>} @else {<span>{{ c.invoiceNumber }}</span>}
                    }
                    @case ('PENDING') {<span class="text-ink-muted">Wystawianie faktury…</span>}
                    @case ('FAILED') {<span class="text-ink-muted">Błąd wystawiania faktury</span>}
                  }
                  @if (c.status === 'OPEN' || c.status === 'FAILED') {
                    <button sv-button size="sm" [disabled]="!s.paymentsAvailable || !!paying() || confirming()" [loading]="paying() === c.id" (click)="pay(c)">Zapłać</button>
                  }
                </div>
              </article>
            } @empty {
              <p class="pad">Brak płatności pasujących do filtra. <button class="underline" (click)="filter.set('all')">Pokaż wszystkie</button></p>
            }
            <p class="note">Zestawienie płatności nie jest fakturą VAT.</p>
          }
        </div>
      }
      @if (tab() === 'history') {
        <div role="tabpanel" id="panel-history" aria-labelledby="tab-history">
          <sv-card class="mt-5" heading="Historia subskrypcji" [flush]="true">
            @if (!canManage) {
              <p class="px-5 pb-5 text-[13px] text-ink-muted">Historia jest dostępna dla właściciela sklepu.</p>
            } @else if (history.error()) {
              <sv-alert tone="error">Nie udało się pobrać historii. <button class="underline" (click)="history.reload()">Spróbuj ponownie</button></sv-alert>
            } @else if (history.isLoading()) {
              <sv-loading />
            } @else if (!history.value()?.length) {
              <sv-empty-state icon="audit" illustration="audit" title="Brak zdarzeń" description="Zmiany planu i płatności pojawią się tutaj." />
            } @else {
              <ol class="px-5 pb-4">
                @for (h of history.value(); track $index) {
                  <li class="flex flex-wrap items-start justify-between gap-2 border-b border-line py-3 last:border-b-0">
                    <div class="min-w-0 text-[13px]">
                      <p class="font-medium text-ink">{{ eventLabels[h.type] ?? h.type }}</p>
                      @if (h.planCode) {<p class="text-ink-muted">Plan {{ h.planCode }}</p>}
                    </div>
                    <time class="shrink-0 text-[12px] text-ink-muted" [attr.datetime]="h.createdAt">{{ h.createdAt | svDate }}</time>
                  </li>
                }
              </ol>
            }
          </sv-card>
        </div>
      }
    }

    <!-- Dialogs -->
    @let d = dialog();
    <sv-dialog [heading]="dialogHeading()" [open]="!!d" (closed)="closeDialog()">
      @if (d?.kind === 'checkout' && d.kind === 'checkout') {
        <div class="space-y-4">
          @if (subscription()?.status === 'TRIALING') {
            <p>Okres próbny trwa do {{ subscription()?.trialEndsAt | svDate: 'date' }}. Płatny okres zacznie się po jego zakończeniu — nie tracisz pozostałych dni.</p>
          } @else {
            <p>Plan zacznie działać zaraz po zaksięgowaniu płatności.</p>
          }
          <dl class="space-y-1.5 rounded-[var(--radius-control)] bg-canvas p-4 text-[13px]">
            <div class="flex justify-between"><dt class="text-ink-soft">Plan {{ d.plan.name }} ({{ d.price.interval === 'YEAR' ? 'rocznie' : 'miesięcznie' }})</dt><dd class="tabular-nums">{{ d.price.amountMinor | svMoney }}</dd></div>
            <div class="flex justify-between"><dt class="text-ink-soft">VAT {{ vatPercent() }}%</dt><dd class="tabular-nums">{{ vat(d.price.amountMinor) | svMoney }}</dd></div>
            <div class="flex justify-between border-t border-line pt-1.5 font-semibold text-ink"><dt>Do zapłaty</dt><dd class="tabular-nums">{{ d.price.amountMinor + vat(d.price.amountMinor) | svMoney }}</dd></div>
          </dl>
          <sv-field label="Kod rabatowy" for="coupon" [optional]="true" hint="Rabat zostanie naliczony przy płatności.">
            <input id="coupon" class="sv-input uppercase" [(ngModel)]="coupon" maxlength="40" autocomplete="off" />
          </sv-field>
          @if (dialogError(); as e) {<sv-alert tone="error">{{ e }}</sv-alert>}
          <p class="text-[12px] text-ink-muted">Przekierujemy Cię do operatora płatności (BLIK, przelew, karta).</p>
        </div>
      } @else if (d?.kind === 'change' && d.kind === 'change') {
        <div class="space-y-3">
          @if (d.immediate) {
            <p>Plan <strong class="font-medium text-ink">{{ d.plan.name }}</strong> zacznie działać od razu po płatności. Od ceny
              odejmiemy niewykorzystaną część bieżącego okresu — dokładną kwotę zobaczysz u operatora płatności.</p>
          } @else {
            <p>Plan <strong class="font-medium text-ink">{{ d.plan.name }}</strong> zacznie obowiązywać od
              {{ subscription()?.currentPeriodEnd | svDate: 'date' }}. Do tego dnia korzystasz z obecnego planu.</p>
            <p class="text-[13px] text-ink-muted">Sprawdź, czy sklep mieści się w limitach nowego planu (np. liczba osób w zespole).</p>
          }
          @if (dialogError(); as e) {<sv-alert tone="error">{{ e }}</sv-alert>}
        </div>
      } @else if (d?.kind === 'cancel') {
        <div class="space-y-3">
          @if (subscription()?.status === 'TRIALING') {
            <p>Po zakończeniu okresu próbnego ({{ subscription()?.trialEndsAt | svDate: 'date' }}) sklep przestanie przyjmować nowe zamówienia.</p>
          } @else if (subscription()?.status === 'PAST_DUE') {
            <p>Subskrypcja zakończy się od razu, a sklep przestanie przyjmować nowe zamówienia.</p>
          } @else {
            <p>Subskrypcja pozostanie aktywna do {{ subscription()?.currentPeriodEnd | svDate: 'date' }}. Potem sklep przestanie przyjmować
              nowe zamówienia. Dane zachowamy — możesz wrócić w każdej chwili.</p>
          }
          @if (dialogError(); as e) {<sv-alert tone="error">{{ e }}</sv-alert>}
        </div>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="closeDialog()">Anuluj</button>
        @if (d?.kind === 'cancel') {
          <button sv-button variant="danger" type="button" [loading]="busy()" (click)="cancel()">Zakończ subskrypcję</button>
        } @else {
          <button sv-button type="button" [loading]="busy()" (click)="confirm()">
            {{ d?.kind === 'change' && !$any(d).immediate ? 'Zaplanuj zmianę' : 'Przejdź do płatności' }}
          </button>
        }
      </ng-container>
    </sv-dialog>
  `,

  styles: `
    :host {display:block;container:billing / inline-size;font-size:13px;color:var(--color-ink);overflow-wrap:anywhere}
    .row,.symbol {display:flex;align-items:center}
    .row {justify-content:space-between;flex-wrap:wrap;gap:14px}
    .pad {padding:19px 21px}
    .symbol {width:44px;height:44px;justify-content:center;border-radius:12px;background:var(--color-primary-soft);color:var(--color-primary)}
    h2 {font-size:16px;font-weight:600;letter-spacing:-.02em}
    .facts,.charge,.note {border-top:1px solid var(--color-line)}
    .facts {display:flex;flex-wrap:wrap;gap:18px}
    .facts:empty {display:none}
    .facts div {flex:1 1 135px}
    .facts dt,small,.note {color:var(--color-ink-soft)}
    .facts dd {font-size:16px;font-weight:550;letter-spacing:-.02em;margin-top:4px}
    .note {padding:13px 21px;background:var(--color-table-head);border-radius:0 0 16px 16px}
    .offers {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:14px}
    .charge {display:grid;grid-template-columns:2fr 1fr 1fr 1.2fr;align-items:center;gap:12px}
    .charge div:last-child {text-align:right}
    small {display:block;font-size:12px;margin-top:3px}
    strong {font-weight:550}
    @container billing (max-width:620px) {
      .pad {padding:16px}
      .charge {grid-template-columns:1fr auto}
      .charge div:nth-child(2) {text-align:right}
      .facts div {flex-basis:100%;display:flex;align-items:baseline;justify-content:space-between;gap:8px}
      .facts dd {font-size:14px;margin:0;text-align:right}
      .facts {gap:10px}
    }
  `,
})
export class SubscriptionPage implements OnInit {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(BillingApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly icons = icons;

  /** Set by the payment operator's return redirect (`?platnosc=<chargeId>`). */
  readonly platnosc = input<string>();
  /** Plan picked in the full-screen offer (`?plan=<code>&okres=MONTH|YEAR`): its checkout opens right away. */
  readonly plan = input<string>();
  readonly okres = input<string>();
  private preselected = false;

  protected readonly statusLabels = SUBSCRIPTION_STATUS_LABELS;
  protected readonly statusTone = STATUS_TONE;
  protected readonly chargeLabels = CHARGE_STATUS_LABELS;
  protected readonly chargeTone = CHARGE_TONE;
  protected readonly kindLabels = CHARGE_KIND_LABELS;
  protected readonly eventLabels = SUBSCRIPTION_EVENT_LABELS;
  protected readonly highlights = HIGHLIGHTS;
  protected readonly canManage = this.ctx.can('BILLING_MANAGE');

  protected readonly tabs: TabOption[] = [
    { id: 'plan', label: 'Plan i limity' }, { id: 'payments', label: 'Płatności' }, { id: 'history', label: 'Historia' },
  ];
  protected readonly intervals: TabOption[] = [{ id: 'MONTH', label: 'Miesięcznie' }, { id: 'YEAR', label: 'Rocznie' }];
  protected readonly tab = signal('plan');
  protected readonly interval = signal<string>('MONTH');
  protected coupon = '';

  protected readonly dialog = signal<Dialog | null>(null);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly paying = signal<string | null>(null);
  protected readonly confirming = signal(false);

  protected readonly sub = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.subscription(params) });
  protected readonly subscription = computed(() => this.sub.hasValue() ? this.sub.value() : undefined);
  protected readonly plans = rxResource({ stream: () => this.api.plans() });
  protected readonly charges = rxResource({
    params: () => (this.canManage && this.tab() === 'payments' ? this.ctx.tenantId() : undefined),
    stream: ({ params }) => this.api.charges(params),
  });

  protected readonly compare = signal(false);
  protected readonly filter = signal('all');
  protected readonly filtered = computed(() => {
    const rows = this.charges.hasValue() ? this.charges.value() ?? [] : [];
    switch (this.filter()) {
      case 'paid': return rows.filter(c => c.status === 'PAID');
      case 'due': return rows.filter(c => c.status === 'OPEN' || c.status === 'FAILED');
      case 'invoice': return rows.filter(c => c.invoiceStatus === 'ISSUED');
      default: return rows;
    }
  });
  protected readonly history = rxResource({
    params: () => (this.canManage && this.tab() === 'history' ? this.ctx.tenantId() : undefined),
    stream: ({ params }) => this.api.history(params),
  });

  protected readonly vatPercent = computed(() => (this.subscription()?.vatRateBps ?? 2300) / 100);

  protected readonly summary = computed(() => {
    const s = this.subscription();
    if (!s) return '';
    const date = (iso: string | null) => (iso ? new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long' }).format(new Date(iso)) : '—');
    switch (s.status) {
      case 'TRIALING':
        return s.cancelAtPeriodEnd
          ? `Okres próbny kończy się ${date(s.trialEndsAt)} i nie będzie kontynuowany.`
          : `Korzystasz z pełnych możliwości planu ${s.plan?.name} za darmo do ${date(s.trialEndsAt)}. Wybierz plan, aby sklep działał dalej.`;
      case 'ACTIVE':
        return s.cancelAtPeriodEnd
          ? `Subskrypcja zakończy się ${date(s.currentPeriodEnd)}. Do tego dnia wszystko działa normalnie.`
          : `Płatność za kolejny okres pojawi się 7 dni przed odnowieniem.`;
      case 'PAST_DUE':
        return `Płatność za bieżący okres nie wpłynęła. Sklep działa do ${date(s.graceUntil)} — opłać subskrypcję, aby uniknąć przerwy.`;
      case 'CANCELED':
        return 'Subskrypcja została zakończona. Sklep nie przyjmuje nowych zamówień — wybierz plan, aby wrócić do sprzedaży.';
      case 'EXPIRED':
        return 'Subskrypcja wygasła. Sklep nie przyjmuje nowych zamówień. Twoje dane są bezpieczne — po opłaceniu planu sklep wraca do sprzedaży.';
    }
  });

  protected readonly dialogHeading = computed(() => {
    const d = this.dialog();
    if (!d) return '';
    if (d.kind === 'cancel') return 'Zakończyć subskrypcję?';
    if (d.kind === 'checkout') return `Plan ${d.plan.name}`;
    return d.immediate ? `Zmiana planu na ${d.plan.name}` : `Zmiana planu od następnego okresu`;
  });

  constructor() {
    // Default the interval toggle to the current one.
    effect(() => {
      const s = this.subscription();
      if (s?.interval && !this.plan()) this.interval.set(s.interval);
    });
    effect(() => {
      const code = this.plan(), s = this.subscription(), p = (this.plans.hasValue() ? this.plans.value() : undefined);
      if (!code || this.preselected || !s || !p) return;
      this.preselected = true;
      this.compare.set(true);
      const interval = this.okres() === 'YEAR' ? 'YEAR' : 'MONTH';
      this.interval.set(interval);
      const plan = p.plans.find((x) => x.code === code);
      const price = plan?.prices.find((x) => x.interval === interval);
      if (plan && price && this.canManage && s.paymentsAvailable && this.actionFor(plan) === 'checkout') this.openCheckout(plan, price);
      void this.router.navigate([], { queryParams: { plan: null, okres: null }, queryParamsHandling: 'merge', replaceUrl: true });
    });
    effect(() => {
      const s = this.subscription();
      if (s) this.ctx.setSubscription(s);
    });
  }

  ngOnInit(): void {
    const chargeId = this.platnosc();
    if (chargeId && this.canManage) void this.awaitConfirmation(chargeId);
  }

  protected priceFor(plan: Plan): PlanPrice | undefined {
    return plan.prices.find((p) => p.interval === this.interval());
  }

  protected definition(key: string) {
    return (this.plans.hasValue() ? this.plans.value() : undefined)?.entitlements.find((e) => e.key === key);
  }

  protected isCurrent(plan: Plan): boolean {
    const s = this.subscription();
    if (!s?.plan || s.plan.id !== plan.id) return false;
    return s.status === 'ACTIVE' || s.status === 'PAST_DUE' ? s.interval === this.interval() : s.status === 'TRIALING';
  }

  protected actionFor(plan: Plan): 'current' | 'checkout' | 'change' | 'blocked' {
    const s = this.subscription()!;
    if (s.status === 'ACTIVE') {
      return s.plan?.id === plan.id && s.interval === this.interval() ? 'current' : 'change';
    }
    if (s.status === 'PAST_DUE') return s.plan?.id === plan.id && s.interval === this.interval() ? 'current' : 'blocked';
    return 'checkout';
  }

  /** Mirrors the backend rule: higher monthly price or switching to yearly billing takes effect immediately. */
  protected isUpgrade(plan: Plan, price: PlanPrice): boolean {
    const s = this.subscription();
    if (!s?.price) return true;
    return price.monthlyAmountMinor > s.price.monthlyAmountMinor || (price.interval === 'YEAR' && s.interval === 'MONTH');
  }

  protected format = formatEntitlement;
  protected number = formatNumber;

  protected vat(net: number): number {
    return Math.round((net * (this.subscription()?.vatRateBps ?? 2300)) / 10_000);
  }

  protected gross(net: number): string {
    return formatMoney(net + this.vat(net));
  }

  protected percent(value: number, limit: number): number {
    return Math.min(100, Math.round((value / limit) * 100));
  }

  protected openCheckout(plan: Plan, price: PlanPrice): void {
    this.coupon = '';
    this.dialogError.set(null);
    this.dialog.set({ kind: 'checkout', plan, price });
  }

  protected openChange(plan: Plan, price: PlanPrice): void {
    this.dialogError.set(null);
    this.dialog.set({ kind: 'change', plan, price, immediate: this.isUpgrade(plan, price) });
  }

  protected closeDialog(): void {
    if (!this.busy()) this.dialog.set(null);
  }

  protected async confirm(): Promise<void> {
    const d = this.dialog();
    if (!d || d.kind === 'cancel') return;
    this.busy.set(true);
    this.dialogError.set(null);
    const tenantId = this.ctx.tenantId();
    try {
      if (d.kind === 'checkout') {
        const start = await firstValueFrom(this.api.checkout(tenantId, d.plan.code, d.price.interval as BillingInterval, this.coupon.trim()));
        await this.followPayment(start.paymentUrl, start.charge);
      } else {
        const result = await firstValueFrom(this.api.change(tenantId, d.plan.code, d.price.interval as BillingInterval));
        if (result.scheduled) {
          this.dialog.set(null);
          this.toast.success(`Plan ${d.plan.name} zacznie obowiązywać od następnego okresu.`);
          this.reloadAll();
        } else if (result.payment) {
          await this.followPayment(result.payment.paymentUrl, result.payment.charge);
        }
      }
    } catch (e) {
      this.dialogError.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async pay(charge: Charge): Promise<void> {
    if (!this.canManage || !this.subscription()?.paymentsAvailable || this.paying() || this.confirming()) return;
    this.paying.set(charge.id);
    try {
      const start = await firstValueFrom(this.api.pay(this.ctx.tenantId(), charge.id));
      await this.followPayment(start.paymentUrl, start.charge);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.paying.set(null);
    }
  }

  protected async cancel(): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.cancel(this.ctx.tenantId()));
      this.dialog.set(null);
      this.toast.success('Subskrypcja została anulowana.');
      this.reloadAll();
    } catch (e) {
      this.dialogError.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async resume(): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.resume(this.ctx.tenantId()));
      this.toast.success('Subskrypcja będzie kontynuowana.');
      this.reloadAll();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  /** Sends the merchant to the operator, or — for fully discounted charges — just refreshes. */
  private async followPayment(url: string | null, charge: Charge): Promise<void> {
    if (url) {
      if (!isSafeRedirectUrl(url)) {
        this.toast.error('Operator płatności zwrócił nieprawidłowy adres. Spróbuj ponownie lub skontaktuj się z obsługą.');
        return;
      }
      window.location.assign(url);
      return;
    }
    this.dialog.set(null);
    this.toast.success(charge.status === 'PAID' ? 'Gotowe — plan jest aktywny.' : 'Zapisano.');
    this.reloadAll();
  }

  /** After returning from the operator, poll until the notification has been processed (max ~30 s). */
  private async awaitConfirmation(chargeId: string): Promise<void> {
    this.confirming.set(true);
    let alive = true;
    this.destroyRef.onDestroy(() => (alive = false));
    for (let attempt = 0; attempt < 15 && alive; attempt++) {
      try {
        const charges = await firstValueFrom(this.api.charges(this.ctx.tenantId()));
        if (!alive) return;
        const charge = charges.find(c => c.id === chargeId);
        if (charge?.status === 'VOID') {
          this.confirming.set(false);
          this.toast.info('Ta płatność została anulowana.');
          this.reloadAll();
          break;
        }
        if (charge?.status === 'PAID') {
          this.confirming.set(false);
          this.toast.success('Płatność zaksięgowana — dziękujemy!');
          this.reloadAll();
          break;
        }
      } catch {
        // keep trying
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    if (alive && this.confirming()) {
      this.confirming.set(false);
      this.reloadAll();
      this.toast.info('Nie otrzymaliśmy jeszcze potwierdzenia płatności. Sprawdź status w zakładce Płatności przed ponowną próbą.');
    }
    if (alive) void this.router.navigate([], { queryParams: { platnosc: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  private reloadAll(): void {
    this.sub.reload();
    this.charges.reload();
    this.history.reload();
    void this.ctx.refreshSubscription();
  }
}
