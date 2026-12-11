import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CampaignsApi, CartRecoverySettings } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, LoadingComponent, PageHeaderComponent, ToastService, icons } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { PlanLock } from '../store/plan-lock';
import { SectionTabsComponent } from '../store/section-tabs';
import { StoreContext } from '../store/store-context';

export const DELAYS = [1, 3, 6, 12, 24, 48];

/**
 * Abandoned cart reminders: one e-mail per cart, after the chosen delay, only to people who agreed to marketing mail
 * (newsletter or the checkbox at checkout) — so the reminder is lawful in Poland (art. 10 UŚUDE, art. 172 PT).
 */
@Component({
  selector: 'sv-cart-recovery-page',
  imports: [PlanLock, SectionTabsComponent, FormsModule, LucideDynamicIcon, PageHeaderComponent, AlertComponent, ButtonComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Porzucone koszyki" description="Przypomnienie e-mailem o produktach zostawionych w koszyku." />
    <sv-section-tabs section="klienci" />
    <sv-plan-lock class="mt-6 block" feature="marketing.tools" text="Przypomnienia działają w planie z narzędziami marketingowymi." />

    @if (!canWrite) {
      <sv-alert class="mt-6">Twoja rola nie obejmuje marketingu.</sv-alert>
    } @else if (data.isLoading() && !data.value()) {
      <sv-loading class="mt-6" variant="form" />
    } @else if (data.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać ustawień.</sv-alert>
    } @else {
      <div class="mt-6 grid gap-3 sm:grid-cols-2">
        <div class="sv-card p-4"><p class="text-[12px] text-ink-muted">Wysłane przypomnienia (30 dni)</p>
          <p class="mt-0.5 text-[24px] font-semibold tabular-nums text-ink">{{ data.value()!.sent30d }}</p></div>
        <div class="sv-card p-4"><p class="text-[12px] text-ink-muted">Zamówienia z przywróconych koszyków (30 dni)</p>
          <p class="mt-0.5 text-[24px] font-semibold tabular-nums text-ink">{{ data.value()!.recovered30d }}</p></div>
      </div>

      <form class="sv-card mt-4 space-y-5 p-5" (ngSubmit)="save()">
        <label class="flex items-start gap-3">
          <input type="checkbox" role="switch" class="sv-switch mt-0.5" name="enabled" [ngModel]="enabled()" (ngModelChange)="enabled.set($event)"
            [disabled]="!enabled() && !ctx.hasFeature('marketing.tools')" />
          <span><span class="block text-[14px] font-medium text-ink">Wysyłaj przypomnienia</span>
            <span class="block text-[13px] text-ink-muted">Jedna wiadomość na koszyk, z listą produktów i przyciskiem „Wróć do koszyka”.</span></span>
        </label>
        <div>
          <label for="delay" class="text-[13px] font-medium text-ink">Wyślij po</label>
          <select id="delay" name="delay" class="sv-input mt-1.5 sm:w-60" [ngModel]="delay()" (ngModelChange)="delay.set(+$event)">
            @for (h of delays; track h) {<option [value]="h">{{ h }} {{ h === 1 ? 'godzinie' : 'godzinach' }} bez aktywności</option>}
          </select>
        </div>
        <div class="rounded-[10px] bg-canvas p-4 text-[13px] leading-relaxed text-ink-soft">
          <p class="flex items-center gap-2 font-medium text-ink"><svg [lucideIcon]="icons.shieldCheck" [size]="15" />Kto dostanie przypomnienie</p>
          <ul class="mt-1.5 list-disc space-y-1 pl-5">
            <li>osoba, która wpisała e-mail w kasie i zaznaczyła zgodę na informacje handlowe, albo potwierdziła zapis na newsletter,</li>
            <li>tylko gdy w międzyczasie nie złożyła zamówienia i nie wypisała się,</li>
            <li>koszyki starsze niż 7 dni pomijamy. Każda wiadomość ma link „Wypisz się”.</li>
          </ul>
          <p class="mt-2">Bez zgody nie wysyłamy nic — w Polsce przypomnienie o koszyku jest traktowane jak informacja handlowa.</p>
        </div>
        <div class="flex justify-end border-t border-line pt-4">
          <button sv-button type="submit" [loading]="saving()" [disabled]="!changed()">Zapisz</button>
        </div>
      </form>
    }
  `,
})
export class CartRecoveryPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CampaignsApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly delays = DELAYS;
  protected readonly canWrite = this.ctx.can('MARKETING_WRITE');

  protected readonly data = rxResource({ params: () => (this.canWrite ? this.ctx.tenantId() : undefined), stream: ({ params }) => this.api.cartRecovery(params) });
  protected readonly enabled = signal(false);
  protected readonly delay = signal(3);
  protected readonly saving = signal(false);

  constructor() {
    effect(() => {
      const s = this.data.value();
      if (s) this.apply(s);
    });
  }

  protected changed(): boolean {
    const s = this.data.value();
    return !!s && (s.enabled !== this.enabled() || s.delayHours !== this.delay());
  }

  private apply(s: CartRecoverySettings): void {
    this.enabled.set(s.enabled);
    this.delay.set(DELAYS.includes(s.delayHours) ? s.delayHours : 3);
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    try {
      const s = await firstValueFrom(this.api.saveCartRecovery(this.ctx.tenantId(), this.enabled(), this.delay()));
      this.data.set(s);
      this.toast.success(s.enabled ? 'Przypomnienia są włączone.' : 'Przypomnienia są wyłączone.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }
}
