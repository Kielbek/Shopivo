import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  AdminAnnouncement, AdminAnnouncementsApi, AdminApi, AdminBillingApi, AnnouncementAudience, AnnouncementInput, AnnouncementTone,
  ApiError, SessionStore } from '@shopivo/api-client';
import {
  AlertComponent, AnnouncementBarComponent, BadgeComponent, ButtonComponent, CardComponent, ConfirmService, DatePipe, FieldComponent,
  LoadingComponent, PageHeaderComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom, of } from 'rxjs';
import { ANNOUNCEMENT_STATUS } from './announcements.page';

/** "datetime-local" value (local time, no seconds) for an ISO instant. */
function localInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface Form {
  title: string;
  body: string;
  tone: AnnouncementTone;
  linkUrl: string;
  linkLabel: string;
  audience: AnnouncementAudience;
  planCodes: string[];
  stores: { id: string; name: string }[];
  startsAt: string;
  endsAt: string;
  dismissible: boolean;
}

const AUDIENCES: { value: AnnouncementAudience; label: string; hint: string }[] = [
  { value: 'ALL', label: 'Wszystkie sklepy', hint: 'Każdy zespół sklepu zobaczy komunikat w swoim panelu.' },
  { value: 'PLANS', label: 'Sklepy na wybranych planach', hint: 'Np. zmiana dotycząca tylko planu Business.' },
  { value: 'STORES', label: 'Wybrane sklepy', hint: 'Wyszukaj sklepy po nazwie lub adresie.' },
];

