import { LucideDynamicIcon } from '@lucide/angular';
import { icons } from './icons';
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

/** A page with a form that must be saved or discarded before leaving (the app's unsaved-changes route guard). */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/** Event the unsaved-changes guard sends when someone tries to leave a page with unsaved changes. */
export const UNSAVED_ATTEMPT_EVENT = 'sv-unsaved-attempt';

/**
 * The bar shown at the top while a form has unsaved changes: "Niezapisane zmiany · Odrzuć · Zapisz". Appears only once
 * something changed; shakes when the merchant tries to leave; asks the browser to confirm closing the tab.
 */
@Component({
  selector: 'sv-unsaved-bar',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'beforeUnload($event)', '(window:sv-unsaved-attempt)': 'attempted()' },
  template: `
    @if (dirty()) {
      <div class="pointer-events-none fixed inset-x-0 top-5 z-40 flex justify-center px-4" role="region" aria-label="Niezapisane zmiany">
        <div class="pointer-events-auto flex max-w-full items-center gap-2 rounded-full py-1.5 pl-4 pr-1.5 text-[13px] text-white shadow-[var(--shadow-pop)] transition-colors"
          [class]="warned() ? 'bg-danger' : 'bg-night'" [class.sv-shake]="shaking()" role="status" aria-live="polite">
          <svg [lucideIcon]="icons.alert" [size]="15" class="shrink-0 opacity-80" aria-hidden="true" />
          <span class="mr-2 min-w-0 truncate">{{ warned() ? 'Zapisz albo odrzuć zmiany, zanim wyjdziesz' : label() }}</span>
          <button type="button" class="shrink-0 rounded-full px-3.5 py-1.5 font-medium text-white/85 hover:bg-white/10 disabled:opacity-50" [disabled]="saving()" (click)="discard.emit()">Odrzuć</button>
          @if (altLabel(); as altText) {
            <button type="button" class="shrink-0 rounded-full px-3.5 py-1.5 font-medium text-white ring-1 ring-inset ring-white/25 hover:bg-white/10 disabled:opacity-50"
              [disabled]="saving()" (click)="alt.emit()">{{ altText }}</button>
          }
          <button type="button" class="shrink-0 rounded-full bg-white px-3.5 py-1.5 font-semibold text-night hover:bg-white/90 disabled:opacity-60" [disabled]="saving() || !canSave()" (click)="save.emit()">
            {{ saving() ? 'Zapisywanie…' : saveLabel() }}</button>
        </div>
      </div>
    }
  `,
})
export class UnsavedBarComponent {
  protected readonly icons = icons;
  readonly dirty = input(false);
  readonly saving = input(false);
  readonly canSave = input(true);
  readonly label = input('Niezapisane zmiany');
  readonly saveLabel = input('Zapisz');
  /** Optional second save action, e.g. "Zapisz szkic" next to "Opublikuj". */
  readonly altLabel = input<string | null>(null);
  readonly save = output<void>();
  readonly alt = output<void>();
  readonly discard = output<void>();

  protected readonly shaking = signal(false);
  protected readonly warned = signal(false);
  private timers: ReturnType<typeof setTimeout>[] = [];

  /** Someone tried to leave: shake and say why. */
  protected attempted(): void {
    if (!this.dirty()) return;
    this.timers.forEach(clearTimeout);
    this.shaking.set(false);
    requestAnimationFrame(() => this.shaking.set(true));
    this.warned.set(true);
    this.timers = [setTimeout(() => this.shaking.set(false), 600), setTimeout(() => this.warned.set(false), 2600)];
  }

  protected beforeUnload(e: BeforeUnloadEvent): void {
    if (this.dirty()) e.preventDefault();
  }
}
