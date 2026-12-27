import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { IconName, icons } from './icons';

@Component({
  selector: 'sv-nav-icon',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0' },
  template: `
    <svg [lucideIcon]="glyph()" [size]="size()" [strokeWidth]="1.75" aria-hidden="true" />
  `,
})
export class NavIconComponent {
  readonly name = input.required<IconName | string>();
  readonly active = input(false);
  readonly size = input(18);
  // The navigation's legacy "undo" key means merchandise returns, not editor undo.
  protected readonly glyph = computed(() => {
    const name = this.name();
    return name === 'undo' ? icons.returns : icons[name as IconName] ?? icons.dashboard;
  });
}
