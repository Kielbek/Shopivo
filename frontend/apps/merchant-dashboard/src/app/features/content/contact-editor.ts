import { ChangeDetectionStrategy, Component, Injector, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContactChannel, ContactChannelType, ContactDay, ContactSettings, ContentApi, StoresApi, TenantApi } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, CardComponent, FieldComponent, LoadingComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

const DAYS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
const SHORT = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob', 'Nd'];
const MAX_CHANNELS = 10;

interface Form {
  formEnabled: boolean; title: string; intro: string; channels: ContactChannel[];
  hoursOn: boolean; hours: ContactDay[]; hoursNote: string; responseTime: string; showAddress: boolean;
}

/**
 * The store's contact page (/kontakt): ways to reach customer service (several e-mails and phones, each with its own label),
 * customer service hours, the contact form on or off and the company address. Saved as a whole, like a settings page,
 * with a preview of what customers will see next to the form.
 */
@Component({
  selector: 'sv-contact-editor',
  imports: [FormsModule, RouterLink, LucideDynamicIcon, CardComponent, ButtonComponent, AlertComponent, LoadingComponent, FieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (settings.isLoading() && !settings.value()) {
      <sv-loading />
    } @else if (settings.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać strony Kontakt. Odśwież stronę.</sv-alert>
    } @else if (form(); as f) {
      <form class="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start" (ngSubmit)="save()">
        <div class="grid min-w-0 gap-4">
          @if (!settings.value()?.saved) {
            <sv-alert tone="info">Strona Kontakt korzysta teraz z e-maila i telefonu z ustawień sklepu. Sprawdź je, dodaj godziny pracy i zapisz.</sv-alert>
          }

          <sv-card heading="Strona w sklepie" subheading="Klienci znajdą ją pod adresem /kontakt. Link możesz dodać do menu i stopki w zakładce Menu sklepu.">
            <div class="grid gap-3">
              <sv-field label="Tytuł strony" for="c-title" [optional]="true">
                <input id="c-title" name="title" class="sv-input" maxlength="80" placeholder="Kontakt" [disabled]="!canWrite" [(ngModel)]="f.title" (ngModelChange)="touch()" />
              </sv-field>
              <sv-field label="Wstęp" for="c-intro" [optional]="true" hint="Kilka zdań nad danymi kontaktowymi, np. w jakich sprawach można pisać.">
                <textarea id="c-intro" name="intro" rows="3" class="sv-input" maxlength="1000" [disabled]="!canWrite" [(ngModel)]="f.intro" (ngModelChange)="touch()"
                  placeholder="np. Masz pytanie o produkt, zamówienie albo zwrot? Napisz lub zadzwoń."></textarea>
              </sv-field>
            </div>
          </sv-card>

          <sv-card heading="E-maile i telefony" subheading="Każdy kontakt z własnym opisem, np. osobny adres do zwrotów albo numer dla firm. Kolejność jest taka jak w sklepie.">
            <ul class="grid gap-3">
              @for (c of f.channels; track $index; let i = $index) {
                <li class="grid gap-3 rounded-[10px] border border-line p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto]">
                  <sv-field [label]="c.type === 'EMAIL' ? 'Opis adresu' : 'Opis numeru'" [for]="'c-label-' + i" [optional]="true">
                    <input [id]="'c-label-' + i" [name]="'label' + i" class="sv-input" maxlength="60" placeholder="np. Obsługa klienta" [disabled]="!canWrite"
                      [(ngModel)]="c.label" (ngModelChange)="touch()" />
                  </sv-field>
                  <sv-field [label]="c.type === 'EMAIL' ? 'Adres e-mail' : 'Numer telefonu'" [for]="'c-value-' + i" [error]="fieldError() === i ? error() : null">
                    <div class="relative">
                      <svg class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" [lucideIcon]="c.type === 'EMAIL' ? icons.mail : icons.phone" [size]="15" />
                      <input [id]="'c-value-' + i" [name]="'value' + i" class="sv-input !pl-9" [type]="c.type === 'EMAIL' ? 'email' : 'tel'" maxlength="254"
                        [attr.autocomplete]="'off'" [placeholder]="c.type === 'EMAIL' ? 'np. pomoc@twojsklep.pl' : 'np. +48 600 000 000'" [disabled]="!canWrite"
                        [(ngModel)]="c.value" (ngModelChange)="touch()" />
                    </div>
                  </sv-field>
                  @if (canWrite) {
                    <button type="button" class="self-end rounded-full p-2 text-ink-muted hover:bg-hover hover:text-danger-ink disabled:opacity-30 sm:mb-0.5"
                      [attr.aria-label]="'Usuń: ' + (c.value || 'pusty kontakt')" (click)="removeChannel(i)"><svg [lucideIcon]="icons.trash" [size]="16" /></button>
                  }
                  <sv-field class="sm:col-span-2" label="Dopisek" [for]="'c-note-' + i" [optional]="true">
                    <input [id]="'c-note-' + i" [name]="'note' + i" class="sv-input" maxlength="120" [disabled]="!canWrite" [(ngModel)]="c.note" (ngModelChange)="touch()"
                      [placeholder]="c.type === 'EMAIL' ? 'np. odpowiadamy w dni robocze' : 'np. opłata wg stawek operatora'" />
                  </sv-field>
                </li>
              } @empty {
                <li class="rounded-[10px] border border-dashed border-line px-4 py-6 text-center text-[13px] text-ink-soft">Dodaj co najmniej jeden adres e-mail.</li>
              }
            </ul>
            @if (canWrite) {
              <div class="mt-3 flex flex-wrap gap-2">
                <button sv-button variant="secondary" type="button" [disabled]="f.channels.length >= max" (click)="addChannel('EMAIL')"><svg [lucideIcon]="icons.mail" />Dodaj e-mail</button>
                <button sv-button variant="secondary" type="button" [disabled]="f.channels.length >= max" (click)="addChannel('PHONE')"><svg [lucideIcon]="icons.phone" />Dodaj telefon</button>
              </div>
            }
            <p class="mt-3 flex gap-2 text-[12.5px] text-ink-muted">
              <svg class="mt-0.5 shrink-0" [lucideIcon]="icons.info" [size]="14" />
              Sklep internetowy musi podawać klientom adres e-mail (ustawa o prawach konsumenta, art. 12), dlatego co najmniej jeden jest wymagany. Telefon jest opcjonalny.
            </p>
          </sv-card>

          <sv-card heading="Godziny obsługi klienta">
            <label class="flex items-start justify-between gap-4">
              <span>
                <span class="block text-[13.5px] font-medium text-ink">Pokaż godziny pracy</span>
                <span class="block text-[12.5px] text-ink-soft">Kiedy odbieracie telefony i odpowiadacie na wiadomości. Google pokaże je też w wynikach wyszukiwania.</span>
              </span>
              <input type="checkbox" role="switch" class="sv-switch mt-1 shrink-0" name="hoursOn" [disabled]="!canWrite" [(ngModel)]="f.hoursOn" (ngModelChange)="toggleHours($event)" />
            </label>
            @if (f.hoursOn) {
              <div class="mt-4 border-t border-line pt-3">
                <ul class="divide-y divide-line">
                  @for (d of f.hours; track d.day; let i = $index) {
                    <li class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-2 sm:grid-cols-[150px_auto_minmax(0,1fr)]">
                      <label class="flex items-center gap-2.5 text-[13.5px] text-ink">
                        <input type="checkbox" class="sv-checkbox" [name]="'open' + i" [disabled]="!canWrite" [(ngModel)]="d.open" (ngModelChange)="openDay(d, $event)" />{{ dayName(d.day) }}
                      </label>
                      <span class="text-[12.5px] sm:order-last" [class]="d.open ? 'text-ink-soft' : 'text-ink-muted'">{{ d.open ? '' : 'Nieczynne' }}</span>
                      @if (d.open) {
                        <div class="col-span-2 flex items-center gap-2 sm:col-span-1">
                          <input type="time" class="sv-input w-[7.5rem]" [name]="'from' + i" [attr.aria-label]="dayName(d.day) + ': od'" [disabled]="!canWrite"
                            [(ngModel)]="d.from" (ngModelChange)="touch()" />
                          <span class="text-ink-muted">–</span>
                          <input type="time" class="sv-input w-[7.5rem]" [name]="'to' + i" [attr.aria-label]="dayName(d.day) + ': do'" [disabled]="!canWrite"
                            [(ngModel)]="d.to" (ngModelChange)="touch()" />
                        </div>
                      }
                    </li>
                  }
                </ul>
                @if (canWrite) {
                  <button type="button" class="sv-link mt-2 text-[13px]" (click)="copyMonday()">Ustaw godziny poniedziałku na cały tydzień roboczy</button>
                }
                @if (hoursError()) {<sv-alert tone="error" class="mt-3">{{ error() }}</sv-alert>}
              </div>
            }
            <div class="mt-4 grid gap-3 border-t border-line pt-4 md:grid-cols-2">
              <sv-field label="Czas odpowiedzi" for="c-response" [optional]="true" hint="Np. „Odpowiadamy w ciągu 24 godzin w dni robocze”.">
                <input id="c-response" name="responseTime" class="sv-input" maxlength="120" [disabled]="!canWrite" [(ngModel)]="f.responseTime" (ngModelChange)="touch()" />
              </sv-field>
              <sv-field label="Uwagi do godzin" for="c-hours-note" [optional]="true" hint="Np. przerwa świąteczna albo dyżur w soboty.">
                <input id="c-hours-note" name="hoursNote" class="sv-input" maxlength="300" [disabled]="!canWrite" [(ngModel)]="f.hoursNote" (ngModelChange)="touch()" />
              </sv-field>
            </div>
          </sv-card>

          <sv-card heading="Na stronie">
            <div class="grid divide-y divide-line">
              <label class="flex items-start justify-between gap-4 pb-4">
                <span>
                  <span class="block text-[13.5px] font-medium text-ink">Formularz kontaktowy</span>
                  <span class="block text-[12.5px] text-ink-soft">
                    Wiadomości trafiają do <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'wiadomosci']">Wiadomości</a>, a Ty dostajesz e-mail.
                    Wyłączony: klienci widzą tylko e-maile i telefony.
                  </span>
                </span>
                <input type="checkbox" role="switch" class="sv-switch mt-1 shrink-0" name="formEnabled" [disabled]="!canWrite" [(ngModel)]="f.formEnabled" (ngModelChange)="touch()" />
              </label>
              <label class="flex items-start justify-between gap-4 pt-4">
                <span class="min-w-0">
                  <span class="block text-[13.5px] font-medium text-ink">Nazwa i adres firmy</span>
                  <span class="block text-[12.5px] text-ink-soft">
                    @if (address(); as a) {{{ a }}} @else {Nie podano adresu.}
                    Zmienisz je w <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'firma']">danych firmy</a>.
                  </span>
                </span>
                <input type="checkbox" role="switch" class="sv-switch mt-1 shrink-0" name="showAddress" [disabled]="!canWrite" [(ngModel)]="f.showAddress" (ngModelChange)="touch()" />
              </label>
            </div>
          </sv-card>

          @if (error() && fieldError() === null && !hoursError()) {<sv-alert tone="error">{{ error() }}</sv-alert>}

          @if (canWrite) {
            <div class="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-canvas/95 px-1 py-3 backdrop-blur">
              @if (dirty()) {<span class="mr-auto text-[12.5px] text-ink-soft">Masz niezapisane zmiany</span>}
              @if (dirty()) {<button sv-button variant="secondary" type="button" (click)="reset()">Odrzuć</button>}
              <button sv-button type="submit" [disabled]="!dirty() && !!settings.value()?.saved" [loading]="saving()">Zapisz</button>
            </div>
          }
        </div>

        <aside class="lg:sticky lg:top-4" aria-labelledby="contact-preview">
          <sv-card [flush]="true">
            <div class="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 id="contact-preview" class="text-[13px] font-semibold text-ink">Podgląd</h2>
              @if (storeUrl(); as url) {
                <a class="sv-link inline-flex items-center gap-1 text-[12.5px]" [href]="url + '/kontakt'" target="_blank" rel="noopener">
                  <svg [lucideIcon]="icons.external" [size]="13" />W sklepie</a>
              }
            </div>
            <div class="grid gap-4 px-4 py-4 text-[13px]">
              <div>
                <p class="text-[17px] font-semibold text-ink">{{ f.title.trim() || 'Kontakt' }}</p>
                @if (f.intro.trim()) {<p class="mt-1 whitespace-pre-line text-ink-soft">{{ f.intro.trim() }}</p>}
              </div>
              @if (filled().length) {
                <ul class="grid gap-2.5">
                  @for (c of filled(); track $index) {
                    <li class="flex gap-2.5">
                      <svg class="mt-0.5 shrink-0 text-ink-muted" [lucideIcon]="c.type === 'EMAIL' ? icons.mail : icons.phone" [size]="15" />
                      <span class="min-w-0">
                        @if (c.label?.trim()) {<span class="block text-[11.5px] uppercase tracking-wide text-ink-muted">{{ c.label }}</span>}
                        <span class="block break-all font-medium text-ink">{{ c.value.trim() }}</span>
                        @if (c.note?.trim()) {<span class="block text-[12px] text-ink-soft">{{ c.note }}</span>}
                      </span>
                    </li>
                  }
                </ul>
              }
              @if (f.hoursOn && lines().length) {
                <div>
                  <p class="text-[11.5px] uppercase tracking-wide text-ink-muted">Godziny obsługi</p>
                  <dl class="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
                    @for (l of lines(); track l.days) {
                      <dt class="text-ink-soft">{{ l.days }}</dt><dd class="text-right" [class]="l.open ? 'text-ink' : 'text-ink-muted'">{{ l.hours }}</dd>
                    }
                  </dl>
                  @if (f.hoursNote.trim()) {<p class="mt-1 text-[12px] text-ink-soft">{{ f.hoursNote.trim() }}</p>}
                </div>
              }
              @if (f.responseTime.trim()) {<p class="text-[12.5px] text-ink-soft">{{ f.responseTime.trim() }}</p>}
              @if (f.showAddress && address()) {
                <p class="flex gap-2.5 text-ink-soft"><svg class="mt-0.5 shrink-0 text-ink-muted" [lucideIcon]="icons.store" [size]="15" />{{ address() }}</p>
              }
              @if (f.formEnabled) {
                <div class="rounded-[8px] border border-dashed border-line px-3 py-3 text-center text-[12.5px] text-ink-muted">Formularz kontaktowy</div>
              }
            </div>
          </sv-card>
          <p class="mt-2 px-1 text-[12px] text-ink-muted">Uproszczony podgląd. W sklepie strona ma wygląd Twojego szablonu.</p>
        </aside>
      </form>
    }
  `,
})
export class ContactEditorComponent {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  private readonly stores = inject(StoresApi);
  private readonly tenant = inject(TenantApi);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('CONTENT_WRITE');
  protected readonly max = MAX_CHANNELS;

  protected readonly settings = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.contactSettings(params) });
  private readonly company = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.tenant.settings(params) });
  private readonly config = rxResource({ stream: () => this.stores.config() });

  protected readonly form = signal<Form | null>(null);
  /** Bumped on every edit: the form object is mutated in place by ngModel, so computed values read this to refresh. */
  private readonly version = signal(0);
  private readonly savedJson = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errorCode = signal<string | null>(null);

  protected readonly dirty = computed(() => {
    this.version();
    const f = this.form();
    return !!f && JSON.stringify(this.payload(f)) !== this.savedJson();
  });
  protected readonly filled = computed(() => {
    this.version();
    return (this.form()?.channels ?? []).filter((c) => c.value.trim());
  });
  protected readonly lines = computed(() => {
    this.version();
    return group(this.form()?.hours ?? []);
  });
  /** Which channel the error is about (its index), when the message names a value from the list. */
  protected readonly fieldError = computed(() => {
    const code = this.errorCode(), message = this.error() ?? '';
    if (code !== 'EMAIL_INVALID' && code !== 'PHONE_INVALID') return null;
    const i = (this.form()?.channels ?? []).findIndex((c) => c.value.trim() && message.includes(`„${c.value.trim()}”`));
    return i >= 0 ? i : null;
  });
  protected readonly hoursError = computed(() => this.errorCode() === 'HOURS_INVALID');
  protected readonly address = computed(() => {
    const s = this.company.value();
    if (!s) return null;
    const parts = [s.legalCompanyName, [s.addressLine1, s.addressLine2].filter(Boolean).join(', '), [s.postalCode, s.city].filter(Boolean).join(' ')]
      .map((p) => p?.trim()).filter(Boolean);
    return parts.length ? parts.join(', ') : null;
  });
  protected readonly storeUrl = computed(() => {
    const host = this.ctx.store()?.primaryHostname;
    return host && this.ctx.store()?.status === 'PUBLISHED' ? (this.config.value()?.storefrontUrlTemplate ?? 'https://{host}').replace('{host}', host).replace(/\/+$/, '') : null;
  });

  constructor() {
    effect(() => {
      const s = this.settings.value();
      untracked(() => s && this.load(s));
    });
  }

  protected dayName(day: number): string {
    return DAYS[day - 1];
  }

  protected touch(): void {
    this.version.update((v) => v + 1);
    if (this.error()) {
      this.error.set(null);
      this.errorCode.set(null);
    }
  }

  protected addChannel(type: ContactChannelType): void {
    const f = this.form();
    if (!f || f.channels.length >= MAX_CHANNELS) return;
    f.channels.push({ type, label: f.channels.some((c) => c.type === type) ? '' : 'Obsługa klienta', value: '', note: '' });
    this.touch();
    afterNextRender(() => document.getElementById(`c-value-${f.channels.length - 1}`)?.focus(), { injector: this.injector });
  }
  protected removeChannel(i: number): void {
    this.form()?.channels.splice(i, 1);
    this.touch();
  }

  protected toggleHours(on: boolean): void {
    const f = this.form();
    if (f && on && f.hours.length !== 7) f.hours = defaultWeek();
    this.touch();
  }
  protected openDay(d: ContactDay, open: boolean): void {
    if (open && (!d.from || !d.to)) {
      d.from = '09:00';
      d.to = '17:00';
    }
    this.touch();
  }
  protected copyMonday(): void {
    const f = this.form();
    const mon = f?.hours[0];
    if (!f || !mon) return;
    for (const d of f.hours.slice(0, 5)) Object.assign(d, { open: mon.open, from: mon.from, to: mon.to });
    this.touch();
  }

  protected reset(): void {
    const s = this.settings.value();
    if (s) this.load(s);
  }

  protected async save(): Promise<void> {
    const f = this.form();
    if (!f || !this.canWrite) return;
    this.saving.set(true);
    try {
      const saved = await firstValueFrom(this.api.saveContactSettings(this.ctx.tenantId(), this.payload(f)));
      this.settings.set(saved);
      this.toast.success('Zapisano stronę Kontakt.');
    } catch (e) {
      const err = ApiError.from(e);
      this.error.set(err.message);
      this.errorCode.set(err.code ?? null);
    } finally {
      this.saving.set(false);
    }
  }

  private load(s: ContactSettings): void {
    const f: Form = {
      formEnabled: s.formEnabled, title: s.title ?? '', intro: s.intro ?? '',
      channels: s.channels.map((c) => ({ ...c, label: c.label ?? '', note: c.note ?? '' })),
      hoursOn: s.hours.length === 7, hours: s.hours.length === 7 ? s.hours.map((d) => ({ ...d, from: d.from ?? '09:00', to: d.to ?? '17:00' })) : defaultWeek(),
      hoursNote: s.hoursNote ?? '', responseTime: s.responseTime ?? '', showAddress: s.showAddress,
    };
    this.form.set(f);
    this.savedJson.set(JSON.stringify(this.payload(f)));
    this.error.set(null);
    this.errorCode.set(null);
    this.version.update((v) => v + 1);
  }

  private payload(f: Form): ContactSettings {
    const t = (v: string | null) => (v ?? '').trim() || null;
    return {
      formEnabled: f.formEnabled, title: t(f.title), intro: t(f.intro),
      channels: f.channels.filter((c) => c.value.trim()).map((c) => ({ type: c.type, label: t(c.label), value: c.value.trim(), note: t(c.note) })),
      hours: f.hoursOn ? f.hours.map((d) => ({ day: d.day, open: d.open, from: d.open ? d.from : null, to: d.open ? d.to : null })) : [],
      hoursNote: t(f.hoursNote), responseTime: t(f.responseTime), showAddress: f.showAddress,
    };
  }
}

function defaultWeek(): ContactDay[] {
  return DAYS.map((_, i) => ({ day: i + 1, open: i < 5, from: '09:00', to: '17:00' }));
}

/** Consecutive days with the same hours in one line, like the store shows them. */
function group(days: ContactDay[]): { days: string; hours: string; open: boolean }[] {
  const out: { days: string; hours: string; open: boolean }[] = [];
  const key = (d: ContactDay) => (d.open ? `${d.from}-${d.to}` : 'closed');
  const clock = (v: string | null) => (v ?? '').replace(/^0(\d)/, '$1');
  for (let i = 0; i < days.length;) {
    let j = i;
    while (j + 1 < days.length && key(days[j + 1]) === key(days[i])) j++;
    const a = days[i], b = days[j];
    out.push({ days: i === j ? SHORT[a.day - 1] : `${SHORT[a.day - 1]}–${SHORT[b.day - 1]}`, hours: a.open ? `${clock(a.from)}–${clock(a.to)}` : 'nieczynne', open: a.open });
    i = j + 1;
  }
  return out;
}
