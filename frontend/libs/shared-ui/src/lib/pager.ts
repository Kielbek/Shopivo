import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ButtonComponent } from './button';
import { icons } from './icons';

/**
 * Footer of a paged list: the count (projected) on the left and, only when there is more than one page, „Strona 2 z 5”
 * with previous/next buttons. A list that fits on one page shows no dead pagination buttons.
 *
 * `<sv-pager [(page)]="page" [totalPages]="rows.value()?.totalPages ?? 1">{{ countLabel() }}</sv-pager>`
 */
@Component({
  selector: 'sv-pager',
  imports: [ButtonComponent, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-[57px] flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-ink-muted' },
  template: `
    <span class="flex items-center gap-5"><ng-content /></span>
    @if (totalPages() > 1) {
      <nav class="flex items-center gap-3" aria-label="Strony listy">
        <span class="tabular-nums">Strona {{ page() + 1 }} z {{ totalPages() }}</span>
        <span class="flex gap-1.5">
          <button sv-button size="sm" variant="secondary" class="!px-2.5" [disabled]="page() === 0" (click)="page.set(page() - 1)" aria-label="Poprzednia strona">
            <svg [lucideIcon]="icons.chevronLeft" /><span class="hidden sm:inline">Poprzednia</span></button>
          <button sv-button size="sm" variant="secondary" class="!px-2.5" [disabled]="page() + 1 >= totalPages()" (click)="page.set(page() + 1)" aria-label="Następna strona">
            <span class="hidden sm:inline">Następna</span><svg [lucideIcon]="icons.chevronRight" /></button>
        </span>
      </nav>
    }
  `,
})
export class PagerComponent {
  protected readonly icons = icons;
  readonly page = model.required<number>();
  readonly totalPages = input.required<number>();
}
