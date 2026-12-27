import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CampaignsApi, RetentionInput } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, LoadingComponent, PageHeaderComponent, ToastService, formatMoney, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { PlanLock } from '../store/plan-lock';
import { SectionTabsComponent } from '../store/section-tabs';
import { StoreContext } from '../store/store-context';

export const WELCOME_PERCENTS = [5, 10, 15, 20];
export const WINBACK_PERCENTS = [0, 5, 10, 15, 20];
export const VALID_DAYS = [7, 14, 30];
export const WINBACK_DAYS = [60, 90, 120, 180, 365];

const DEFAULTS: RetentionInput = {
  welcomeEnabled: false, welcomePercent: 10, welcomeValidDays: 14, welcomeReminder: true,
  winbackEnabled: false, winbackDays: 90, winbackPercent: 10, winbackValidDays: 14,
};

/** The settings as the form holds them, with values outside the offered options mapped to the nearest default. */
export function formValue(s: RetentionInput): RetentionInput {
  const pick = (v: number, options: number[], fallback: number) => (options.includes(v) ? v : fallback);
  return {
    welcomeEnabled: s.welcomeEnabled, welcomeReminder: s.welcomeReminder, winbackEnabled: s.winbackEnabled,
    welcomePercent: pick(s.welcomePercent, WELCOME_PERCENTS, 10), welcomeValidDays: pick(s.welcomeValidDays, VALID_DAYS, 14),
    winbackDays: pick(s.winbackDays, WINBACK_DAYS, 90), winbackPercent: pick(s.winbackPercent, WINBACK_PERCENTS, 10),
    winbackValidDays: pick(s.winbackValidDays, VALID_DAYS, 14),
  };
}

export function sameSettings(a: RetentionInput, b: RetentionInput): boolean {
  return (Object.keys(DEFAULTS) as (keyof RetentionInput)[]).every((k) => a[k] === b[k]);
}

/**
 * Automatic e-mails that bring sales without the merchant's work: a personal code for the first purchase in the newsletter
 * welcome (with a reminder before it expires), and "we miss you" to customers who stopped ordering. Only to addresses with
 * marketing consent; the figures are the last 30 days from the store's own orders.
 */
