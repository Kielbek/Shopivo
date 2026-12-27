import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { BillingApi } from '@shopivo/api-client';
import { Plan, PlanPrice, Subscription, formatEntitlement } from '@shopivo/shared-models';
import { AlertComponent, ButtonComponent, LogoComponent, MoneyPipe, TabOption, TabsComponent, icons, rxResource } from '@shopivo/shared-ui';
import { catchError, of } from 'rxjs';

/** What the plan cards list, in this order (only keys the plan catalogue defines are shown). */
const HIGHLIGHTS = ['products.max', 'staff.max', 'storage.max_mb', 'domains.custom', 'integrations.external', 'marketing.tools'];

/** Why the store is read-only, in the merchant's words. */
export function offerReason(s: Subscription): { badge: string; title: string } {
  if (s.status === 'CANCELED') return { badge: 'Subskrypcja zakończona', title: 'Wznów subskrypcję i wróć do sprzedaży' };
  if (s.trialEndsAt && !s.currentPeriodStart) return { badge: 'Okres próbny się zakończył', title: 'Wybierz plan i zacznij sprzedawać' };
  return { badge: 'Subskrypcja wygasła', title: 'Odnów plan i wróć do sprzedaży' };
}

/**
 * Full-screen offer shown when a store is read-only after its subscription ended: the real plans and prices, with a
 * way to pay (the plan's checkout on the subscription page). The panel itself stays usable in read-only mode, so the
 * offer can be closed with the × in the corner or Escape; the shell decides when to show it again.
 */