/** Writing an announcement: content, audience, period, with a preview as the merchant panel shows it. */
@Component({
  selector: 'sv-admin-announcement',
  imports: [FormsModule, RouterLink, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent,
    FieldComponent, LoadingComponent, AnnouncementBarComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header [title]="isNew() ? 'Nowy komunikat' : (loaded.value()?.title || 'Komunikat')">
      <a sv-button variant="secondary" routerLink="/komunikaty">Wszystkie komunikaty</a>
    </sv-page-header>

    @if (loaded.isLoading()) {
      <div class="sv-card mt-6"><sv-loading [rows]="6" /></div>
    } @else if (loaded.error()) {
      <div class="mt-6"><sv-alert tone="error">Nie udało się wczytać komunikatu.</sv-alert></div>
    } @else if (form(); as f) {
      @if (error(); as e) {<div class="mt-6"><sv-alert tone="error">{{ e }}</sv-alert></div>}
      <div class="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div class="grid min-w-0 grid-cols-1 gap-6">
          <sv-card heading="Treść">
            <div class="grid gap-4">
              <sv-field label="Tytuł" for="an-title">
                <input id="an-title" name="title" class="sv-input" maxlength="120" [disabled]="!isAdmin" [ngModel]="f.title" (ngModelChange)="patch({ title: $event })" />
              </sv-field>
              <sv-field label="Treść" for="an-body" [hint]="f.body.length + ' / 600 znaków. Krótko: co się zmienia, kiedy i czy sprzedawca musi coś zrobić.'">
                <textarea id="an-body" name="body" class="sv-input min-h-[110px]" maxlength="600" [disabled]="!isAdmin" [ngModel]="f.body" (ngModelChange)="patch({ body: $event })"></textarea>
              </sv-field>
              <div>
                <p class="mb-1.5 text-[13px] font-medium text-ink">Rodzaj</p>
                <div class="inline-flex rounded-[9px] bg-chip p-0.5" role="radiogroup" aria-label="Rodzaj komunikatu">
                  @for (t of tones; track t.value) {
                    <button type="button" role="radio" class="rounded-[7px] px-3 py-1.5 text-[13px] font-medium transition" [disabled]="!isAdmin"
                      [class]="f.tone === t.value ? 'bg-card text-ink shadow-[0_1px_2px_rgb(0_0_0/.12)]' : 'text-ink-soft hover:text-ink'"
                      [attr.aria-checked]="f.tone === t.value" (click)="patch({ tone: t.value })">{{ t.label }}</button>
                  }
                </div>
                <p class="mt-1.5 text-[12.5px] text-ink-muted">{{ f.tone === 'WARNING' ? 'Żółty pasek, pokazywany przed informacjami. Na przerwy, terminy i zmiany wymagające działania.' : 'Niebieski pasek. Na nowe funkcje i ogłoszenia.' }}</p>
              </div>
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
                <sv-field label="Link w przycisku" for="an-link" [optional]="true" hint="Strona panelu sklepu, np. /subskrypcja, albo pełny adres https://.">
                  <input id="an-link" name="link" class="sv-input" maxlength="500" placeholder="/subskrypcja" [disabled]="!isAdmin" [ngModel]="f.linkUrl" (ngModelChange)="patch({ linkUrl: $event })" />
                </sv-field>
                <sv-field label="Napis na przycisku" for="an-label" [optional]="!f.linkUrl.trim()">
                  <input id="an-label" name="label" class="sv-input" maxlength="40" placeholder="Szczegóły" [disabled]="!isAdmin || !f.linkUrl.trim()" [ngModel]="f.linkLabel" (ngModelChange)="patch({ linkLabel: $event })" />
                </sv-field>
              </div>
            </div>
          </sv-card>

          <sv-card heading="Odbiorcy">
            <div class="grid gap-2" role="radiogroup" aria-label="Odbiorcy">
              @for (a of audiences; track a.value) {
                <label class="flex cursor-pointer items-start gap-3 rounded-[10px] border px-3.5 py-3 transition"
                  [class]="f.audience === a.value ? 'border-ink' : 'border-line hover:border-line-strong'">
                  <input type="radio" name="audience" class="mt-0.5" [value]="a.value" [disabled]="!isAdmin" [checked]="f.audience === a.value" (change)="patch({ audience: a.value })" />
                  <span><span class="block text-[13.5px] font-medium text-ink">{{ a.label }}</span><span class="block text-[12.5px] text-ink-muted">{{ a.hint }}</span></span>
                </label>
              }
            </div>

            @if (f.audience === 'PLANS') {
              <fieldset class="mt-4">
                <legend class="mb-2 text-[13px] font-medium text-ink">Plany</legend>
                @if (plans.isLoading()) {<sv-loading [rows]="2" />}
                <div class="flex flex-wrap gap-2">
                  @for (p of plans.value()?.plans; track p.id) {
                    <label class="flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] transition"
                      [class]="f.planCodes.includes(p.code) ? 'border-ink text-ink' : 'border-line text-ink-soft hover:border-line-strong'">
                      <input type="checkbox" [disabled]="!isAdmin" [checked]="f.planCodes.includes(p.code)" (change)="togglePlan(p.code)" />{{ p.name }}
                      @if (!p.active) {<span class="text-ink-muted">(wyłączony)</span>}
                    </label>
                  }
                </div>
              </fieldset>
            }

            @if (f.audience === 'STORES') {
              <div class="mt-4">
                @if (f.stores.length) {
                  <ul class="mb-3 flex flex-wrap gap-2" aria-label="Wybrane sklepy">
                    @for (s of f.stores; track s.id) {
                      <li class="flex items-center gap-1 rounded-full border border-line py-1 pl-3 pr-1 text-[13px] text-ink">
                        {{ s.name }}
                        @if (isAdmin) {
                          <button type="button" class="grid size-6 place-items-center rounded-full text-ink-muted hover:bg-row-hover hover:text-ink" [attr.aria-label]="'Usuń ' + s.name" (click)="removeStore(s.id)">
                            <svg [lucideIcon]="icons.close" [size]="13" />
                          </button>
                        }
                      </li>
                    }
                  </ul>
                }
                @if (isAdmin) {
                  <label class="relative block">
                    <span class="sr-only">Szukaj sklepu</span>
                    <svg [lucideIcon]="icons.search" [size]="15" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
                    <input type="search" class="sv-input pl-9" placeholder="Szukaj sklepu po nazwie lub adresie" [ngModel]="storeQuery()" (ngModelChange)="storeQuery.set($event)" />
                  </label>
                  @if (storeResults.value(); as r) {
                    <ul class="mt-2 divide-y divide-line rounded-[10px] border border-line">
                      @for (row of r.items; track row.tenant.id) {
                        <li>
                          <button type="button" class="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-[13px] hover:bg-row-hover"
                            [disabled]="chosen(row.tenant.id)" (click)="addStore(row.tenant.id, row.tenant.name)">
                            <span class="min-w-0"><span class="block truncate font-medium text-ink">{{ row.tenant.name }}</span>
                              @if (row.owner) {<span class="block truncate text-[12px] text-ink-muted">{{ row.owner.email }}</span>}</span>
                            <span class="shrink-0 text-ink-muted">{{ chosen(row.tenant.id) ? 'Dodany' : 'Dodaj' }}</span>
                          </button>
                        </li>
                      } @empty {
                        <li class="px-3.5 py-3 text-[13px] text-ink-muted">Brak sklepów pasujących do „{{ storeQuery().trim() }}”.</li>
                      }
                    </ul>
                  }
                }
              </div>
            }
          </sv-card>

          <sv-card heading="Kiedy">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <sv-field label="Od" for="an-from" hint="Puste: od razu po zapisaniu.">
                <input id="an-from" name="from" type="datetime-local" class="sv-input" [disabled]="!isAdmin" [ngModel]="f.startsAt" (ngModelChange)="patch({ startsAt: $event })" />
              </sv-field>
              <sv-field label="Do" for="an-to" [optional]="true" hint="Puste: do czasu, aż go zakończysz.">
                <input id="an-to" name="to" type="datetime-local" class="sv-input" [disabled]="!isAdmin" [ngModel]="f.endsAt" (ngModelChange)="patch({ endsAt: $event })" />
              </sv-field>
            </div>
            <label class="mt-4 flex cursor-pointer items-start gap-3">
              <input type="checkbox" class="mt-0.5" [disabled]="!isAdmin" [checked]="f.dismissible" (change)="patch({ dismissible: !f.dismissible })" />
              <span><span class="block text-[13.5px] font-medium text-ink">Sprzedawca może zamknąć komunikat</span>
                <span class="block text-[12.5px] text-ink-muted">Każda osoba z zespołu sklepu zamyka go dla siebie. Wyłącz przy komunikatach, które muszą być widoczne do końca okresu.</span></span>
            </label>
          </sv-card>

          @if (isAdmin) {
            <div class="flex flex-wrap items-center gap-2">
              <button sv-button [loading]="saving()" (click)="save()">{{ saveLabel() }}</button>
              @if (loaded.value(); as a) {
                @if (a.status !== 'ENDED') {<button sv-button variant="secondary" [disabled]="saving()" (click)="end(a)">Zakończ teraz</button>}
                <button sv-button variant="danger" class="ml-auto" [disabled]="saving()" (click)="remove(a)">Usuń</button>
              }
            </div>
          }
        </div>

        <div class="grid min-w-0 grid-cols-1 gap-6 xl:sticky xl:top-6">
          <sv-card heading="Podgląd" subheading="Tak pasek wygląda nad stronami panelu sklepu.">
            <div class="rounded-[12px] border border-line bg-canvas p-4">
              <sv-announcement-bar [notice]="previewNotice()" [preview]="true" />
              <div class="mt-4 grid gap-2" aria-hidden="true">
                <div class="h-3 w-1/3 rounded-full bg-chip"></div>
                <div class="h-2.5 w-2/3 rounded-full bg-chip"></div>
                <div class="mt-2 h-16 rounded-[10px] border border-line bg-card"></div>
              </div>
            </div>
          </sv-card>
          @if (loaded.value(); as a) {
            <sv-card heading="Stan">
              <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2.5 text-[13px]">
                <dt class="text-ink-muted">Status</dt><dd><sv-badge [tone]="status[a.status].tone">{{ status[a.status].label }}</sv-badge></dd>
                <dt class="text-ink-muted">Odbiorcy</dt><dd class="tabular-nums">{{ a.reach }} {{ a.audience === 'STORES' ? 'wybranych sklepów' : 'aktywnych sklepów' }}</dd>
                <dt class="text-ink-muted">Zamknięte</dt><dd class="tabular-nums">{{ a.dismissible ? a.dismissals + ' os.' : 'nie można zamknąć' }}</dd>
                <dt class="text-ink-muted">Dodano</dt><dd>{{ a.createdAt | svDate }}@if (a.createdByName) {, {{ a.createdByName }}}</dd>
                @if (a.updatedAt !== a.createdAt) {<dt class="text-ink-muted">Zmieniony</dt><dd>{{ a.updatedAt | svDate }}</dd>}
              </dl>
            </sv-card>
          }
        </div>
      </div>
    }
  `,
})
export class AnnouncementPage {
  private readonly api = inject(AdminAnnouncementsApi);
  private readonly admin = inject(AdminApi);
  private readonly billing = inject(AdminBillingApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  readonly id = input.required<string>();
  protected readonly icons = icons;
  protected readonly status = ANNOUNCEMENT_STATUS;
  protected readonly audiences = AUDIENCES;
  protected readonly tones: { value: AnnouncementTone; label: string }[] = [{ value: 'INFO', label: 'Informacja' }, { value: 'WARNING', label: 'Ważne' }];
  protected readonly isAdmin = inject(SessionStore).isPlatformAdmin();
  protected readonly isNew = computed(() => this.id() === 'nowy');

  protected readonly loaded = rxResource({
    params: () => this.id(),
    stream: ({ params }) => (params === 'nowy' ? of(null) : this.api.get(params)),
  });
  protected readonly plans = rxResource({ stream: () => this.billing.plans() });
  protected readonly storeQuery = signal('');
  protected readonly storeResults = rxResource({
    params: () => this.storeQuery().trim(),
    stream: ({ params }) => (params.length < 2 ? of(null) : this.admin.tenants(params, null, 0, 8)),
  });

  protected readonly form = signal<Form | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly previewNotice = computed(() => {
    const f = this.form();
    return { title: f?.title.trim() ?? '', body: f?.body.trim() ?? '', tone: f?.tone ?? 'INFO', linkUrl: f?.linkUrl.trim() || null,
      linkLabel: f?.linkLabel.trim() || null, dismissible: f?.dismissible ?? true } as const;
  });

  protected readonly saveLabel = computed(() => {
    const f = this.form();
    const future = !!f?.startsAt && new Date(f.startsAt).getTime() > Date.now();
    if (!this.isNew()) return 'Zapisz zmiany';
    return future ? 'Zaplanuj' : 'Opublikuj';
  });

  constructor() {
    effect(() => {
      if (this.loaded.isLoading()) return;
      const a = this.loaded.value();
      untracked(() => this.form.set(a ? this.toForm(a) : {
        title: '', body: '', tone: 'INFO', linkUrl: '', linkLabel: '', audience: 'ALL', planCodes: [], stores: [], startsAt: '', endsAt: '', dismissible: true,
      }));
    });
  }

  protected patch(p: Partial<Form>): void {
    this.form.update((f) => (f ? { ...f, ...p } : f));
  }

  protected togglePlan(code: string): void {
    const f = this.form();
    if (f) this.patch({ planCodes: f.planCodes.includes(code) ? f.planCodes.filter((c) => c !== code) : [...f.planCodes, code] });
  }

  protected chosen(id: string): boolean {
    return !!this.form()?.stores.some((s) => s.id === id);
  }

  protected addStore(id: string, name: string): void {
    const f = this.form();
    if (f && !this.chosen(id)) this.patch({ stores: [...f.stores, { id, name }] });
  }

  protected removeStore(id: string): void {
    const f = this.form();
    if (f) this.patch({ stores: f.stores.filter((s) => s.id !== id) });
  }

  protected async save(): Promise<void> {
    const f = this.form();
    if (!f) return;
    const link = f.linkUrl.trim();
    const input: AnnouncementInput = {
      title: f.title, body: f.body, tone: f.tone, linkUrl: link || null, linkLabel: link ? f.linkLabel : null, audience: f.audience,
      planCodes: f.audience === 'PLANS' ? f.planCodes : [], tenantIds: f.audience === 'STORES' ? f.stores.map((s) => s.id) : [],
      startsAt: f.startsAt ? new Date(f.startsAt).toISOString() : null, endsAt: f.endsAt ? new Date(f.endsAt).toISOString() : null,
      dismissible: f.dismissible,
    };
    this.saving.set(true);
    this.error.set(null);
    try {
      const saved = this.isNew() ? await firstValueFrom(this.api.create(input)) : await firstValueFrom(this.api.update(this.id(), input));
      this.toast.success(saved.status === 'SCHEDULED' ? 'Komunikat jest zaplanowany.' : saved.status === 'ACTIVE' ? 'Komunikat jest widoczny w panelach sklepów.' : 'Zapisano komunikat.');
      if (this.isNew()) void this.router.navigate(['/komunikaty', saved.id], { replaceUrl: true });
      else this.loaded.set(saved);
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }

  protected async end(a: AdminAnnouncement): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Zakończyć komunikat?', message: 'Pasek od razu zniknie z paneli sklepów. Komunikat zostanie na liście jako zakończony.', confirmLabel: 'Zakończ' }))) return;
    try {
      this.loaded.set(await firstValueFrom(this.api.end(a.id)));
      this.toast.success('Komunikat zakończony.');
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    }
  }

  protected async remove(a: AdminAnnouncement): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Usunąć komunikat?', message: 'Komunikat zniknie z paneli sklepów i z tej listy. Tej operacji nie można cofnąć.', confirmLabel: 'Usuń', danger: true }))) return;
    try {
      await firstValueFrom(this.api.delete(a.id));
      this.toast.success('Usunięto komunikat.');
      void this.router.navigate(['/komunikaty']);
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    }
  }

  private toForm(a: AdminAnnouncement): Form {
    return { title: a.title, body: a.body, tone: a.tone, linkUrl: a.linkUrl ?? '', linkLabel: a.linkLabel ?? '', audience: a.audience,
      planCodes: [...a.planCodes], stores: [...a.stores], startsAt: localInput(a.startsAt), endsAt: localInput(a.endsAt), dismissible: a.dismissible };
  }
}
