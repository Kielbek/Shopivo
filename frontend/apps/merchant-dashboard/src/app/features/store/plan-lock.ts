import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ButtonComponent, icons } from '@shopivo/shared-ui';
import { StoreContext } from './store-context';

/** Plan functions shown to merchants (keys of the plan catalogue). */
export const PLAN_FEATURE_LABELS: Record<string, string> = {
  'marketing.tools': 'Narzędzia marketingowe',
  'integrations.external': 'Integracje zewnętrzne',
  'analytics.advanced': 'Zaawansowane statystyki',
  'domains.custom': 'Własne domeny',
};

/**
 * Notice above a function the store's plan does not include: what still works (reading, switching off) and how to get
 * it (the plan comparison for those who manage billing). Renders nothing when the plan includes the function.
 */
@Component({
  selector: 'sv-plan-lock',
  imports: [RouterLink, LucideDynamicIcon, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (locked()) {
      <section class="sv-card mb-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center" role="note" [attr.aria-label]="label() + ' — poza planem'">
        <span class="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-primary-strong" aria-hidden="true">
          <svg [lucideIcon]="icons.lock" [size]="18" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="text-[14px] font-semibold text-ink">„{{ label() }}” nie są w Twoim planie {{ planName() }}</p>
          <p class="mt-0.5 text-[13px] leading-relaxed text-ink-soft">{{ detail() }}</p>
        </div>
        @if (ctx.can('BILLING_MANAGE')) {
          <a sv-button class="shrink-0" [routerLink]="['/sklep', ctx.tenantId(), 'subskrypcja']">Porównaj plany</a>
        } @else {
          <p class="shrink-0 text-[12.5px] text-ink-muted sm:max-w-[200px]">Plan może zmienić właściciel sklepu.</p>
        }
      </section>
    }
  `,
})
export class PlanLock {
  protected readonly ctx = inject(StoreContext);
  protected readonly icons = icons;
  /** Plan catalogue key, e.g. `marketing.tools`. */
  readonly feature = input.required<string>();
  /** What is limited, in one sentence (a sensible default per function). */
  readonly text = input<string>();

  protected readonly locked = computed(() => !this.ctx.hasFeature(this.feature()));
  protected readonly label = computed(() => PLAN_FEATURE_LABELS[this.feature()] ?? this.feature());
  protected readonly planName = computed(() => this.ctx.subscription()?.plan?.name ?? '');
  protected readonly detail = computed(() => this.text() ?? DEFAULT_TEXT[this.feature()] ??
    'Zapisane ustawienia możesz przeglądać i usuwać, ale zmiany wymagają wyższego planu.');
}

const DEFAULT_TEXT: Record<string, string> = {
  'marketing.tools': 'Zapisane promocje i kody możesz przeglądać i usuwać. Nowe i zmienione wymagają wyższego planu, a kody rabatowe nie działają w kasie sklepu.',
  'integrations.external': 'Ustawienia integracji zostają zapisane i możesz je odłączyć, ale synchronizacja, faktury i pliki produktów są wstrzymane do zmiany planu.',
  'analytics.advanced': 'W Twoim planie statystyki obejmują ostatnie 60 dni. Dłuższe okresy i pełna historia sprzedaży są w wyższym planie.',
  'domains.custom': 'Sklep działa pod adresem w domenie Sklepoo. Podłączenie własnej domeny wymaga wyższego planu.',
};
