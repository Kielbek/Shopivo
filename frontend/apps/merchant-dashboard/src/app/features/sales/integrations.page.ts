import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { PageHeaderComponent } from '@shopivo/shared-ui';
import { CarrierAccountsComponent } from './carrier-accounts';
import { OnlinePaymentsComponent } from './online-payments';
import { GoogleSignInComponent } from './google-sign-in';
import { ProductFeedsComponent } from './product-feeds';
import { BaseLinkerComponent } from './baselinker';
import { InvoicingComponent } from './invoicing';
import { AllegroComponent } from './allegro';

/**
 * Connections to outside services on the merchant's own accounts: carriers (shipments, labels, tracking) and online
 * payment operators. Shipping options and payment methods themselves live on their own settings pages.
 */
@Component({
  selector: 'sv-integrations-page',
  imports: [PageHeaderComponent, CarrierAccountsComponent, OnlinePaymentsComponent, GoogleSignInComponent, ProductFeedsComponent, BaseLinkerComponent, InvoicingComponent, AllegroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Integracje" description="Połączenia z operatorami płatności, przewoźnikami, fakturami, marketplace'ami, porównywarkami i logowaniem przez Google. Dane dostępowe zapisujemy zaszyfrowane i nigdy ich nie pokazujemy." />
    <sv-online-payments />
    <sv-carrier-accounts />
    <sv-invoicing />
    <sv-allegro [result]="allegro() ?? null" />
    <sv-baselinker />
    <sv-product-feeds />
    <sv-google-sign-in />
  `,
})
export class IntegrationsPage {
  /** ?allegro= after the Allegro sign-in. */
  readonly allegro = input<string>();
}
