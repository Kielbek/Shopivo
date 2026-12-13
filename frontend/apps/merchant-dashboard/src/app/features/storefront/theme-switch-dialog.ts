import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ButtonComponent, DialogComponent, icons } from '@shopivo/shared-ui';

/**
 * "Zmienić szablon?" — asked before a store that already has a template switches to another one. Switching changes the
 * draft only (customers keep the published look); the store has one draft document, so unpublished customisation of the
 * old template is replaced once the new one is saved, while published versions stay in the history.
 */
@Component({
  selector: 'sv-theme-switch-dialog',
  imports: [LucideDynamicIcon, ButtonComponent, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-dialog heading="Zmienić szablon?" [width]="520" [open]="!!to()" (closed)="cancelled.emit()">
      @if (to(); as next) {
        <div class="flex items-center gap-3">
          <div class="min-w-0 flex-1 rounded-[10px] border border-line p-2.5 text-center">
            <p class="text-[11.5px] text-ink-muted">Teraz</p>
            <p class="truncate text-[14px] font-semibold text-ink">{{ from() }}</p>
          </div>
          <svg [lucideIcon]="icons.arrowRight" [size]="16" class="shrink-0 text-ink-muted" aria-hidden="true" />
          <div class="min-w-0 flex-1 rounded-[10px] border border-primary/40 bg-primary-soft p-2.5 text-center">
            <p class="text-[11.5px] text-primary-strong">Nowy szablon</p>
            <p class="truncate text-[14px] font-semibold text-ink">{{ next }}</p>
          </div>
        </div>
        <ul class="mt-4 space-y-2 text-[13px] leading-5 text-ink-soft">
          <li class="flex gap-2"><svg [lucideIcon]="icons.check" [size]="15" class="mt-0.5 shrink-0 text-success-ink" />Klienci nadal widzą obecny wygląd — zmiana trafi do sklepu dopiero po opublikowaniu.</li>
          <li class="flex gap-2"><svg [lucideIcon]="icons.check" [size]="15" class="mt-0.5 shrink-0 text-success-ink" />Produkty, kategorie, strony i blog zostają bez zmian.</li>
          <li class="flex gap-2"><svg [lucideIcon]="icons.alert" [size]="15" class="mt-0.5 shrink-0 text-[#d97706]" />„{{ next }}” zaczniesz od jego wyglądu domyślnego. Nieopublikowane dopasowania szablonu „{{ from() }}” zostaną zastąpione, gdy zapiszesz zmiany w nowym; opublikowane wersje zostają w historii.</li>
        </ul>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="cancelled.emit()">Anuluj</button>
        <button sv-button type="button" [loading]="loading()" (click)="confirmed.emit()">Zmień na „{{ to() }}”</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class ThemeSwitchDialogComponent {
  protected readonly icons = icons;
  /** Name of the store's template now. */
  readonly from = input('');
  /** Name of the template to switch to; the dialog is open while it is set. */
  readonly to = input<string | null>(null);
  readonly loading = input(false);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}
