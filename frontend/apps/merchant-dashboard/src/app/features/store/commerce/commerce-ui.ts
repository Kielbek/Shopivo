import { ChangeDetectionStrategy, Component, inject, input, model } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { RouterLink } from '@angular/router';
import type { ListSort, PhoneField, SaleBadge, SoldOutDisplay } from '@shopivo/api-client';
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
export const PHONE_LABELS: Record<PhoneField, string> = { REQUIRED: 'Wymagany', OPTIONAL: 'Opcjonalny', HIDDEN: 'Ukryty' };
export const SALE_BADGE_LABELS: Record<SaleBadge, string> = { PERCENT: 'Procent (−20%)', AMOUNT: 'Kwota (−30 zł)', TEXT: 'Napis „Promocja”', OFF: 'Bez etykiety' };

/** Shared look of the „Sklep i zakupy” pages (same rhythm as Ustawienia → Ogólne). */
export const COMMERCE_STYLES = `
  .settings-row { display: block; margin-top: 1.75rem; }
  .settings-row > :first-child { margin-bottom: 0.75rem; }
  @media (min-width: 1024px) {
    .settings-row { display: grid; grid-template-columns: minmax(0, 15rem) minmax(0, 1fr); gap: 2rem; }
    .settings-row > :first-child { margin-bottom: 0; padding-top: 0.25rem; }
  }
  .settings-h { font-size: 14.5px; font-weight: 600; color: var(--color-ink); }
  .settings-p { margin-top: 0.15rem; font-size: 13px; line-height: 1.55; color: var(--color-ink-soft); }
`;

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
    <div class="mt-2 flex flex-wrap items-end justify-between gap-3">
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

/** A short list of choices shown side by side (radio group). */
@Component({
  selector: 'sv-segmented',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="inline-flex max-w-full flex-wrap gap-1 rounded-[10px] bg-canvas p-1" role="radiogroup" [attr.aria-label]="ariaLabel()">
      @for (o of options(); track o.value) {
        @let on = value() === o.value;
        <label class="relative cursor-pointer rounded-[7px] px-3 py-1.5 text-[13px] font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-ring"
          [class]="on ? 'bg-white text-ink shadow-[0_1px_2px_rgba(15,18,16,0.12)]' : 'text-ink-soft hover:text-ink'"
          [class.pointer-events-none]="disabled()" [class.opacity-60]="disabled() && !on">
          <input type="radio" class="sr-only" [name]="name()" [checked]="on" [disabled]="disabled()" (change)="value.set(o.value)" />
          {{ o.label }}
        </label>
      }
    </div>
  `,
})
export class SegmentedComponent<T extends string | number> {
  readonly options = input.required<{ value: T; label: string }[]>();
  readonly value = model.required<T>();
  readonly name = input.required<string>();
  readonly ariaLabel = input.required<string>();
  readonly disabled = input(false);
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
    @if (checked()) {<div class="mt-3"><ng-content /></div>}
  `,
})
export class SwitchRowComponent {
  readonly label = input.required<string>();
  readonly hint = input<string>();
  readonly checked = model.required<boolean>();
  readonly disabled = input(false);
}
