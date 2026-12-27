import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { EditHeaderComponent, icons } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { AllegroComponent } from './allegro';
import { BaseLinkerComponent } from './baselinker';
import { FurgonetkaFeedComponent } from './furgonetka-feed';
import { BrandLogoComponent } from './brand-logo';
import { CarrierAccountsComponent } from './carrier-accounts';
import { OnlinePaymentsComponent } from './online-payments';
import { GoogleSignInComponent } from './google-sign-in';
import { CATEGORY_LABELS, integrationBySlug } from './integration-catalog';
import { InvoicingComponent } from './invoicing';
import { ProductFeedsComponent } from './product-feeds';
import { TrackingTagsComponent } from './tracking-tags';
import { PlanLock } from '../store/plan-lock';

/** One integration's own page: what it gives and what it needs, next to its connection and settings (with the live status). */
@Component({
  selector: 'sv-integration-detail-page',
  imports: [PlanLock, EditHeaderComponent, BrandLogoComponent, RouterLink, LucideDynamicIcon,
    OnlinePaymentsComponent, CarrierAccountsComponent, AllegroComponent, BaseLinkerComponent, FurgonetkaFeedComponent, InvoicingComponent, ProductFeedsComponent, GoogleSignInComponent, TrackingTagsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (def(); as d) {
      <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'integracje']" parent="Integracje" icon="integrations" [title]="d.name" />

      @if (planFeature(d.slug); as f) {<sv-plan-lock class="mt-6 block" [feature]="f" />}
      <div class="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div class="min-w-0">
          <div class="sv-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
            <sv-brand-logo [brand]="d.brand" [name]="d.name" class="h-16 w-36" />
            <div class="min-w-0">
              <p class="text-[12px] font-medium uppercase tracking-[0.06em] text-ink-muted">{{ labels[d.category] }}</p>
              <p class="mt-1 text-[14px] leading-6 text-ink">{{ d.summary }}</p>
            </div>
          </div>

          <div class="mt-5">
            @switch (d.slug) {
              @case ('stripe') {<sv-online-payments only="stripe" [stripeReturn]="stripe() ?? null" />}
              @case ('przelewy24') {<sv-online-payments only="przelewy24" />}
              @case ('payu') {<sv-online-payments only="payu" />}
              @case ('tpay') {<sv-online-payments only="tpay" />}
              @case ('inpost') {<sv-carrier-accounts only="inpost" />}
              @case ('furgonetka') {<sv-carrier-accounts only="furgonetka" [connected]="polaczono() ?? null" [connectError]="blad() ?? null" /><sv-furgonetka-feed />}
              @case ('apaczka') {<sv-carrier-accounts only="apaczka" />}
              @case ('allegro') {<sv-allegro [heading]="false" [result]="allegro() ?? null" />}
              @case ('baselinker') {<sv-baselinker [heading]="false" />}
              @case ('fakturownia') {<sv-invoicing [heading]="false" />}
              @case ('google-merchant') {<sv-product-feeds [heading]="false" only="google" />}
              @case ('meta') {<sv-product-feeds [heading]="false" only="meta" />}
              @case ('ceneo') {<sv-product-feeds [heading]="false" only="ceneo" />}
              @case ('logowanie-google') {<sv-google-sign-in [heading]="false" />}
              @case ('google-analytics') {<sv-tracking-tags only="ga4" />}
              @case ('google-tag-manager') {<sv-tracking-tags only="gtm" />}
              @case ('meta-pixel') {<sv-tracking-tags only="meta-pixel" />}
            }
          </div>
        </div>

        <aside class="sv-card p-5 lg:sticky lg:top-6" aria-label="O integracji">
          <h2 class="text-[13.5px] font-semibold text-ink">Co zyskujesz</h2>
          <ul class="mt-3 space-y-2.5">
            @for (f of d.features; track f) {
              <li class="flex gap-2.5 text-[13px] leading-5 text-ink-soft">
                <svg [lucideIcon]="icons.check" [size]="16" class="mt-0.5 shrink-0 text-success-ink" />{{ f }}</li>
            }
          </ul>
          <h2 class="mt-5 border-t border-line pt-5 text-[13.5px] font-semibold text-ink">Czego potrzebujesz</h2>
          <p class="mt-2 text-[13px] leading-5 text-ink-soft">{{ d.requires }}</p>
          <a class="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-primary-strong hover:underline" [href]="d.website" target="_blank" rel="noopener">
            Otwórz stronę serwisu<svg [lucideIcon]="icons.external" [size]="14" /></a>
        </aside>
      </div>
    } @else {
      <div class="sv-card mx-auto mt-10 max-w-md px-6 py-10 text-center">
        <p class="text-[15px] font-semibold text-ink">Nie ma takiej integracji</p>
        <p class="mt-1 text-[13px] text-ink-soft">Mogła zmienić adres. Wszystkie znajdziesz w katalogu.</p>
        <a class="mt-4 inline-block text-[13px] font-medium text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'integracje']">Wróć do integracji</a>
      </div>
    }
  `,
})
export class IntegrationDetailPage {
  /** Integrations that belong to the plan's "external integrations". */
  protected planFeature(slug: string): string | null {
    return ['allegro', 'baselinker', 'fakturownia', 'google-merchant', 'meta', 'ceneo'].includes(slug) ? 'integrations.external' : null;
  }

  protected readonly ctx = inject(StoreContext);
  private readonly title = inject(Title);
  protected readonly icons = icons;
  protected readonly labels = CATEGORY_LABELS;

  /** Route parameter. */
  readonly slug = input<string>();
  /** ?allegro= after the Allegro sign-in. */
  readonly allegro = input<string>();
  /** ?stripe=powrot|odswiez after Stripe's onboarding. */
  readonly stripe = input<string>();
  /** ?polaczono= / ?blad= after a carrier's sign-in (Furgonetka). */
  readonly polaczono = input<string>();
  readonly blad = input<string>();

  protected readonly def = computed(() => {
    return integrationBySlug(this.slug());
  });

  constructor() {
    effect(() => this.title.setTitle(`${this.def()?.name ?? 'Integracje'} · Integracje · Sklepoo`));
  }
}
