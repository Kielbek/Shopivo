import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminMaintenanceApi, ApiError, MaintenanceState, SessionStore } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, FieldComponent, LoadingComponent,
  PageHeaderComponent, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';

/** "datetime-local" value (local time, no seconds) for an ISO instant. */
function localInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Tryb serwisowy: while on, the API refuses every change of stores and shoppers (503 with the time to try again);
 * reading, the admin panel, sign-in and payment webhooks keep working. Panels and stores show the message in a bar.
 */
@Component({
  selector: 'sv-admin-maintenance',
  imports: [FormsModule, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent, FieldComponent,
    LoadingComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Tryb serwisowy"
      description="Na czas prac (np. migracji bazy) wstrzymuje zmiany w panelach sprzedawców i składanie zamówień we wszystkich sklepach." />

    @if (!isAdmin) {
      <sv-alert tone="info" class="mt-6">Zmiany może wprowadzać tylko administrator platformy.</sv-alert>
    }

    @if (state.isLoading() && !state.value()) {
      <sv-loading />
    } @else if (state.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać ustawień.</sv-alert>
    } @else if (state.value(); as s) {
      <div class="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <sv-card heading="Prace serwisowe" subheading="Komunikat zobaczą sprzedawcy w panelu i klienci w sklepach.">
          <div card-actions>
            @if (s.enabled) {<sv-badge tone="warning">Włączony</sv-badge>} @else {<sv-badge>Wyłączony</sv-badge>}
          </div>
          <form class="space-y-4" (ngSubmit)="save()">
            <label class="flex items-center gap-2.5 text-[13px] text-ink">
              <input type="checkbox" role="switch" class="sv-switch" name="enabled" [(ngModel)]="enabled" [disabled]="!isAdmin" />
              Włącz tryb serwisowy
            </label>
            <sv-field label="Komunikat (opcjonalnie)" for="mt-message" [hint]="message.length + ' / 300. Bez komunikatu wyświetla się tekst domyślny.'">
              <textarea class="sv-input min-h-20" id="mt-message" name="message" maxlength="300" rows="3" [disabled]="!isAdmin || !enabled"
                [(ngModel)]="message" placeholder="Np. Aktualizujemy platformę. Zmiany będą znów możliwe za około godzinę."></textarea>
            </sv-field>
            <sv-field label="Planowany koniec (opcjonalnie)" for="mt-until" hint="W strefie czasowej Twojej przeglądarki. Podawany w komunikacie i w nagłówku Retry-After; maksymalnie 30 dni.">
              <input class="sv-input max-w-xs" id="mt-until" name="until" type="datetime-local" [disabled]="!isAdmin || !enabled" [(ngModel)]="until" />
            </sv-field>
            @if (s.updatedAt) {
              <p class="text-[12px] text-ink-muted">Ostatnia zmiana: {{ s.updatedAt | svDate }}</p>
            }
            @if (isAdmin) {
              <div class="border-t border-line pt-4">
                <button sv-button type="submit" size="sm" [loading]="busy()">Zapisz</button>
              </div>
            }
          </form>
        </sv-card>

        <sv-card heading="Co działa w trakcie prac">
          <ul class="list-disc space-y-2 pl-5 text-[13px] leading-relaxed text-ink">
            <li>Sklepy i panele dalej się otwierają — klienci przeglądają ofertę, sprzedawcy widzą dane.</li>
            <li>Wstrzymane są wszystkie zmiany: zapis w panelu, koszyk, zamówienia, konta klientów. API odpowiada 503 z godziną ponownej próby.</li>
            <li>Działają: panel administratora, logowanie oraz powiadomienia od operatorów płatności i przewoźników, więc żadna płatność nie przepadnie.</li>
            <li>Włączenie i wyłączenie trafia do dziennika zdarzeń. Zmiana działa na wszystkich serwerach w ciągu kilku sekund.</li>
          </ul>
        </sv-card>
      </div>
    }
  `,
})
export class MaintenancePage {
  private readonly api = inject(AdminMaintenanceApi);
  private readonly toast = inject(ToastService);
  protected readonly isAdmin = inject(SessionStore).user()?.platformRole === 'PLATFORM_ADMIN';

  protected readonly state = rxResource({ stream: () => this.api.state() });
  protected readonly busy = signal(false);
  protected enabled = false;
  protected message = '';
  protected until = '';

  constructor() {
    effect(() => {
      const s = this.state.value();
      if (s) this.reset(s);
    });
  }

  private reset(s: MaintenanceState): void {
    this.enabled = s.enabled;
    this.message = s.message ?? '';
    this.until = localInput(s.until);
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    try {
      const until = this.enabled && this.until ? new Date(this.until).toISOString() : null;
      const saved = await firstValueFrom(this.api.save(this.enabled, this.enabled ? this.message.trim() || null : null, until));
      this.state.set(saved);
      this.reset(saved);
      this.toast.success(saved.enabled ? 'Tryb serwisowy jest włączony.' : 'Tryb serwisowy jest wyłączony.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
