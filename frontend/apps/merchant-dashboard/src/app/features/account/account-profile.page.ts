import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AccountApi, ApiError, SessionStore } from '@shopivo/api-client';
import { AlertComponent, FieldComponent, HasUnsavedChanges, ToastService, UnsavedBarComponent, controlError, icons } from '@shopivo/shared-ui';
import { LucideDynamicIcon } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'sv-account-profile',
  imports: [ReactiveFormsModule, LucideDynamicIcon, FieldComponent, AlertComponent, UnsavedBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
                    <section aria-labelledby="h-profile">
            <h2 id="h-profile" class="acc-h">Profil</h2>
            <p class="acc-p">Imię i nazwisko widzą członkowie zespołu Twoich sklepów i dziennik zdarzeń.</p>
            <form id="profile-form" [formGroup]="profile" (ngSubmit)="saveProfile()" class="sv-card mt-3 overflow-hidden p-0" novalidate>
              <div class="grid gap-4 p-5 md:grid-cols-2">
                @if (profileMsg(); as m) {<sv-alert [tone]="m.tone" class="md:col-span-2">{{ m.text }}</sv-alert>}
                <sv-field label="Imię" for="firstName" [error]="err(profile.controls.firstName)">
                  <input id="firstName" class="sv-input" formControlName="firstName" autocomplete="given-name" maxlength="100" />
                </sv-field>
                <sv-field label="Nazwisko" for="lastName" [error]="err(profile.controls.lastName)">
                  <input id="lastName" class="sv-input" formControlName="lastName" autocomplete="family-name" maxlength="100" />
                </sv-field>
              </div>
              <div class="settings-item cursor-default border-t border-line">
                <svg [lucideIcon]="icons.mail" [size]="17" class="text-ink-soft" />
                <span class="min-w-0 flex-1"><span class="block">Adres e-mail</span>
                  <span class="block truncate text-[12.5px] text-ink-muted">{{ session.user()?.email }} — login do panelu i adres powiadomień</span></span>
                <span class="settings-pill inline-flex items-center gap-1"><svg [lucideIcon]="icons.check" [size]="12" />Potwierdzony</span>
              </div>
            </form>
          </section>

    <sv-unsaved-bar [dirty]="profile.dirty" [saving]="savingProfile()" (save)="saveProfile()" (discard)="resetProfile()" />
  `,
  styles: `
    .acc-h { font-size: 17px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-ink); }
    .acc-p { margin-top: 0.2rem; font-size: 13px; line-height: 1.55; color: var(--color-ink-soft); }
  `,
})
export class AccountProfilePage implements HasUnsavedChanges {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(AccountApi);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly profileMsg = signal<{ tone: 'success' | 'error'; text: string } | null>(null);
  protected readonly savingProfile = signal(false);
  protected readonly profile = this.fb.group({
    firstName: ['', [Validators.required, Validators.maxLength(100)]],
    lastName: ['', [Validators.required, Validators.maxLength(100)]],
  });

  constructor() {
    effect(() => {
      const user = this.session.user();
      if (user && !this.profile.dirty) this.profile.reset({ firstName: user.firstName, lastName: user.lastName });
    });
  }

  hasUnsavedChanges(): boolean {
    return this.profile.dirty;
  }

  protected err(control: Parameters<typeof controlError>[0]): string | null {
    return controlError(control);
  }

  protected resetProfile(): void {
    const u = this.session.user();
    this.profile.reset({ firstName: u?.firstName ?? '', lastName: u?.lastName ?? '' });
    this.profileMsg.set(null);
  }

  async saveProfile(): Promise<void> {
    if (this.profile.invalid) return this.profile.markAllAsTouched();
    this.savingProfile.set(true);
    this.profileMsg.set(null);
    const { firstName, lastName } = this.profile.getRawValue();
    try {
      await firstValueFrom(this.api.updateProfile(firstName.trim(), lastName.trim(), this.session.user()?.locale ?? 'pl-PL'));
      await this.session.refresh();
      this.resetProfile();
      this.toast.success('Zapisano profil.');
    } catch (e) {
      this.profileMsg.set({ tone: 'error', text: ApiError.from(e).message });
    } finally {
      this.savingProfile.set(false);
    }
  }
}
