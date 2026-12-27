import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** One account page: its title, a short description, optional actions on the right, then the cards. */
@Component({
  selector: 'sv-acc-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section [attr.aria-label]="heading()">
      <header class="flex flex-wrap items-end justify-between gap-3">
        <div class="min-w-0">
          <h2 class="text-[17px] font-semibold tracking-[-0.01em] text-ink">{{ heading() }}</h2>
          @if (description()) {<p class="mt-0.5 text-[13px] leading-[1.55] text-ink-soft">{{ description() }}</p>}
        </div>
        <ng-content select="[page-actions]" />
      </header>
      <div class="mt-4 space-y-4"><ng-content /></div>
    </section>
  `,
})
export class AccountPageComponent {
  readonly heading = input.required<string>();
  readonly description = input<string>();
}

/**
 * A card on an account page: title and description at the top, actions on the right, then the body. `flush` lists
 * rows edge to edge under a line; a card without a body is just the header row.
 */
@Component({
  selector: 'sv-acc-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sv-card block overflow-hidden p-0' },
  template: `
    <div class="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      <div class="min-w-0 flex-1 basis-[240px]">
        <h3 class="flex items-center gap-2 text-[14px] font-semibold" [class.text-danger-ink]="danger()" [class.text-ink]="!danger()">
          {{ heading() }}<ng-content select="[card-badge]" /></h3>
        @if (description()) {<p class="mt-0.5 text-[13px] leading-[1.5] text-ink-soft">{{ description() }}</p>}
        <ng-content select="[card-description]" />
      </div>
      <ng-content select="[card-actions]" />
    </div>
    <div class="acc-body" [class.border-t]="flush()" [class.border-line]="flush()" [class.px-5]="!flush()" [class.pb-5]="!flush()"><ng-content /></div>
  `,
  styles: `.acc-body:empty { display: none; }`,
})
export class AccountCardComponent {
  readonly heading = input.required<string>();
  readonly description = input<string>();
  readonly flush = input(false);
  readonly danger = input(false);
}
