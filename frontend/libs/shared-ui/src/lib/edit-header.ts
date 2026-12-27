import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { IconName, icons } from './icons';

/**
 * Header of every edit page, the same everywhere: a back button and breadcrumbs (section icon, the list, this item),
 * then the title with its status (projected `[edit-badge]`) and the page's actions (projected `[edit-actions]`).
 */
@Component({
  selector: 'sv-edit-header',
  imports: [RouterLink, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav class="flex min-w-0 items-center gap-2 text-[13px] text-ink-muted" aria-label="Ścieżka nawigacji">
      <a [routerLink]="back()" class="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-line bg-card text-ink transition-colors hover:bg-hover"
        [attr.aria-label]="'Wróć: ' + parent()" [title]="'Wróć: ' + parent()"><svg [lucideIcon]="icons.chevronLeft" [size]="15" /></a>
      <svg [lucideIcon]="icons[icon()]" [size]="14" class="shrink-0" />
      <a [routerLink]="back()" class="shrink-0 hover:text-ink">{{ parent() }}</a>
      <span aria-hidden="true">/</span><span aria-current="page" class="min-w-0 truncate text-ink">{{ title() }}</span>
    </nav>
    <div class="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex min-w-0 flex-wrap items-center gap-3">
        <h1 class="min-w-0 [overflow-wrap:anywhere] text-[24px] sm:text-[28px] font-bold tracking-[-0.01em] text-ink">{{ title() }}</h1>
        <ng-content select="[edit-badge]" />
      </div>
      <div class="flex shrink-0 flex-wrap items-center gap-2"><ng-content select="[edit-actions]" /></div>
    </div>
  `,
})
export class EditHeaderComponent {
  readonly back = input.required<string | readonly unknown[]>();
  readonly parent = input.required<string>();
  readonly icon = input<IconName>('dashboard');
  readonly title = input.required<string>();
  protected readonly icons = icons;
}
