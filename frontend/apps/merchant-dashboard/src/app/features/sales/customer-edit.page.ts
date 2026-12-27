import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, MessagesApi, OrdersApi } from '@shopivo/api-client';
import { CONSENT_SOURCE_LABELS, Customer, CustomerAddress, CustomerInput, ORDER_STATUS_LABELS } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, EditHeaderComponent, HasUnsavedChanges, UnsavedBarComponent, ButtonComponent, DatePipe, FieldComponent, LoadingComponent, MoneyPipe, SelectComponent,
  SelectOption, ToastService, DialogComponent, downloadBlob, formatMoney, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom, of } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { ORDER_TONE } from './order-tones';
import { COUNTRY_CODES, countryName, customerName } from './customer-format';

interface Form {
  firstName: string; lastName: string; email: string; phone: string; acceptsMarketing: boolean; note: string; tags: string[];
  hasAddress: boolean; company: string; line1: string; line2: string; postalCode: string; city: string; countryCode: string;
}

const EMPTY: Form = {
  firstName: '', lastName: '', email: '', phone: '', acceptsMarketing: false, note: '', tags: [],
  hasAddress: false, company: '', line1: '', line2: '', postalCode: '', city: '', countryCode: 'PL',
};

/** Add (`klienci/nowy`) or edit (`klienci/:customerId`) a customer — profile, consent, default address, notes, tags, orders. */
@Component({
  selector: 'sv-customer-edit-page',
  imports: [FormsModule, RouterLink, LucideDynamicIcon, EditHeaderComponent, UnsavedBarComponent, BadgeComponent, AlertComponent, FieldComponent,
    LoadingComponent, SelectComponent, ButtonComponent, DialogComponent, DatePipe, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (customerId() && customer.isLoading() && !customer.value()) {
      <sv-loading class="mt-2" variant="detail" />
    } @else if (customerId() && customer.error()) {
      <sv-alert tone="error" class="mt-6">Nie znaleziono klienta.</sv-alert>
    } @else {
      <sv-unsaved-bar [dirty]="canWrite && dirty()" [saving]="saving()" [label]="customerId() ? 'Niezapisane zmiany' : 'Nowy klient — niezapisany'"
        [saveLabel]="customerId() ? 'Zapisz' : 'Dodaj klienta'" (save)="save()" (discard)="discard()" />
      <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'klienci']" parent="Klienci" icon="users" [title]="heading()">
        @if (current(); as c) {
          @if (c.accountCreatedAt) {<sv-badge edit-badge tone="info">Konto w sklepie</sv-badge>}
          @if (c.acceptsMarketing) {<sv-badge edit-badge tone="success">Zasubskrybowano</sv-badge>}
        }
      </sv-edit-header>
      @if (current(); as c) {
        <p class="mt-1 text-[13.5px] text-ink-soft">{{ location(c) || 'Brak adresu' }} · klient od {{ c.createdAt | svDate: 'date' }}</p>
      }
      @if (!canWrite) {<sv-alert class="mt-4">Twoja rola pozwala tylko na podgląd danych klienta.</sv-alert>}
      @if (error(); as e) {<sv-alert tone="error" class="mt-5">{{ e }}</sv-alert>}

      <form id="customer-form" class="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]" (ngSubmit)="save()" (input)="touch()" (change)="touch()" novalidate>
        <div class="min-w-0 space-y-5">
          @if (current(); as c) {
            <section class="sv-card grid grid-cols-3 divide-x divide-line p-0" aria-label="Podsumowanie">
              <div class="px-5 py-4"><p class="text-[12.5px] text-ink-muted">Wydana kwota</p><p class="mt-1 text-[18px] font-semibold tabular-nums text-ink">{{ c.totalSpentMinor | svMoney }}</p></div>
              <div class="px-5 py-4"><p class="text-[12.5px] text-ink-muted">Zamówienia</p><p class="mt-1 text-[18px] font-semibold tabular-nums text-ink">{{ c.ordersCount }}</p></div>
              <div class="px-5 py-4"><p class="text-[12.5px] text-ink-muted">Ostatnie zamówienie</p>
                <p class="mt-1 text-[15px] font-medium text-ink">@if (c.lastOrderAt) {<time [attr.datetime]="c.lastOrderAt" [title]="c.lastOrderAt | svDate">{{ c.lastOrderAt | svDate: 'relative' }}</time>} @else {—}</p></div>
            </section>
            <nav class="-mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px]" aria-label="Powiązane">
              <a class="inline-flex items-center gap-1.5 text-ink-soft hover:text-primary-strong" [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia']" [queryParams]="{ szukaj: c.email }"><svg [lucideIcon]="icons.orders" [size]="14" />Wszystkie zamówienia</a>
              <a class="inline-flex items-center gap-1.5 text-ink-soft hover:text-primary-strong" [routerLink]="['/sklep', ctx.tenantId(), 'wiadomosci']" [queryParams]="{ szukaj: c.email }"><svg [lucideIcon]="icons.inbox" [size]="14" />Wiadomości od klienta</a>
              <a class="inline-flex items-center gap-1.5 text-ink-soft hover:text-primary-strong" [href]="'mailto:' + c.email"><svg [lucideIcon]="icons.mail" [size]="14" />Napisz e-mail</a>
            </nav>
          }

          <section aria-labelledby="c-overview">
            <h2 id="c-overview" class="mb-2.5 text-[14.5px] font-semibold text-ink">Przegląd klienta</h2>
            <div class="sv-card overflow-hidden p-0">
              <div class="grid gap-4 p-5 md:grid-cols-2">
                <sv-field label="Imię" for="c-first"><input id="c-first" name="firstName" class="sv-input" maxlength="100" autocomplete="off" [(ngModel)]="form.firstName" [disabled]="!canWrite" /></sv-field>
                <sv-field label="Nazwisko" for="c-last"><input id="c-last" name="lastName" class="sv-input" maxlength="100" autocomplete="off" [(ngModel)]="form.lastName" [disabled]="!canWrite" /></sv-field>
                <sv-field class="md:col-span-2" label="E-mail" for="c-email" [error]="emailError()"
                  [hint]="emailLocked() ? 'Adres jest loginem klienta do konta w sklepie — zmienić go może tylko klient.' : undefined">
                  <input id="c-email" name="email" type="email" class="sv-input" maxlength="320" autocomplete="off" [(ngModel)]="form.email"
                    [disabled]="!canWrite || emailLocked()" [attr.aria-invalid]="!!emailError()" />
                </sv-field>
                <sv-field class="md:col-span-2" label="Numer telefonu" for="c-phone" [optional]="true">
                  <input id="c-phone" name="phone" type="tel" class="sv-input" maxlength="30" placeholder="+48 600 000 000" autocomplete="off" [(ngModel)]="form.phone" [disabled]="!canWrite" />
                </sv-field>
                <label class="flex items-start gap-2.5 text-[13.5px] text-ink md:col-span-2">
                  <input type="checkbox" name="acceptsMarketing" class="sv-checkbox mt-0.5" [(ngModel)]="form.acceptsMarketing" [disabled]="!canWrite" />
                  Klient wyraził zgodę na otrzymywanie e-maili marketingowych.
                </label>
              </div>
              <p class="border-t border-line bg-canvas px-5 py-3 text-[12.5px] text-ink-soft">
                @if (current()?.acceptsMarketing && current()!.marketingConsentAt) {
                  Zgoda z {{ current()!.marketingConsentAt | svDate: 'date' }}@if (current()!.marketingConsentSource; as src) { ({{ sourceLabels[src] }})}.
                  Odznaczenie pola wycofa zgodę.
                } @else {
                  Zanim zapiszesz klienta do subskrypcji e-maili marketingowych, poproś go o zgodę. Zapisujemy datę i źródło zgody.
                }
              </p>
            </div>
          </section>

          <section aria-labelledby="c-address">
            <h2 id="c-address" class="text-[14.5px] font-semibold text-ink">Adres domyślny</h2>
            <p class="mb-2.5 mt-0.5 text-[13px] text-ink-soft">Główny adres tego klienta. Przy pierwszym zamówieniu uzupełniamy go adresem dostawy.</p>
            @if (form.hasAddress) {
              <div class="sv-card grid gap-4 p-5 md:grid-cols-2">
                <sv-field class="md:col-span-2" label="Firma" for="a-company" [optional]="true"><input id="a-company" name="company" class="sv-input" maxlength="200" [(ngModel)]="form.company" [disabled]="!canWrite" /></sv-field>
                <sv-field class="md:col-span-2" label="Ulica i numer" for="a-line1"><input id="a-line1" name="line1" class="sv-input" maxlength="200" [(ngModel)]="form.line1" [disabled]="!canWrite" /></sv-field>
                <sv-field class="md:col-span-2" label="Mieszkanie, piętro itp." for="a-line2" [optional]="true"><input id="a-line2" name="line2" class="sv-input" maxlength="200" [(ngModel)]="form.line2" [disabled]="!canWrite" /></sv-field>
                <sv-field label="Kod pocztowy" for="a-postal"><input id="a-postal" name="postalCode" class="sv-input" maxlength="20" placeholder="00-000" [(ngModel)]="form.postalCode" [disabled]="!canWrite" /></sv-field>
                <sv-field label="Miejscowość" for="a-city"><input id="a-city" name="city" class="sv-input" maxlength="100" [(ngModel)]="form.city" [disabled]="!canWrite" /></sv-field>
                <sv-field label="Kraj" for="a-country">
                  <sv-select inputId="a-country" [options]="countries" [value]="form.countryCode" (valueChange)="form.countryCode = $event || 'PL'; touch()" ariaLabel="Kraj" [disabled]="!canWrite" />
                </sv-field>
                @if (canWrite) {
                  <div class="flex items-end justify-end"><button type="button" class="h-9 text-[13px] text-ink-muted hover:text-danger-ink" (click)="form.hasAddress = false; touch()">Usuń adres</button></div>
                }
              </div>
            } @else {
              <div class="sv-card p-2">
                <button type="button" class="settings-item w-full rounded-[10px]" [disabled]="!canWrite" (click)="form.hasAddress = true; touch()">
                  <svg [lucideIcon]="icons.plus" [size]="17" class="text-ink-soft" /><span class="flex-1 text-left">Dodaj adres</span>
                  <svg [lucideIcon]="icons.chevronRight" [size]="16" class="text-ink-muted" />
                </button>
              </div>
            }
          </section>

          @if (current()) {
            <section aria-labelledby="c-orders">
              <h2 id="c-orders" class="mb-2.5 text-[14.5px] font-semibold text-ink">Zamówienia</h2>
              <div class="sv-card p-0">
                @if (orders.isLoading() && !orders.value()) {<sv-loading variant="table" [rows]="3" />}
                @else {
                  <ul class="divide-y divide-line">
                    @for (o of orders.value()?.items; track o.id) {
                      <li>
                        <a class="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-[13.5px] hover:bg-hover" [routerLink]="['/sklep', ctx.tenantId(), 'zamowienia', o.id]">
                          <span class="font-medium text-ink">#{{ o.number }}</span>
                          <span class="text-ink-muted">{{ o.createdAt | svDate: 'date' }}</span>
                          <sv-badge [tone]="orderTone[o.status]">{{ statusLabels[o.status] }}</sv-badge>
                          <span class="ml-auto tabular-nums text-ink">{{ o.totalMinor | svMoney }}</span>
                        </a>
                      </li>
                    } @empty {
                      <li class="px-5 py-6 text-center text-[13px] text-ink-muted">Ten klient nie złożył jeszcze zamówienia.</li>
                    }
                  </ul>
                }
              </div>
            </section>

            <section aria-labelledby="c-activity">
              <h2 id="c-activity" class="mb-2.5 text-[14.5px] font-semibold text-ink">Aktywność</h2>
              <div class="sv-card px-5 py-4">
                @if ((orders.isLoading() && !orders.value()) || (messages.isLoading() && !messages.value())) {<sv-loading [rows]="3" />}
                @else {
                  <ol class="relative space-y-3.5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line">
                    @for (e of activity(); track e.key) {
                      <li class="relative flex gap-3.5 text-[13px]">
                        <span class="relative z-[1] mt-1.5 size-[11px] shrink-0 rounded-full ring-4 ring-card" [class]="e.dot" aria-hidden="true"></span>
                        <div class="min-w-0 flex-1">
                          @if (e.link) {<a class="text-ink hover:text-primary-strong" [routerLink]="e.link" [queryParams]="e.query ?? null">{{ e.text }}</a>}
                          @else {<p class="text-ink">{{ e.text }}</p>}
                          <p class="mt-0.5 text-[12px] text-ink-muted"><time [attr.datetime]="e.at" [title]="e.at | svDate">{{ e.at | svDate: 'relative' }}</time>@if (e.detail) { · {{ e.detail }}}</p>
                        </div>
                      </li>
                    }
                  </ol>
                  @if (activityMore()) {<p class="mt-3 text-[12px] text-ink-muted">Pokazujemy 12 ostatnich zdarzeń.</p>}
                }
              </div>
            </section>
          }
        </div>

        <aside class="space-y-5">
          <section class="sv-card p-5" aria-labelledby="c-notes">
            <h2 id="c-notes" class="text-[14px] font-semibold text-ink">Notatki</h2>
            <p class="mt-0.5 text-[12.5px] text-ink-muted">Prywatne — widzi je tylko Twój zespół.</p>
            <textarea name="note" class="sv-input mt-3 min-h-24 py-2.5" maxlength="2000" aria-labelledby="c-notes" [(ngModel)]="form.note" [disabled]="!canWrite"></textarea>
          </section>

          <section class="sv-card p-5" aria-labelledby="c-tags">
            <h2 id="c-tags" class="text-[14px] font-semibold text-ink">Tagi</h2>
            <p class="mt-0.5 text-[12.5px] text-ink-muted">Np. VIP, hurt — do wyszukiwania i filtrowania.</p>
            @if (form.tags.length) {
              <ul class="mt-3 flex flex-wrap gap-1.5">
                @for (t of form.tags; track t) {
                  <li class="sv-chip !text-[12px]">{{ t }}
                    @if (canWrite) {
                      <button type="button" class="-mr-0.5 rounded-full p-0.5 text-ink-muted hover:bg-black/10 hover:text-ink" [attr.aria-label]="'Usuń tag ' + t" (click)="removeTag(t)">
                        <svg [lucideIcon]="icons.close" [size]="11" /></button>
                    }
                  </li>
                }
              </ul>
            }
            @if (canWrite && form.tags.length < 20) {
              <input class="sv-input mt-3" name="newTag" maxlength="40" list="customer-tag-list" placeholder="Dodaj tag i naciśnij Enter" aria-label="Nowy tag"
                [(ngModel)]="newTag" (keydown.enter)="$event.preventDefault(); addTag()" (keydown)="onTagKey($event)" (blur)="addTag()" />
              <datalist id="customer-tag-list">@for (t of tagSuggestions(); track t) {<option [value]="t"></option>}</datalist>
            }
          </section>

          @if (current() && canWrite) {
            <section class="sv-card p-5" aria-labelledby="c-privacy">
              <h2 id="c-privacy" class="flex items-center gap-2 text-[14px] font-semibold text-ink"><svg [lucideIcon]="icons.shield" [size]="15" class="text-ink-muted" />Dane osobowe (RODO)</h2>
              <p class="mt-0.5 text-[12.5px] text-ink-muted">Gdy klient poprosi o kopię swoich danych albo o ich usunięcie.</p>
              <div class="mt-3 flex flex-col gap-2">
                <button sv-button variant="secondary" type="button" class="w-full" [loading]="exporting()" (click)="exportData()">
                  <svg [lucideIcon]="icons.download" [size]="15" />Pobierz dane klienta</button>
                <button sv-button variant="ghost" type="button" class="w-full !text-danger" (click)="openErase()">
                  <svg [lucideIcon]="icons.trash" [size]="15" />Usuń dane klienta</button>
              </div>
            </section>
          }
        </aside>
      </form>

      <sv-dialog heading="Usunąć dane klienta?" [open]="eraseOpen()" [width]="480" (closed)="eraseOpen.set(false)">
        @if (current(); as c) {
          <form id="erase-form" class="space-y-4 pb-1 text-[13.5px] text-ink-soft" (ngSubmit)="erase()">
            <p>Usuniemy dane osobowe klienta <strong class="text-ink">{{ heading() }}</strong> z Twojego sklepu:</p>
            <ul class="list-disc space-y-1 pl-5">
              <li>profil klienta, notatki i tagi,</li>
              <li>konto w sklepie z adresami i ulubionymi,</li>
              <li>zapis do newslettera i historię wysyłek,</li>
              <li>wiadomości z formularza kontaktowego,</li>
              <li>adres e-mail z porzuconych koszyków.</li>
            </ul>
            <p>Podpis pod opiniami zmieni się na „Klient sklepu”. <strong class="text-ink">Zamówienia, faktury i zwroty zostaną</strong> — to dokumenty sprzedaży, które sklep musi przechowywać.</p>
            <p>Tej operacji nie można cofnąć. Zanim usuniesz dane, możesz je pobrać.</p>
            <sv-field for="erase-email" label="Wpisz adres e-mail klienta, aby potwierdzić" [error]="eraseError()">
              <input id="erase-email" class="sv-input" name="confirmEmail" type="email" autocomplete="off" [placeholder]="c.email" [(ngModel)]="confirmEmail" />
            </sv-field>
          </form>
        }
        <ng-container dialog-actions>
          <button sv-button variant="secondary" type="button" (click)="eraseOpen.set(false)">Anuluj</button>
          <button sv-button variant="danger" type="submit" form="erase-form" [loading]="erasing()" [disabled]="!confirmMatches()">Usuń dane</button>
        </ng-container>
      </sv-dialog>

    }
  `,
})
export class CustomerEditPage implements HasUnsavedChanges {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(OrdersApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly statusLabels = ORDER_STATUS_LABELS;
  protected readonly orderTone = ORDER_TONE;
  protected readonly sourceLabels = CONSENT_SOURCE_LABELS;
  protected readonly canWrite = this.ctx.can('CUSTOMERS_WRITE');
  protected readonly countries: SelectOption[] = COUNTRY_CODES.map((c) => ({ value: c, label: countryName(c) }));

  /** Route param; absent on `klienci/nowy`. */
  readonly customerId = input<string>();

  protected form: Form = { ...EMPTY, tags: [] };
  private snapshot = JSON.stringify(EMPTY);
  /** Bumped on every edit so `dirty()` re-evaluates (the form is a plain object bound with ngModel). */
  private readonly revision = signal(0);
  protected newTag = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly emailError = signal<string | null>(null);
  protected readonly current = signal<Customer | null>(null);

  protected readonly customer = rxResource({
    params: () => (this.customerId() ? { t: this.ctx.tenantId(), id: this.customerId()! } : undefined),
    stream: ({ params }) => this.api.customer(params.t, params.id),
  });
  protected readonly orders = rxResource({
    params: () => (this.current() ? { t: this.ctx.tenantId(), id: this.current()!.id } : undefined),
    stream: ({ params }) => this.api.orders(params.t, { customerId: params.id, page: 0, size: 20 }),
  });
  private readonly messagesApi = inject(MessagesApi);
  private readonly canMessagesRead = this.ctx.can('STORE_READ');
  /** Contact-form messages from this customer's address (the search is fuzzy, so the address is matched exactly here). */
  protected readonly messages = rxResource({
    params: () => (this.current() && this.canMessagesRead ? { t: this.ctx.tenantId(), email: this.current()!.email } : undefined),
    stream: ({ params }) => this.messagesApi.list(params.t, 'ALL', params.email, 0),
  });
  private readonly allActivity = computed(() => {
    const c = this.current();
    if (!c) return [];
    const t = this.ctx.tenantId();
    const out: { key: string; at: string; text: string; detail?: string; dot: string; link?: unknown[]; query?: Record<string, string> }[] = [
      { key: 'created', at: c.createdAt, text: 'Dodany do klientów sklepu', dot: 'bg-field-hover' },
    ];
    if (c.accountCreatedAt) out.push({ key: 'account', at: c.accountCreatedAt, text: 'Założył konto w sklepie', dot: 'bg-primary' });
    if (c.marketingConsentAt && c.acceptsMarketing) {
      out.push({ key: 'consent', at: c.marketingConsentAt, text: 'Zgoda na newsletter', detail: c.marketingConsentSource ? this.sourceLabels[c.marketingConsentSource] : undefined, dot: 'bg-violet' });
    }
    for (const o of this.orders.value()?.items ?? []) {
      out.push({ key: 'o' + o.id, at: o.createdAt, text: `Zamówienie #${o.number} · ${formatMoney(o.totalMinor, o.currency)}`, detail: this.statusLabels[o.status], dot: 'bg-success', link: ['/sklep', t, 'zamowienia', o.id] });
    }
    const email = c.email.toLowerCase();
    for (const m of this.messages.value()?.items ?? []) {
      if (m.email.toLowerCase() !== email) continue;
      out.push({ key: 'm' + m.id, at: m.createdAt, text: `Wiadomość: ${m.subject || m.preview}`, detail: m.repliedAt ? 'z odpowiedzią' : 'bez odpowiedzi', dot: 'bg-warning', link: ['/sklep', t, 'wiadomosci'], query: { szukaj: c.email } });
    }
    return out.sort((a, b) => b.at.localeCompare(a.at));
  });
  protected readonly activity = computed(() => this.allActivity().slice(0, 12));
  protected readonly activityMore = computed(() => this.allActivity().length > 12);
  private readonly allTags = rxResource({
    params: () => ({ t: this.ctx.tenantId() }),
    stream: ({ params }) => (this.canWrite ? this.api.customerTags(params.t) : of([])),
  });
  protected readonly tagSuggestions = computed(() => {
    this.revision();
    const have = new Set(this.form.tags.map((t) => t.toLowerCase()));
    return (this.allTags.value() ?? []).filter((t) => !have.has(t.toLowerCase()));
  });

  protected readonly heading = computed(() => (this.current() ? customerName(this.current()!) : 'Nowy klient'));
  protected readonly emailLocked = computed(() => !!this.current()?.accountCreatedAt);
  protected readonly dirty = computed(() => {
    this.revision();
    return JSON.stringify(this.form) !== this.snapshot;
  });

  constructor() {
    effect(() => {
      const c = this.customer.value();
      if (c) untracked(() => this.load(c));
    });
  }

  /** Re-evaluates `dirty()`: called on every input/change event of the form (ngModel has written by then) and after programmatic edits. */
  protected touch(): void {
    this.revision.update((r) => r + 1);
  }

  protected location(c: Customer): string {
    return [c.address.city, countryName(c.address.countryCode)].filter(Boolean).join(', ');
  }

  protected addTag(): void {
    const t = this.newTag.trim().replace(/\s+/g, ' ').replace(/,$/, '');
    this.newTag = '';
    if (!t || this.form.tags.some((x) => x.toLowerCase() === t.toLowerCase()) || this.form.tags.length >= 20) return;
    this.form.tags = [...this.form.tags, t.slice(0, 40)];
    this.touch();
  }

  /** A comma also confirms a tag (like Enter). */
  protected onTagKey(e: KeyboardEvent): void {
    if (e.key === ',') {
      e.preventDefault();
      this.addTag();
    }
  }

  protected removeTag(t: string): void {
    this.form.tags = this.form.tags.filter((x) => x !== t);
    this.touch();
  }

  protected discard(): void {
    const c = this.current();
    if (c) {
      this.load(c);
    } else {
      this.leave(['/sklep', this.ctx.tenantId(), 'klienci']);
    }
  }

  /** Set right before leaving on purpose (saved or discarded). */
  private leaving = false;

  hasUnsavedChanges(): boolean {
    return this.canWrite && !this.leaving && this.dirty();
  }

  private leave(path: unknown[], replaceUrl = false): void {
    this.leaving = true;
    void this.router.navigate(path, { replaceUrl }).then((ok) => { if (!ok) this.leaving = false; });
  }

  protected async save(): Promise<void> {
    if (!this.canWrite || this.saving()) return;
    this.error.set(null);
    this.emailError.set(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(this.form.email.trim())) {
      this.emailError.set('Podaj prawidłowy adres e-mail.');
      return;
    }
    const f = this.form;
    if (f.hasAddress && (!f.line1.trim() || !f.postalCode.trim() || !f.city.trim())) {
      this.error.set('Adres musi mieć ulicę z numerem, kod pocztowy i miejscowość — albo usuń adres.');
      return;
    }
    const address: CustomerAddress | null = f.hasAddress
      ? { company: f.company || null, line1: f.line1, line2: f.line2 || null, postalCode: f.postalCode, city: f.city, countryCode: f.countryCode }
      : null;
    const input: CustomerInput = {
      email: f.email.trim(), firstName: f.firstName || null, lastName: f.lastName || null, phone: f.phone || null,
      acceptsMarketing: f.acceptsMarketing, note: f.note || null, address, tags: f.tags,
    };
    this.saving.set(true);
    try {
      const c = this.current();
      if (c) {
        this.load(await firstValueFrom(this.api.updateCustomer(this.ctx.tenantId(), c.id, input, c.version)));
        this.toast.success('Zapisano dane klienta.');
      } else {
        const created = await firstValueFrom(this.api.createCustomer(this.ctx.tenantId(), input));
        this.snapshot = JSON.stringify(this.form);
        this.toast.success('Dodano klienta.');
        this.leave(['/sklep', this.ctx.tenantId(), 'klienci', created.id], true);
      }
      this.allTags.reload();
    } catch (e) {
      const err = ApiError.from(e);
      if (err.code === 'EMAIL_TAKEN' || err.code === 'INVALID_EMAIL' || err.code === 'EMAIL_IS_LOGIN') this.emailError.set(err.message);
      else this.error.set(err.message);
    } finally {
      this.saving.set(false);
    }
  }

  // ---------------------------------------------------------------- GDPR

  protected readonly exporting = signal(false);
  protected readonly eraseOpen = signal(false);
  protected readonly erasing = signal(false);
  protected readonly eraseError = signal<string | null>(null);
  private readonly confirmValue = signal('');
  protected get confirmEmail(): string { return this.confirmValue(); }
  protected set confirmEmail(v: string) { this.confirmValue.set(v); this.eraseError.set(null); }
  protected readonly confirmMatches = computed(() =>
    !!this.current() && this.confirmValue().trim().toLowerCase() === this.current()!.email.toLowerCase());

  protected async exportData(): Promise<void> {
    const c = this.current();
    if (!c || this.exporting()) return;
    this.exporting.set(true);
    try {
      const blob = await firstValueFrom(this.api.customerDataExport(this.ctx.tenantId(), c.id));
      downloadBlob(blob, `dane-klienta-${c.email.split('@')[0].replace(/[^a-z0-9._-]/gi, '')}-${new Date().toISOString().slice(0, 10)}.json`);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.exporting.set(false);
    }
  }

  protected openErase(): void {
    this.confirmEmail = '';
    this.eraseOpen.set(true);
  }

  protected async erase(): Promise<void> {
    const c = this.current();
    if (!c || !this.confirmMatches() || this.erasing()) return;
    this.erasing.set(true);
    try {
      const r = await firstValueFrom(this.api.eraseCustomerData(this.ctx.tenantId(), c.id, this.confirmValue().trim()));
      this.eraseOpen.set(false);
      this.toast.success(r.orders ? `Dane klienta usunięte. Zamówienia (${r.orders}) zostały bez powiązania z klientem.` : 'Dane klienta usunięte.');
      this.leave(['/sklep', this.ctx.tenantId(), 'klienci'], true);
    } catch (e) {
      this.eraseError.set(ApiError.from(e).message);
    } finally {
      this.erasing.set(false);
    }
  }

  private load(c: Customer): void {
    this.current.set(c);
    const a = c.address;
    this.form = {
      firstName: c.firstName ?? '', lastName: c.lastName ?? '', email: c.email, phone: c.phone ?? '', acceptsMarketing: c.acceptsMarketing,
      note: c.note ?? '', tags: [...c.tags], hasAddress: !!a.line1, company: a.company ?? '', line1: a.line1 ?? '', line2: a.line2 ?? '',
      postalCode: a.postalCode ?? '', city: a.city ?? '', countryCode: a.countryCode ?? 'PL',
    };
    this.snapshot = JSON.stringify(this.form);
    this.touch();
  }
}
