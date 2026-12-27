import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { RouterLink } from '@angular/router';
import { ApiError, PreferencesApi, type AftersalePreferences } from '@shopivo/api-client';
import {
  AlertComponent, HasUnsavedChanges, LoadingComponent, SelectComponent, type SelectOption, ToastService, UnsavedBarComponent, icons, rxResource,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store-context';
import { CommerceHeaderComponent, FieldRowComponent, SettingsCardComponent, SwitchRowComponent } from './commerce-ui';

const RETURN_PRESETS = [14, 30, 60, 100];

/** Ustawienia → Sklep i zakupy → Zwroty i opinie. */
@Component({
  selector: 'sv-commerce-aftersale-page',
  imports: [LucideDynamicIcon, RouterLink, CommerceHeaderComponent, SettingsCardComponent, FieldRowComponent, SwitchRowComponent, SelectComponent,
    UnsavedBarComponent, AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-commerce-header title="Zwroty i opinie" description="Realizacja wysłanych zamówień, termin na odstąpienie od umowy oraz opinie o produktach." />
    @if (!canEdit) {<sv-alert class="mt-4 block max-w-3xl">Twoja rola pozwala tylko na podgląd tych ustawień.</sv-alert>}

    @if (prefs.isLoading() && !draft()) {
      <div class="mt-6 max-w-3xl"><sv-loading variant="form" /></div>
    } @else if (prefs.error() && !draft()) {
      <sv-alert tone="error" class="mt-6 block max-w-3xl">Nie udało się wczytać ustawień.</sv-alert>
    } @else if (draft(); as d) {
      <div class="mt-6 grid max-w-3xl gap-5">
        <sv-settings-card id="z-complete" title="Realizacja zamówień"
          description="Zrealizowane zamówienie otwiera termin na zwrot i wysyła klientowi zaproszenie do opinii.">
          <sv-field-row label="Automatyczna realizacja" for="autoComplete" [hint]="d.autoCompleteDays
            ? 'Wysłane zamówienie zmieni status na zrealizowane ' + d.autoCompleteDays + ' dni po wysyłce, jeśli nie zrobisz tego wcześniej.'
            : 'Zamówienie kończysz ręcznie albo kończy się, gdy przewoźnik zgłosi doręczenie.'">
            <sv-select inputId="autoComplete" [options]="completeOptions" [disabled]="!canEdit"
              [value]="'' + d.autoCompleteDays" (valueChange)="patch({ autoCompleteDays: +($event ?? 0) })" />
          </sv-field-row>
        </sv-settings-card>

        <sv-settings-card id="z-returns" title="Zwroty"
          description="Konsument może odstąpić od umowy zawartej na odległość w ciągu 14 dni. Dłuższy termin często zwiększa zaufanie do sklepu.">
          <sv-field-row label="Termin na zwrot" for="returnDays" hint="Liczony od zakończenia zamówienia.">
            <sv-select inputId="returnDays" [options]="returnOptions" [disabled]="!canEdit"
              [value]="custom() ? 'custom' : '' + d.returnDays" (valueChange)="pickReturn($event)" />
            @if (custom()) {
              <div class="mt-2 flex items-center gap-2">
                <input type="number" min="14" max="365" class="sv-input !h-8 !w-24 !text-[13px]" aria-label="Własny termin w dniach (14–365)"
                  [disabled]="!canEdit" [value]="d.returnDays" (change)="setCustom($any($event.target))" />
                <span class="text-[13px] text-ink-soft">dni (14–365)</span>
              </div>
            }
          </sv-field-row>
          <p class="border-t border-line bg-canvas/60 px-5 py-3 text-[12.5px] leading-relaxed text-ink-soft">
            Zgłoszenia trafiają do <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'zwroty']">Zwrotów i reklamacji</a>.
            Ustaw ten sam termin w regulaminie sklepu.
          </p>
        </sv-settings-card>

        <sv-settings-card id="z-reviews" title="Opinie o produktach"
          description="Opinie wystawiają tylko klienci, którzy kupili produkt — po zakończeniu zamówienia dostają zaproszenie e-mailem.">
          <sv-switch-row label="Zbieraj i pokazuj opinie" [disabled]="!canEdit" [checked]="d.reviewsEnabled"
            hint="Po wyłączeniu zaproszenia nie są wysyłane, a opinie znikają ze sklepu (nie są usuwane)."
            (checkedChange)="patch({ reviewsEnabled: $event })" />
          @if (d.reviewsEnabled) {
            <sv-field-row label="Publikowanie" for="autoMin" hint="Opinie niepublikowane od razu czekają w moderacji — dostajesz o nich e-mail.">
              <sv-select inputId="autoMin" [options]="publishing" [disabled]="!canEdit"
                [value]="'' + d.reviewsAutoMin" (valueChange)="patch({ reviewsAutoMin: +($event ?? 0) })" />
            </sv-field-row>
            <sv-field-row label="Zaproszenie do opinii" for="inviteDays"
              hint="E-mail z prośbą o ocenę zakupionych produktów. Później = klient zdążył ich użyć.">
              <sv-select inputId="inviteDays" [options]="inviteOptions" [disabled]="!canEdit"
                [value]="'' + d.reviewInviteDays" (valueChange)="patch({ reviewInviteDays: +($event ?? 0) })" />
            </sv-field-row>
            <sv-field-row label="Kolejność opinii" for="reviewsSort" hint="Na stronie produktu, 10 opinii na stronę.">
              <sv-select inputId="reviewsSort" [options]="sortOptions" [disabled]="!canEdit"
                [value]="d.reviewsSort" (valueChange)="patch({ reviewsSort: $any($event) })" />
            </sv-field-row>
          }
          <a class="settings-item border-t border-line" [routerLink]="['/sklep', ctx.tenantId(), 'opinie']">
            <span class="flex-1">Moderacja opinii</span>
            <svg [lucideIcon]="icons.chevronRight" [size]="16" class="text-ink-muted" />
          </a>
        </sv-settings-card>
      </div>

      <sv-unsaved-bar [dirty]="dirty()" [saving]="saving()" (save)="save()" (discard)="reset()" />
    }
  `,
})
export class CommerceAftersalePage implements HasUnsavedChanges {
  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected readonly ctx = inject(StoreContext);
  protected readonly icons = icons;
  private readonly api = inject(PreferencesApi);
  private readonly toast = inject(ToastService);
  protected readonly canEdit = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly returnOptions: SelectOption[] = [
    ...RETURN_PRESETS.map((n) => ({ value: String(n), label: n === 14 ? '14 dni (ustawowe minimum)' : `${n} dni` })),
    { value: 'custom', label: 'Własny termin…' },
  ];
  protected readonly publishing: SelectOption[] = [
    { value: '0', label: 'Zatwierdzam każdą ręcznie', description: 'Nowe opinie czekają w moderacji.' },
    { value: '4', label: 'Od razu oceny 4 i 5', description: 'Niższe oceny czekają na Twoją decyzję.' },
    { value: '5', label: 'Od razu tylko oceny 5', description: 'Pozostałe czekają w moderacji.' },
    { value: '1', label: 'Od razu wszystkie', description: 'Każdą możesz później ukryć.' },
  ];
  protected readonly completeOptions: SelectOption[] = [
    { value: '0', label: 'Wyłączona', description: 'Ręcznie lub po doręczeniu zgłoszonym przez przewoźnika.' },
    ...[3, 7, 14, 21, 30].map((n) => ({ value: String(n), label: `${n} dni po wysyłce` })),
  ];
  protected readonly inviteOptions: SelectOption[] = [
    { value: '0', label: 'Zaraz po realizacji', description: 'Gdy oznaczysz zamówienie jako zrealizowane.' },
    ...[3, 7, 14, 30].map((n) => ({ value: String(n), label: `${n} dni po realizacji` })),
  ];
  protected readonly sortOptions: SelectOption[] = [
    { value: 'NEWEST', label: 'Najnowsze' },
    { value: 'HIGHEST', label: 'Najwyżej oceniane' },
    { value: 'LOWEST', label: 'Najniżej oceniane' },
  ];
  private readonly customMode = signal(false);

  protected readonly prefs = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.preferences(params) });
  private readonly saved = signal<AftersalePreferences | null>(null);
  protected readonly draft = signal<AftersalePreferences | null>(null);
  protected readonly saving = signal(false);
  private readonly sync = effect(() => {
    const v = this.prefs.value();
    if (v) {
      this.saved.set(v.aftersale);
      this.draft.set({ ...v.aftersale });
    }
  });
  protected readonly dirty = computed(() => this.canEdit && JSON.stringify(this.draft()) !== JSON.stringify(this.saved()));
  protected readonly custom = computed(() => this.customMode() || !RETURN_PRESETS.includes(this.draft()?.returnDays ?? 14));

  protected patch(change: Partial<AftersalePreferences>): void {
    this.draft.update((d) => (d ? { ...d, ...change } : d));
  }

  protected pickReturn(value: string | null): void {
    if (value === 'custom') {
      this.customMode.set(true);
      return;
    }
    this.customMode.set(false);
    this.patch({ returnDays: Number(value ?? 14) });
  }

  protected setCustom(input: HTMLInputElement): void {
    const n = input.valueAsNumber;
    if (!Number.isFinite(n)) return;
    const days = Math.min(365, Math.max(14, Math.round(n)));
    input.value = String(days);
    this.patch({ returnDays: days });
  }

  protected reset(): void {
    this.customMode.set(false);
    const s = this.saved();
    if (s) this.draft.set({ ...s });
  }

  protected async save(): Promise<void> {
    const d = this.draft();
    if (!d) return;
    this.saving.set(true);
    try {
      const v = await firstValueFrom(this.api.saveAftersale(this.ctx.tenantId(), d));
      this.saved.set(v.aftersale);
      this.draft.set({ ...v.aftersale });
      this.toast.success('Zapisano ustawienia zwrotów i opinii.');
    } catch (e) {
      this.toast.error(e instanceof ApiError ? e.message : 'Nie udało się zapisać ustawień.');
    } finally {
      this.saving.set(false);
    }
  }
}
