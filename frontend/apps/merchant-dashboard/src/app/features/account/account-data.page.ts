import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AccountPrivacyComponent } from './account-privacy';

@Component({
  selector: 'sv-account-data',
  imports: [AccountPrivacyComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="h-data">
      <h2 id="h-data" class="acc-h">Prywatność</h2>
      <p class="acc-p">Kopia Twoich danych osobowych i usunięcie konta (RODO).</p>
      <sv-account-privacy />
    </section>
  `,
  styles: `
    .acc-h { font-size: 17px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-ink); }
    .acc-p { margin-top: 0.2rem; font-size: 13px; line-height: 1.55; color: var(--color-ink-soft); }
  `,
})
export class AccountDataPage {}
