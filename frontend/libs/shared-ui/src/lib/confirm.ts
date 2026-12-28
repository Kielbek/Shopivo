import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { ButtonComponent } from './button';
import { DialogComponent } from './dialog';

export interface ConfirmRequest {
  title: string;
  message: string;
  /** Label of the confirming button (default "Potwierdź"). */
  confirmLabel?: string;
  /** Red confirming button for destructive actions. */
  danger?: boolean;
}

interface Pending extends ConfirmRequest {
  resolve: (ok: boolean) => void;
}

/** Asks the user to confirm an action in the app's own dialog (rendered by `<sv-confirm-outlet>`). */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly pending = signal<Pending | null>(null);

  ask(request: ConfirmRequest): Promise<boolean> {
    this.pending()?.resolve(false);
    return new Promise((resolve) => this.pending.set({ ...request, resolve }));
  }

  settle(ok: boolean): void {
    const p = this.pending();
    if (!p) return;
    this.pending.set(null);
    p.resolve(ok);
  }
}

@Component({
  selector: 'sv-confirm-outlet',
  imports: [ButtonComponent, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (confirm.pending(); as p) {
      <sv-dialog [heading]="p.title" [open]="true" (closed)="confirm.settle(false)">
        <p class="text-ink-soft">{{ p.message }}</p>
        <ng-container dialog-actions>
          <button sv-button variant="secondary" type="button" (click)="confirm.settle(false)">Anuluj</button>
          <button sv-button type="button" [variant]="p.danger ? 'danger' : 'primary'" (click)="confirm.settle(true)">{{ p.confirmLabel ?? 'Potwierdź' }}</button>
        </ng-container>
      </sv-dialog>
    }
  `,
})
export class ConfirmOutletComponent {
  protected readonly confirm = inject(ConfirmService);
}