@Component({
  selector: 'sv-retention-emails-page',
  imports: [PlanLock, SectionTabsComponent, FormsModule, LucideDynamicIcon, PageHeaderComponent, AlertComponent, ButtonComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="E-maile automatyczne" description="Wiadomości, które sklep wysyła sam: rabat na pierwsze zakupy i zaproszenie do powrotu." />
    <sv-section-tabs section="klienci" />
    <sv-plan-lock class="mt-6 block" feature="marketing.tools" text="E-maile automatyczne działają w planie z narzędziami marketingowymi." />

    @if (!canWrite) {
      <sv-alert class="mt-6">Twoja rola nie obejmuje marketingu.</sv-alert>
    } @else if (data.isLoading() && !data.value()) {
      <sv-loading class="mt-6" variant="form" />
    } @else if (data.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać ustawień.</sv-alert>
    } @else {
      <form class="mt-6 space-y-4" (ngSubmit)="save()">
        <section class="sv-card p-5" data-card="welcome">
          <label class="flex items-start gap-3">
            <input type="checkbox" role="switch" class="sv-switch mt-0.5" name="welcomeEnabled" [ngModel]="form().welcomeEnabled"
              (ngModelChange)="set('welcomeEnabled', $event)" [disabled]="!form().welcomeEnabled && !planOk()" />
            <span><span class="block text-[15px] font-semibold text-ink">Kod na pierwsze zakupy</span>
              <span class="block text-[13px] text-ink-muted">Po potwierdzeniu zapisu na newsletter klient dostaje osobisty kod rabatowy w wiadomości powitalnej.</span></span>
          </label>
          <div class="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label for="welcomePercent" class="text-[13px] font-medium text-ink">Rabat</label>
              <select id="welcomePercent" name="welcomePercent" class="sv-input mt-1.5" [ngModel]="form().welcomePercent" (ngModelChange)="set('welcomePercent', +$event)">
                @for (p of welcomePercents; track p) {<option [value]="p">{{ p }}% na zamówienie</option>}
              </select>
            </div>
            <div>
              <label for="welcomeValidDays" class="text-[13px] font-medium text-ink">Kod ważny</label>
              <select id="welcomeValidDays" name="welcomeValidDays" class="sv-input mt-1.5" [ngModel]="form().welcomeValidDays" (ngModelChange)="set('welcomeValidDays', +$event)">
                @for (d of validDays; track d) {<option [value]="d">{{ d }} dni</option>}
              </select>
            </div>
            <label class="flex items-center gap-2.5 self-end pb-2 text-[13px] text-ink">
              <input type="checkbox" class="sv-checkbox" name="welcomeReminder" [ngModel]="form().welcomeReminder" (ngModelChange)="set('welcomeReminder', $event)" />
              Przypomnij 3 dni przed końcem
            </label>
          </div>
          <p class="mt-4 text-[13px] leading-relaxed text-ink-soft">Kod działa raz, tylko z adresem, na który przyszedł. Nie dostaną go osoby, które już coś u Ciebie kupiły,
            ani ktoś, kto wypisał się i zapisał ponownie. Przypomnienie idzie tylko, gdy kod nie został użyty, a klient nadal jest zapisany.</p>
          @if (data.value(); as d) {
            <dl class="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4" data-stats="welcome">
              <div><dt class="text-[12px] text-ink-muted">Wysłane e-maile (30 dni)</dt><dd class="mt-0.5 text-[18px] font-semibold tabular-nums text-ink">{{ d.welcome.sent }}</dd></div>
              <div><dt class="text-[12px] text-ink-muted">Zamówienia z kodem</dt><dd class="mt-0.5 text-[18px] font-semibold tabular-nums text-ink">{{ d.welcome.orders }}</dd></div>
              <div><dt class="text-[12px] text-ink-muted">Wartość zamówień</dt><dd class="mt-0.5 text-[18px] font-semibold tabular-nums text-ink">{{ money(d.welcome.revenueMinor) }}</dd></div>
            </dl>
          }
        </section>

        <section class="sv-card p-5" data-card="winback">
          <label class="flex items-start gap-3">
            <input type="checkbox" role="switch" class="sv-switch mt-0.5" name="winbackEnabled" [ngModel]="form().winbackEnabled"
              (ngModelChange)="set('winbackEnabled', $event)" [disabled]="!form().winbackEnabled && !planOk()" />
            <span><span class="block text-[15px] font-semibold text-ink">„Dawno Cię nie było”</span>
              <span class="block text-[13px] text-ink-muted">Jedna wiadomość do klienta, który przestał zamawiać — z zaproszeniem do sklepu i opcjonalnym kodem.</span></span>
          </label>
          <div class="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label for="winbackDays" class="text-[13px] font-medium text-ink">Wyślij po</label>
              <select id="winbackDays" name="winbackDays" class="sv-input mt-1.5" [ngModel]="form().winbackDays" (ngModelChange)="set('winbackDays', +$event)">
                @for (d of winbackDays; track d) {<option [value]="d">{{ d }} dniach od ostatniego zamówienia</option>}
              </select>
            </div>
            <div>
              <label for="winbackPercent" class="text-[13px] font-medium text-ink">Rabat</label>
              <select id="winbackPercent" name="winbackPercent" class="sv-input mt-1.5" [ngModel]="form().winbackPercent" (ngModelChange)="set('winbackPercent', +$event)">
                @for (p of winbackPercents; track p) {<option [value]="p">{{ p === 0 ? 'Bez kodu' : p + '% na zamówienie' }}</option>}
              </select>
            </div>
            @if (form().winbackPercent > 0) {
              <div>
                <label for="winbackValidDays" class="text-[13px] font-medium text-ink">Kod ważny</label>
                <select id="winbackValidDays" name="winbackValidDays" class="sv-input mt-1.5" [ngModel]="form().winbackValidDays" (ngModelChange)="set('winbackValidDays', +$event)">
                  @for (d of validDays; track d) {<option [value]="d">{{ d }} dni</option>}
                </select>
              </div>
            }
          </div>
          <p class="mt-4 text-[13px] leading-relaxed text-ink-soft">Wysyłamy raz na każdą przerwę w zakupach, codziennie rano, do klientów, których ostatnie zamówienie było
            {{ form().winbackDays }}–{{ form().winbackDays + 30 }} dni temu. Klientów nieaktywnych dłużej pomijamy, żeby po włączeniu nie pisać do osób sprzed lat.</p>
          @if (data.value(); as d) {
            <dl class="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4" data-stats="winback">
              <div><dt class="text-[12px] text-ink-muted">Wysłane e-maile (30 dni)</dt><dd class="mt-0.5 text-[18px] font-semibold tabular-nums text-ink">{{ d.winback.sent }}</dd></div>
              <div><dt class="text-[12px] text-ink-muted">Zamówienia z kodem</dt><dd class="mt-0.5 text-[18px] font-semibold tabular-nums text-ink">{{ d.winback.orders }}</dd></div>
              <div><dt class="text-[12px] text-ink-muted">Wartość zamówień</dt><dd class="mt-0.5 text-[18px] font-semibold tabular-nums text-ink">{{ money(d.winback.revenueMinor) }}</dd></div>
            </dl>
          }
        </section>

        <div class="sv-card p-4 text-[13px] leading-relaxed text-ink-soft">
          <p class="flex items-center gap-2 font-medium text-ink"><svg [lucideIcon]="icons.shieldCheck" [size]="15" />Kto dostaje te wiadomości</p>
          <p class="mt-1.5">Tylko osoby ze zgodą na informacje handlowe: potwierdzony zapis na newsletter albo zgoda zaznaczona przy zamówieniu, której nie wycofały.
            Każda wiadomość ma link „Wypisz się”. Kody nie pojawiają się na liście rabatów — w statystykach marketingu są zebrane w jednym wierszu.</p>
        </div>

        <div class="flex justify-end">
          <button sv-button type="submit" [loading]="saving()" [disabled]="!changed()">Zapisz</button>
        </div>
      </form>
    }
  `,
})
export class RetentionEmailsPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CampaignsApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly welcomePercents = WELCOME_PERCENTS;
  protected readonly winbackPercents = WINBACK_PERCENTS;
  protected readonly validDays = VALID_DAYS;
  protected readonly winbackDays = WINBACK_DAYS;
  protected readonly canWrite = this.ctx.can('MARKETING_WRITE');

  protected readonly data = rxResource({ params: () => (this.canWrite ? this.ctx.tenantId() : undefined), stream: ({ params }) => this.api.retention(params) });
  protected readonly form = signal<RetentionInput>(DEFAULTS);
  protected readonly saving = signal(false);
  protected readonly planOk = computed(() => this.ctx.hasFeature('marketing.tools'));
  private readonly currency = computed(() => this.ctx.store()?.defaultCurrency ?? 'PLN');
  protected readonly changed = computed(() => {
    const s = this.data.value();
    return !!s && !sameSettings(formValue(s), this.form());
  });

  constructor() {
    effect(() => {
      const s = this.data.value();
      if (s) this.form.set(formValue(s));
    });
  }

  protected set<K extends keyof RetentionInput>(key: K, value: RetentionInput[K]): void {
    this.form.update((f) => ({ ...f, [key]: value }));
  }

  protected money(minor: number): string {
    return formatMoney(minor, this.currency());
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    try {
      const s = await firstValueFrom(this.api.saveRetention(this.ctx.tenantId(), this.form()));
      this.data.set(s);
      this.toast.success('Zapisano ustawienia e-maili automatycznych.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }
}
