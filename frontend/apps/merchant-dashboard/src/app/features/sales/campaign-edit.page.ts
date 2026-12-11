import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, Campaign, CampaignInput, CampaignsApi } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, DatePipe, DialogComponent, FieldComponent, HasUnsavedChanges, LoadingComponent, PageHeaderComponent,
  ToastService, UnsavedBarComponent, icons,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { PlanLock } from '../store/plan-lock';
import { StoreContext } from '../store/store-context';
import { CAMPAIGN_STATUS } from './campaigns.page';

interface Form {
  subject: string;
  preheader: string;
  heading: string;
  body: string;
  buttonLabel: string;
  buttonUrl: string;
}

const EMPTY: Form = { subject: '', preheader: '', heading: '', body: '', buttonLabel: '', buttonUrl: '' };

function toForm(c: Campaign): Form {
  return { subject: c.subject, preheader: c.preheader ?? '', heading: c.heading ?? '', body: c.body, buttonLabel: c.buttonLabel ?? '', buttonUrl: c.buttonUrl ?? '' };
}

/** Blank lines split paragraphs; single line breaks stay inside a paragraph (as the e-mail renders it). */
export function paragraphs(body: string): string[][] {
  return body.split(/\n\s*\n/).map((p) => p.split('\n').map((l) => l.trim()).filter(Boolean)).filter((p) => p.length);
}

/**
 * One campaign: write it (subject, preview text, heading, body, button) with a preview in the store's e-mail layout, send
 * a test to yourself, then send it to everyone who confirmed the newsletter. Sent campaigns show their delivery counts.
 */
