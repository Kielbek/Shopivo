import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  ApiError, ApiKey, DeveloperApi, WebhookDelivery, WebhookDeliveryStatus, WebhookEndpoint, WebhookEventType } from '@shopivo/api-client';
import {
  AlertComponent, ButtonComponent, DialogComponent, EditHeaderComponent, EmptyStateComponent, FieldComponent, LoadingComponent, ToastService,
  formatDate, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { PlanLock } from '../store/plan-lock';
import { StoreContext } from '../store/store-context';

/** What a key may do, in the order the form lists them. */
export const SCOPE_LABELS: Record<string, string> = {
  PRODUCTS_READ: 'Produkty — odczyt', PRODUCTS_WRITE: 'Produkty i stany — zmiany',
  ORDERS_READ: 'Zamówienia — odczyt', ORDERS_WRITE: 'Zamówienia — zmiany statusu i wysyłki',
  CUSTOMERS_READ: 'Klienci — odczyt', CUSTOMERS_WRITE: 'Klienci — zmiany',
  CONTENT_WRITE: 'Strony i blog — zmiany', MARKETING_WRITE: 'Rabaty i marketing — zmiany', ANALYTICS_READ: 'Statystyki — odczyt',
};

/** Short list of what a key can do: "Zamówienia — odczyt, Produkty — odczyt" (the basic store read is implied, not listed). */
export function scopeSummary(scopes: string[]): string {
  const listed = Object.keys(SCOPE_LABELS).filter((s) => scopes.includes(s)).map((s) => SCOPE_LABELS[s]);
  return listed.length ? listed.join(', ') : 'Tylko podstawowe dane sklepu';
}

export const DELIVERY_STATUS: Record<WebhookDeliveryStatus, string> = { DELIVERED: 'Dostarczono', PENDING: 'Ponowienie zaplanowane', FAILED: 'Nie dostarczono' };

/** One line on how a delivery went: the receiver's code or the reason it did not reach it, and the time taken. */
export function deliveryOutcome(d: Pick<WebhookDelivery, 'lastStatus' | 'lastError' | 'durationMs' | 'attempts'>): string {
  const parts: string[] = [];
  if (d.lastStatus != null) parts.push(`HTTP ${d.lastStatus}`);
  else if (d.lastError) parts.push(d.lastError);
  if (d.durationMs != null && d.attempts > 0) parts.push(`${d.durationMs} ms`);
  if (d.attempts > 1) parts.push(`próba ${d.attempts}`);
  return parts.join(' · ');
}

/** Host and path, without the scheme — enough to recognise an address in a list. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, '');
}

/**
 * Integrations → API and webhooks: keys for the store's API (each limited to chosen permissions, the token shown once)
 * and addresses that get a signed notification about orders, with a log of what was sent.
 */
@Component({
  selector: 'sv-developer-page',
  imports: [FormsModule, LucideDynamicIcon, PlanLock, EditHeaderComponent, ButtonComponent, AlertComponent, LoadingComponent, EmptyStateComponent,
    DialogComponent, FieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'integracje']" parent="Integracje" icon="integrations" title="API i webhooki" />

    @if (!canManage) {
      <sv-alert tone="info" class="mt-6">Klucze API i webhooki ustawia właściciel lub administrator sklepu.</sv-alert>
    } @else {
      <sv-plan-lock class="mt-6 block" feature="integrations.external" text="Klucze API i webhooki działają w planie z integracjami zewnętrznymi." />

      <!-- API keys -->
      <section class="mt-6" aria-labelledby="keys-h">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="keys-h" class="text-[14.5px] font-semibold text-ink">Klucze API</h2>
            <p class="mt-0.5 max-w-2xl text-[13px] text-ink-soft">Własny program, hurtownia lub system ERP odczytuje i zmienia dane sklepu przez API.
              Każdy klucz ma tylko wybrane uprawnienia i działa w imieniu osoby, która go utworzyła.</p>
          </div>
          @if (planAllows()) {<button sv-button type="button" (click)="openKeyForm()" data-api-key-new><svg [lucideIcon]="icons.plus" [size]="15" />Utwórz klucz</button>}
        </div>

        @if (keys.isLoading() && !keys.value()) {
          <sv-loading class="mt-4" variant="table" [rows]="2" />
        } @else if (keys.error()) {
          <sv-alert tone="error" class="mt-4">Nie udało się wczytać kluczy.</sv-alert>
        } @else if (!keys.value()?.length) {
          <div class="mt-4 rounded-[12px] border border-line bg-card">
            <sv-empty-state icon="shield" title="Brak kluczy" description="Utwórz klucz, gdy chcesz połączyć sklep z własnym programem." />
          </div>
        } @else {
          <div class="mt-4 overflow-x-auto rounded-[12px] border border-line bg-card">
            <table class="w-full min-w-[680px] text-left text-[13px]">
              <thead class="border-b border-line bg-canvas/60 text-[12px] text-ink-muted">
                <tr><th scope="col" class="px-4 py-2.5 font-medium">Nazwa</th><th scope="col" class="px-4 py-2.5 font-medium">Uprawnienia</th>
                  <th scope="col" class="px-4 py-2.5 font-medium">Ostatnie użycie</th><th scope="col" class="px-4 py-2.5"><span class="sr-only">Akcje</span></th></tr>
              </thead>
              <tbody>
                @for (k of keys.value(); track k.id) {
                  <tr class="border-b border-line align-top last:border-0" [class.opacity-60]="k.revokedAt" data-api-key-row>
                    <td class="px-4 py-3"><p class="font-medium text-ink">{{ k.name }}</p>
                      <p class="font-mono text-[12px] text-ink-muted">{{ k.prefix }}…</p></td>
                    <td class="max-w-[320px] px-4 py-3 text-ink-soft">{{ summary(k.scopes) }}</td>
                    <td class="px-4 py-3 text-ink-soft">
                      @if (k.revokedAt) {Odwołany {{ date(k.revokedAt) }}} @else {{{ k.lastUsedAt ? date(k.lastUsedAt) : 'Jeszcze nie użyty' }}}
                      <p class="text-[12px] text-ink-muted">Utworzony {{ date(k.createdAt, 'date') }}{{ k.createdByName ? ' · ' + k.createdByName : '' }}</p>
                    </td>
                    <td class="px-4 py-3 text-right">
                      @if (!k.revokedAt) {<button sv-button size="sm" variant="secondary" type="button" (click)="revoking.set(k)">Odwołaj</button>}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }

        <div class="mt-4 rounded-[12px] border border-line bg-card p-4 text-[13px] text-ink-soft">
          <h3 class="font-semibold text-ink">Jak użyć klucza</h3>
          <p class="mt-1">Wysyłaj żądania na adres sklepu w API z kluczem w nagłówku:</p>
          <pre class="mt-2 overflow-x-auto rounded-[8px] bg-canvas px-3 py-2 font-mono text-[12px] text-ink" data-api-base>{{ apiBase() }}/orders
Authorization: Bearer shpk_…</pre>
          <p class="mt-2">Adresy są takie same jak w panelu, np. <code class="font-mono text-[12px]">GET /orders</code>, <code class="font-mono text-[12px]">GET /orders/&#123;id&#125;</code>,
            <code class="font-mono text-[12px]">GET /products</code>, <code class="font-mono text-[12px]">GET /customers</code>. Odpowiedzi są w JSON.
            Klucz nie ma dostępu do zespołu, planu i płatności za niego, dziennika zdarzeń ani do kluczy i webhooków. Gdy osoba, która utworzyła klucz,
            straci dostęp do sklepu lub uprawnienie, klucz przestaje działać lub traci to uprawnienie.</p>
        </div>
      </section>

      <!-- Webhooks -->
      <section class="mt-10" aria-labelledby="hooks-h">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="hooks-h" class="text-[14.5px] font-semibold text-ink">Webhooki</h2>
            <p class="mt-0.5 max-w-2xl text-[13px] text-ink-soft">Po nowym, opłaconym, wysłanym lub anulowanym zamówieniu wyślemy na Twój serwer podpisane powiadomienie.
              Twój program nie musi co chwilę pytać sklepu o zmiany.</p>
          </div>
          @if (planAllows()) {<button sv-button type="button" (click)="openHookForm(null)" data-webhook-new><svg [lucideIcon]="icons.plus" [size]="15" />Dodaj adres</button>}
        </div>

        @if (hooks.isLoading() && !hooks.value()) {
          <sv-loading class="mt-4" variant="table" [rows]="2" />
        } @else if (hooks.error()) {
          <sv-alert tone="error" class="mt-4">Nie udało się wczytać webhooków.</sv-alert>
        } @else if (!hooks.value()?.length) {
          <div class="mt-4 rounded-[12px] border border-line bg-card">
            <sv-empty-state icon="automation" title="Brak adresów" description="Dodaj adres HTTPS swojego serwera, aby dostawać powiadomienia o zamówieniach." />
          </div>
        } @else {
          <div class="mt-4 overflow-x-auto rounded-[12px] border border-line bg-card">
            <table class="w-full min-w-[680px] text-left text-[13px]">
              <thead class="border-b border-line bg-canvas/60 text-[12px] text-ink-muted">
                <tr><th scope="col" class="px-4 py-2.5 font-medium">Adres</th><th scope="col" class="px-4 py-2.5 font-medium">Zdarzenia</th>
                  <th scope="col" class="px-4 py-2.5 font-medium">Ostatnia wysyłka</th></tr>
              </thead>
              <tbody>
                @for (h of hooks.value(); track h.id) {
                  <tr class="cursor-pointer border-b border-line align-top last:border-0 hover:bg-hover" (click)="openHook(h)" data-webhook-row>
                    <td class="max-w-[340px] px-4 py-3">
                      <button type="button" class="break-all text-left font-medium text-ink hover:underline" (click)="$event.stopPropagation(); openHook(h)">{{ short(h.url) }}</button>
                      <p class="text-[12px] text-ink-muted">{{ h.description || '' }}{{ h.description && !h.enabled ? ' · ' : '' }}{{ h.enabled ? '' : 'Wyłączony' }}</p>
                    </td>
                    <td class="px-4 py-3 text-ink-soft">{{ eventsSummary(h.events) }}</td>
                    <td class="px-4 py-3 text-ink-soft">
                      @if (h.lastStatus) {<span class="inline-flex items-center gap-1.5"><span class="size-2 rounded-full" [class]="dot[h.lastStatus]" aria-hidden="true"></span>{{ status[h.lastStatus] }}</span>
                        <p class="text-[12px] text-ink-muted">{{ date(h.lastAt) }}</p>} @else {—}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }

        <div class="mt-4 rounded-[12px] border border-line bg-card p-4 text-[13px] text-ink-soft">
          <h3 class="font-semibold text-ink">Jak odebrać webhook</h3>
          <p class="mt-1">Wysyłamy <code class="font-mono text-[12px]">POST</code> z treścią JSON, np.:</p>
          <pre class="mt-2 overflow-x-auto rounded-[8px] bg-canvas px-3 py-2 font-mono text-[12px] text-ink">{{ sampleBody }}</pre>
          <p class="mt-2">Treść zawiera tylko identyfikator i numer zamówienia, bez danych klienta — szczegóły pobierz kluczem API z uprawnieniem do zamówień.
            Nagłówek <code class="font-mono text-[12px]">Shopivo-Signature</code> ma postać <code class="font-mono text-[12px]">t=&lt;czas&gt;,v1=&lt;podpis&gt;</code>:
            podpis to HMAC-SHA256 z tekstu <code class="font-mono text-[12px]">&lt;czas&gt;.&lt;treść&gt;</code> i sekretu adresu. Sprawdź go i odrzuć wiadomość starszą niż 5 minut:</p>
          <pre class="mt-2 overflow-x-auto rounded-[8px] bg-canvas px-3 py-2 font-mono text-[12px] text-ink">{{ verifySample }}</pre>
          <p class="mt-2">Odpowiedz kodem 2xx w ciągu 10 sekund. Po błędzie ponawiamy po 1 i 5 minutach, 15 minutach, godzinie, 3, 6, 12 i 24 godzinach —
            razem 8 prób. Ta sama wiadomość może dotrzeć więcej niż raz: rozpoznasz ją po polu <code class="font-mono text-[12px]">id</code>. Dziennik wysyłek przechowujemy 30 dni.</p>
        </div>
      </section>
    }

    <!-- New key -->
    <sv-dialog heading="Nowy klucz API" [width]="520" [open]="keyForm()" (closed)="keyForm.set(false)">
      <form id="key-form" (ngSubmit)="createKey()">
        <sv-field label="Nazwa" for="key-name" hint="Po nazwie rozpoznasz klucz na liście, np. nazwa programu.">
          <input id="key-name" name="name" class="sv-input" maxlength="80" required [ngModel]="keyName()" (ngModelChange)="keyName.set($event)" />
        </sv-field>
        <fieldset class="mt-4">
          <legend class="text-[13px] font-medium text-ink">Uprawnienia</legend>
          <p class="text-[12px] text-ink-muted">Zaznacz tylko to, czego program potrzebuje. Podstawowe dane sklepu (nazwa, waluta) są zawsze dostępne.</p>
          <div class="mt-2 grid gap-1.5 sm:grid-cols-2">
            @for (s of grantable(); track s) {
              <label class="flex items-center gap-2 text-[13px] text-ink">
                <input type="checkbox" class="sv-checkbox" [name]="'scope-' + s" [attr.data-scope]="s" [disabled]="!ctx.can($any(s))"
                  [ngModel]="keyScopes().includes(s)" (ngModelChange)="toggleScope(s, $event)" />{{ label(s) }}</label>
            }
          </div>
        </fieldset>
        @if (error()) {<sv-alert tone="error" class="mt-4">{{ error() }}</sv-alert>}
      </form>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="keyForm.set(false)">Anuluj</button>
        <button sv-button type="submit" form="key-form" [loading]="busy()">Utwórz klucz</button>
      </ng-container>
    </sv-dialog>

    <!-- A secret shown once: the key's token or the webhook's signing secret -->
    <sv-dialog [heading]="shown()?.heading ?? ''" [width]="560" [open]="!!shown()" (closed)="shown.set(null)">
      @if (shown(); as s) {
        <p>{{ s.text }}</p>
        <div class="mt-4 flex items-center justify-between gap-3 rounded-[10px] border border-line bg-canvas px-4 py-3">
          <code class="min-w-0 break-all font-mono text-[13px] text-ink" data-secret-value>{{ s.value }}</code>
          <button sv-button size="sm" variant="secondary" type="button" (click)="copy(s.value)">@if (copied() === s.value) {<svg [lucideIcon]="icons.check" [size]="14" />Skopiowano} @else {<svg [lucideIcon]="icons.copy" [size]="14" />Kopiuj}</button>
        </div>
      }
      <ng-container dialog-actions>
        <button sv-button type="button" (click)="shown.set(null)">Zapisałem, zamknij</button>
      </ng-container>
    </sv-dialog>

    <!-- Revoke a key -->
    <sv-dialog heading="Odwołać klucz?" [open]="!!revoking()" (closed)="revoking.set(null)">
      Program, który używa klucza „{{ revoking()?.name }}”, od razu straci dostęp do sklepu. Tego nie da się cofnąć — w razie potrzeby utworzysz nowy klucz.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="revoking.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="revoke()" data-api-key-revoke>Odwołaj klucz</button>
      </ng-container>
    </sv-dialog>

    <!-- New or edited webhook address -->
    <sv-dialog [heading]="editing() ? 'Webhook' : 'Nowy adres webhooka'" [width]="640" [open]="hookForm()" (closed)="closeHook()">
      <form id="hook-form" (ngSubmit)="saveHook()">
        <sv-field label="Adres URL" for="hook-url" hint="Publiczny adres HTTPS Twojego serwera.">
          <input id="hook-url" name="url" class="sv-input" type="url" maxlength="500" required placeholder="https://twoja-firma.pl/webhooks/sklep"
            [ngModel]="hookUrl()" (ngModelChange)="hookUrl.set($event)" />
        </sv-field>
        <sv-field class="mt-4 block" label="Opis" for="hook-desc" [optional]="true">
          <input id="hook-desc" name="description" class="sv-input" maxlength="120" placeholder="np. System magazynowy" [ngModel]="hookDesc()" (ngModelChange)="hookDesc.set($event)" />
        </sv-field>
        <fieldset class="mt-4">
          <legend class="text-[13px] font-medium text-ink">Zdarzenia</legend>
          <div class="mt-2 grid gap-1.5 sm:grid-cols-2">
            @for (e of eventTypes(); track e.type) {
              <label class="flex items-center gap-2 text-[13px] text-ink">
                <input type="checkbox" class="sv-checkbox" [name]="'ev-' + e.type" [attr.data-event]="e.type"
                  [ngModel]="hookEvents().includes(e.type)" (ngModelChange)="toggleEvent(e.type, $event)" />{{ e.label }}
                <span class="font-mono text-[11.5px] text-ink-muted">{{ e.type }}</span></label>
            }
          </div>
        </fieldset>
        @if (editing()) {
          <label class="mt-4 flex items-center justify-between gap-4 text-[13px] text-ink">Wysyłaj powiadomienia na ten adres
            <input type="checkbox" role="switch" class="sv-switch" name="enabled" [ngModel]="hookEnabled()" (ngModelChange)="hookEnabled.set($event)" /></label>
        }
        @if (error()) {<sv-alert tone="error" class="mt-4">{{ error() }}</sv-alert>}
      </form>

      @if (editing(); as h) {
        <div class="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
          <button sv-button size="sm" variant="secondary" type="button" [loading]="testing()" (click)="test(h)" data-webhook-test>Wyślij test</button>
          <button sv-button size="sm" variant="secondary" type="button" (click)="rotate(h)">Nowy sekret</button>
          <button sv-button size="sm" variant="secondary" type="button" class="!text-danger-ink" (click)="deleting.set(h)">Usuń adres</button>
        </div>

        <h3 class="mt-5 text-[13px] font-semibold text-ink">Ostatnie wysyłki</h3>
        @if (deliveries.isLoading() && !deliveries.value()) {
          <sv-loading class="mt-2" [rows]="2" />
        } @else if (!deliveries.value()?.length) {
          <p class="mt-2 text-[13px] text-ink-muted">Nic jeszcze nie wysłaliśmy. Sprawdź adres przyciskiem „Wyślij test”.</p>
        } @else {
          <ul class="mt-2 divide-y divide-line rounded-[10px] border border-line" data-webhook-deliveries>
            @for (d of deliveries.value(); track d.id) {
              <li class="px-3 py-2.5 text-[13px]" data-webhook-delivery>
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="flex items-center gap-1.5 text-ink"><span class="size-2 shrink-0 rounded-full" [class]="dot[d.status]" aria-hidden="true"></span>
                      <span class="font-mono text-[12.5px]">{{ d.eventType }}</span> · <span data-delivery-status>{{ status[d.status] }}</span></p>
                    <p class="text-[12px] text-ink-muted">{{ date(d.createdAt) }}{{ outcome(d) ? ' · ' + outcome(d) : '' }}{{ d.nextAttemptAt ? ' · następna próba ' + date(d.nextAttemptAt) : '' }}</p>
                    @if (d.lastError && d.lastStatus != null) {<p class="text-[12px] text-ink-muted">{{ d.lastError }}</p>}
                  </div>
                  <div class="flex shrink-0 gap-1.5">
                    <button sv-button size="sm" variant="ghost" type="button" [attr.aria-expanded]="openPayload() === d.id" (click)="togglePayload(d.id)">Treść</button>
                    @if (d.status !== 'DELIVERED') {<button sv-button size="sm" variant="secondary" type="button" (click)="retry(d)">Wyślij ponownie</button>}
                  </div>
                </div>
                @if (openPayload() === d.id) {<pre class="mt-2 overflow-x-auto rounded-[8px] bg-canvas px-3 py-2 font-mono text-[12px] text-ink">{{ pretty(d.payload) }}</pre>}
              </li>
            }
          </ul>
        }
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="closeHook()">{{ editing() ? 'Zamknij' : 'Anuluj' }}</button>
        @if (planAllows()) {<button sv-button type="submit" form="hook-form" [loading]="busy()">{{ editing() ? 'Zapisz' : 'Dodaj adres' }}</button>}
      </ng-container>
    </sv-dialog>

    <!-- Delete a webhook address -->
    <sv-dialog heading="Usunąć adres?" [open]="!!deleting()" (closed)="deleting.set(null)">
      Przestaniemy wysyłać powiadomienia na {{ short(deleting()?.url ?? '') }}, a jego dziennik wysyłek zostanie usunięty.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="deleting.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="deleteHook()">Usuń adres</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class DeveloperPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(DeveloperApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly status = DELIVERY_STATUS;
  protected readonly dot: Record<WebhookDeliveryStatus, string> = { DELIVERED: 'bg-success', PENDING: 'bg-warning', FAILED: 'bg-danger' };
  protected readonly canManage = this.ctx.can('INTEGRATIONS_MANAGE');
  protected readonly planAllows = computed(() => this.ctx.hasFeature('integrations.external'));
  protected readonly apiBase = computed(() => `${location.origin}/api/v1/tenants/${this.ctx.tenantId()}`);

  protected readonly sampleBody = JSON.stringify({
    id: '0193f1c2-…', type: 'order.paid', createdAt: '2026-05-04T10:15:00Z', storeId: '…', data: { orderId: '0193f1b8-…', number: 1042 },
  }, null, 2);
  protected readonly verifySample = [
    '// Node.js: rawBody to treść żądania przed parsowaniem JSON',
    "const [t, v1] = req.headers['shopivo-signature'].split(',').map((p) => p.split('=')[1]);",
    "const expected = crypto.createHmac('sha256', secret).update(t + '.' + rawBody).digest('hex');",
    'const ok = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1))',
    '  && Math.abs(Date.now() / 1000 - Number(t)) < 300;',
  ].join('\n');

  private readonly reloadKeys = signal(0);
  private readonly reloadHooks = signal(0);
  private readonly reloadDeliveries = signal(0);

  protected readonly keys = rxResource({
    params: () => (this.canManage ? { t: this.ctx.tenantId(), n: this.reloadKeys() } : undefined),
    stream: ({ params }) => this.api.keys(params.t),
  });
  protected readonly hooks = rxResource({
    params: () => (this.canManage ? { t: this.ctx.tenantId(), n: this.reloadHooks() } : undefined),
    stream: ({ params }) => this.api.webhooks(params.t),
  });
  private readonly scopes = rxResource({
    params: () => (this.canManage ? { t: this.ctx.tenantId() } : undefined),
    stream: ({ params }) => this.api.scopes(params.t),
  });
  private readonly events = rxResource({
    params: () => (this.canManage ? { t: this.ctx.tenantId() } : undefined),
    stream: ({ params }) => this.api.events(params.t),
  });

  /** Scopes in the order of SCOPE_LABELS (the server's list decides which are offered). */
  protected readonly grantable = computed(() => {
    const offered = this.scopes.value() ?? [];
    return Object.keys(SCOPE_LABELS).filter((s) => offered.includes(s));
  });
  protected readonly eventTypes = computed<WebhookEventType[]>(() => this.events.value() ?? []);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly shown = signal<{ heading: string; text: string; value: string } | null>(null);

  // key form
  protected readonly keyForm = signal(false);
  protected readonly keyName = signal('');
  protected readonly keyScopes = signal<string[]>([]);
  protected readonly revoking = signal<ApiKey | null>(null);

  // webhook form
  protected readonly hookForm = signal(false);
  protected readonly editing = signal<WebhookEndpoint | null>(null);
  protected readonly hookUrl = signal('');
  protected readonly hookDesc = signal('');
  protected readonly hookEvents = signal<string[]>([]);
  protected readonly hookEnabled = signal(true);
  protected readonly deleting = signal<WebhookEndpoint | null>(null);
  protected readonly testing = signal(false);
  protected readonly openPayload = signal<string | null>(null);

  protected readonly deliveries = rxResource({
    params: () => {
      const h = this.editing();
      return h ? { t: this.ctx.tenantId(), id: h.id, n: this.reloadDeliveries() } : undefined;
    },
    stream: ({ params }) => this.api.deliveries(params.t, params.id),
  });

  protected summary = scopeSummary;
  protected outcome = deliveryOutcome;
  protected short = shortUrl;

  protected label(scope: string): string {
    return SCOPE_LABELS[scope] ?? scope;
  }

  protected date(v: string | null, mode: 'datetime' | 'date' = 'datetime'): string {
    return v ? formatDate(v, mode) : '';
  }

  protected eventsSummary(types: string[]): string {
    const labels = new Map(this.eventTypes().map((e) => [e.type, e.label]));
    return types.map((t) => labels.get(t) ?? t).join(', ');
  }

  protected pretty(payload: string): string {
    try {
      return JSON.stringify(JSON.parse(payload), null, 2);
    } catch {
      return payload;
    }
  }

  protected togglePayload(id: string): void {
    this.openPayload.update((cur) => (cur === id ? null : id));
  }

  // ---------------------------------------------------------------- keys

  protected openKeyForm(): void {
    this.keyName.set('');
    this.keyScopes.set(['ORDERS_READ', 'PRODUCTS_READ'].filter((s) => this.grantable().includes(s) && this.ctx.can(s as never)));
    this.error.set(null);
    this.keyForm.set(true);
  }

  protected toggleScope(scope: string, on: boolean): void {
    this.keyScopes.update((list) => (on ? [...new Set([...list, scope])] : list.filter((s) => s !== scope)));
  }

  protected async createKey(): Promise<void> {
    if (!this.keyName().trim()) {
      this.error.set('Podaj nazwę klucza.');
      return;
    }
    await this.run(async () => {
      const created = await firstValueFrom(this.api.createKey(this.ctx.tenantId(), this.keyName().trim(), this.keyScopes()));
      this.keyForm.set(false);
      this.reloadKeys.update((n) => n + 1);
      this.shown.set({
        heading: 'Klucz utworzony',
        text: `Skopiuj klucz „${created.key.name}” i zapisz go w swoim programie. Pokazujemy go tylko teraz — później zobaczysz jedynie jego początek.`,
        value: created.token,
      });
    });
  }

  protected async revoke(): Promise<void> {
    const k = this.revoking();
    if (!k) return;
    await this.run(async () => {
      await firstValueFrom(this.api.revokeKey(this.ctx.tenantId(), k.id));
      this.revoking.set(null);
      this.reloadKeys.update((n) => n + 1);
      this.toast.success('Klucz odwołany.');
    });
  }

  // ---------------------------------------------------------------- webhooks

  protected openHookForm(h: WebhookEndpoint | null): void {
    this.editing.set(h);
    this.hookUrl.set(h?.url ?? '');
    this.hookDesc.set(h?.description ?? '');
    this.hookEvents.set(h ? [...h.events] : this.eventTypes().map((e) => e.type).filter((t) => t === 'order.created' || t === 'order.paid'));
    this.hookEnabled.set(h?.enabled ?? true);
    this.openPayload.set(null);
    this.error.set(null);
    this.hookForm.set(true);
  }

  protected openHook(h: WebhookEndpoint): void {
    this.openHookForm(h);
  }

  protected closeHook(): void {
    this.hookForm.set(false);
    this.editing.set(null);
  }

  protected toggleEvent(type: string, on: boolean): void {
    this.hookEvents.update((list) => (on ? [...new Set([...list, type])] : list.filter((t) => t !== type)));
  }

  protected async saveHook(): Promise<void> {
    if (!this.hookEvents().length) {
      this.error.set('Wybierz co najmniej jedno zdarzenie.');
      return;
    }
    const body = { url: this.hookUrl().trim(), description: this.hookDesc().trim(), events: this.hookEvents(), enabled: this.hookEnabled() };
    const h = this.editing();
    await this.run(async () => {
      if (h) {
        const saved = await firstValueFrom(this.api.updateWebhook(this.ctx.tenantId(), h.id, body));
        this.editing.set(saved);
        this.toast.success('Zapisano webhook.');
      } else {
        const created = await firstValueFrom(this.api.createWebhook(this.ctx.tenantId(), body));
        this.closeHook();
        this.shown.set({
          heading: 'Adres dodany',
          text: 'To sekret do sprawdzania podpisu powiadomień. Zapisz go na swoim serwerze — pokazujemy go tylko teraz. W razie utraty wygenerujesz nowy.',
          value: created.secret,
        });
      }
      this.reloadHooks.update((n) => n + 1);
    });
  }

  protected async test(h: WebhookEndpoint): Promise<void> {
    this.testing.set(true);
    try {
      const d = await firstValueFrom(this.api.test(this.ctx.tenantId(), h.id));
      if (d.status === 'DELIVERED') this.toast.success(`Test dostarczony (HTTP ${d.lastStatus}).`);
      else this.toast.error(`Test nie dotarł: ${d.lastError ?? 'brak odpowiedzi'}`);
      this.reloadDeliveries.update((n) => n + 1);
      this.reloadHooks.update((n) => n + 1);
    } catch (e) {
      this.toast.error(message(e));
    } finally {
      this.testing.set(false);
    }
  }

  protected async retry(d: WebhookDelivery): Promise<void> {
    try {
      const r = await firstValueFrom(this.api.retry(this.ctx.tenantId(), d.id));
      if (r.status === 'DELIVERED') this.toast.success('Wysłano ponownie.');
      else this.toast.error(`Nie dotarło: ${r.lastError ?? 'brak odpowiedzi'}`);
      this.reloadDeliveries.update((n) => n + 1);
      this.reloadHooks.update((n) => n + 1);
    } catch (e) {
      this.toast.error(message(e));
    }
  }

  protected async rotate(h: WebhookEndpoint): Promise<void> {
    try {
      const r = await firstValueFrom(this.api.rotateSecret(this.ctx.tenantId(), h.id));
      this.closeHook();
      this.shown.set({
        heading: 'Nowy sekret',
        text: 'Od teraz podpisujemy powiadomienia tym sekretem — stary przestał działać. Zapisz go na swoim serwerze.',
        value: r.secret,
      });
    } catch (e) {
      this.toast.error(message(e));
    }
  }

  protected async deleteHook(): Promise<void> {
    const h = this.deleting();
    if (!h) return;
    await this.run(async () => {
      await firstValueFrom(this.api.deleteWebhook(this.ctx.tenantId(), h.id));
      this.deleting.set(null);
      this.closeHook();
      this.reloadHooks.update((n) => n + 1);
      this.toast.success('Adres usunięty.');
    });
  }

  /** What was just copied: its button shows a tick and "Skopiowano" for a moment. */
  protected readonly copied = signal<string | null>(null);
  private copiedTimer?: ReturnType<typeof setTimeout>;

  private flashCopied(key: string): void {
    clearTimeout(this.copiedTimer);
    this.copied.set(key);
    this.copiedTimer = setTimeout(() => this.copied.set(null), 2000);
  }

  protected async copy(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.flashCopied(value);
    } catch {
      this.toast.error('Nie udało się skopiować.');
    }
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (e) {
      this.error.set(message(e));
      if (this.revoking() || this.deleting()) {
        this.toast.error(message(e));
        this.revoking.set(null);
        this.deleting.set(null);
      }
    } finally {
      this.busy.set(false);
    }
  }
}

function message(e: unknown): string {
  return ApiError.from(e).message;
}
