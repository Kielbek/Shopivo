import { computed, signal } from '@angular/core';

/**
 * Whether a form differs from its last saved state. `read` serializes what the form holds; plain fields bound with
 * ngModel are not signals, so the page calls `touch()` on input/change/click (the form element does it for all of them)
 * and after programmatic edits. Signals read inside `read` are tracked on their own.
 */
export class FormChanges {
  private readonly rev = signal(0);
  private readonly saved = signal<string | null>(null);

  constructor(private readonly read: () => string) {}

  readonly dirty = computed(() => {
    this.rev();
    const saved = this.saved();
    return saved !== null && this.read() !== saved;
  });

  touch(): void {
    this.rev.update((n) => n + 1);
  }

  /** The current state is the saved one (after loading or saving). */
  markSaved(): void {
    this.saved.set(this.read());
    this.touch();
  }
}
