import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, StorefrontAdminApi } from '@shopivo/api-client';
import { QuickSectionKind } from '@shopivo/shared-models';
import { ButtonComponent, DialogComponent, ToastService, icons } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

const TEXTS: Record<QuickSectionKind, { title: string; where: string; ask: string; shown: string; hidden: string }> = {
  PROMOTION: {
    title: 'Baner promocji w sklepie',
    where: 'Wąski pasek nad nagłówkiem, na każdej stronie: nazwa, rabat i odliczanie do końca. Pokazuje się tylko w czasie promocji i znika sam.',
    ask: 'Pokazać baner tej promocji w sklepie?',
    shown: 'Baner promocji jest w sklepie.', hidden: 'Baner promocji ukryty.',
  },
  FREE_SHIPPING: {
    title: 'Pasek darmowej dostawy',
    where: 'Pasek nad nagłówkiem, na każdej stronie: „Darmowa dostawa od …” z kwotą z ustawień wysyłki, a przy koszyku — ile brakuje do progu.',
    ask: 'Pokazać w sklepie pasek „Darmowa dostawa od …”?',
    shown: 'Pasek darmowej dostawy jest w sklepie.', hidden: 'Pasek darmowej dostawy ukryty.',
  },
  DROP: {
    title: 'Odliczanie na stronie głównej',
    where: 'Sekcja „Odliczanie do dropu” pod pierwszą sekcją strony głównej: produkt i licznik do premiery. Po premierze znika sama.',
    ask: 'Dodać odliczanie do premiery na stronę główną sklepu?',
    shown: 'Odliczanie jest na stronie głównej.', hidden: 'Odliczanie usunięte ze strony głównej.',
  },
};

/**
 * "W sklepie": shows or hides, in one click, the store section that presents what was just set up here — the banner
 * of a promotion, the free-shipping bar, the countdown to a product's release. The change is live at once (the rest
 * of the merchant's unpublished editor changes stay unpublished). With `offer` set, a dialog asks right away when the
 * section is not shown yet.
 */
@Component({
  selector: 'sv-show-in-store',
  imports: [RouterLink, LucideDynamicIcon, ButtonComponent, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="rounded-[12px] border border-line bg-card p-4">
      <div class="flex items-start gap-3">
        <span class="grid size-8 shrink-0 place-items-center rounded-[8px] bg-canvas text-ink-soft"><svg [lucideIcon]="icons.store" [size]="16" /></span>
        <div class="min-w-0 flex-1">
          <p class="text-[13.5px] font-semibold text-ink">{{ t().title }}</p>
          <p class="mt-0.5 text-[12px] leading-snug text-ink-muted">{{ t().where }}</p>
        </div>
        @if (state.hasValue()) {
          <label class="mt-0.5 flex shrink-0 items-center gap-2">
            <span class="sr-only">{{ t().title }}</span>
            <input type="checkbox" role="switch" class="sv-switch" [checked]="shown()" [disabled]="!canWrite || busy()" (change)="set($any($event.target).checked)" />
          </label>
        } @else {
          <span class="sv-shimmer mt-1 block h-5 w-9 rounded-full"></span>
        }
      </div>
      @if (state.hasValue()) {
        <p class="mt-2 flex items-center gap-1.5 text-[12px]" [class]="shown() ? 'text-success-ink' : 'text-ink-muted'">
          @if (shown()) {<svg [lucideIcon]="icons.check" [size]="13" />W sklepie} @else {Niewidoczne w sklepie}
          @if (!state.value().live) {<span class="text-ink-muted">· pojawi się po opublikowaniu wyglądu sklepu</span>}
          <a class="ml-auto font-medium text-primary-strong hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'edytor-wygladu']">Dopasuj w edytorze</a>
        </p>
      }
      @if (!canWrite) {<p class="mt-1 text-[11.5px] text-ink-muted">Zmiana wymaga uprawnienia do wyglądu sklepu.</p>}
    </div>

    <sv-dialog [open]="asking()" [heading]="t().ask" (closed)="asking.set(false)">
      <p class="text-[13.5px] leading-relaxed text-ink-soft">{{ t().where }}</p>
      <p class="mt-2 text-[12.5px] text-ink-muted">Wygląd i miejsce zmienisz później w edytorze wyglądu. Pozostałe niezapisane zmiany z edytora nie zostaną opublikowane.</p>
      <div class="mt-5 flex justify-end gap-2">
        <button sv-button variant="secondary" (click)="asking.set(false)">Nie teraz</button>
        <button sv-button [loading]="busy()" (click)="set(true, true)">Tak, pokaż w sklepie</button>
      </div>
    </sv-dialog>
  `,
})
export class ShowInStoreComponent {
  readonly kind = input.required<QuickSectionKind>();
  /** The promotion id or the product slug (nothing for the free-shipping bar). */
  readonly ref = input<string | null>(null);
  /** Ask in a dialog when the section is not shown yet (right after the merchant set the thing up). */
  readonly offer = input(false);

  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(StorefrontAdminApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('THEMES_WRITE');
  protected readonly t = computed(() => TEXTS[this.kind()]);
  protected readonly state = rxResource({
    params: () => ({ t: this.ctx.tenantId(), kind: this.kind(), ref: this.ref() }),
    stream: ({ params }) => this.api.quickSection(params.t, params.kind, params.ref),
  });
  protected readonly shown = computed(() => this.state.hasValue() && this.state.value().shown);
  protected readonly busy = signal(false);
  protected readonly asking = signal(false);
  private offered = false;

  constructor() {
    effect(() => {
      const ask = this.offer() && this.canWrite && this.state.hasValue() && !this.state.value().shown;
      untracked(() => {
        if (ask && !this.offered) {
          this.offered = true;
          this.asking.set(true);
        }
      });
    });
  }

  protected async set(show: boolean, fromDialog = false): Promise<void> {
    this.busy.set(true);
    try {
      const s = await firstValueFrom(this.api.setQuickSection(this.ctx.tenantId(), this.kind(), this.ref(), show));
      this.state.set(s);
      this.toast.success(show ? this.t().shown + (s.live ? '' : ' Klienci zobaczą go po opublikowaniu wyglądu.') : this.t().hidden);
      if (fromDialog) this.asking.set(false);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.state.reload();
    } finally {
      this.busy.set(false);
    }
  }
}
