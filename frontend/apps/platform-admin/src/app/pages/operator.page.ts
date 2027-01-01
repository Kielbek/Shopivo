import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminOperatorApi, ApiError, OperatorData, OperatorState, SessionStore } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, DialogComponent, FieldComponent, LoadingComponent,
  PageHeaderComponent, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';

type Field = { key: keyof OperatorData; label: string; hint?: string; placeholder?: string; type?: string; max: number };

const COMPANY: Field[] = [
  { key: 'name', label: 'Nazwa firmy', placeholder: 'np. Sklepoo sp. z o.o.', max: 200 },
  { key: 'address', label: 'Adres siedziby', placeholder: 'ulica i numer, kod pocztowy, miejscowość', max: 300 },
  { key: 'taxId', label: 'NIP', placeholder: '1234567890', max: 20 },
  { key: 'registry', label: 'Rejestr', hint: 'Np. sąd rejestrowy, numer KRS i kapitał zakładowy albo wpis do CEIDG.', max: 300 },
  { key: 'email', label: 'E-mail do spraw prawnych i danych osobowych', type: 'email', max: 254 },
];
const PROVIDERS: Field[] = [
  { key: 'hostingProvider', label: 'Dostawca hostingu', hint: 'Firma, u której działają serwery i baza danych.', max: 300 },
  { key: 'mailProvider', label: 'Dostawca wysyłki e-maili', hint: 'Firma, przez którą wychodzą wiadomości platformy i sklepów.', max: 300 },
];

function empty(): OperatorData {
  return { name: null, address: null, taxId: null, registry: null, email: null, hostingProvider: null, mailProvider: null };
}

/**
 * Dane operatora: who runs Sklepoo, shown on the contact page and in the terms, privacy and cookie policies. Until the
 * first save here the server configuration is used; a reset goes back to it. Only the platform admin changes it.
 */
@Component({
  selector: 'sv-admin-operator',
  imports: [FormsModule, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent, FieldComponent,
    LoadingComponent, DialogComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Dane operatora"
      description="Firma prowadząca Sklepoo. Dane są widoczne na stronie kontaktowej oraz w regulaminie, polityce prywatności i polityce cookies." />

    @if (!isAdmin) {
      <sv-alert tone="info" class="mt-6">Zmiany może wprowadzać tylko administrator platformy.</sv-alert>
    }

    @if (state.isLoading() && !state.value()) {
      <sv-loading />
    } @else if (state.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać danych operatora.</sv-alert>
    } @else if (state.value(); as s) {
      <form class="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)]" (ngSubmit)="save()">
        <div class="space-y-4">
          <sv-card heading="Firma">
            <div card-actions>
              @if (s.source === 'PANEL') {<sv-badge tone="success">Zapisane w panelu</sv-badge>} @else {<sv-badge>Z konfiguracji serwera</sv-badge>}
            </div>
            <div class="space-y-4">
              @for (f of company; track f.key) {
                <sv-field [label]="f.label" [for]="'op-' + f.key" [hint]="f.hint ?? ''">
                  <input class="sv-input" [id]="'op-' + f.key" [name]="f.key" [type]="f.type ?? 'text'" [attr.maxlength]="f.max"
                    [placeholder]="f.placeholder ?? ''" [disabled]="!isAdmin" [ngModel]="form()[f.key]" (ngModelChange)="set(f.key, $event)" />
                </sv-field>
              }
            </div>
          </sv-card>

          <sv-card heading="Podmioty przetwarzające dane" subheading="Wymienione w polityce prywatności i w umowie powierzenia danych ze sprzedawcami.">
            <div class="space-y-4">
              @for (f of providers; track f.key) {
                <sv-field [label]="f.label" [for]="'op-' + f.key" [hint]="f.hint ?? ''">
                  <input class="sv-input" [id]="'op-' + f.key" [name]="f.key" [attr.maxlength]="f.max" [disabled]="!isAdmin"
                    [ngModel]="form()[f.key]" (ngModelChange)="set(f.key, $event)" />
                </sv-field>
              }
            </div>
          </sv-card>

          @if (isAdmin) {
            <div class="flex flex-wrap items-center gap-3">
              <button sv-button type="submit" [loading]="busy()">Zapisz</button>
              @if (s.source === 'PANEL') {
                <button sv-button variant="secondary" type="button" (click)="confirmReset.set(true)">Przywróć konfigurację serwera</button>
              }
              @if (s.savedAt) {<span class="text-[12px] text-ink-muted">Ostatnia zmiana: {{ s.savedAt | svDate }}</span>}
            </div>
          }
        </div>

        <sv-card heading="Jak to działa">
          <ul class="list-disc space-y-2 pl-5 text-[13px] leading-relaxed text-ink">
            <li>Puste pole jest pokazywane w dokumentach jako brakujące. Nic nie jest uzupełniane automatycznie.</li>
            <li>Przed pierwszym zapisem obowiązują wartości ze zmiennych środowiskowych <code class="text-[12px]">SHOPIVO_OPERATOR_*</code>. Po zapisie obowiązują dane z tego formularza.</li>
            <li>Strony prawne odświeżają dane w ciągu kilku minut.</li>
            <li>Każdy zapis trafia do dziennika zdarzeń.</li>
          </ul>
        </sv-card>
      </form>

      <sv-dialog heading="Przywrócić konfigurację serwera?" [open]="confirmReset()" (closed)="confirmReset.set(false)">
        <p class="text-[13px] text-ink-soft">Dane zapisane w panelu zostaną usunięte, a strony prawne będą znów pokazywać wartości ze zmiennych środowiskowych.</p>
        <ng-container dialog-actions>
          <button sv-button variant="secondary" type="button" (click)="confirmReset.set(false)">Anuluj</button>
          <button sv-button type="button" [loading]="busy()" (click)="reset()">Przywróć</button>
        </ng-container>
      </sv-dialog>
    }
  `,
})
export class OperatorPage {
  private readonly api = inject(AdminOperatorApi);
  private readonly toast = inject(ToastService);
  protected readonly isAdmin = inject(SessionStore).user()?.platformRole === 'PLATFORM_ADMIN';
  protected readonly company = COMPANY;
  protected readonly providers = PROVIDERS;

  protected readonly state = rxResource({ stream: () => this.api.state() });
  protected readonly form = signal<OperatorData>(empty());
  protected readonly busy = signal(false);
  protected readonly confirmReset = signal(false);

  constructor() {
    effect(() => {
      const s = this.state.value();
      if (s) this.form.set({ ...s.operator });
    });
  }

  protected set(key: keyof OperatorData, value: string): void {
    this.form.update((f) => ({ ...f, [key]: value }));
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    try {
      this.apply(await firstValueFrom(this.api.save(this.form())));
      this.toast.success('Dane operatora zapisane.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async reset(): Promise<void> {
    this.busy.set(true);
    try {
      this.apply(await firstValueFrom(this.api.reset()));
      this.confirmReset.set(false);
      this.toast.success('Przywrócono dane z konfiguracji serwera.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  private apply(s: OperatorState): void {
    this.state.set(s);
    this.form.set({ ...s.operator });
  }
}
