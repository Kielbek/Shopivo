import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiError, StoreTracking, TrackingApi } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, FieldComponent, LoadingComponent, ToastService } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

export type TrackingTag = 'ga4' | 'gtm' | 'meta-pixel';

interface TagDef {
  key: keyof StoreTracking;
  label: string;
  placeholder: string;
  pattern: RegExp;
  hint: string;
  steps: string[];
}

export const TAGS: Record<TrackingTag, TagDef> = {
  ga4: {
    key: 'ga4Id', label: 'Identyfikator pomiaru', placeholder: 'G-XXXXXXXXXX', pattern: /^G-[A-Z0-9]{4,16}$/,
    hint: 'Google Analytics → Administracja → Strumienie danych → Twój sklep.',
    steps: ['W Google Analytics utwórz usługę i strumień danych „Sieć” z adresem sklepu.', 'Skopiuj „Identyfikator pomiaru” (zaczyna się od G-).',
      'Wklej go poniżej i zapisz. Zdarzenia sprzedażowe (wyświetlenie produktu, dodanie do koszyka, rozpoczęcie zamówienia, zakup) wysyłamy sami.'],
  },
  gtm: {
    key: 'gtmId', label: 'Identyfikator kontenera', placeholder: 'GTM-XXXXXXX', pattern: /^GTM-[A-Z0-9]{4,12}$/,
    hint: 'Tag Manager → Twój kontener → identyfikator w górnym pasku.',
    steps: ['W Google Tag Manager utwórz kontener typu „Sieć”.', 'Skopiuj jego identyfikator (GTM-…) i wklej poniżej.',
      'Zdarzenia sprzedażowe trafiają do warstwy danych (dataLayer) w formacie GA4: view_item, add_to_cart, begin_checkout, purchase.',
      'Ze względów bezpieczeństwa tagi typu „Niestandardowy kod HTML” nie są uruchamiane — tagi wbudowane (GA4, Google Ads, Conversion Linker) działają.'],
  },
  'meta-pixel': {
    key: 'metaPixelId', label: 'Identyfikator Piksela', placeholder: '123456789012345', pattern: /^[0-9]{8,20}$/,
    hint: 'Meta Events Manager → Źródła danych → Twój piksel (sam numer).',
    steps: ['W Meta Events Manager utwórz zbiór danych (piksel) dla strony sklepu.', 'Skopiuj jego identyfikator — same cyfry.',
      'Wklej go poniżej. Wysyłamy PageView, ViewContent, AddToCart, InitiateCheckout i Purchase (z identyfikatorem zamówienia).'],
  },
};

/**
 * One analytics or advertising tag of the store. The store asks visitors for consent (banner with "Odrzuć",
 * "Ustawienia", "Akceptuję") and loads the tag only after it is given — Consent Mode v2 for Google.
 */
@Component({
  selector: 'sv-tracking-tags',
  imports: [FormsModule, RouterLink, FieldComponent, ButtonComponent, AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data.isLoading() && !data.value()) {
      <sv-loading variant="form" />
    } @else if (data.error()) {
      <sv-alert tone="error">Nie udało się wczytać ustawień.</sv-alert>
    } @else {
      <div class="sv-card p-5">
        <p class="text-[14px] font-semibold text-ink">Połączenie
          <span class="settings-pill ml-1" [class]="saved() ? '!bg-success-soft !text-success-ink' : ''">{{ saved() ? 'Działa w sklepie' : 'Nie skonfigurowano' }}</span></p>
        <ol class="mt-3 list-decimal space-y-1.5 pl-5 text-[13px] text-ink-soft">
          @for (s of def().steps; track $index) {<li>{{ s }}</li>}
        </ol>
        <form class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" (ngSubmit)="save()">
          <sv-field class="flex-1" [label]="def().label" for="tag-id" [hint]="def().hint" [error]="error()">
            <input id="tag-id" name="tagId" class="sv-input font-mono" autocomplete="off" maxlength="20" [placeholder]="def().placeholder"
              [disabled]="!canWrite" [ngModel]="value()" (ngModelChange)="value.set($event)" />
          </sv-field>
          @if (canWrite) {
            <div class="flex gap-2 sm:pb-6">
              @if (saved()) {<button sv-button type="button" variant="secondary" [disabled]="saving()" (click)="remove()">Odłącz</button>}
              <button sv-button type="submit" [loading]="saving()" [disabled]="!!error() || !changed()">Zapisz</button>
            </div>
          }
        </form>
      </div>
      <sv-alert class="mt-4">
        Sklep pokazuje klientom baner zgody na pliki cookie i uruchamia ten tag dopiero po zgodzie (w podglądzie i edytorze nigdy).
        Uzupełnij też narzędzie w <a class="font-semibold underline" [routerLink]="['/sklep', ctx.tenantId(), 'tresci']">Polityce prywatności</a>
        (dane do dokumentów prawnych: narzędzia analityczne i marketingowe), aby klienci wiedzieli, komu przekazujesz dane.
      </sv-alert>
    }
  `,
})
export class TrackingTagsComponent {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(TrackingApi);
  private readonly toast = inject(ToastService);
  protected readonly canWrite = this.ctx.can('MARKETING_WRITE');
  readonly only = input.required<TrackingTag>();

  protected readonly def = computed(() => TAGS[this.only()]);
  protected readonly data = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.get(params) });
  protected readonly value = signal('');
  protected readonly saving = signal(false);
  protected readonly saved = computed(() => this.data.value()?.[this.def().key] ?? null);
  protected readonly changed = computed(() => this.value().trim().toUpperCase() !== (this.saved() ?? ''));
  protected readonly error = computed(() => {
    const v = this.value().trim().toUpperCase();
    return !v || this.def().pattern.test(v) ? null : `Wpisz identyfikator w postaci ${this.def().placeholder}.`;
  });

  constructor() {
    effect(() => this.value.set(this.saved() ?? ''));
  }

  protected save(): Promise<void> {
    return this.store(this.value().trim().toUpperCase() || null);
  }

  protected remove(): Promise<void> {
    return this.store(null);
  }

  private async store(id: string | null): Promise<void> {
    const current = this.data.value();
    if (!current || this.saving()) return;
    this.saving.set(true);
    try {
      const next = await firstValueFrom(this.api.save(this.ctx.tenantId(), { ...current, [this.def().key]: id }));
      this.data.set(next);
      this.toast.success(id ? 'Zapisano — tag działa w sklepie po zgodzie klienta.' : 'Odłączono.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }
}
