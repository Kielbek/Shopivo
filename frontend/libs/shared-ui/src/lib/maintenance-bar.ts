import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AlertComponent } from './alert';

const TIME = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' });
const DAY_TIME = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' });

/** Platform maintenance announced above every panel page (the API refuses changes meanwhile). */
@Component({
  selector: 'sv-maintenance-bar',
  imports: [AlertComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (text(); as t) {
      <sv-alert tone="warning" heading="Trwają prace serwisowe" class="mb-5">{{ t }}</sv-alert>
    }
  `,
})
export class MaintenanceBarComponent {
  readonly notice = input<{ enabled: boolean; message: string | null; until: string | null } | null>(null);
  /** What stays possible meanwhile, after the message (differs between panels). */
  readonly fallback = input('Zapisywanie zmian jest chwilowo wstrzymane. Możesz przeglądać dane.');

  protected readonly text = computed(() => {
    const n = this.notice();
    if (!n?.enabled) return null;
    const msg = n.message?.trim() || this.fallback();
    if (!n.until) return msg;
    const until = new Date(n.until);
    const sameDay = until.toDateString() === new Date().toDateString();
    return `${msg} Planowany koniec: ${(sameDay ? TIME : DAY_TIME).format(until)}.`;
  });
}
