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
    <nav aria-label="Ścieżka nawigacji">
      <a [routerLink]="back()" class="sv-back group" [title]="'Wróć: ' + parent()">
        <svg [lucideIcon]="icons.arrowLeft" [size]="16" aria-hidden="true" class="transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none" />
        <span><span class="sr-only">Wróć: </span>{{ parent() }}</span>
      </a>
    </nav>
    <div class="mt-2 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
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
