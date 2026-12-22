import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AccountPrivacyComponent } from './account-privacy';
import { AccountPageComponent } from './account-ui';

@Component({
  selector: 'sv-account-data',
  imports: [AccountPrivacyComponent, AccountPageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-acc-page heading="Prywatność" description="Kopia Twoich danych osobowych i usunięcie konta (RODO).">
      <sv-account-privacy />
    </sv-acc-page>
  `,
})
export class AccountDataPage {}
