import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject, input, model } from '@angular/core';

export interface TabOption {
  id: string;
  label: string;
  /** Optional count shown as a small badge (hidden while undefined). */
  count?: number;
}

/**
 * Compact filter tabs (WAI-ARIA tabs pattern: roving focus with arrow keys).
 * Panels should use `role="tabpanel"` with `id="panel-<id>"` and `aria-labelledby="tab-<id>"`. Tabs that only filter one list
 * (no separate panels) set `[panels]="false"`, so they don't point `aria-controls` at elements that don't exist.
 */
@Component({
  selector: 'sv-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex max-w-full gap-1 overflow-x-auto',  role: 'tablist', '[attr.aria-label]': 'label()' },
  template: `
    @for (t of tabs(); track t.id) {
      <button type="button" role="tab" [id]="'tab-' + t.id" [attr.aria-selected]="active() === t.id"
        [attr.aria-controls]="panels() ? 'panel-' + t.id : null" [tabIndex]="active() === t.id ? 0 : -1"
        (click)="active.set(t.id)" (keydown)="onKey($event)"
        class="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium transition-colors"
        [class]="active() === t.id ? 'bg-tonal-hover text-ink' : 'text-ink-soft hover:bg-chip hover:text-ink'">
        {{ t.label }}
        @if (t.count !== undefined) {
          <span class="min-w-[20px] rounded-full px-1.5 text-center text-[11.5px] font-medium tabular-nums leading-[18px]"
            [class]="active() === t.id ? 'bg-card text-ink' : 'bg-chip text-ink-muted'">{{ t.count }}</span>
        }
      </button>
    }
  `,
})
export class TabsComponent {
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly tabs = input.required<TabOption[]>();
  readonly label = input.required<string>();
  readonly active = model.required<string>();
  readonly panels = input(true);

  constructor() {
    // When the row scrolls sideways (narrow screens), start with the selected tab in view.
    afterNextRender(() => {
      const row = this.host.nativeElement as HTMLElement;
      const tab = row.querySelector<HTMLElement>('[aria-selected="true"]');
      if (tab && row.scrollWidth > row.clientWidth) row.scrollLeft = tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
    });
  }

  protected onKey(event: KeyboardEvent): void {
    const ids = this.tabs().map((t) => t.id);
    const i = ids.indexOf(this.active());
    if (!ids.length) return;
    const next = event.key === 'Home' ? ids[0] : event.key === 'End' ? ids[ids.length - 1]
      : event.key === 'ArrowRight' ? ids[(i + 1) % ids.length]
      : event.key === 'ArrowLeft' ? ids[(i - 1 + ids.length) % ids.length] : null;
    if (next) {
      event.preventDefault();
      this.active.set(next);
      queueMicrotask(() => (this.host.nativeElement as HTMLElement).querySelector<HTMLElement>('#tab-' + next)?.focus());
    }
  }
}
