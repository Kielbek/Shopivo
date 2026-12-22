import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AccountApi, ApiError, SessionStore } from '@shopivo/api-client';
import { AlertComponent, AvatarComponent, ButtonComponent, FieldComponent, HasUnsavedChanges, ToastService, UnsavedBarComponent, controlError, icons } from '@shopivo/shared-ui';
import { LucideDynamicIcon } from '@lucide/angular';
import { AvatarCropperComponent } from './avatar-cropper';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'sv-account-profile',
  imports: [ReactiveFormsModule, LucideDynamicIcon, FieldComponent, AlertComponent, UnsavedBarComponent, AvatarComponent, ButtonComponent, AvatarCropperComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="h-profile">
      <h2 id="h-profile" class="acc-h">Profil</h2>
      <p class="acc-p">Tak widzą Cię członkowie zespołu Twoich sklepów.</p>

      <!-- Photo -->
      <div class="sv-card mt-4 p-5" [class.photo-drop]="dragging()"
        (dragover)="dragOver($event)" (dragleave)="dragging.set(false)" (drop)="dropPhoto($event)">
        <div class="flex items-start gap-4 sm:items-center sm:gap-5">
          <button type="button" class="photo-btn group" [disabled]="photoBusy()" (click)="photoInput.click()"
            [attr.aria-label]="session.avatarUrl() ? 'Zmień zdjęcie profilu' : 'Dodaj zdjęcie profilu'">
            <sv-avatar [name]="fullName()" [src]="session.avatarUrl()" size="xl" class="max-sm:!size-16 max-sm:!text-[20px]" />
            <span class="photo-overlay"><svg [lucideIcon]="icons.imagePlus" [size]="20" /></span>
          </button>
          <div class="min-w-0 flex-1">
            <h3 class="text-[14px] font-semibold text-ink">Zdjęcie profilu</h3>
            <p class="mt-0.5 text-[13px] text-ink-soft">{{ sourceText() }}</p>
            <p class="mt-1 text-[12px] text-ink-muted">JPEG lub PNG, do 10 MB. Możesz też przeciągnąć plik tutaj.</p>
            @if (photoError(); as e) {<p class="mt-1.5 text-[12.5px] text-danger-ink" role="alert">{{ e }}</p>}
            <div class="mt-3 flex flex-wrap gap-2">
              <input #photoInput type="file" accept="image/jpeg,image/png" class="hidden" (change)="pickPhoto(photoInput)" />
              <button sv-button type="button" variant="secondary" size="sm" [loading]="photoBusy() && !cropFile()" (click)="photoInput.click()">
                <svg [lucideIcon]="icons.upload" [size]="15" />{{ session.avatarUrl() ? 'Prześlij nowe' : 'Prześlij zdjęcie' }}
              </button>
              @if (session.avatarUrl()) {
                <button sv-button type="button" variant="ghost" size="sm" [disabled]="photoBusy()" (click)="removePhoto()">Usuń</button>
              }
            </div>
          </div>
        </div>
      </div>

      <!-- Name -->
      <form id="profile-form" [formGroup]="profile" (ngSubmit)="saveProfile()" class="sv-card mt-4 p-5" novalidate>
        <h3 class="text-[14px] font-semibold text-ink">Dane osobowe</h3>
        <p class="mt-0.5 text-[13px] text-ink-soft">Imię i nazwisko widać w zespole sklepu i w dzienniku zdarzeń.</p>
        <div class="mt-4 grid gap-4 md:grid-cols-2">
          @if (profileMsg(); as m) {<sv-alert [tone]="m.tone" class="md:col-span-2">{{ m.text }}</sv-alert>}
          <sv-field label="Imię" for="firstName" [error]="err(profile.controls.firstName)">
            <input id="firstName" class="sv-input" formControlName="firstName" autocomplete="given-name" maxlength="100" />
          </sv-field>
          <sv-field label="Nazwisko" for="lastName" [error]="err(profile.controls.lastName)">
            <input id="lastName" class="sv-input" formControlName="lastName" autocomplete="family-name" maxlength="100" />
          </sv-field>
        </div>
      </form>

      <!-- E-mail -->
      <div class="sv-card mt-4 p-5">
        <h3 class="text-[14px] font-semibold text-ink">Adres e-mail</h3>
        <p class="mt-0.5 text-[13px] text-ink-soft">Służy do logowania i na niego wysyłamy powiadomienia o sklepach.</p>
        <div class="mt-4 flex items-center gap-3 rounded-[12px] border border-line px-4 py-3">
          <svg [lucideIcon]="icons.mail" [size]="17" class="shrink-0 text-ink-soft" />
          <span class="min-w-0 flex-1 truncate text-[13.5px] text-ink">{{ session.user()?.email }}</span>
          <span class="settings-pill inline-flex shrink-0 items-center gap-1"><svg [lucideIcon]="icons.check" [size]="12" />Potwierdzony</span>
        </div>
      </div>
    </section>

    <sv-avatar-cropper [file]="cropFile()" [saving]="photoBusy()" (cropped)="uploadPhoto($event)" (cancelled)="cropFile.set(null)" />
    <sv-unsaved-bar [dirty]="profile.dirty" [saving]="savingProfile()" (save)="saveProfile()" (discard)="resetProfile()" />
  `,
  styles: `
    .acc-h { font-size: 17px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-ink); }
    .acc-p { margin-top: 0.2rem; font-size: 13px; line-height: 1.55; color: var(--color-ink-soft); }
    .photo-btn { position: relative; width: fit-content; border-radius: 9999px; outline: none; }
    .photo-btn:focus-visible { box-shadow: 0 0 0 2px var(--color-card), 0 0 0 4px var(--color-primary); }
    .photo-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
      border-radius: 9999px; background: rgb(15 17 21 / 0.45); color: #fff; opacity: 0; transition: opacity 0.15s; }
    .photo-btn:hover .photo-overlay, .photo-btn:focus-visible .photo-overlay { opacity: 1; }
    .photo-drop { outline: 2px dashed var(--color-primary); outline-offset: -2px; }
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
  protected readonly photoBusy = signal(false);
  protected readonly photoError = signal<string | null>(null);
  protected readonly cropFile = signal<File | null>(null);
  protected readonly dragging = signal(false);
  protected readonly sourceText = computed(() => {
    const u = this.session.user();
    if (!u?.avatarVersion) return 'Nie masz zdjęcia — w panelu widać Twoje inicjały. Gdy zalogujesz się przez Google, użyjemy zdjęcia z konta Google.';
    return u.avatarSource === 'GOOGLE'
      ? 'Zdjęcie z Twojego konta Google. Gdy zmienisz je w Google, zaktualizujemy je przy następnym logowaniu.'
      : 'Twoje zdjęcie. Logowanie przez Google go nie zmieni.';
  });
  protected readonly fullName = computed(() => `${this.session.user()?.firstName ?? ''} ${this.session.user()?.lastName ?? ''}`.trim());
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

  protected pickPhoto(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (file) this.choose(file);
  }

  protected dragOver(e: DragEvent): void {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    this.dragging.set(true);
  }

  protected dropPhoto(e: DragEvent): void {
    e.preventDefault();
    this.dragging.set(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) this.choose(file);
  }

  /** Checks the file, then opens "Dopasuj zdjęcie". */
  private choose(file: File): void {
    this.photoError.set(null);
    if (!['image/jpeg', 'image/png'].includes(file.type)) return this.photoError.set('Wybierz zdjęcie w formacie JPEG lub PNG.');
    if (file.size > 10 * 1024 * 1024) return this.photoError.set('Zdjęcie może mieć najwyżej 10 MB.');
    this.cropFile.set(file);
  }

  async uploadPhoto(file: File): Promise<void> {
    this.photoBusy.set(true);
    try {
      await firstValueFrom(this.api.uploadAvatar(file));
      await this.session.refresh();
      this.cropFile.set(null);
      this.toast.success('Zapisano zdjęcie profilu.');
    } catch (e) {
      this.cropFile.set(null);
      this.photoError.set(ApiError.from(e).message);
    } finally {
      this.photoBusy.set(false);
    }
  }

  async removePhoto(): Promise<void> {
    this.photoBusy.set(true);
    this.photoError.set(null);
    try {
      await firstValueFrom(this.api.removeAvatar());
      await this.session.refresh();
      this.toast.success('Usunięto zdjęcie profilu.');
    } catch (e) {
      this.photoError.set(ApiError.from(e).message);
    } finally {
      this.photoBusy.set(false);
    }
  }
}
