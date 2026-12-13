import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Location } from '@angular/common';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, Campaign, CampaignAudience, CampaignInput, CampaignsApi, CatalogApi, SessionStore } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, DatePipe, DialogComponent, EditHeaderComponent, HasUnsavedChanges, LoadingComponent, MenuComponent,
  MenuItemComponent, SelectComponent, SelectOption, ToastService, UnsavedBarComponent, formatMoney, icons,
} from '@shopivo/shared-ui';
import { Observable, catchError, firstValueFrom, map, of } from 'rxjs';
import { fromWarsaw, timeLeft, toWarsaw } from '../catalog/product-release';
import { PickedProduct, ProductPickerComponent } from '../promotions/product-picker';
import { PlanLock } from '../store/plan-lock';
import { StoreContext } from '../store/store-context';
import { AUDIENCE, CampaignTemplate, TEMPLATES, bodyLinkError, formatted, placeholders, plain, subscribersLabel, validLink } from './campaign-text';
import { CAMPAIGN_STATUS } from './campaigns.page';

interface Form {
  subject: string;
  preheader: string;
  heading: string;
  body: string;
  buttonLabel: string;
  buttonUrl: string;
  productIds: string[];
  audience: CampaignAudience;
  audienceCategoryId: string | null;
}

interface ProductInfo { name: string; priceMinor?: number; maxPriceMinor?: number; thumbnailUrl: string | null; active: boolean; }

const EMPTY: Form = { subject: '', preheader: '', heading: '', body: '', buttonLabel: '', buttonUrl: '', productIds: [], audience: 'ALL', audienceCategoryId: null };
const MAX_TEST = 3;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MAX_PRODUCTS = 4;
const MAX_FILE = 10 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png'];
const WHEN = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const CUSTOM = '__custom';

function toForm(c: Campaign): Form {
  return { subject: c.subject, preheader: c.preheader ?? '', heading: c.heading ?? '', body: c.body, buttonLabel: c.buttonLabel ?? '',
    buttonUrl: c.buttonUrl ?? '', productIds: [...(c.productIds ?? [])], audience: c.audience ?? 'ALL', audienceCategoryId: c.audienceCategoryId ?? null };
}

/** Test addresses typed in one field: commas, semicolons or spaces between them. */
export function testAddresses(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/).map((a) => a.trim()).filter(Boolean))];
}

/**
 * One campaign (routes `newsletter/kampanie/nowa`, `newsletter/kampanie/:id`): a ready template to start from, who gets
 * it (all subscribers, customers, those who have not bought yet, buyers from a category), how it looks in the inbox, the
 * message (main photo, heading, text with bold and links, button to a store page, up to four product cards) and when it
 * goes out — now or at a planned time — after a test to up to three addresses. A sent campaign shows its results:
 * clicks per link and orders placed within seven days of a click. The preview follows the real e-mail layout.
 */
