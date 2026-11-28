import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { DiscountCode, DiscountCodesApi, DiscountKind } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DialogComponent, EmptyStateComponent, LoadingComponent, PageHeaderComponent,
  ToastService, icons,
} from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { CODE_STATUS, DiscountTabsComponent, KINDS, KIND_TITLES, conditions, discountLabel } from './discount-helpers';
import { shortDate } from './promotion-helpers';

/** Discount codes: list with status and uses; "Nowy kod" starts by choosing one of the four kinds of discount. */
@Component({
  selector: 'sv-discount-codes-page',
  imports: [RouterLink, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent, LoadingComponent,
    EmptyStateComponent, DialogComponent, DiscountTabsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Promocje" description="Kody rabatowe wpisywane przez klientów w zamówieniu. Rabat liczy serwer — z aktualnych cen.">
      @if (canWrite) {<button sv-button type="button" (click)="choosing.set(true)"><svg [lucideIcon]="icons.plus" />Nowy kod</button>}
    </sv-page-header>
    <sv-discount-tabs />

    @if (list.isLoading() && !list.value()) {
      <sv-loading class="mt-6" variant="table" [rows]="4" />
    } @else if (list.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać kodów rabatowych.</sv-alert>
    } @else if (!list.value()?.length) {
      <sv-card class="mt-5">
        <sv-empty-state icon="discount" illustration="discounts" title="Nie masz jeszcze kodów rabatowych"
          description="Np. LATO10 na −10% zamówienia, 2+1 gratis albo darmowa dostawa. Ustawisz minimalną kwotę, termin i limit użyć.">
          @if (canWrite) {<button sv-button type="button" class="mt-4" (click)="choosing.set(true)"><svg [lucideIcon]="icons.plus" />Utwórz pierwszy kod</button>}
        </sv-empty-state>
      </sv-card>
    } @else {
      <ul class="mt-5 grid gap-3">
        @for (c of list.value(); track c.id) {
          <li>
            <a [routerLink]="[c.id]" class="group flex flex-col gap-3 rounded-[var(--radius-card,16px)] border border-line bg-surface p-4 transition-colors hover:border-ink-muted sm:flex-row sm:items-center sm:p-5">
              <span class="flex min-w-0 flex-1 items-start gap-3">
                <span class="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-primary-soft text-primary-strong"><svg [lucideIcon]="icon(c.kind)" [size]="20" /></span>
                <span class="min-w-0">
                  <span class="flex flex-wrap items-center gap-2">
                    <span class="rounded-[6px] bg-canvas px-2 py-0.5 font-mono text-[14px] font-semibold tracking-wide text-ink group-hover:text-primary-strong">{{ c.code }}</span>
                    <sv-badge [tone]="status[c.status].tone">{{ status[c.status].label }}</sv-badge>
                  </span>
                  <span class="mt-1 block text-[13.5px] font-medium text-ink">{{ label(c) }}</span>
                  <span class="mt-0.5 block text-[12.5px] text-ink-muted">{{ kindTitles[c.kind] }}@for (x of conds(c); track x) { · {{ x }}}</span>
                </span>
              </span>
              <span class="flex shrink-0 items-center gap-4 text-[12.5px] text-ink-soft sm:flex-col sm:items-end sm:gap-1">
                <span class="tabular-nums"><b class="text-ink">{{ c.usedCount }}</b>{{ c.usageLimit ? ' / ' + c.usageLimit : '' }} {{ c.usedCount === 1 && !c.usageLimit ? 'użycie' : 'użyć' }}</span>
                @if (c.endsAt) {<span>do {{ date(c.endsAt) }}</span>} @else {<span>bez terminu</span>}
              </span>
            </a>
          </li>
        }
      </ul>
    }

    <sv-dialog heading="Wybierz typ rabatu" [open]="choosing()" (closed)="choosing.set(false)">
      <ul class="-mx-2 -my-1 divide-y divide-line">
        @for (k of kinds; track k.kind) {
          <li>
            <button type="button" class="flex w-full items-center gap-3 rounded-[10px] px-2 py-3 text-left hover:bg-hover" (click)="start(k.kind)">
              <svg [lucideIcon]="icons[k.icon]" [size]="18" class="shrink-0 text-ink" />
              <span class="min-w-0 flex-1"><span class="block text-[14px] font-semibold text-ink">{{ k.title }}</span>
                <span class="block text-[12.5px] text-ink-soft">{{ k.text }}</span></span>
              <svg [lucideIcon]="icons.chevronRight" [size]="16" class="shrink-0 text-ink-muted" />
            </button>
          </li>
        }
      </ul>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="choosing.set(false)">Anuluj</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class DiscountCodesPage {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(DiscountCodesApi);
  private readonly router = inject(Router);
  protected readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly kinds = KINDS;
  protected readonly kindTitles = KIND_TITLES;
  protected readonly status = CODE_STATUS;
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');
  protected readonly choosing = signal(false);

  protected readonly list = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.list(params) });

  protected icon(kind: DiscountKind) {
    return icons[KINDS.find((k) => k.kind === kind)!.icon];
  }

  protected label(c: DiscountCode): string {
    return discountLabel(c.kind, c.valueType, c.value, c.buyQuantity, c.getQuantity);
  }

  protected conds(c: DiscountCode): string[] {
    return conditions(c);
  }

  protected date(iso: string): string {
    return shortDate(iso);
  }

  protected start(kind: DiscountKind): void {
    this.choosing.set(false);
    void this.router.navigate(['/sklep', this.ctx.tenantId(), 'promocje', 'kody', 'nowy'], { queryParams: { typ: kind } });
  }
}