@Component({
  selector: 'sv-subscription-offer',
  imports: [AlertComponent, ButtonComponent, LogoComponent, MoneyPipe, TabsComponent, RouterLink, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  styles: `
    :host { position: fixed; inset: 0; z-index: 60; display: block; overflow-y: auto; background: var(--color-canvas);
      color: var(--color-ink); animation: sv-offer-in .18s ease-out; }
    @keyframes sv-offer-in { from { opacity: 0; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { :host { animation: none; } }
  `,
  template: `
    @let s = subscription();
    @let reason = why();
    <div role="dialog" aria-modal="true" aria-labelledby="sv-offer-title" class="mx-auto flex min-h-full max-w-[1080px] flex-col px-4 pb-12 sm:px-8">
      <div class="flex h-[72px] items-center justify-between">
        <sv-logo />
        <button #closeBtn type="button" (click)="closed.emit()" aria-label="Zamknij i przeglądaj panel"
          class="grid size-10 place-items-center rounded-full border border-line bg-card text-ink-soft transition hover:border-line-strong hover:text-ink">
          <svg [lucideIcon]="icons.close" [size]="18" />
        </button>
      </div>

      <header class="mx-auto mt-6 max-w-[620px] text-center sm:mt-10">
        <span class="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-[12.5px] font-medium text-ink-soft">
          <span class="size-1.5 rounded-full bg-danger" aria-hidden="true"></span>{{ reason.badge }}
        </span>
        <h1 id="sv-offer-title" class="mt-4 text-[28px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[36px]">{{ reason.title }}</h1>
        <p class="mt-3 text-[15px] leading-6 text-ink-soft">
          Sklep <strong class="font-medium text-ink">{{ storeName() }}</strong> nie przyjmuje teraz nowych zamówień. Klienci nadal mają dostęp
          do złożonych zamówień i zwrotów, a Ty obsłużysz je w panelu.
        </p>
        <p class="mt-2 text-[13.5px] leading-6 text-ink-muted">Produkty, zamówienia i klienci są zachowani. Po opłaceniu planu sklep od razu wraca do sprzedaży.</p>
      </header>

      @if (!canManage()) {
        <sv-alert tone="info" class="mx-auto mt-7 w-full max-w-[620px]">Plan może opłacić tylko właściciel sklepu. Daj mu znać, że subskrypcja wymaga odnowienia.</sv-alert>
      } @else if (!s.paymentsAvailable) {
        <sv-alert tone="warning" class="mx-auto mt-7 w-full max-w-[620px]">
          Płatności online są chwilowo niedostępne. Spróbuj za chwilę albo <a class="font-medium underline underline-offset-2" href="/kontakt?temat=SUPPORT">napisz do nas</a>.
        </sv-alert>
      }

      @if (plans.value(); as p) {
        <div class="mt-9 flex justify-center">
          <sv-tabs label="Okres rozliczeniowy" [panels]="false" [tabs]="intervals()" [(active)]="interval" />
        </div>
        <div class="mt-7 grid gap-4" [class]="p.plans.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'">
          @for (plan of p.plans; track plan.id) {
            @let price = priceFor(plan);
            @let featured = plan.id === featuredId();
            <section class="sv-card relative flex flex-col p-6" [class.ring-2]="featured" [class.ring-ink]="featured" [attr.aria-label]="'Plan ' + plan.name">
              @if (featured) {
                <span class="absolute -top-3 left-6 rounded-full bg-ink px-2.5 py-0.5 text-[11.5px] font-medium text-page">
                  {{ s.plan?.id === plan.id ? 'Twój dotychczasowy plan' : 'Polecany' }}
                </span>
              }
              <h2 class="text-[17px] font-semibold text-ink">{{ plan.name }}</h2>
              @if (plan.description) {<p class="mt-1 min-h-10 text-[13px] leading-5 text-ink-muted">{{ plan.description }}</p>}
              @if (price) {
                <p class="mt-5 flex items-baseline gap-1.5">
                  <span class="text-[32px] font-semibold leading-none tracking-[-0.03em] text-ink tabular-nums">{{ price.monthlyAmountMinor | svMoney }}</span>
                  <span class="text-[13px] text-ink-muted">netto / mies.</span>
                </p>
                <p class="mt-2 text-[12.5px] text-ink-muted">
                  @if (price.interval === 'YEAR') {Płatne raz w roku: {{ price.amountMinor | svMoney }} netto} @else {Płatne co miesiąc}
                </p>
              } @else {
                <p class="mt-5 text-[13px] text-ink-muted">Niedostępny w tym okresie rozliczeniowym.</p>
              }
              @if (canPay() && price) {
                <a sv-button class="mt-5" [block]="true" [variant]="featured ? 'primary' : 'secondary'"
                  [routerLink]="subscriptionLink()" [queryParams]="{ plan: plan.code, okres: price.interval }" (click)="chosen.emit()">
                  Wybierz {{ plan.name }}
                </a>
              }
              <ul class="mt-5 flex-1 space-y-2.5 border-t border-line pt-5 text-[13px] text-ink-soft">
                @for (key of highlights; track key) {
                  @if (definition(key); as d) {
                    @let v = plan.entitlements[key];
                    @let off = d.kind === 'FEATURE' && v !== 'true';
                    <li class="flex items-start gap-2.5" [class.text-ink-muted]="off">
                      <svg [lucideIcon]="off ? icons.minus : icons.check" [size]="15" [class]="'mt-0.5 shrink-0 ' + (off ? 'text-ink-muted' : 'text-ink')" />
                      <span>@if (d.kind === 'FEATURE') {{{ d.label }}} @else {{{ d.label }}: <strong class="font-medium text-ink">{{ format(d.kind, v, key) }}</strong>}</span>
                    </li>
                  }
                }
              </ul>
            </section>
          }
        </div>
        <p class="mt-5 text-center text-[12.5px] text-ink-muted">
          Ceny netto, do których doliczamy {{ vatPercent() }}% VAT. Płacisz BLIK-iem, przelewem lub kartą.
          <a class="font-medium text-ink underline underline-offset-2" [routerLink]="subscriptionLink()" (click)="chosen.emit()">Porównaj wszystkie limity</a>
        </p>
      } @else if (plans.isLoading()) {
        <p class="mt-10 text-center text-[13px] text-ink-muted" role="status">Wczytujemy plany…</p>
      } @else {
        <div class="mt-8 text-center">
          <a sv-button [routerLink]="subscriptionLink()" (click)="chosen.emit()">Przejdź do subskrypcji</a>
        </div>
      }

      <div class="mt-9 flex justify-center">
        <button sv-button type="button" variant="ghost" (click)="closed.emit()">Przejdź do panelu i obsłuż zamówienia</button>
      </div>
    </div>
  `,
})
export class SubscriptionOffer {
  private readonly api = inject(BillingApi);
  private readonly document = inject(DOCUMENT);
  protected readonly icons = icons;
  protected readonly highlights = HIGHLIGHTS;
  protected readonly format = formatEntitlement;

  readonly subscription = input.required<Subscription>();
  readonly storeName = input('');
  readonly subscriptionLink = input.required<unknown[]>();
  /** BILLING_MANAGE: only then the cards lead to payment. */
  readonly canManage = input(false);
  readonly closed = output<void>();
  /** A plan or the subscription page was picked (the shell hides the offer while the merchant pays). */
  readonly chosen = output<void>();

  private readonly closeBtn = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');

  /** "Rocznie" names the real saving of the cheapest-to-best yearly price against twelve monthly payments. */
  protected readonly intervals = computed<TabOption[]>(() => {
    let best = 0;
    for (const p of this.plans.value()?.plans ?? []) {
      const m = p.prices.find((x) => x.interval === 'MONTH'), y = p.prices.find((x) => x.interval === 'YEAR');
      if (m && y && m.amountMinor > 0) best = Math.max(best, Math.floor((1 - y.amountMinor / (m.amountMinor * 12)) * 100));
    }
    return [{ id: 'MONTH', label: 'Miesięcznie' }, { id: 'YEAR', label: best > 0 ? `Rocznie · taniej do ${best}%` : 'Rocznie' }];
  });
  protected readonly interval = signal<string>('MONTH');
  protected readonly plans = rxResource({ stream: () => this.api.plans().pipe(catchError(() => of(null))) });

  protected readonly why = computed(() => offerReason(this.subscription()));
  protected readonly canPay = computed(() => this.canManage() && this.subscription().paymentsAvailable);
  protected readonly vatPercent = computed(() => (this.subscription().vatRateBps ?? 2300) / 100);
  /** The plan the store had, otherwise the middle one. */
  protected readonly featuredId = computed(() => {
    const list = this.plans.value()?.plans ?? [];
    const own = this.subscription().plan?.id;
    return list.some((p) => p.id === own) ? own : list[Math.floor((list.length - 1) / 2)]?.id;
  });

  constructor() {
    effect(() => {
      const i = this.subscription().interval;
      if (i) this.interval.set(i);
    });
    // Focus the close button and stop the page behind from scrolling while the offer is open
    effect((onCleanup) => {
      this.closeBtn()?.nativeElement.focus();
      const body = this.document.body;
      const before = body.style.overflow;
      body.style.overflow = 'hidden';
      onCleanup(() => (body.style.overflow = before));
    });
  }

  protected priceFor(plan: Plan): PlanPrice | undefined {
    return plan.prices.find((p) => p.interval === this.interval());
  }

  protected definition(key: string) {
    return this.plans.value()?.entitlements.find((e) => e.key === key);
  }
}
