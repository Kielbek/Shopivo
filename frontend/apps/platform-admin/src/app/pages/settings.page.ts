import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AdminApi } from '@shopivo/api-client';
import { AlertComponent, CardComponent, LoadingComponent, PageHeaderComponent, icons, rxResource } from '@shopivo/shared-ui';

/** Settings staff change in this panel; everything else on the page comes from the deployment. */
const EDITABLE = [
  { label: 'Stripe', description: 'Konto Stripe Connect, przez które sklepy przyjmują płatności', link: '/stripe' },
  { label: 'Operatorzy płatności', description: 'Operator płatności za subskrypcje Sklepoo', link: '/operatorzy-platnosci' },
  { label: 'Logowanie przez Google', description: 'Logowanie i zakładanie konta w panelu sprzedawcy', link: '/logowanie-google' },
  { label: 'Plany i limity', description: 'Ceny, funkcje i limity planów', link: '/plany' },
  { label: 'Dane operatora', description: 'Firma prowadząca Sklepoo, widoczna w dokumentach prawnych', link: '/dane-operatora' },
  { label: 'Tryb serwisowy', description: 'Komunikat i wstrzymanie platformy', link: '/tryb-serwisowy' },
  { label: 'Dziennik zdarzeń', description: 'Jak długo przechowywać wpisy', link: '/dziennik' },
];

/** "Ustawienia": how this installation is configured, with the variable behind each value. */
@Component({
  selector: 'sv-admin-settings',
  imports: [RouterLink, LucideDynamicIcon, AlertComponent, CardComponent, LoadingComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Ustawienia"
      description="Konfiguracja tej instalacji Sklepoo. Wartości pochodzą ze zmiennych środowiskowych serwera i zmieniają się przy wdrożeniu. Klucze i hasła są tylko oznaczone jako ustawione." />

    <sv-card class="mt-6" heading="Zmieniane w panelu" [flush]="true">
      <ul class="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0">
        @for (e of editable; track e.link) {
          <li>
            <a [routerLink]="e.link" class="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-hover">
              <span>
                <span class="block text-[14px] font-medium text-ink">{{ e.label }}</span>
                <span class="block text-[13px] text-ink-soft">{{ e.description }}</span>
              </span>
              <svg [lucideIcon]="icons.chevronRight" [size]="16" class="shrink-0 text-ink-muted" />
            </a>
          </li>
        }
      </ul>
    </sv-card>

    @if (data.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się pobrać ustawień.</sv-alert>
    } @else if (data.value(); as sections) {
      @for (s of sections; track s.key) {
        <sv-card class="mt-6" [heading]="s.title" [subheading]="s.description" [flush]="true">
          <dl class="divide-y divide-line border-t border-line">
            @for (r of s.settings; track r.label) {
              <div class="grid gap-1 px-5 py-3.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-6">
                <dt>
                  <span class="text-[14px] text-ink">{{ r.label }}</span>
                  @if (r.hint) {<span class="mt-0.5 block text-[12px] text-ink-muted">{{ r.hint }}</span>}
                </dt>
                <dd class="min-w-0">
                  <span class="block break-words text-[14px]" [class.text-ink]="r.set" [class.font-medium]="r.set" [class.text-ink-muted]="!r.set">
                    {{ r.value ?? 'Nie ustawiono' }}
                  </span>
                  @if (r.env) {<code class="mt-0.5 block break-all font-mono text-[12px] text-ink-muted">{{ r.env }}</code>}
                </dd>
              </div>
            }
          </dl>
        </sv-card>
      }
    } @else {
      <sv-loading class="mt-10" />
    }
  `,
})
export class SettingsPage {
  private readonly api = inject(AdminApi);
  protected readonly icons = icons;
  protected readonly editable = EDITABLE;
  protected readonly data = rxResource({ stream: () => this.api.settings() });
}
