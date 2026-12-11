import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AccountApi, ApiError, SessionStore } from '@shopivo/api-client';
import { ButtonComponent, DialogComponent, ToastService } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';

/**
 * GDPR on the platform account: download a copy of one's personal data and delete the account. The only owner of a
 * store cannot delete it alone (the store, subscription and invoices must be closed) — they send a request instead.
 */
@Component({
  selector: 'sv-account-privacy',
  imports: [FormsModule, ButtonComponent, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sv-card mt-3 divide-y divide-line overflow-hidden p-0">
      <div class="flex flex-wrap items-center gap-3 px-5 py-4">
        <span class="min-w-0 flex-1">
          <span class="block text-[13.5px] font-medium text-ink">Pobierz swoje dane</span>
          <span class="block text-[12.5px] text-ink-muted">Plik JSON z danymi konta, logowaniami, sklepami i historią działań. Dane sklepów (produkty, zamówienia, klientów) eksportujesz w panelu sklepu.</span>
        </span>
        <button sv-button variant="secondary" size="sm" type="button" [loading]="exporting()" (click)="exportData()">Pobierz</button>
      </div>
      <div class="flex flex-wrap items-center gap-3 px-5 py-4">
        <span class="min-w-0 flex-1">
          <span class="block text-[13.5px] font-medium text-danger-ink">Usuń konto</span>
          <span class="block text-[12.5px] text-ink-muted">
            @if (soleOwner().length) {
              Jesteś jedynym właścicielem: {{ storeNames() }}. Konto usuniemy razem z zamknięciem sklepu — po wysłaniu wniosku zajmiemy się tym w ciągu 30 dni.
            } @else {
              Usunięcie jest natychmiastowe i nieodwracalne: wylogujemy Cię wszędzie i stracisz dostęp do sklepów, w których pracujesz.
            }
          </span>
        </span>
        <button sv-button variant="danger" size="sm" type="button" [disabled]="!status.value()" (click)="open.set(true)">
          {{ soleOwner().length ? 'Wyślij wniosek' : 'Usuń konto' }}</button>
      </div>
    </div>

    <sv-dialog [heading]="soleOwner().length ? 'Wniosek o usunięcie konta' : 'Usunąć konto na zawsze?'" [open]="open()" (closed)="close()">
      <p class="text-[13px] text-ink-soft">
        @if (soleOwner().length) {
          Zamkniemy {{ storeNames() }} i usuniemy Twoje dane osobowe. Dokumenty księgowe (faktury) przechowujemy przez okres wymagany prawem. Odpowiemy na adres e-mail konta.
        } @else {
          Twoje imię, nazwisko, e-mail i sposób logowania zostaną usunięte. Działania w sklepach zostaną w ich historii bez Twoich danych.
        }
      </p>
      @if (status.value()?.hasPassword) {
        <label class="mt-4 block text-[13px] font-medium text-ink" for="del-password">Potwierdź hasłem</label>
        <input id="del-password" name="password" type="password" autocomplete="current-password" class="sv-input mt-1.5 w-full" [ngModel]="password()" (ngModelChange)="password.set($event)" />
      } @else {
        <label class="mt-4 block text-[13px] font-medium text-ink" for="del-email">Wpisz adres e-mail konta</label>
        <input id="del-email" name="email" type="email" autocomplete="off" class="sv-input mt-1.5 w-full" [ngModel]="email()" (ngModelChange)="email.set($event)" />
      }
      @if (soleOwner().length) {
        <label class="mt-4 block text-[13px] font-medium text-ink" for="del-note">Uwagi (opcjonalnie)</label>
        <textarea id="del-note" name="note" rows="3" maxlength="1000" class="sv-input mt-1.5 w-full" [ngModel]="note()" (ngModelChange)="note.set($event)"></textarea>
      }
      @if (error(); as e) {<p class="mt-2 text-[12.5px] text-danger-ink" role="alert">{{ e }}</p>}
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="close()">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" [disabled]="!confirmed()" (click)="submit()">
          {{ soleOwner().length ? 'Wyślij wniosek' : 'Usuń konto' }}</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class AccountPrivacyComponent {
  private readonly api = inject(AccountApi);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly status = rxResource({ stream: () => this.api.deletionStatus() });
  protected readonly soleOwner = computed(() => this.status.value()?.soleOwnerOf ?? []);
  protected readonly storeNames = computed(() => this.soleOwner().map((s) => `„${s.name}”`).join(', '));
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly exporting = signal(false);
  protected readonly password = signal('');
  protected readonly email = signal('');
  protected readonly note = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly confirmed = computed(() => (this.status.value()?.hasPassword ? this.password().length > 0 : this.email().trim().length > 3));

  protected async exportData(): Promise<void> {
    this.exporting.set(true);
    try {
      const blob = await firstValueFrom(this.api.exportMyData());
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sklepo-moje-dane.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      this.toast.error('Nie udało się przygotować pliku. Spróbuj ponownie.');
    } finally {
      this.exporting.set(false);
    }
  }

  protected close(): void {
    this.open.set(false);
    this.password.set('');
    this.error.set(null);
  }

  protected async submit(): Promise<void> {
    if (!this.confirmed()) return;
    const sole = this.soleOwner().length > 0;
    const body = this.status.value()?.hasPassword ? { password: this.password() } : { email: this.email().trim() };
    this.busy.set(true);
    this.error.set(null);
    try {
      if (sole) {
        await firstValueFrom(this.api.requestAccountDeletion({ ...body, note: this.note().trim() || undefined }));
        this.close();
        this.toast.success('Wysłaliśmy wniosek. Odpowiemy na adres e-mail konta.');
      } else {
        await firstValueFrom(this.api.deleteAccount(body));
        this.close();
        this.session.clear();
        this.toast.success('Konto zostało usunięte.');
        await this.router.navigate(['/logowanie']);
      }
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Nie udało się. Spróbuj ponownie.');
    } finally {
      this.busy.set(false);
    }
  }
}