@Component({
  selector: 'sv-campaign-edit-page',
  imports: [PlanLock, FormsModule, RouterLink, LucideDynamicIcon, PageHeaderComponent, AlertComponent, BadgeComponent, ButtonComponent, DialogComponent,
    FieldComponent, LoadingComponent, UnsavedBarComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-unsaved-bar [dirty]="dirty()" [saving]="saving()" [canSave]="valid()" (save)="save()" (discard)="discard()" />
    <sv-page-header [title]="campaign()?.subject || 'Nowa kampania'" description="Wiadomość do potwierdzonych subskrybentów newslettera.">
      <a sv-button variant="ghost" [routerLink]="['/sklep', ctx.tenantId(), 'newsletter', 'kampanie']"><svg [lucideIcon]="icons.arrowLeft" />Kampanie</a>
    </sv-page-header>
    <sv-plan-lock class="mt-6 block" feature="marketing.tools" text="Kampanie wysyłasz w planie z narzędziami marketingowymi." />

    @if (loaded.isLoading() && !loaded.value()) {
      <sv-loading class="mt-6" variant="form" />
    } @else if (loaded.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać kampanii.</sv-alert>
    } @else {
      @if (campaign(); as c) {
        @if (c.status !== 'DRAFT') {
          <section class="sv-card mt-6 p-5" aria-live="polite">
            <div class="flex flex-wrap items-center gap-3">
              <sv-badge [tone]="status[c.status].tone">{{ status[c.status].label }}</sv-badge>
              <p class="text-[13.5px] text-ink-soft">Wysłano <strong class="tabular-nums text-ink">{{ c.sentCount }}</strong> z {{ c.recipientsCount }}
                @if (c.failedCount) {· <span class="text-danger-ink">{{ c.failedCount }} nie dotarło do serwera poczty</span>}
                @if (c.sentAt) {· zakończono {{ c.sentAt | svDate }}}</p>
              @if (c.status === 'SENDING') {
                <button sv-button variant="secondary" size="sm" class="ml-auto" [loading]="busy()" (click)="cancel()">Zatrzymaj wysyłkę</button>
              }
            </div>
            @if (c.status === 'SENDING') {
              <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-canvas" role="progressbar" [attr.aria-valuenow]="c.sentCount" aria-valuemin="0" [attr.aria-valuemax]="c.recipientsCount">
                <div class="h-full rounded-full bg-primary transition-all" [style.width.%]="c.recipientsCount ? (100 * (c.sentCount + c.failedCount)) / c.recipientsCount : 0"></div>
              </div>
              <p class="mt-2 text-[12.5px] text-ink-muted">Wysyłamy partiami w tle — możesz zamknąć tę stronę.</p>
            }
          </section>
        }
      }

      <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <form class="sv-card space-y-4 p-5" (ngSubmit)="save()">
          <fieldset class="contents" [disabled]="locked()">
            <sv-field label="Temat" for="c-subject" hint="Widoczny w skrzynce odbiorczej. Krótko i konkretnie.">
              <input id="c-subject" name="subject" class="sv-input" maxlength="150" [ngModel]="form().subject" (ngModelChange)="set('subject', $event)" required />
            </sv-field>
            <sv-field label="Zajawka" for="c-pre" [optional]="true" hint="Tekst obok tematu w wielu programach pocztowych.">
              <input id="c-pre" name="preheader" class="sv-input" maxlength="200" [ngModel]="form().preheader" (ngModelChange)="set('preheader', $event)" />
            </sv-field>
            <sv-field label="Nagłówek" for="c-heading" [optional]="true">
              <input id="c-heading" name="heading" class="sv-input" maxlength="150" [ngModel]="form().heading" (ngModelChange)="set('heading', $event)" />
            </sv-field>
            <sv-field label="Treść" for="c-body" hint="Pusta linia zaczyna nowy akapit. Tekst wysyłamy bez formatowania HTML — tak bezpieczniej trafia do skrzynek.">
              <textarea id="c-body" name="body" class="sv-input min-h-[220px]" maxlength="20000" [ngModel]="form().body" (ngModelChange)="set('body', $event)" required></textarea>
            </sv-field>
            <div class="grid gap-4 sm:grid-cols-2">
              <sv-field label="Tekst przycisku" for="c-btn" [optional]="true">
                <input id="c-btn" name="buttonLabel" class="sv-input" maxlength="60" placeholder="np. Zobacz nowości" [ngModel]="form().buttonLabel" (ngModelChange)="set('buttonLabel', $event)" />
              </sv-field>
              <sv-field label="Adres przycisku" for="c-url" [optional]="true" [error]="urlError()" hint="Strona sklepu (np. /kategoria/nowosci) albo adres https://">
                <input id="c-url" name="buttonUrl" class="sv-input" maxlength="500" placeholder="/kategoria/nowosci" [ngModel]="form().buttonUrl" (ngModelChange)="set('buttonUrl', $event)" />
              </sv-field>
            </div>
          </fieldset>
          @if (!locked()) {
            <div class="flex flex-wrap gap-2 border-t border-line pt-4">
              <button sv-button type="submit" variant="secondary" [loading]="saving()" [disabled]="!valid() || (!dirty() && !!campaign())">Zapisz szkic</button>
              <button sv-button type="button" variant="secondary" [disabled]="!campaign() || dirty() || busy()" (click)="test()">
                <svg [lucideIcon]="icons.mail" />Wyślij test do siebie</button>
              <button sv-button type="button" class="sm:ml-auto" [disabled]="!campaign() || dirty() || busy() || !ctx.hasFeature('marketing.tools')" (click)="confirming.set(true)">
                Wyślij do subskrybentów</button>
            </div>
            @if (!campaign()) {<p class="text-[12.5px] text-ink-muted">Zapisz szkic, aby wysłać test i kampanię.</p>}
          }
        </form>

        <aside aria-label="Podgląd wiadomości">
          <p class="mb-2 text-[12px] font-medium uppercase tracking-wide text-ink-muted">Podgląd</p>
          <div class="overflow-hidden rounded-[12px] border border-line bg-[#f6f5f2]">
            <div class="border-b border-line bg-card px-4 py-3">
              <p class="truncate text-[13.5px] font-semibold text-ink">{{ form().subject || 'Temat wiadomości' }}</p>
              <p class="truncate text-[12.5px] text-ink-muted">{{ form().preheader || form().body.slice(0, 90) }}</p>
            </div>
            <div class="p-4">
              <div class="rounded-[10px] bg-white p-5 text-[14px] leading-relaxed text-[#222]">
                <p class="mb-4 text-[13px] font-semibold text-[#555]">{{ ctx.store()?.name }}</p>
                @if (form().heading) {<h2 class="mb-3 text-[19px] font-semibold text-[#111]">{{ form().heading }}</h2>}
                @for (p of preview(); track $index) {
                  <p class="mb-3">@for (l of p; track $index) {{{ l }}@if (!$last) {<br />}}</p>
                }
                @if (form().buttonLabel && form().buttonUrl) {
                  <span class="mt-2 inline-block rounded-[8px] bg-[#111] px-5 py-2.5 text-[13.5px] font-semibold text-white">{{ form().buttonLabel }}</span>
                }
              </div>
              <p class="mt-3 px-1 text-[11.5px] leading-snug text-[#777]">Otrzymujesz tę wiadomość, bo zgodziłeś(-aś) się na informacje handlowe od tego sklepu.
                <span class="underline">Wypisz się</span></p>
            </div>
          </div>
        </aside>
      </div>
    }

    <sv-dialog heading="Wysłać kampanię?" [open]="confirming()" (closed)="confirming.set(false)">
      „{{ campaign()?.subject }}” trafi do wszystkich potwierdzonych subskrybentów ({{ audience() ?? '…' }}). Wysyłki nie da się cofnąć — można ją tylko zatrzymać
      dla osób, do których jeszcze nie dotarła.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="confirming.set(false)">Anuluj</button>
        <button sv-button type="button" [loading]="busy()" (click)="send()">Wyślij teraz</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class CampaignEditPage implements HasUnsavedChanges {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CampaignsApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly status = CAMPAIGN_STATUS;

  /** Route parameter; absent for a new campaign. */
  readonly campaignId = input<string>();

  protected readonly loaded = rxResource({
    params: () => (this.campaignId() ? { t: this.ctx.tenantId(), id: this.campaignId()! } : undefined),
    stream: ({ params }) => this.api.get(params.t, params.id),
  });
  private readonly overview = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.list(params) });
  protected readonly audience = computed(() => this.overview.value()?.audience);

  protected readonly campaign = signal<Campaign | null>(null);
  protected readonly form = signal<Form>(EMPTY);
  private readonly saved = signal<Form>(EMPTY);
  protected readonly saving = signal(false);
  protected readonly busy = signal(false);
  protected readonly confirming = signal(false);

  protected readonly locked = computed(() => !!this.campaign() && this.campaign()!.status !== 'DRAFT');
  protected readonly dirty = computed(() => !this.locked() && JSON.stringify(this.form()) !== JSON.stringify(this.saved()));
  protected readonly urlError = computed(() => {
    const u = this.form().buttonUrl.trim();
    if (!u) return this.form().buttonLabel.trim() ? 'Podaj adres przycisku albo usuń jego tekst.' : null;
    return (u.startsWith('/') && !u.startsWith('//')) || u.toLowerCase().startsWith('https://') ? null : 'Adres musi zaczynać się od / albo https://';
  });
  protected readonly valid = computed(() => !!this.form().subject.trim() && !!this.form().body.trim() && !this.urlError());
  protected readonly preview = computed(() => paragraphs(this.form().body || 'Treść wiadomości…'));

  constructor() {
    effect(() => {
      const c = this.loaded.value();
      if (c) this.apply(c);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected set(key: keyof Form, value: string): void {
    this.form.update((f) => ({ ...f, [key]: value }));
  }

  protected discard(): void {
    this.form.set(this.saved());
  }

  private apply(c: Campaign): void {
    this.campaign.set(c);
    this.form.set(toForm(c));
    this.saved.set(toForm(c));
  }

  private input(): CampaignInput {
    const f = this.form();
    const opt = (s: string) => s.trim() || null;
    return { subject: f.subject.trim(), preheader: opt(f.preheader), heading: opt(f.heading), body: f.body, buttonLabel: opt(f.buttonLabel),
      buttonUrl: opt(f.buttonUrl), version: this.campaign()?.version ?? 0 };
  }

  protected async save(): Promise<void> {
    if (!this.valid() || this.saving()) return;
    this.saving.set(true);
    try {
      const existing = this.campaign();
      const c = await firstValueFrom(existing ? this.api.update(this.ctx.tenantId(), existing.id, this.input()) : this.api.create(this.ctx.tenantId(), this.input()));
      this.apply(c);
      this.toast.success('Zapisano szkic.');
      if (!existing) void this.router.navigate(['/sklep', this.ctx.tenantId(), 'newsletter', 'kampanie', c.id], { replaceUrl: true });
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }

  protected async test(): Promise<void> {
    const c = this.campaign();
    if (!c) return;
    this.busy.set(true);
    try {
      const r = await firstValueFrom(this.api.sendTest(this.ctx.tenantId(), c.id));
      this.toast.success(`Wysłano test na ${r.sentTo}.`);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async send(): Promise<void> {
    const c = this.campaign();
    if (!c) return;
    this.busy.set(true);
    try {
      this.apply(await firstValueFrom(this.api.send(this.ctx.tenantId(), c.id, c.version)));
      this.toast.success('Kampania jest wysyłana.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
      this.confirming.set(false);
    }
  }

  protected async cancel(): Promise<void> {
    const c = this.campaign();
    if (!c) return;
    this.busy.set(true);
    try {
      this.apply(await firstValueFrom(this.api.cancel(this.ctx.tenantId(), c.id)));
      this.toast.success('Zatrzymano wysyłkę.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
