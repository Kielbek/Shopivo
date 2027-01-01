import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { icons } from './icons';

/** Light "← List" link above a detail page's title; the same look as the one in `sv-edit-header`. */
@Component({
  selector: 'sv-back-link',
  imports: [RouterLink, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav aria-label="Ścieżka nawigacji">
      <a [routerLink]="to()" class="sv-back group" [title]="'Wróć: ' + label()">
        <svg [lucideIcon]="icons.arrowLeft" [size]="16" aria-hidden="true" class="transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none" />
        <span><span class="sr-only">Wróć: </span>{{ label() }}</span>
      </a>
    </nav>
  `,
})
export class BackLinkComponent {
  readonly to = input.required<string | readonly unknown[]>();
  readonly label = input.required<string>();
  protected readonly icons = icons;
}