@Component({
  selector: 'sv-campaign-edit-page',
  imports: [PlanLock, FormsModule, RouterLink, LucideDynamicIcon, EditHeaderComponent, AlertComponent, BadgeComponent, ButtonComponent, DialogComponent,
    LoadingComponent, UnsavedBarComponent, SelectComponent, ProductPickerComponent, DatePipe, MenuComponent, MenuItemComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-unsaved-bar [dirty]="dirty()" [saving]="saving()" [canSave]="valid()" [label]="campaign() ? 'Niezapisane zmiany' : 'Niezapisana kampania'"
      saveLabel="Zapisz szkic" (save)="save()" (discard)="discard()" />
    <sv-edit-header [back]="listLink()" parent="Kampanie e-mail" icon="mail" [title]="campaign()?.subject || 'Nowa kampania'">
      @if (campaign(); as c) {
        <sv-badge edit-badge [tone]="status[c.status].tone">{{ status[c.status].label }}</sv-badge>
      }
      @if (campaign(); as c) {
        @if (canWrite) {
          <sv-menu edit-actions label="Więcej akcji" triggerClass="h-10 gap-1.5 rounded-full border border-line-strong bg-card px-4 text-[13.5px] font-medium text-ink hover:bg-hover">
            <span menu-trigger class="flex items-center gap-1.5">Więcej<svg [lucideIcon]="icons.chevronDown" [size]="15" /></span>
            <button sv-menu-item type="button" (click)="duplicate()"><svg [lucideIcon]="icons.copy" />Duplikuj</button>
            @if (c.status !== 'SENDING') {
              <button sv-menu-item type="button" class="!text-danger-ink" (click)="deleting.set(true)"><svg [lucideIcon]="icons.trash" />Usuń kampanię</button>
            }
          </sv-menu>
        }
      }
    </sv-edit-header>
    <sv-plan-lock class="mt-6 block" feature="marketing.tools" text="Kampanie wysyłasz w planie z narzędziami marketingowymi." />

    @if (loaded.isLoading() && !loaded.value()) {
      <sv-loading class="mt-6" variant="form" />
    } @else if (loaded.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać kampanii.</sv-alert>
    } @else {
      @if (campaign(); as c) {
        @if (c.status === 'SCHEDULED' && c.scheduledAt) {
          <section class="sv-card mt-6 flex flex-wrap items-center gap-3 p-5" aria-live="polite">
            <span class="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-strong"><svg [lucideIcon]="icons.schedule" [size]="18" /></span>
            <div class="min-w-0 flex-1">
              <p class="text-[14px] font-semibold text-ink">Wysyłka zaplanowana na {{ whenLabel(c.scheduledAt) }}</p>
              <p class="text-[13px] text-ink-soft">{{ left(c.scheduledAt) }} · trafi do grupy „{{ groupName() }}” — do osób, które wtedy będą w niej potwierdzonymi subskrybentami. Treść jest zablokowana.</p>
            </div>
            @if (canWrite) {
              <button sv-button variant="secondary" size="sm" [loading]="busy()" (click)="unschedule()"><svg [lucideIcon]="icons.pencil" />Cofnij do szkicu</button>
            }
          </section>
        } @else if (c.status !== 'DRAFT') {
          <section class="sv-card mt-6 p-5" aria-live="polite">
            <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div><p class="text-[12px] text-ink-muted">Odbiorcy</p><p class="text-[20px] font-semibold tabular-nums text-ink">{{ c.recipientsCount }}</p></div>
              <div><p class="text-[12px] text-ink-muted">Wysłano</p><p class="text-[20px] font-semibold tabular-nums text-ink">{{ c.sentCount }}</p></div>
              @if (c.failedCount) {
                <div><p class="text-[12px] text-ink-muted">Nie dotarło do serwera poczty</p><p class="text-[20px] font-semibold tabular-nums text-danger-ink">{{ c.failedCount }}</p></div>
              }
              <p class="text-[13px] text-ink-soft">
                @if (c.sentAt) {Zakończono {{ c.sentAt | svDate }}} @else if (c.sendingAt) {Rozpoczęto {{ c.sendingAt | svDate }}}</p>
              @if (c.status === 'SENDING' && canWrite) {
                <button sv-button variant="secondary" size="sm" class="ml-auto" [loading]="busy()" (click)="cancel()">Zatrzymaj wysyłkę</button>
              }
            </div>
            @if (c.status === 'SENDING') {
              <div class="mt-4 h-1.5 overflow-hidden rounded-full bg-canvas" role="progressbar" [attr.aria-valuenow]="c.sentCount" aria-valuemin="0" [attr.aria-valuemax]="c.recipientsCount">
                <div class="h-full rounded-full bg-primary transition-all" [style.width.%]="c.recipientsCount ? (100 * (c.sentCount + c.failedCount)) / c.recipientsCount : 0"></div>
              </div>
              <p class="mt-2 text-[12.5px] text-ink-muted">Wysyłamy partiami w tle — możesz zamknąć tę stronę.</p>
            }
            <p class="mt-3 text-[12.5px] text-ink-muted">Odbiorcy: {{ groupName() }}</p>
          </section>
          @if (c.stats; as st) {
            <section class="sv-card mt-6 p-5" aria-labelledby="h-results">
              <h2 id="h-results" class="text-[14px] font-semibold text-ink">Wyniki</h2>
              <dl class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div class="rounded-[10px] border border-line p-3"><dt class="text-[12px] text-ink-muted">Kliknęli link</dt>
                  <dd class="mt-0.5 text-[20px] font-semibold tabular-nums text-ink">{{ st.clickers }}
                    <span class="text-[13px] font-normal text-ink-muted">{{ percent(st.clickers, c.sentCount) }}</span></dd></div>
                <div class="rounded-[10px] border border-line p-3"><dt class="text-[12px] text-ink-muted">Kliknięcia</dt>
                  <dd class="mt-0.5 text-[20px] font-semibold tabular-nums text-ink">{{ st.clicks }}</dd></div>
                <div class="rounded-[10px] border border-line p-3"><dt class="text-[12px] text-ink-muted">Zamówienia</dt>
                  <dd class="mt-0.5 text-[20px] font-semibold tabular-nums text-ink">{{ st.orders }}</dd></div>
                <div class="rounded-[10px] border border-line p-3"><dt class="text-[12px] text-ink-muted">Wartość zamówień</dt>
                  <dd class="mt-0.5 text-[20px] font-semibold tabular-nums text-ink">{{ money(st.revenueMinor) }}</dd></div>
              </dl>
              @if (st.links.length) {
                <table class="mt-4 w-full text-left text-[13px]">
                  <caption class="sr-only">Kliknięcia według linku</caption>
                  <thead class="border-b border-line text-[12px] text-ink-muted"><tr><th scope="col" class="py-2 font-medium">Link</th>
                    <th scope="col" class="py-2 text-right font-medium">Osoby</th><th scope="col" class="py-2 text-right font-medium">Kliknięcia</th></tr></thead>
                  <tbody>
                    @for (l of st.links; track l.url) {
                      <tr class="border-b border-line last:border-0"><td class="max-w-0 py-2 pr-3" [title]="l.url">@let lp = linkParts(l.url);<span class="block truncate text-ink">{{ lp.page }}</span>
                        @if (lp.site) {<span class="block truncate text-[12px] text-ink-muted">{{ lp.site }}</span>}</td>
                        <td class="py-2 text-right tabular-nums">{{ l.clickers }}</td><td class="py-2 text-right tabular-nums text-ink-soft">{{ l.clicks }}</td></tr>
                    }
                  </tbody>
                </table>
              } @else {
                <p class="mt-4 text-[13px] text-ink-soft">Nikt jeszcze nie kliknął linku w tej wiadomości.</p>
              }
              <p class="mt-4 text-[12px] leading-relaxed text-ink-muted">Zamówienia liczymy, gdy ktoś złożył je z tego samego adresu e-mail w ciągu 7 dni od
                pierwszego kliknięcia (bez anulowanych). Nie mierzymy otwarć — programy pocztowe, np. Apple Mail, otwierają wiadomości automatycznie i zawyżają
                ten wynik. Kliknięcia mogą czasem wykonać też skanery bezpieczeństwa w firmowych skrzynkach. Linki mają oznaczenia UTM
                (utm_source=newsletter), więc ruch zobaczysz również w Google Analytics.</p>
            </section>
          }
        }
      }

      <input #photoFile type="file" class="hidden" accept="image/jpeg,image/png" (change)="pickedFile($event)" />

      <div class="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
        <form class="min-w-0 space-y-6" (ngSubmit)="save()">
          @if (choosingTemplate()) {
            <section class="sv-card p-5" aria-labelledby="h-template">
              <h2 id="h-template" class="text-[14px] font-semibold text-ink">Zacznij od szablonu</h2>
              <p class="mt-0.5 text-[13px] text-ink-soft">Gotowy układ wiadomości. Miejsca w «takich nawiasach» uzupełnij własnym tekstem.</p>
              <div class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                @for (t of templates; track t.key) {
                  <button type="button" class="flex flex-col items-start gap-2 rounded-[10px] border border-line p-3.5 text-left transition-colors hover:border-ink-muted hover:bg-hover"
                    (click)="useTemplate(t)">
                    <span class="grid size-8 place-items-center rounded-full bg-canvas text-ink-soft ring-1 ring-line"><svg [lucideIcon]="icons[t.icon]" [size]="15" /></span>
                    <span><span class="block text-[13.5px] font-semibold text-ink">{{ t.label }}</span>
                      <span class="block text-[12px] text-ink-muted">{{ t.description }}</span></span>
                  </button>
                }
              </div>
            </section>
          }

          <!-- Audience -->
          <section class="sv-card p-5" aria-labelledby="h-audience">
            <div class="flex flex-wrap items-start gap-4">
              <span class="grid size-10 shrink-0 place-items-center rounded-full bg-canvas text-ink-soft ring-1 ring-line"><svg [lucideIcon]="icons.users" [size]="18" /></span>
              <div class="min-w-0 flex-1 basis-[220px]">
                <h2 id="h-audience" class="text-[14px] font-semibold text-ink">Odbiorcy</h2>
                <p class="text-[13px] text-ink-soft">Tylko potwierdzeni subskrybenci. Osoby, które nie potwierdziły zapisu albo się wypisały, nie dostaną wiadomości.</p>
              </div>
              <a sv-button variant="ghost" size="sm" [routerLink]="['/sklep', ctx.tenantId(), 'newsletter']">Subskrybenci<svg [lucideIcon]="icons.chevronRight" /></a>
            </div>
            <div class="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <span class="text-[12.5px] font-medium text-ink-soft">Grupa</span>
                <sv-select class="mt-1 block" inputId="c-audience" ariaLabel="Grupa odbiorców" leadingIcon="users" [disabled]="locked()"
                  [options]="audienceOptions" [value]="form().audience" (valueChange)="setAudience($event)" />
              </div>
              @if (form().audience === 'CATEGORY_BUYERS') {
                <div>
                  <span class="text-[12.5px] font-medium text-ink-soft">Kategoria <span class="font-normal text-ink-muted">(z podkategoriami)</span></span>
                  <sv-select class="mt-1 block" inputId="c-audience-cat" ariaLabel="Kategoria" leadingIcon="categories" [disabled]="locked()"
                    placeholder="Wybierz kategorię" [options]="categoryOptions()" [value]="form().audienceCategoryId" (valueChange)="setAudienceCategory($event)" />
                </div>
              }
            </div>
            @if (!sent()) {
            <p class="mt-3 text-[13px] text-ink-soft" aria-live="polite">
              @if (audienceError(); as e) {<span class="text-danger-ink">{{ e }}</span>}
              @else if (audience() === undefined) {Liczymy odbiorców…}
              @else {Teraz w tej grupie: <strong class="tabular-nums text-ink">{{ audienceLabel() }}</strong>@if (form().audience !== 'ALL' && total() !== undefined) {<span class="text-ink-muted"> z {{ total() }} potwierdzonych</span>}.}
            </p>
            }
            @if (form().audience === 'CUSTOMERS' || form().audience === 'NON_CUSTOMERS' || form().audience === 'CATEGORY_BUYERS') {
              <p class="mt-1 text-[12px] text-ink-muted">Zamówienia łączymy z subskrybentem po adresie e-mail; anulowanych nie liczymy.</p>
            }
            @if (sent()) {
            } @else if (total() === 0) {
              <sv-alert tone="warning" class="mt-3">Nikt jeszcze nie potwierdził zapisu. Kampanię możesz przygotować i wysłać test — wyślesz ją,
                gdy pojawią się subskrybenci (formularz zapisu jest w stopce sklepu).</sv-alert>
            } @else if (audience() === 0 && !audienceError()) {
              <sv-alert tone="warning" class="mt-3">W tej grupie nie ma teraz nikogo. Wybierz inną grupę albo zaplanuj wysyłkę na później.</sv-alert>
            }
          </section>

          <!-- Inbox -->
          <section class="sv-card p-5" aria-labelledby="h-inbox">
            <h2 id="h-inbox" class="text-[14px] font-semibold text-ink">Skrzynka odbiorcza</h2>
            <p class="mt-0.5 text-[13px] text-ink-soft">To widzi odbiorca, zanim otworzy wiadomość.</p>
            <fieldset class="mt-4 space-y-4" [disabled]="locked()">
              <div class="grid gap-1 sm:grid-cols-[120px_minmax(0,1fr)] sm:items-center">
                <span class="text-[13px] font-medium text-ink">Nadawca</span>
                <p class="text-[13.5px] text-ink">{{ storeName() }}
                  <span class="text-[12.5px] text-ink-muted"> · odpowiedzi trafią na adres kontaktowy sklepu</span></p>
              </div>
              <div class="grid gap-1 sm:grid-cols-[120px_minmax(0,1fr)]">
                <label for="c-subject" class="pt-2 text-[13px] font-medium text-ink">Temat</label>
                <div>
                  <input id="c-subject" name="subject" class="sv-input" maxlength="150" autocomplete="off" placeholder="np. Nowa kolekcja jest już w sklepie"
                    [ngModel]="form().subject" (ngModelChange)="set('subject', $event)" required />
                  <p class="mt-1 flex justify-between gap-3 text-[12px]" [class]="form().subject.length > 60 ? 'text-warning-ink' : 'text-ink-muted'">
                    <span>{{ form().subject.length > 60 ? 'Na telefonie temat zostanie ucięty — najlepiej do 60 znaków.' : 'Krótko i konkretnie, najlepiej do 60 znaków.' }}</span>
                    <span class="tabular-nums">{{ form().subject.length }} / 150</span></p>
                </div>
              </div>
              <div class="grid gap-1 sm:grid-cols-[120px_minmax(0,1fr)]">
                <label for="c-pre" class="pt-2 text-[13px] font-medium text-ink">Zajawka <span class="block text-[12px] font-normal text-ink-muted">opcjonalnie</span></label>
                <div>
                  <input id="c-pre" name="preheader" class="sv-input" maxlength="200" autocomplete="off" placeholder="Tekst widoczny obok tematu"
                    [ngModel]="form().preheader" (ngModelChange)="set('preheader', $event)" />
                  <p class="mt-1 flex justify-between gap-3 text-[12px] text-ink-muted">
                    <span>Bez zajawki program pocztowy pokaże początek treści.</span><span class="tabular-nums">{{ form().preheader.length }} / 200</span></p>
                </div>
              </div>
            </fieldset>
            <div class="mt-4 flex items-center gap-3 rounded-[10px] border border-line bg-canvas/60 px-3.5 py-3" aria-label="Tak wiadomość wygląda na liście w skrzynce">
              <span class="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-[14px] font-semibold text-white" aria-hidden="true">{{ initial() }}</span>
              <div class="min-w-0 flex-1">
                <p class="flex justify-between gap-3 text-[13px]"><span class="truncate font-semibold text-ink">{{ storeName() }}</span>
                  <span class="shrink-0 text-ink-muted">{{ inboxTime() }}</span></p>
                <p class="truncate text-[13px] text-ink"><span class="font-medium">{{ form().subject || 'Temat wiadomości' }}</span>
                  <span class="text-ink-muted"> — {{ inboxSnippet() }}</span></p>
              </div>
            </div>
          </section>

          <!-- Message -->
          <section class="sv-card overflow-hidden" aria-labelledby="h-message">
            <div class="px-5 pt-5">
              <h2 id="h-message" class="text-[14px] font-semibold text-ink">Treść</h2>
              <p class="mt-0.5 text-[13px] text-ink-soft">Zdjęcie, nagłówek, tekst i przycisk prowadzący do sklepu.</p>
            </div>
            <div class="mt-4 px-5">
              @if (campaign()?.image; as img) {
                <div class="overflow-hidden rounded-[10px] border border-line">
                  <div class="relative aspect-[16/9] bg-canvas">
                    <img [src]="img.urls['w1200'] ?? img.urls['w400']" [alt]="img.alt ?? ''" class="size-full object-cover" />
                    @if (!locked()) {
                      <div class="absolute bottom-3 right-3 flex gap-1.5">
                        <button sv-button type="button" size="sm" variant="secondary" [loading]="uploading()" (click)="photoFile.click()"><svg [lucideIcon]="icons.refresh" />Zmień</button>
                        <button sv-button type="button" size="sm" variant="secondary" class="!text-danger-ink" [disabled]="busy()" (click)="removePhoto()">
                          <svg [lucideIcon]="icons.trash" />Usuń</button>
                      </div>
                    }
                  </div>
                  <div class="border-t border-line px-3.5 py-3">
                    <label for="c-alt" class="text-[12.5px] font-medium text-ink">Opis zdjęcia <span class="font-normal text-ink-muted">— pokazuje się, gdy program pocztowy blokuje obrazy</span></label>
                    <input id="c-alt" name="alt" class="sv-input mt-1 !h-9" maxlength="200" placeholder="np. Nowe swetry z wełny na wieszaku" [disabled]="locked()"
                      [(ngModel)]="photoAlt" (blur)="savePhotoAlt()" (keydown.enter)="$event.preventDefault(); savePhotoAlt()" />
                  </div>
                </div>
              } @else {
                <button type="button" class="flex w-full flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed px-6 py-8 text-center transition-colors"
                  [class]="dragging() ? 'border-ink bg-hover' : 'border-line-strong bg-canvas/60 hover:bg-hover'"
                  [disabled]="locked() || uploading()" (click)="photoFile.click()"
                  (dragover)="$event.preventDefault(); dragging.set(true)" (dragleave)="dragging.set(false)" (drop)="dropPhoto($event)">
                  @if (uploading()) {
                    <span class="text-[13.5px] font-medium text-ink">Wysyłamy zdjęcie…</span>
                  } @else {
                    <span class="grid size-10 place-items-center rounded-full bg-card text-ink-soft ring-1 ring-line"><svg [lucideIcon]="icons.imagePlus" [size]="18" /></span>
                    <span class="text-[13.5px] font-medium text-ink">Dodaj zdjęcie główne <span class="font-normal text-ink-muted">(opcjonalnie)</span></span>
                    <span class="text-[12.5px] text-ink-muted">Przeciągnij albo kliknij · JPG lub PNG do 10 MB · najlepiej poziome, ok. 1200 × 675 px</span>
                  }
                </button>
              }
            </div>
            <fieldset class="space-y-4 p-5" [disabled]="locked()">
              <div>
                <label for="c-heading" class="text-[13px] font-medium text-ink">Nagłówek <span class="font-normal text-ink-muted">(opcjonalnie)</span></label>
                <input id="c-heading" name="heading" class="sv-input mt-1.5" maxlength="150" autocomplete="off" placeholder="np. Jesień w naszym sklepie"
                  [ngModel]="form().heading" (ngModelChange)="set('heading', $event)" />
              </div>
              <div>
                <div class="flex items-end justify-between gap-3">
                  <label for="c-body" class="text-[13px] font-medium text-ink">Tekst</label>
                  <div class="flex items-center gap-1" role="toolbar" aria-label="Formatowanie tekstu">
                    <button type="button" class="grid size-8 place-items-center rounded-[8px] text-ink-soft hover:bg-hover hover:text-ink" title="Pogrubienie"
                      aria-label="Pogrubienie" (mousedown)="$event.preventDefault()" (click)="bold(bodyArea)"><svg [lucideIcon]="icons.bold" [size]="15" /></button>
                    <button type="button" class="grid size-8 place-items-center rounded-[8px] hover:bg-hover hover:text-ink" title="Link" aria-label="Link"
                      [class]="linking() ? 'bg-hover text-ink' : 'text-ink-soft'" [attr.aria-expanded]="linking()"
                      (mousedown)="$event.preventDefault()" (click)="startLink(bodyArea)"><svg [lucideIcon]="icons.link" [size]="15" /></button>
                    <span class="ml-2 text-[12px] tabular-nums text-ink-muted">{{ words() }} słów</span>
                  </div>
                </div>
                @if (linking()) {
                  <div class="mt-1.5 rounded-[10px] border border-line bg-canvas/60 p-3" role="group" aria-label="Wstaw link">
                    <div class="grid gap-2 sm:grid-cols-2">
                      <div><label for="l-text" class="text-[12px] font-medium text-ink-soft">Tekst linku</label>
                        <input id="l-text" name="linkText" class="sv-input mt-1 !h-9" maxlength="200" placeholder="np. zobacz kolekcję" [(ngModel)]="linkText" /></div>
                      <div><span class="text-[12px] font-medium text-ink-soft">Prowadzi do</span>
                        <sv-select class="mt-1 block" inputId="l-target" ariaLabel="Link prowadzi do" leadingIcon="link"
                          [options]="linkOptions()" [value]="linkTarget()" (valueChange)="linkTarget.set($event ?? '/')" /></div>
                    </div>
                    @if (linkTarget() === custom) {
                      <input id="l-url" name="linkUrl" class="sv-input mt-2 !h-9" maxlength="500" placeholder="/strona-sklepu albo https://…" [(ngModel)]="linkUrl" />
                    }
                    <div class="mt-2 flex justify-end gap-2">
                      <button sv-button type="button" size="sm" variant="ghost" (click)="linking.set(false)">Anuluj</button>
                      <button sv-button type="button" size="sm" (click)="insertLink(bodyArea)">Wstaw link</button>
                    </div>
                  </div>
                }
                <textarea #bodyArea id="c-body" name="body" class="sv-input mt-1.5 min-h-[200px] resize-y py-2.5 leading-relaxed" maxlength="20000" required
                  placeholder="Napisz, co nowego — krótko, jak do stałego klienta. Pusta linia zaczyna nowy akapit."
                  [ngModel]="form().body" (ngModelChange)="set('body', $event)"></textarea>
                @if (linkError(); as e) {
                  <p class="mt-1 text-[12.5px] text-danger-ink" role="alert">{{ e }}</p>
                } @else {
                  <p class="mt-1 text-[12px] text-ink-muted">Pogrubienie: <code class="text-ink-soft">**tekst**</code> · link: <code class="text-ink-soft">[tekst](/adres)</code>.
                    Poza tym wysyłamy prosty tekst — tak wiadomość pewniej trafia do skrzynki, a nie do spamu.</p>
                }
              </div>
              <div class="rounded-[10px] border border-line p-4">
                <p class="text-[13px] font-medium text-ink">Przycisk <span class="font-normal text-ink-muted">(opcjonalnie)</span></p>
                <div class="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label for="c-btn" class="text-[12.5px] font-medium text-ink-soft">Tekst przycisku</label>
                    <input id="c-btn" name="buttonLabel" class="sv-input mt-1" maxlength="60" placeholder="np. Zobacz nowości"
                      [ngModel]="form().buttonLabel" (ngModelChange)="set('buttonLabel', $event)" />
                  </div>
                  <div>
                    <span class="text-[12.5px] font-medium text-ink-soft" id="c-target-label">Prowadzi do</span>
                    <sv-select class="mt-1 block" inputId="c-target" ariaLabel="Prowadzi do" leadingIcon="link" [disabled]="locked()"
                      [options]="targetOptions()" [value]="target()" (valueChange)="setTarget($event ?? '')" />
                  </div>
                </div>
                @if (target() === custom) {
                  <div class="mt-3">
                    <label for="c-url" class="text-[12.5px] font-medium text-ink-soft">Adres</label>
                    <input id="c-url" name="buttonUrl" class="sv-input mt-1" maxlength="500" placeholder="/produkt/nazwa albo https://…"
                      [ngModel]="form().buttonUrl" (ngModelChange)="set('buttonUrl', $event)" />
                  </div>
                }
                @if (urlError(); as e) {<p class="mt-2 text-[12.5px] text-danger-ink" role="alert">{{ e }}</p>}
              </div>
            </fieldset>
          </section>

          <!-- Products -->
          <section class="sv-card p-5" aria-labelledby="h-products">
            <div class="flex items-baseline justify-between gap-3">
              <h2 id="h-products" class="text-[14px] font-semibold text-ink">Produkty <span class="font-normal text-ink-muted">(opcjonalnie)</span></h2>
              <span class="text-[12px] tabular-nums text-ink-muted">{{ form().productIds.length }} / {{ maxProducts }}</span>
            </div>
            <p class="mt-0.5 text-[13px] text-ink-soft">Do {{ maxProducts }} kart ze zdjęciem, nazwą i aktualną ceną — kliknięcie prowadzi do produktu w sklepie.</p>
            <div class="mt-4">
              <sv-product-picker label="Szukaj produktów do wiadomości" [disabled]="locked()" [value]="picked()" (valueChange)="setProducts($event)" />
            </div>
            @if (inactive().length) {
              <sv-alert tone="warning" class="mt-3">Nieaktywne produkty nie trafią do wiadomości: {{ inactive().join(', ') }}. Usuń je albo włącz w katalogu.</sv-alert>
            }
          </section>
        </form>

        <!-- Sending + preview -->
        <aside class="min-w-0 space-y-6 xl:sticky xl:top-6 xl:self-start" aria-label="Wysyłka i podgląd">
          @if (!locked()) {
            <section class="sv-card p-5" aria-labelledby="h-send">
              <h2 id="h-send" class="text-[14px] font-semibold text-ink">Wysyłka</h2>
              @if (!campaign()) {
                <p class="mt-1 text-[13px] text-ink-soft">Uzupełnij temat i tekst, a potem zapisz szkic — wtedy wyślesz test do siebie i kampanię.</p>
                <button sv-button type="button" class="mt-4 w-full" [loading]="saving()" [disabled]="!valid()" (click)="save()">Zapisz szkic</button>
              } @else {
                <label for="t-to" class="mt-3 block text-[12.5px] font-medium text-ink-soft">Test na adres</label>
                <div class="mt-1 flex gap-2">
                  <input id="t-to" class="sv-input !h-9 min-w-0 flex-1" autocomplete="off" [placeholder]="myEmail() || 'twoj@adres.pl'"
                    [ngModel]="testTo()" (ngModelChange)="testTo.set($event)" (keydown.enter)="$event.preventDefault(); test()" />
                  <button sv-button type="button" size="sm" variant="secondary" class="!h-9 shrink-0" [disabled]="dirty() || busy() || !!testError()" (click)="test()">
                    <svg [lucideIcon]="icons.mail" />Wyślij test</button>
                </div>
                <p class="mt-1.5 text-[12px]" [class]="testError() ? 'text-danger-ink' : 'text-ink-muted'">
                  {{ testError() ?? 'Puste pole: test trafi do Ciebie. Do ' + maxTest + ' adresów, oddziel przecinkiem. Linki w teście nie liczą się do wyników.' }}</p>
                @if (blanks()) {
                  <sv-alert tone="warning" class="mt-3">Uzupełnij miejsca w «nawiasach» ({{ blanks() }}) — dopiero wtedy wyślesz kampanię do klientów.</sv-alert>
                }

                <div class="mt-4 border-t border-line pt-4">
                  <div class="grid grid-cols-2 gap-1 rounded-[10px] bg-canvas p-1" role="radiogroup" aria-label="Kiedy wysłać">
                    @for (o of whenOptions; track o.value) {
                      <button type="button" role="radio" [attr.aria-checked]="when() === o.value"
                        class="rounded-[8px] px-2 py-1.5 text-[12.5px] font-medium transition-colors"
                        [class]="when() === o.value ? 'bg-card text-ink shadow-sm' : 'text-ink-soft hover:text-ink'" (click)="when.set(o.value)">{{ o.label }}</button>
                    }
                  </div>
                  @if (when() === 'later') {
                    <div class="mt-3 grid grid-cols-[1fr_104px] gap-2">
                      <div><label for="s-date" class="text-[12px] font-medium text-ink-soft">Dzień</label>
                        <input id="s-date" type="date" class="sv-input mt-1 !h-9" [min]="today" [ngModel]="schedule().date" (ngModelChange)="setSchedule('date', $event)" /></div>
                      <div><label for="s-time" class="text-[12px] font-medium text-ink-soft">Godzina</label>
                        <input id="s-time" type="time" class="sv-input mt-1 !h-9" step="300" [ngModel]="schedule().time" (ngModelChange)="setSchedule('time', $event)" /></div>
                    </div>
                    <div class="mt-2 flex flex-wrap gap-1.5">
                      @for (q of quickPicks; track q.label) {
                        <button type="button" class="rounded-full border border-line px-2.5 py-1 text-[12px] text-ink-soft hover:border-ink-muted hover:text-ink" (click)="pick(q.days, q.time)">{{ q.label }}</button>
                      }
                    </div>
                    <p class="mt-2 text-[12px]" [class]="scheduleError() ? 'text-danger-ink' : 'text-ink-muted'" aria-live="polite">
                      {{ scheduleError() ?? ('Wyślemy ' + scheduleSummary() + '. Czas polski.') }}</p>
                  }
                  @if (dirty()) {<p class="mt-3 text-[12.5px] text-warning-ink">Zapisz zmiany, zanim wyślesz kampanię.</p>}
                  <button sv-button type="button" class="mt-3 w-full" [disabled]="!canSend() || (when() === 'later' && !!scheduleError())" (click)="confirming.set(true)">
                    @if (when() === 'later') {<svg [lucideIcon]="icons.schedule" />Zaplanuj wysyłkę} @else {<svg [lucideIcon]="icons.mail" />Wyślij do subskrybentów}
                  </button>
                  @if (audience() === 0) {<p class="mt-1.5 text-[12px] text-ink-muted">Wyślesz, gdy w wybranej grupie będą potwierdzeni subskrybenci.</p>}
                </div>
              }
            </section>
          }

          <section aria-label="Podgląd wiadomości">
            <div class="mb-2 flex items-center justify-between gap-3">
              <p class="text-[12px] font-medium uppercase tracking-wide text-ink-muted">Podgląd wiadomości</p>
              <div class="flex gap-0.5 rounded-[8px] bg-canvas p-0.5" role="radiogroup" aria-label="Urządzenie">
                <button type="button" role="radio" class="grid size-7 place-items-center rounded-[6px]" [attr.aria-checked]="device() === 'desktop'" aria-label="Komputer"
                  [class]="device() === 'desktop' ? 'bg-card text-ink shadow-sm' : 'text-ink-muted hover:text-ink'" (click)="device.set('desktop')"><svg [lucideIcon]="icons.monitor" [size]="14" /></button>
                <button type="button" role="radio" class="grid size-7 place-items-center rounded-[6px]" [attr.aria-checked]="device() === 'phone'" aria-label="Telefon"
                  [class]="device() === 'phone' ? 'bg-card text-ink shadow-sm' : 'text-ink-muted hover:text-ink'" (click)="device.set('phone')"><svg [lucideIcon]="icons.smartphone" [size]="14" /></button>
              </div>
            </div>
            <div class="overflow-hidden rounded-[12px] border border-line bg-[#F3F5F8]">
              <div class="mx-auto transition-[max-width] duration-200" [style.max-width.px]="device() === 'phone' ? 340 : 580"
                [class]="device() === 'phone' ? 'px-3 py-5' : 'px-4 py-7'">
                <p class="mb-4 px-1 text-[17px] font-bold tracking-[-0.01em] text-[#161916]">{{ storeName() }}</p>
                <div class="overflow-hidden rounded-[14px] border border-[#E3E7EE] bg-white">
                  <div class="h-1 bg-[#161916]"></div>
                  <div class="text-[14px] leading-[1.6] text-[#161916]" [class]="device() === 'phone' ? 'px-5 pb-6 pt-5' : 'px-7 pb-7 pt-6'">
                    @if (campaign()?.image; as img) {
                      <img [src]="img.urls['w1200'] ?? img.urls['w400']" [alt]="img.alt ?? ''" class="mb-5 block w-full rounded-[10px]" />
                    }
                    @if (form().heading) {<h3 class="mb-3.5 text-[20px] font-bold leading-tight tracking-[-0.015em]">{{ form().heading }}</h3>}
                    @for (p of preview(); track $index) {
                      <p class="mb-3">@for (l of p; track $index) {@for (s of l; track $index) {@if (s.href) {<span class="text-[#2E59AE] underline" [title]="s.href">{{ s.text }}</span>} @else if (s.bold) {<strong>{{ s.text }}</strong>} @else {{{ s.text }}}}@if (!$last) {<br />}}</p>
                    }
                    @if (previewProducts().length) {
                      <div class="mt-5 grid grid-cols-2 gap-3">
                        @for (p of previewProducts(); track p.id) {
                          <div class="overflow-hidden rounded-[10px] border border-[#E3E7EE]">
                            @if (p.thumbnailUrl) {<img [src]="p.thumbnailUrl" alt="" class="aspect-square w-full object-cover" />}
                            <div class="px-3 pb-3 pt-2.5">
                              <p class="line-clamp-2 text-[13px] font-semibold leading-snug">{{ p.name }}</p>
                              <p class="mt-0.5 text-[13px]">{{ p.price }}</p>
                              <p class="mt-2 text-[12px] font-semibold text-[#2E59AE]">Zobacz →</p>
                            </div>
                          </div>
                        }
                      </div>
                    }
                    @if (form().buttonLabel && form().buttonUrl && !urlError()) {
                      <span class="mt-5 inline-block rounded-[10px] bg-[#2E59AE] px-6 py-3 text-[14px] font-semibold text-white">{{ form().buttonLabel }}</span>
                    }
                  </div>
                </div>
                <p class="mt-5 px-2 text-center text-[11.5px] leading-relaxed text-[#6B7385]">Wiadomość od sklepu <strong class="text-[#4A5263]">{{ storeName() }}</strong>,
                  wysłana za pośrednictwem platformy Sklepo.<br />Otrzymujesz tę wiadomość, bo zgodziłeś(-aś) się na informacje handlowe od tego sklepu.
                  <span class="underline">Wypisz się</span></p>
              </div>
            </div>
          </section>
        </aside>
      </div>
    }

    <sv-dialog [heading]="when() === 'later' ? 'Zaplanować wysyłkę?' : 'Wysłać kampanię?'" [open]="confirming()" (closed)="confirming.set(false)">
      <dl class="space-y-2 text-[13.5px]">
        <div class="flex gap-3"><dt class="w-24 shrink-0 text-ink-muted">Temat</dt><dd class="min-w-0 font-medium text-ink">{{ campaign()?.subject }}</dd></div>
        <div class="flex gap-3"><dt class="w-24 shrink-0 text-ink-muted">Odbiorcy</dt><dd class="text-ink">
          {{ groupName() }}: {{ when() === 'later' ? 'potwierdzeni w chwili wysyłki (dziś ' + audienceLabel() + ')' : audienceLabel() }}</dd></div>
        <div class="flex gap-3"><dt class="w-24 shrink-0 text-ink-muted">Kiedy</dt><dd class="text-ink">{{ when() === 'later' ? scheduleSummary() : 'teraz' }}</dd></div>
      </dl>
      <p class="mt-4 text-[13px] text-ink-soft">
        @if (when() === 'later') {Do tego czasu możesz cofnąć kampanię do szkicu i ją zmienić.} @else {Wysyłki nie da się cofnąć — można ją tylko zatrzymać dla osób, do których jeszcze nie dotarła.}
      </p>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="confirming.set(false)">Anuluj</button>
        <button sv-button type="button" [loading]="busy()" (click)="when() === 'later' ? scheduleSend() : send()">{{ when() === 'later' ? 'Zaplanuj' : 'Wyślij teraz' }}</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Usunąć kampanię?" [open]="deleting()" (closed)="deleting.set(false)">
      <p class="text-[13.5px] text-ink-soft">„{{ campaign()?.subject }}” zniknie z listy razem ze zdjęciem@if (campaign()?.stats) { i wynikami (kliknięcia, zamówienia)}. Wysłanych wiadomości to nie cofnie. Tej operacji nie da się odwrócić.</p>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="deleting.set(false)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="remove()">Usuń</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class CampaignEditPage implements HasUnsavedChanges {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CampaignsApi);
  private readonly catalog = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly session = inject(SessionStore);
  protected readonly icons = icons;
  protected readonly templates = TEMPLATES;
  protected readonly maxTest = MAX_TEST;
  protected readonly money = formatMoney;
  protected readonly status = CAMPAIGN_STATUS;
  protected readonly maxProducts = MAX_PRODUCTS;
  protected readonly custom = CUSTOM;
  protected readonly canWrite = this.ctx.can('MARKETING_WRITE');

  /** Route parameter; absent for a new campaign. */
  readonly campaignId = input<string>();

  protected readonly loaded = rxResource({
    params: () => (this.campaignId() ? { t: this.ctx.tenantId(), id: this.campaignId()! } : undefined),
    stream: ({ params }) => this.api.get(params.t, params.id),
  });
  private readonly overview = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.list(params) });
  private readonly categories = rxResource({
    params: () => this.ctx.tenantId(),
    stream: ({ params }) => this.catalog.categories(params).pipe(catchError(() => of([]))),
  });
  /** Already (being) sent: the group is history, no live count. */
  protected readonly sent = computed(() => ['SENDING', 'SENT', 'CANCELED'].includes(this.campaign()?.status ?? ''));
  /** Every confirmed subscriber. */
  protected readonly total = computed(() => this.overview.value()?.audience);
  private readonly group = rxResource({
    params: () => {
      const f = this.form();
      if (this.sent() || (this.campaignId() && !this.campaign()) || (f.audience === 'CATEGORY_BUYERS' && !f.audienceCategoryId)) return undefined;
      return { t: this.ctx.tenantId(), type: f.audience, cat: f.audienceCategoryId };
    },
    stream: ({ params }) => this.api.audienceCount(params.t, params.type, params.type === 'CATEGORY_BUYERS' ? params.cat : null).pipe(map((r) => r.count)),
  });
  /** Confirmed subscribers in the chosen group now; undefined while counting. */
  protected readonly audience = computed(() => {
    const f = this.form();
    if (f.audience === 'CATEGORY_BUYERS' && !f.audienceCategoryId) return 0;
    return this.group.value();
  });
  protected readonly audienceLabel = computed(() => subscribersLabel(this.audience() ?? 0));
  protected readonly audienceError = computed(() =>
    this.form().audience === 'CATEGORY_BUYERS' && !this.form().audienceCategoryId ? 'Wybierz kategorię.' : null);
  protected readonly audienceOptions: SelectOption[] = (Object.keys(AUDIENCE) as CampaignAudience[])
    .map((k) => ({ value: k, label: AUDIENCE[k].label, description: AUDIENCE[k].description }));
  protected readonly categoryOptions = computed<SelectOption[]>(() =>
    (this.categories.value() ?? []).map((c) => ({ value: c.id, label: `${'— '.repeat(c.depth)}${c.name}` })));
  protected readonly groupName = computed(() => {
    const f = this.form();
    if (f.audience !== 'CATEGORY_BUYERS') return AUDIENCE[f.audience].label.toLowerCase();
    const cat = (this.categories.value() ?? []).find((c) => c.id === f.audienceCategoryId);
    return `kupili z kategorii ${cat ? '„' + cat.name + '”' : ''}`.trim();
  });

  protected readonly campaign = signal<Campaign | null>(null);
  protected readonly form = signal<Form>(EMPTY);
  private readonly saved = signal<Form>(EMPTY);
  protected readonly saving = signal(false);
  protected readonly busy = signal(false);
  protected readonly uploading = signal(false);
  protected readonly dragging = signal(false);
  protected readonly confirming = signal(false);
  protected readonly deleting = signal(false);
  /** A new campaign starts with the template picker until one is chosen or something is typed. */
  private readonly started = signal(false);
  protected readonly choosingTemplate = computed(() =>
    !this.campaignId() && !this.campaign() && !this.started() && !this.locked() && JSON.stringify(this.form()) === JSON.stringify(EMPTY));
  protected readonly testTo = signal('');
  protected readonly myEmail = computed(() => this.session.user()?.email ?? '');
  protected readonly testError = computed(() => {
    const list = testAddresses(this.testTo());
    if (list.length > MAX_TEST) return `Najwyżej ${MAX_TEST} adresy naraz.`;
    const bad = list.find((a) => !EMAIL.test(a));
    return bad ? `„${bad}” nie wygląda na adres e-mail.` : null;
  });
  protected readonly linking = signal(false);
  protected readonly linkTarget = signal<string>('/');
  protected linkText = '';
  protected linkUrl = '';
  private selection: [number, number] = [0, 0];
  protected readonly device = signal<'desktop' | 'phone'>('desktop');
  protected readonly when = signal<'now' | 'later'>('now');
  protected readonly schedule = signal({ date: toWarsaw(new Date(Date.now() + 86_400_000)).date, time: '09:00' });
  protected photoAlt = '';
  private readonly customTarget = signal(false);
  private readonly products = signal<Record<string, ProductInfo | null>>({});
  private readonly requested = new Set<string>();

  protected readonly whenOptions = [{ value: 'now' as const, label: 'Od razu' }, { value: 'later' as const, label: 'Zaplanuj' }];
  protected readonly today = toWarsaw(new Date()).date;
  protected readonly quickPicks = [
    { label: 'Jutro, 9:00', days: 1, time: '09:00' }, { label: 'Jutro, 18:00', days: 1, time: '18:00' }, { label: 'Za tydzień, 9:00', days: 7, time: '09:00' },
  ];

  protected readonly listLink = computed(() => ['/sklep', this.ctx.tenantId(), 'newsletter', 'kampanie']);
  protected readonly storeName = computed(() => this.ctx.store()?.name ?? 'Twój sklep');
  protected readonly initial = computed(() => (this.storeName().trim()[0] ?? 'S').toUpperCase());
  protected readonly locked = computed(() => !this.canWrite || (!!this.campaign() && this.campaign()!.status !== 'DRAFT'));
  protected readonly dirty = computed(() => !this.locked() && JSON.stringify(this.form()) !== JSON.stringify(this.saved()));
  protected readonly urlError = computed(() => {
    const u = this.form().buttonUrl.trim();
    if (!u) return this.form().buttonLabel.trim() ? 'Wybierz, dokąd prowadzi przycisk, albo usuń jego tekst.' : null;
    if (!(u.startsWith('/') && !u.startsWith('//')) && !u.toLowerCase().startsWith('https://')) return 'Adres musi zaczynać się od / albo https://';
    return this.form().buttonLabel.trim() ? null : 'Wpisz tekst przycisku albo wybierz „Bez przycisku”.';
  });
  protected readonly linkError = computed(() => bodyLinkError(this.form().body));
  protected readonly valid = computed(() =>
    !!this.form().subject.trim() && !!this.form().body.trim() && !this.urlError() && !this.linkError() && !this.audienceError());
  /** Spots of a template still to fill in: the campaign is not sent with them. */
  protected readonly blanks = computed(() => {
    const f = this.form();
    return placeholders(f.subject, f.preheader, f.heading, f.body, f.buttonLabel);
  });
  protected readonly canSend = computed(() =>
    !!this.campaign() && !this.dirty() && !this.busy() && !!this.audience() && !this.blanks() && this.ctx.hasFeature('marketing.tools') && this.valid());
  protected readonly preview = computed(() => formatted(this.form().body || 'Treść wiadomości…'));
  protected readonly words = computed(() => plain(this.form().body).split(/\s+/).filter((w) => /\p{L}|\d/u.test(w)).length);
  protected readonly inboxSnippet = computed(() => {
    const f = this.form();
    return f.preheader.trim() || plain([f.heading, f.body].filter(Boolean).join(' ')).replace(/\s+/g, ' ').slice(0, 120) || 'zajawka wiadomości';
  });
  protected readonly inboxTime = computed(() => {
    const c = this.campaign();
    if (this.when() === 'later' && !this.scheduleError()) return this.schedule().time;
    return c?.scheduledAt ? toWarsaw(c.scheduledAt).time : toWarsaw(new Date()).time;
  });

  /** Where the button leads: the store's main pages and its categories, or an address typed by hand. */
  protected readonly targetOptions = computed<SelectOption[]>(() => [
    { value: '', label: 'Bez przycisku' },
    { value: '/', label: 'Strona główna sklepu' },
    { value: '/produkty', label: 'Wszystkie produkty' },
    { value: '/produkty?promocje=tak', label: 'Produkty w promocji' },
    ...(this.categories.value() ?? []).filter((c) => c.visible).map((c) => ({
      value: '/kategoria/' + encodeURIComponent(c.slug), label: `${'— '.repeat(c.depth)}${c.name}`, description: 'Kategoria',
    })),
    { value: CUSTOM, label: 'Inny adres…', description: 'Strona sklepu albo adres https://' },
  ]);
  protected readonly linkOptions = computed(() => this.targetOptions().filter((o) => o.value !== ''));
  protected readonly target = computed(() => {
    const url = this.form().buttonUrl.trim();
    if (this.customTarget()) return CUSTOM;
    if (!url && !this.form().buttonLabel.trim()) return '';
    return this.targetOptions().some((o) => o.value === url && o.value !== CUSTOM && o.value !== '') ? url : CUSTOM;
  });

  protected readonly picked = computed<PickedProduct[]>(() => {
    const info = this.products();
    return this.form().productIds.map((id) => {
      const p = info[id];
      return { id, name: p ? (p.active ? p.name : `${p.name} (nieaktywny)`) : p === null ? 'Produkt niedostępny' : 'Wczytywanie…',
        priceMinor: p?.priceMinor, thumbnailUrl: p?.thumbnailUrl ?? null };
    });
  });
  protected readonly inactive = computed(() => {
    const info = this.products();
    return this.form().productIds.map((id) => info[id]).filter((p): p is ProductInfo => !!p && !p.active).map((p) => p.name);
  });
  protected readonly previewProducts = computed(() => {
    const info = this.products();
    return this.form().productIds.flatMap((id) => {
      const p = info[id];
      if (!p || !p.active) return [];
      const price = p.priceMinor === undefined ? '' : (p.maxPriceMinor !== undefined && p.maxPriceMinor > p.priceMinor ? 'od ' : '') + formatMoney(p.priceMinor);
      return [{ id, name: p.name, price, thumbnailUrl: p.thumbnailUrl }];
    });
  });

  protected readonly scheduledAt = computed(() => fromWarsaw(this.schedule().date, this.schedule().time));
  protected readonly scheduleError = computed(() => {
    const at = this.scheduledAt();
    if (!at) return 'Wybierz dzień i godzinę.';
    if (at.getTime() < Date.now() + 5 * 60_000) return 'Wybierz czas co najmniej 5 minut od teraz.';
    if (at.getTime() > Date.now() + 365 * 86_400_000) return 'Wysyłkę można zaplanować najwyżej rok naprzód.';
    return null;
  });

  constructor() {
    effect(() => {
      const c = this.loaded.value();
      if (c) this.apply(c);
    });
    // While the campaign goes out, progress and first clicks show up without reloading the page
    effect((onCleanup) => {
      const c = this.campaign();
      if (c?.status !== 'SENDING') return;
      const timer = setInterval(() => {
        this.api.get(this.ctx.tenantId(), c.id).subscribe({ next: (fresh) => this.refresh(fresh), error: () => undefined });
      }, 5000);
      onCleanup(() => clearInterval(timer));
    });
    effect(() => {
      const ids = this.form().productIds;
      untracked(() => ids.forEach((id) => this.loadProduct(id)));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected set(key: 'subject' | 'preheader' | 'heading' | 'body' | 'buttonLabel' | 'buttonUrl', value: string): void {
    this.form.update((f) => ({ ...f, [key]: value }));
  }

  protected setAudience(value: string | null): void {
    const audience = (value ?? 'ALL') as CampaignAudience;
    this.form.update((f) => ({ ...f, audience, audienceCategoryId: audience === 'CATEGORY_BUYERS' ? f.audienceCategoryId : null }));
  }

  protected setAudienceCategory(value: string | null): void {
    this.form.update((f) => ({ ...f, audienceCategoryId: value }));
  }

  protected useTemplate(t: CampaignTemplate): void {
    this.started.set(true);
    if (t.key === 'blank') return;
    this.form.update((f) => ({ ...f, subject: t.subject, heading: t.heading, body: t.body, buttonLabel: t.buttonLabel, buttonUrl: t.buttonUrl }));
    this.customTarget.set(false);
    setTimeout(() => document.getElementById('c-subject')?.focus());
  }

  // ------------------------------------------------------------------------------------------------ formatting

  /** Wraps the selection in **…**, or inserts a bold word to overwrite. */
  protected bold(area: HTMLTextAreaElement): void {
    if (this.locked()) return;
    const { selectionStart: a, selectionEnd: b, value } = area;
    const picked = value.slice(a, b);
    // spaces around the selection stay outside the markers, or the bold would not apply
    const lead = picked.trim() ? picked.match(/^\s*/)![0] : '';
    const trail = picked.trim() ? picked.match(/\s*$/)![0] : '';
    const text = picked.trim() || 'pogrubienie';
    const start = a + lead.length + 2;
    this.replace(area, a, b, `${lead}**${text}**${trail}`, start, start + text.length);
  }

  protected startLink(area: HTMLTextAreaElement): void {
    if (this.locked()) return;
    if (this.linking()) {
      this.linking.set(false);
      return;
    }
    this.selection = [area.selectionStart, area.selectionEnd];
    this.linkText = area.value.slice(area.selectionStart, area.selectionEnd).replace(/\s+/g, ' ').trim();
    this.linkUrl = '';
    this.linkTarget.set('/produkty');
    this.linking.set(true);
    setTimeout(() => document.getElementById('l-text')?.focus());
  }

  protected insertLink(area: HTMLTextAreaElement): void {
    const url = (this.linkTarget() === CUSTOM ? this.linkUrl : this.linkTarget()).trim();
    const text = this.linkText.replace(/[[\]\n]/g, ' ').trim();
    if (!text) {
      this.toast.error('Wpisz tekst linku.');
      return;
    }
    if (!validLink(url) || /[\s)]/.test(url)) {
      this.toast.error('Adres musi zaczynać się od / albo https:// i nie może mieć spacji.');
      return;
    }
    const [a, b] = this.selection;
    const before = this.form().body.slice(0, a);
    const md = `${before && !/\s$/.test(before) ? ' ' : ''}[${text}](${url})`;
    this.replace(area, a, b, md, a + md.length, a + md.length);
    this.linking.set(false);
  }

  private replace(area: HTMLTextAreaElement, a: number, b: number, insert: string, selA: number, selB: number): void {
    const body = this.form().body;
    this.set('body', body.slice(0, a) + insert + body.slice(b));
    setTimeout(() => {
      area.focus();
      area.setSelectionRange(selA, selB);
    });
  }

  protected setTarget(value: string): void {
    if (value === CUSTOM) {
      this.customTarget.set(true);
      if (this.targetOptions().some((o) => o.value === this.form().buttonUrl)) this.set('buttonUrl', '');
      setTimeout(() => document.getElementById('c-url')?.focus());
      return;
    }
    this.customTarget.set(false);
    this.form.update((f) => ({
      ...f, buttonUrl: value,
      buttonLabel: value ? f.buttonLabel || (value === '/produkty?promocje=tak' ? 'Zobacz promocje' : 'Przejdź do sklepu') : '',
    }));
  }

  protected setProducts(list: PickedProduct[]): void {
    if (list.length > MAX_PRODUCTS) {
      this.toast.error(`W wiadomości zmieszczą się najwyżej ${MAX_PRODUCTS} produkty.`);
      return;
    }
    this.form.update((f) => ({ ...f, productIds: list.map((p) => p.id) }));
  }

  private loadProduct(id: string): void {
    if (this.requested.has(id)) return;
    this.requested.add(id);
    this.catalog.product(this.ctx.tenantId(), id).subscribe({
      next: (p) => {
        const prices = p.variants.map((v) => v.priceMinor);
        this.products.update((m) => ({ ...m, [id]: {
          name: p.name, priceMinor: prices.length ? Math.min(...prices) : undefined, maxPriceMinor: prices.length ? Math.max(...prices) : undefined,
          thumbnailUrl: p.images[0]?.urls['w400'] ?? null, active: p.status === 'ACTIVE',
        } }));
      },
      error: () => this.products.update((m) => ({ ...m, [id]: null })),
    });
  }

  protected setSchedule(key: 'date' | 'time', value: string): void {
    this.schedule.update((s) => ({ ...s, [key]: value }));
  }

  protected pick(days: number, time: string): void {
    this.schedule.set({ date: toWarsaw(new Date(Date.now() + days * 86_400_000)).date, time });
  }

  protected scheduleSummary(): string {
    const at = this.scheduledAt();
    return at ? `${WHEN.format(at)} (${timeLeft(at.getTime() - Date.now())})` : '';
  }

  protected whenLabel(iso: string): string {
    return WHEN.format(new Date(iso));
  }

  protected left(iso: string): string {
    return timeLeft(Date.parse(iso) - Date.now());
  }

  protected discard(): void {
    this.form.set(this.saved());
    this.customTarget.set(false);
  }

  private apply(c: Campaign): void {
    this.campaign.set(c);
    this.form.set(toForm(c));
    this.saved.set(toForm(c));
    this.photoAlt = c.image?.alt ?? '';
    if (c.scheduledAt) this.schedule.set(toWarsaw(c.scheduledAt));
  }

  /** Applies a server change to the image or status without dropping edits that are not saved yet. */
  private refresh(c: Campaign): void {
    const pending = this.dirty() ? this.form() : null;
    this.apply(c);
    if (pending) this.form.set(pending);
  }

  private input(): CampaignInput {
    const f = this.form();
    const opt = (s: string) => s.trim() || null;
    return { subject: f.subject.trim(), preheader: opt(f.preheader), heading: opt(f.heading), body: f.body, buttonLabel: opt(f.buttonLabel),
      buttonUrl: opt(f.buttonUrl), productIds: f.productIds, audience: f.audience,
      audienceCategoryId: f.audience === 'CATEGORY_BUYERS' ? f.audienceCategoryId : null, version: this.campaign()?.version ?? 0 };
  }

  protected async save(): Promise<void> {
    if (!this.valid() || this.saving() || this.locked()) return;
    this.saving.set(true);
    try {
      const existing = this.campaign();
      const c = await firstValueFrom(existing ? this.api.update(this.ctx.tenantId(), existing.id, this.input()) : this.api.create(this.ctx.tenantId(), this.input()));
      this.apply(c);
      this.customTarget.set(false);
      this.toast.success('Zapisano szkic.');
      // Only the address changes: navigating would recreate this page and drop work in progress (a photo being uploaded)
      if (!existing) this.location.replaceState(this.router.serializeUrl(this.router.createUrlTree(['/sklep', this.ctx.tenantId(), 'newsletter', 'kampanie', c.id])));
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }

  // ------------------------------------------------------------------------------------------------ main photo

  protected pickedFile(e: Event): void {
    const el = e.target as HTMLInputElement;
    const file = el.files?.[0];
    el.value = '';
    if (file) void this.upload(file);
  }

  protected dropPhoto(e: DragEvent): void {
    e.preventDefault();
    this.dragging.set(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && !this.locked()) void this.upload(file);
  }

  private async upload(file: File): Promise<void> {
    if (!TYPES.includes(file.type)) {
      this.toast.error('Wybierz zdjęcie JPG lub PNG.');
      return;
    }
    if (file.size > MAX_FILE) {
      this.toast.error('Zdjęcie jest większe niż 10 MB — zmniejsz je i spróbuj ponownie.');
      return;
    }
    let c = this.campaign();
    if (!c) {
      if (!this.valid()) {
        this.toast.error('Uzupełnij temat i tekst — zapiszemy szkic i dodamy zdjęcie.');
        return;
      }
      await this.save();
      c = this.campaign();
      if (!c) return;
    }
    this.uploading.set(true);
    try {
      this.refresh(await firstValueFrom(this.api.uploadImage(this.ctx.tenantId(), c.id, file, this.photoAlt.trim() || null)));
      setTimeout(() => document.getElementById('c-alt')?.focus());
    } catch (err) {
      this.toast.error(ApiError.from(err).message);
    } finally {
      this.uploading.set(false);
    }
  }

  protected async savePhotoAlt(): Promise<void> {
    const c = this.campaign();
    if (!c?.image || this.locked() || (c.image.alt ?? '') === this.photoAlt.trim()) return;
    try {
      this.refresh(await firstValueFrom(this.api.describeImage(this.ctx.tenantId(), c.id, this.photoAlt.trim())));
    } catch (err) {
      this.toast.error(ApiError.from(err).message);
    }
  }

  protected async removePhoto(): Promise<void> {
    const c = this.campaign();
    if (!c) return;
    this.busy.set(true);
    try {
      this.refresh(await firstValueFrom(this.api.removeImage(this.ctx.tenantId(), c.id)));
    } catch (err) {
      this.toast.error(ApiError.from(err).message);
    } finally {
      this.busy.set(false);
    }
  }

  // ------------------------------------------------------------------------------------------------ sending

  /** A link in two parts: the page (`/produkty?…`) and the site it is on. */
  protected linkParts(url: string): { page: string; site: string } {
    try {
      const u = new URL(url);
      return { page: u.pathname + u.search + u.hash, site: u.host };
    } catch {
      return { page: url, site: '' };
    }
  }

  protected percent(part: number, of: number): string {
    return of ? `${new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 }).format((100 * part) / of)}%` : '';
  }

  protected async duplicate(): Promise<void> {
    const c = this.campaign();
    if (!c) return;
    if (this.dirty() && !confirm('Kopia powstanie z ostatnio zapisanej wersji — niezapisane zmiany nie trafią do kopii. Kontynuować?')) return;
    this.busy.set(true);
    try {
      const copy = await firstValueFrom(this.api.duplicate(this.ctx.tenantId(), c.id));
      this.toast.success('Utworzono kopię kampanii.');
      this.saved.set(this.form());
      await this.router.navigate(['/sklep', this.ctx.tenantId(), 'newsletter', 'kampanie', copy.id]);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const c = this.campaign();
    if (!c) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.delete(this.ctx.tenantId(), c.id));
      this.saved.set(this.form());
      this.deleting.set(false);
      this.toast.success('Usunięto kampanię.');
      await this.router.navigate(this.listLink());
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async test(): Promise<void> {
    const c = this.campaign();
    if (!c || this.testError() || this.dirty() || this.busy()) return;
    this.busy.set(true);
    try {
      const r = await firstValueFrom(this.api.sendTest(this.ctx.tenantId(), c.id, testAddresses(this.testTo())));
      this.toast.success(`Wysłano test na ${r.sentTo}.`);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async send(): Promise<void> {
    await this.run((c) => this.api.send(this.ctx.tenantId(), c.id, c.version), 'Kampania jest wysyłana.');
  }

  protected async scheduleSend(): Promise<void> {
    const at = this.scheduledAt();
    if (!at || this.scheduleError()) return;
    await this.run((c) => this.api.schedule(this.ctx.tenantId(), c.id, at.toISOString(), c.version), 'Zaplanowano wysyłkę.');
  }

  protected async unschedule(): Promise<void> {
    await this.run((c) => this.api.unschedule(this.ctx.tenantId(), c.id), 'Kampania wróciła do szkiców.');
    this.when.set('later');
  }

  protected async cancel(): Promise<void> {
    await this.run((c) => this.api.cancel(this.ctx.tenantId(), c.id), 'Zatrzymano wysyłkę.');
  }

  private async run(call: (c: Campaign) => Observable<Campaign>, done: string): Promise<void> {
    const c = this.campaign();
    if (!c) return;
    this.busy.set(true);
    try {
      this.apply(await firstValueFrom(call(c)));
      this.toast.success(done);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
      this.confirming.set(false);
    }
  }
}
