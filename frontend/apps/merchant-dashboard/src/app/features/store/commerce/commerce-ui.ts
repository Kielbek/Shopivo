import { ChangeDetectionStrategy, Component, inject, input, model } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { RouterLink } from '@angular/router';
import type { CustomerAccounts, ListSort, PhoneField, SaleBadge, SoldOutDisplay } from '@shopivo/api-client';
import { icons } from '@shopivo/shared-ui';
import { StoreContext } from '../store-context';

export const SORT_LABELS: Record<ListSort, string> = {
  NEWEST: 'Najnowsze',
  BESTSELLERS: 'Najpopularniejsze',
  PRICE_ASC: 'Cena: od najniższej',
  PRICE_DESC: 'Cena: od najwyższej',
  NAME: 'Nazwa: A–Z',
};
export const SOLD_OUT_LABELS: Record<SoldOutDisplay, string> = { SHOW: 'Pokazuj normalnie', LAST: 'Na końcu listy', HIDE: 'Ukryte' };
export const ACCOUNT_LABELS: Record<CustomerAccounts, string> = { OPTIONAL: 'Opcjonalne', REQUIRED: 'Wymagane do zamówienia', DISABLED: 'Wyłączone' };
export const PHONE_LABELS: Record<PhoneField, string> = { REQUIRED: 'Wymagany', OPTIONAL: 'Opcjonalny', HIDDEN: 'Ukryty' };
export const SALE_BADGE_LABELS: Record<SaleBadge, string> = { PERCENT: 'Procent (−20%)', AMOUNT: 'Kwota (−30 zł)', TEXT: 'Napis „Promocja”', OFF: 'Bez etykiety' };

/** Page title with the way back to the „Sklep i zakupy” overview. */
@Component({
  selector: 'sv-commerce-header',
  imports: [RouterLink, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav aria-label="Ścieżka">
      <a class="inline-flex items-center gap-1 text-[12.5px] font-medium text-ink-muted hover:text-ink"
        [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'sklep-i-zakupy']">
        <svg [lucideIcon]="icons.chevronLeft" [size]="14" />Sklep i zakupy
      </a>
    </nav>
    <div class="mt-2 flex max-w-3xl flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[24px] font-semibold tracking-[-0.02em] text-ink">{{ title() }}</h1>
        <p class="mt-1 max-w-2xl text-[13.5px] text-ink-soft">{{ description() }}</p>
      </div>
      <ng-content />
    </div>
  `,
})
export class CommerceHeaderComponent {
  protected readonly ctx = inject(StoreContext);
  protected readonly icons = icons;
  readonly title = input.required<string>();
  readonly description = input.required<string>();
}

/** A settings group: one card with its title and description on top, rows underneath. */
@Component({
  selector: 'sv-settings-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sv-card block overflow-hidden', role: 'region', '[attr.aria-labelledby]': 'id() + "-h"' },
  template: `
    <header class="border-b border-line px-5 py-4">
      <h2 [id]="id() + '-h'" class="text-[15px] font-semibold text-ink">{{ title() }}</h2>
      @if (description()) {<p class="mt-0.5 text-[13px] leading-relaxed text-ink-muted">{{ description() }}</p>}
    </header>
    <ng-content />
  `,
})
export class SettingsCardComponent {
  readonly id = input.required<string>();
  readonly title = input.required<string>();
  readonly description = input<string>();
}

/** One setting: what it is on the left, its control on the right (stacked on phones). */
@Component({
  selector: 'sv-field-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-8 [&:not(:last-child)]:border-b [&:not(:last-child)]:border-line' },
  template: `
    <div class="min-w-0 flex-1">
      <label [attr.for]="for()" class="block text-[13.5px] font-medium text-ink">{{ label() }}</label>
      @if (hint()) {<p class="mt-0.5 text-[12.5px] leading-snug text-ink-muted">{{ hint() }}</p>}
    </div>
    <div class="w-full sm:w-60 sm:shrink-0"><ng-content /></div>
  `,
})
export class FieldRowComponent {
  readonly label = input.required<string>();
  readonly for = input.required<string>();
  readonly hint = input<string>();
}

/** A setting turned on or off, with its explanation; extra options appear underneath while it is on. */
@Component({
  selector: 'sv-switch-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block px-5 py-4 [&:not(:last-child)]:border-b [&:not(:last-child)]:border-line' },
  template: `
    <label class="flex cursor-pointer items-start gap-4" [class.cursor-default]="disabled()">
      <span class="min-w-0 flex-1">
        <span class="block text-[13.5px] font-medium text-ink">{{ label() }}</span>
        @if (hint()) {<span class="mt-0.5 block text-[12.5px] leading-snug text-ink-muted">{{ hint() }}</span>}
      </span>
      <input type="checkbox" class="sv-switch mt-0.5" role="switch" [checked]="checked()" [disabled]="disabled()"
        (change)="checked.set($any($event.target).checked)" [attr.aria-label]="label()" />
    </label>
    @if (checked()) {<div class="mt-3 empty:hidden"><ng-content /></div>}
  `,
})
export class SwitchRowComponent {
  readonly label = input.required<string>();
  readonly hint = input<string>();
  readonly checked = model.required<boolean>();
  readonly disabled = input(false);
}
