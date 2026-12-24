import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ThemeChoice, ThemePreference } from '../../shared/theme-preference';
import { ToastService } from '@shopivo/shared-ui';
import { AccountCardComponent, AccountPageComponent } from './account-ui';

interface Option { value: ThemeChoice; label: string; hint: string }

/** Light, dark or system panel. Remembered in this browser; the previews are drawn, not screenshots. */
@Component({
  selector: 'sv-account-appearance',
  imports: [AccountPageComponent, AccountCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-acc-page heading="Wygląd panelu" description="Jak wygląda dla Ciebie panel sklepu. Sklep klientów się nie zmienia.">
      <sv-acc-card heading="Motyw panelu" description="Wybór zapisujemy na Twoim koncie, więc panel wygląda tak samo na każdym komputerze i telefonie.">
        <div role="radiogroup" aria-label="Motyw panelu" class="grid gap-3 sm:grid-cols-3">
          @for (o of options; track o.value) {
            <label class="group cursor-pointer">
              <input type="radio" name="theme" class="peer sr-only" [value]="o.value" [checked]="theme.choice() === o.value"
                (change)="choose(o.value)" />
              <span class="block overflow-hidden rounded-[12px] border border-line transition-colors group-hover:border-field-hover
                peer-checked:border-primary peer-checked:ring-2 peer-checked:ring-primary-ring peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
                <span class="relative block h-[96px] overflow-hidden" aria-hidden="true">
                  <span class="preview" [class.is-dark]="o.value === 'dark'">
                    <span class="p-nav"><i></i><i></i><i></i></span>
                    <span class="p-main"><b></b><span class="p-card"><i></i><i class="w-3/5"></i></span><span class="p-card"><i></i></span></span>
                  </span>
                  @if (o.value === 'system') {
                    <span class="preview is-dark absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
                      <span class="p-nav"><i></i><i></i><i></i></span>
                      <span class="p-main"><b></b><span class="p-card"><i></i><i class="w-3/5"></i></span><span class="p-card"><i></i></span></span>
                    </span>
                  }
                </span>
                <span class="flex items-start gap-2.5 border-t border-line px-3.5 py-3">
                  <span class="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border border-field-hover"
                    [class]="theme.choice() === o.value ? '!border-primary bg-primary' : ''">
                    @if (theme.choice() === o.value) {<span class="size-1.5 rounded-full bg-card"></span>}
                  </span>
                  <span class="min-w-0">
                    <span class="block text-[13.5px] font-medium text-ink">{{ o.label }}</span>
                    <span class="block text-[12px] text-ink-muted">{{ o.hint }}</span>
                  </span>
                </span>
              </span>
            </label>
          }
        </div>
      </sv-acc-card>
    </sv-acc-page>
  `,
  styles: `
    .preview { position: absolute; inset: 0; display: flex; gap: 6px; padding: 8px 0 0 8px; background: #0F1210; }
    .p-nav { display: flex; width: 18%; flex-direction: column; gap: 5px; padding-top: 4px; }
    .p-nav i { display: block; height: 5px; border-radius: 3px; background: rgba(255,255,255,.16); }
    .p-main { flex: 1; display: flex; flex-direction: column; gap: 6px; padding: 10px; border-radius: 8px 0 0 0; background: #FAF9F7; }
    .p-main b { display: block; width: 45%; height: 7px; border-radius: 3px; background: #D9DAD6; }
    .p-card { display: flex; flex-direction: column; gap: 5px; padding: 7px; border-radius: 6px; background: #fff; box-shadow: 0 0 0 1px #E8E6E2; }
    .p-card i { display: block; height: 5px; border-radius: 3px; background: #E7E8E4; }
    .is-dark .p-main { background: #141615; }
    .is-dark .p-main b { background: #3A3F3C; }
    .is-dark .p-card { background: #1C1E1D; box-shadow: 0 0 0 1px #2B2F2D; }
    .is-dark .p-card i { background: #2E3230; }
  `,
})
export class AccountAppearancePage {
  protected readonly theme = inject(ThemePreference);
  private readonly toast = inject(ToastService);
  protected readonly options: Option[] = [
    { value: 'light', label: 'Jasny', hint: 'Białe karty na jasnym tle' },
    { value: 'dark', label: 'Ciemny', hint: 'Grafitowe karty, mniej światła wieczorem' },
    { value: 'system', label: 'Systemowy', hint: 'Jak w ustawieniach komputera lub telefonu' },
  ];

  protected choose(choice: ThemeChoice): void {
    this.theme.set(choice).catch(() => this.toast.error('Motyw działa na tym urządzeniu, ale nie udało się zapisać go na koncie. Spróbuj ponownie.'));
  }
}
