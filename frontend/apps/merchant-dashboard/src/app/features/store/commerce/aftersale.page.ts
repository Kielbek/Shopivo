import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { RouterLink } from '@angular/router';
import { ApiError, PreferencesApi, type AftersalePreferences } from '@shopivo/api-client';
import { AlertComponent, HasUnsavedChanges, LoadingComponent, ToastService, UnsavedBarComponent, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store-context';
import { COMMERCE_STYLES, CommerceHeaderComponent, SwitchRowComponent } from './commerce-ui';

const RETURN_PRESETS = [14, 30, 60, 100];

/** Ustawienia → Sklep i zakupy → Zwroty i opinie. */
@Component({
  selector: 'sv-commerce-aftersale-page',
  imports: [LucideDynamicIcon, RouterLink, CommerceHeaderComponent, SwitchRowComponent, UnsavedBarComponent, AlertComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-commerce-header title="Zwroty i opinie" description="Termin na odstąpienie od umowy oraz zbieranie i publikowanie opinii o produktach." />
    @if (!canEdit) {<sv-alert class="mt-4">Twoja rola pozwala tylko na podgląd tych ustawień.</sv-alert>}

    @if (prefs.isLoading() && !draft()) {
      <div class="mt-6"><sv-loading variant="form" /></div>
    } @else if (prefs.error() && !draft()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać ustawień.</sv-alert>
    } @else if (draft(); as d) {
      <section class="settings-row" aria-labelledby="z-returns">
        <div>
          <h2 id="z-returns" class="settings-h">Termin na zwrot</h2>
          <p class="settings-p">Konsument może odstąpić od umowy zawartej na odległość w ciągu 14 dni bez podania przyczyny.
            Możesz dać klientom więcej czasu — dłuższy termin często zwiększa zaufanie do sklepu.</p>
        </div>
        <div class="sv-card overflow-hidden">
          <div class="p-5">
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Termin na zwrot">
              @for (n of presets; track n) {
                @let on = d.returnDays === n;
                <label class="relative flex cursor-pointer flex-col items-center rounded-[10px] border px-2 py-3 text-center transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-ring"
                  [class]="on ? 'border-primary bg-primary-soft' : 'border-line hover:border-line-strong'" [class.pointer-events-none]="!canEdit">
                  <input type="radio" name="returnDays" class="sr-only" [checked]="on" [disabled]="!canEdit" (change)="patch({ returnDays: n })" />
                  <span class="text-[18px] font-semibold tabular-nums text-ink">{{ n }}</span>
                  <span class="text-[11.5px] text-ink-muted">dni</span>
                  @if (n === 14) {<span class="mt-1 rounded-full bg-white px-1.5 text-[10.5px] font-medium text-ink-soft">ustawowe</span>}
                </label>
              }
              <label class="flex flex-col items-center justify-center rounded-[10px] border px-2 py-2 text-center has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-ring"
                [class]="custom() ? 'border-primary bg-primary-soft' : 'border-line'">
                <input type="number" min="14" max="365" class="w-20 bg-transparent text-center text-[18px] placeholder:text-[13px] placeholder:font-normal placeholder:text-ink-muted font-semibold tabular-nums text-ink outline-none"
                  aria-label="Własny termin w dniach (14–365)" placeholder="14–365" [disabled]="!canEdit" [value]="custom() ? d.returnDays : ''"
                  (change)="setCustom($any($event.target))" />
                <span class="text-[11.5px] text-ink-muted">własny</span>
              </label>
            </div>
          </div>
          <div class="flex gap-2 border-t border-line bg-canvas/60 px-5 py-3.5 text-[12.5px] leading-relaxed text-ink-soft">
            <svg [lucideIcon]="icons.info" [size]="15" class="mt-0.5 shrink-0 text-ink-muted" />
            <p>Klient zgłasza zwrot na koncie w sklepie w ciągu {{ d.returnDays }} dni od zakończenia zamówienia. Zgłoszenia trafiają do
            <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'zwroty']">Zwrotów i reklamacji</a>.
            Pamiętaj, by termin w regulaminie był taki sam.</p>
          </div>
        </div>
      </section>

      <section class="settings-row" aria-labelledby="z-reviews">
        <div>
          <h2 id="z-reviews" class="settings-h">Opinie o produktach</h2>
          <p class="settings-p">Opinie wystawiają tylko klienci, którzy kupili produkt — po zakończeniu zamówienia dostają zaproszenie e-mailem.</p>
        </div>
        <div class="sv-card overflow-hidden">
          <sv-switch-row label="Zbieraj i pokazuj opinie" [disabled]="!canEdit" [checked]="d.reviewsEnabled"
            hint="Gdy wyłączysz, zaproszenia nie są wysyłane, a opinie i oceny znikają ze sklepu (nie są usuwane)."
            (checkedChange)="patch({ reviewsEnabled: $event })">
            <p class="text-[13px] font-medium text-ink">Publikowanie</p>
            <div class="mt-2 grid gap-1" role="radiogroup" aria-label="Publikowanie opinii">
              @for (o of publishing; track o.min) {
                @let on = d.reviewsAutoMin === o.min;
                <label class="sv-choice !px-2.5" [class.bg-primary-soft]="on" [class.pointer-events-none]="!canEdit">
                  <input type="radio" name="autoMin" class="sv-radio" [checked]="on" [disabled]="!canEdit" (change)="patch({ reviewsAutoMin: o.min })" />
                  <span class="min-w-0 flex-1">
                    <span class="flex items-center gap-2 font-medium text-ink">{{ o.label }}
                      @if (o.min > 1) {
                        <span class="inline-flex text-[#E0A100]" aria-hidden="true">
                          @for (s of stars; track s) {<svg [lucideIcon]="icons.star" [size]="12" [class]="s <= o.min ? 'fill-current' : 'text-line-strong'" />}
                        </span>
                      }
                    </span>
                    <span class="block text-[12.5px] text-ink-muted">{{ o.hint }}</span>
                  </span>
                </label>
              }
            </div>
          </sv-switch-row>
          <a class="settings-item" [routerLink]="['/sklep', ctx.tenantId(), 'opinie']">
            <svg [lucideIcon]="icons.star" [size]="17" class="text-ink-soft" />
            <span class="flex-1">Moderacja opinii</span>
            <svg [lucideIcon]="icons.chevronRight" [size]="16" class="text-ink-muted" />
          </a>
        </div>
      </section>

      <sv-unsaved-bar [dirty]="dirty()" [saving]="saving()" (save)="save()" (discard)="reset()" />
    }
  `,
  styles: COMMERCE_STYLES,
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
  protected readonly presets = RETURN_PRESETS;
  protected readonly stars = [1, 2, 3, 4, 5];
  protected readonly publishing = [
    { min: 0, label: 'Każdą opinię zatwierdzam ręcznie', hint: 'Nowe opinie czekają w moderacji — dostajesz o nich e-mail.' },
    { min: 4, label: 'Publikuj od razu oceny 4 i 5', hint: 'Niższe oceny czekają na Twoją decyzję i odpowiedź.' },
    { min: 5, label: 'Publikuj od razu tylko oceny 5', hint: 'Pozostałe czekają w moderacji.' },
    { min: 1, label: 'Publikuj od razu wszystkie', hint: 'Każda opinia pojawia się w sklepie od razu. Możesz ją później ukryć.' },
  ];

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
  protected readonly custom = computed(() => !RETURN_PRESETS.includes(this.draft()?.returnDays ?? 14));

  protected patch(change: Partial<AftersalePreferences>): void {
    this.draft.update((d) => (d ? { ...d, ...change } : d));
  }

  protected setCustom(input: HTMLInputElement): void {
    const n = input.valueAsNumber;
    if (!Number.isFinite(n)) return;
    const days = Math.min(365, Math.max(14, Math.round(n)));
    input.value = String(days);
    this.patch({ returnDays: days });
  }

  protected reset(): void {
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
