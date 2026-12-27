import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, DomainStatus, DomainsApi, StoreDomain, TenantApi } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, BadgeTone, ButtonComponent, CardComponent, DialogComponent, MenuComponent, MenuItemComponent, LoadingComponent, PageHeaderComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { PlanLock } from './plan-lock';
import { StoreContext } from './store-context';

const STATUS: Record<DomainStatus, { label: string; tone: BadgeTone }> = {
  PENDING_VERIFICATION: { label: 'Czeka na DNS', tone: 'warning' },
  VERIFIED: { label: 'Wydawanie certyfikatu', tone: 'info' },
  ACTIVE: { label: 'Aktywna', tone: 'success' },
  FAILED: { label: 'Wymaga uwagi', tone: 'danger' },
  REMOVED: { label: 'Usunięta', tone: 'neutral' },
};

/** How often the list is re-read while a domain is waiting for DNS or its certificate. */
const POLL_MS = 30_000;

/**
 * The store's addresses: the platform subdomain (always on) and up to a few own domains. An own domain is connected with
 * one CNAME record; Cloudflare issues the certificate and the domain goes live by itself, then it can become primary.
 */
@Component({
  selector: 'sv-domains-page',
  imports: [FormsModule, LucideDynamicIcon, PageHeaderComponent, AlertComponent, BadgeComponent, ButtonComponent, DialogComponent,
    LoadingComponent, PlanLock, MenuComponent, MenuItemComponent, CardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Domeny" description="Adresy, pod którymi klienci otwierają Twój sklep.">
      @if (canAdd()) {
        <button sv-button type="button" (click)="openAdd()"><svg [lucideIcon]="icons.plus" />Podłącz domenę</button>
      }
    </sv-page-header>
    <sv-plan-lock feature="domains.custom" text="Sklep działa pod adresem w domenie platformy. Podłączone domeny przestają działać, ale możesz je sprawdzić i usunąć." />

    @if (overview.isLoading() && !overview.hasValue()) {
      <sv-loading class="mt-6" variant="table" [rows]="3" />
    } @else if (overview.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać domen.
        <button type="button" class="font-medium underline underline-offset-2" (click)="overview.reload()">Spróbuj ponownie</button></sv-alert>
    } @else if (overview.value(); as o) {
      @if (!o.available) {
        <sv-alert class="mt-6">Podłączanie własnych domen nie jest jeszcze włączone na tej platformie. Sklep działa pod adresem
          {{ platform()?.hostname }}.</sv-alert>
      }

      <!-- Primary address -->
      @if (primary(); as p) {
        <sv-card class="mt-6" heading="Adres główny"
          subheading="Tym adresem sklep przedstawia się klientom: w linkach w e-mailach, po płatności online i w dokumentach sklepu.">
          <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
            <span class="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-canvas text-ink-soft" aria-hidden="true">
              <svg [lucideIcon]="icons.domains" [size]="17" />
            </span>
            <div class="min-w-0 flex-1">
              <a [href]="'https://' + p.hostname" target="_blank" rel="noopener"
                class="inline-flex max-w-full items-center gap-1.5 break-all text-[15px] font-semibold text-ink hover:underline">
                {{ p.hostname }}<svg [lucideIcon]="icons.external" [size]="14" class="shrink-0 text-ink-muted" aria-hidden="true" />
                <span class="sr-only">(otwiera się w nowej karcie)</span>
              </a>
              <p class="mt-0.5 text-[12.5px] text-ink-muted">{{ p.type === 'PLATFORM_SUBDOMAIN' ? 'Adres platformy, zawsze aktywny' : 'Domena własna' }}</p>
            </div>
            @if (canManage && primaryChoices().length) {
              <sv-menu floating label="Zmień adres główny" triggerClass="h-9 gap-1.5 rounded-full border border-line bg-card px-4 text-[13px] font-medium text-ink hover:bg-hover">
                <span menu-trigger class="inline-flex items-center gap-1.5">Zmień <svg [lucideIcon]="icons.chevronDown" [size]="14" /></span>
                @for (d of primaryChoices(); track d.id) {
                  <button sv-menu-item type="button" (click)="makePrimary(d)"><svg [lucideIcon]="icons.domains" />{{ d.hostname }}</button>
                }
              </sv-menu>
            }
          </div>
        </sv-card>
      }

      <!-- All addresses -->
      <sv-card class="mt-4" heading="Wszystkie domeny" [flush]="true"
        [subheading]="o.available ? 'Domeny własne: ' + customCount() + ' z ' + o.limit : undefined">
        <ul class="border-t border-line" aria-label="Domeny sklepu">
          @for (d of o.domains; track d.id) {
            <li class="border-b border-line last:border-0">
              <div class="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5">
                <div class="min-w-0 flex-1">
                  <h3 class="break-all text-[13.5px] font-medium text-ink">
                    @if (d.status === 'ACTIVE') {
                      <a [href]="'https://' + d.hostname" target="_blank" rel="noopener" class="hover:underline">{{ d.hostname }}</a>
                    } @else {{{ d.hostname }}}
                  </h3>
                  <p class="mt-0.5 text-[12px] text-ink-muted">
                    {{ d.type === 'PLATFORM_SUBDOMAIN' ? 'Adres platformy' : 'Domena własna' }}@if (d.type === 'CUSTOM' && d.lastCheckedAt) { · sprawdzono {{ checkedAt(d.lastCheckedAt) }}}
                  </p>
                </div>
                @if (d.primary) {<sv-badge tone="brand">Główna</sv-badge>}
                <sv-badge [tone]="status[d.status].tone">{{ status[d.status].label }}</sv-badge>
                @if (canManage && d.type === 'CUSTOM') {
                  <sv-menu floating [label]="'Akcje: ' + d.hostname" triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-hover hover:text-ink">
                    <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
                    @if (!d.primary && d.status === 'ACTIVE') {
                      <button sv-menu-item type="button" (click)="makePrimary(d)"><svg [lucideIcon]="icons.star" />Ustaw jako główną</button>
                    }
                    @if (o.available) {
                      <button sv-menu-item type="button" (click)="check(d)"><svg [lucideIcon]="icons.refresh" />Sprawdź teraz</button>
                    }
                    <button sv-menu-item type="button" class="text-danger-ink" (click)="removing.set(d)"><svg [lucideIcon]="icons.trash" />Usuń domenę</button>
                  </sv-menu>
                }
              </div>

              @if (d.type === 'CUSTOM' && d.status !== 'ACTIVE') {
                <div class="mx-5 mb-4 rounded-[10px] border border-line bg-canvas/60 p-4 text-[13px]">
                  @if (d.status === 'VERIFIED') {
                    <p class="font-medium text-ink">Domena wskazuje na sklep — wystawiamy certyfikat SSL.</p>
                    <p class="mt-1 text-ink-soft">To trwa zwykle kilka minut. Domena włączy się sama, nic więcej nie musisz robić.</p>
                  } @else {
                    <p class="font-medium text-ink">Dokończ podłączanie domeny</p>
                    <ol class="mt-3 space-y-4">
                      <li class="flex gap-3">
                        <span class="flex size-[22px] shrink-0 items-center justify-center rounded-full border border-line bg-card text-[11.5px] font-semibold text-ink" aria-hidden="true">1</span>
                        <p class="pt-0.5 text-ink-soft">Zaloguj się u operatora, u którego kupiłeś(-aś) domenę (np. home.pl, OVH, nazwa.pl, cyber_Folks), i otwórz ustawienia DNS domeny {{ registered(d.hostname) }}.</p>
                      </li>
                      <li class="flex gap-3">
                        <span class="flex size-[22px] shrink-0 items-center justify-center rounded-full border border-line bg-card text-[11.5px] font-semibold text-ink" aria-hidden="true">2</span>
                        <div class="min-w-0 flex-1">
                          <p class="pt-0.5 text-ink-soft">Dodaj rekord:</p>
                          <div class="mt-2 overflow-x-auto rounded-[8px] border border-line bg-card">
                            <table class="w-full min-w-[480px] text-left text-[12.5px]">
                              <thead class="border-b border-line text-ink-muted"><tr>
                                <th scope="col" class="px-3 py-2 font-medium">Typ</th><th scope="col" class="px-3 py-2 font-medium">Nazwa (host)</th>
                                <th scope="col" class="px-3 py-2 font-medium">Wartość</th><th scope="col" class="w-10 px-2 py-2"><span class="sr-only">Kopiuj</span></th>
                              </tr></thead>
                              <tbody class="font-mono text-ink">
                                <tr>
                                  <td class="px-3 py-2">CNAME</td>
                                  <td class="break-all px-3 py-2">{{ d.hostname }}</td>
                                  <td class="break-all px-3 py-2">{{ o.cnameTarget }}</td>
                                  <td class="px-2 py-1 text-right"><button sv-button variant="ghost" size="sm" type="button" (click)="copy(o.cnameTarget)"
                                    aria-label="Kopiuj wartość CNAME"><svg [lucideIcon]="icons.copy" [size]="14" /></button></td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                          @if (hostPart(d.hostname); as h) {
                            <p class="mt-2 text-[12px] text-ink-muted">Jeśli operator dopisuje domenę sam, w polu nazwy wpisz tylko <span class="font-mono text-ink">{{ h }}</span>.</p>
                          }
                          @if (isApex(d.hostname)) {
                            <p class="mt-2 text-[12px] text-ink-muted"><strong class="font-medium text-ink-soft">To domena bez „www”.</strong> Wielu operatorów
                              nie pozwala ustawić CNAME dla samej domeny — podłącz wtedy www.{{ d.hostname }}, a domenę bez „www” przekieruj na nią u operatora.</p>
                          }
                        </div>
                      </li>
                      <li class="flex gap-3">
                        <span class="flex size-[22px] shrink-0 items-center justify-center rounded-full border border-line bg-card text-[11.5px] font-semibold text-ink" aria-hidden="true">3</span>
                        <div class="min-w-0 flex-1">
                          <p class="pt-0.5 text-ink-soft">Poczekaj na zmiany DNS — zwykle od kilku minut do kilku godzin. Sprawdzamy je automatycznie
                            i sami wystawiamy certyfikat SSL.</p>
                          @if (canManage && o.available) {
                            <button sv-button variant="secondary" size="sm" type="button" class="mt-2.5" [loading]="busy() === d.id + ':check'" (click)="check(d)">
                              <svg [lucideIcon]="icons.refresh" [size]="14" />Sprawdź teraz</button>
                          }
                        </div>
                      </li>
                    </ol>
                    @if (d.ownershipTxtName && d.ownershipTxtValue) {
                      <details class="mt-4 border-t border-line pt-3">
                        <summary class="cursor-pointer text-[12.5px] font-medium text-ink-soft">Potwierdzenie własności przed przełączeniem ruchu (opcjonalnie)</summary>
                        <p class="mt-2 text-[12px] text-ink-muted">Jeśli domena działa teraz w innym sklepie, dodaj najpierw ten rekord TXT. Domena zostanie
                          potwierdzona, a CNAME możesz zmienić później, bez przerwy w działaniu.</p>
                        <div class="mt-2 overflow-x-auto rounded-[8px] border border-line bg-card">
                          <table class="w-full min-w-[480px] text-left font-mono text-[12.5px] text-ink">
                            <tbody>
                              <tr>
                                <td class="px-3 py-2">TXT</td><td class="break-all px-3 py-2">{{ d.ownershipTxtName }}</td>
                                <td class="break-all px-3 py-2">{{ d.ownershipTxtValue }}</td>
                                <td class="w-10 px-2 py-1 text-right"><button sv-button variant="ghost" size="sm" type="button" (click)="copy(d.ownershipTxtValue)"
                                  aria-label="Kopiuj wartość TXT"><svg [lucideIcon]="icons.copy" [size]="14" /></button></td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </details>
                    }
                  }
                  @if (d.lastError) {<p class="sv-error-text mt-3">Ostatni komunikat Cloudflare: {{ d.lastError }}</p>}
                </div>
              }
            </li>
          }
        </ul>
        @if (o.available && planAllows() && customCount() >= o.limit) {
          <p class="border-t border-line px-5 py-3 text-[12.5px] text-ink-muted">Sklep ma już {{ o.limit }} domeny własne — usuń którąś, aby dodać kolejną.</p>
        }
      </sv-card>
    }

    <sv-dialog heading="Podłącz domenę" [open]="adding()" (closed)="adding.set(false)" [width]="480">
      @if (adding()) {
      <form (ngSubmit)="add()">
        <label for="hostname" class="sv-label">Domena</label>
        <input id="hostname" name="hostname" class="sv-input" placeholder="www.twojsklep.pl" autocomplete="off" spellcheck="false"
          [ngModel]="hostname()" (ngModelChange)="hostname.set($event); addError.set(null)" maxlength="253" />
        <p class="mt-1.5 text-[12px] text-ink-muted">Domenę kupujesz u dowolnego operatora. Najprościej podłączyć adres z „www” albo subdomenę,
          np. www.twojsklep.pl lub sklep.twojafirma.pl.</p>
        @if (apexTyped(); as apex) {
          <div class="mt-3 rounded-[8px] border border-line bg-canvas/60 p-3 text-[12.5px] text-ink-soft">
            Do samej domeny wielu operatorów nie pozwala dodać rekordu CNAME.
            <button type="button" class="font-medium text-ink underline underline-offset-2" (click)="hostname.set('www.' + apex)">Użyj www.{{ apex }}</button>
          </div>
        }
        @if (addError(); as e) {<sv-alert tone="error" class="mt-3">{{ e }}</sv-alert>}
        <div class="mt-5 flex justify-end gap-2">
          <button sv-button variant="ghost" type="button" (click)="adding.set(false)">Anuluj</button>
          <button sv-button type="submit" [loading]="busy() === 'add'" [disabled]="!hostname().trim()">Dalej</button>
        </div>
      </form>
      }
    </sv-dialog>

    <sv-dialog heading="Usunąć domenę?" [open]="!!removing()" (closed)="removing.set(null)">
      @if (removing(); as d) {
        <p class="text-[13.5px] text-ink-soft"><strong class="text-ink">{{ d.hostname }}</strong> przestanie otwierać sklep.
          {{ d.primary ? 'Adresem głównym znowu będzie adres platformy.' : '' }} Rekord DNS u operatora domeny możesz potem usunąć.</p>
        <div class="mt-5 flex justify-end gap-2">
          <button sv-button variant="ghost" type="button" (click)="removing.set(null)">Anuluj</button>
          <button sv-button variant="danger" type="button" [loading]="busy() === d.id + ':remove'" (click)="remove(d)">Usuń domenę</button>
        </div>
      }
    </sv-dialog>
  `,
})
export class DomainsPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(DomainsApi);
  private readonly tenantApi = inject(TenantApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly status = STATUS;
  protected readonly canManage = this.ctx.can('DOMAINS_MANAGE');

  protected readonly overview = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.list(params) });
  protected readonly hostname = signal('');
  protected readonly busy = signal<string | null>(null);
  protected readonly addError = signal<string | null>(null);
  protected readonly removing = signal<StoreDomain | null>(null);
  protected readonly adding = signal(false);

  protected readonly platform = computed(() => this.overview.value()?.domains.find((d) => d.type === 'PLATFORM_SUBDOMAIN') ?? null);
  protected readonly customCount = computed(() => this.overview.value()?.domains.filter((d) => d.type === 'CUSTOM').length ?? 0);
  protected readonly planAllows = computed(() => this.ctx.hasFeature('domains.custom'));
  protected readonly primary = computed(() => this.overview.value()?.domains.find((d) => d.primary) ?? this.platform());
  /** Active addresses that could become the main one. */
  protected readonly primaryChoices = computed(() => this.overview.value()?.domains.filter((d) => !d.primary && d.status === 'ACTIVE') ?? []);
  protected readonly canAdd = computed(() => {
    const o = this.overview.value();
    return this.canManage && !!o?.available && this.planAllows() && this.customCount() < o.limit;
  });
  /** The merchant typed a bare domain: suggest the "www" address instead. */
  protected readonly apexTyped = computed(() => {
    const h = this.hostname().trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    return h && this.isApex(h) ? h : null;
  });
  private readonly waiting = computed(() => this.overview.value()?.domains.some((d) => d.type === 'CUSTOM' && d.status !== 'ACTIVE') ?? false);

  constructor() {
    const timer = setInterval(() => {
      if (this.waiting() && !this.busy() && typeof document !== 'undefined' && document.visibilityState === 'visible') {
        this.overview.reload();
      }
    }, POLL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** Two labels (e.g. "twojsklep.pl") or a second-level Polish domain ("twojsklep.com.pl"): probably the bare domain. */
  protected isApex(host: string): boolean {
    const parts = host.split('.');
    if (parts.length === 2) return true;
    return parts.length === 3 && parts[2] === 'pl' && ['com', 'net', 'org', 'info', 'biz', 'waw', 'krakow'].includes(parts[1]);
  }

  /** The domain as registered at the operator ("twojsklep.pl" for "www.twojsklep.pl"). */
  protected registered(host: string): string {
    const parts = host.split('.');
    const keep = parts.length > 3 && this.isApex(parts.slice(-3).join('.')) ? 3 : parts.length === 3 && this.isApex(host) ? 3 : 2;
    return parts.slice(-keep).join('.');
  }

  /** What goes into the "name" field at operators that append the domain themselves ("www"), or null for a bare domain. */
  protected hostPart(host: string): string | null {
    const reg = this.registered(host);
    return host.length > reg.length ? host.slice(0, host.length - reg.length - 1) : null;
  }

  protected openAdd(): void {
    this.hostname.set('');
    this.addError.set(null);
    this.adding.set(true);
  }

  protected checkedAt(iso: string): string {
    return new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  }

  protected copy(text: string | null): void {
    if (!text) return;
    void navigator.clipboard?.writeText(text).then(() => this.toast.success('Skopiowano do schowka.'));
  }

  protected async add(): Promise<void> {
    const host = this.hostname().trim();
    if (!host || this.busy()) return;
    this.busy.set('add');
    this.addError.set(null);
    try {
      await firstValueFrom(this.api.add(this.ctx.tenantId(), host));
      this.hostname.set('');
      this.adding.set(false);
      this.toast.success('Dodano domenę. Teraz ustaw rekord DNS u operatora.');
      this.overview.reload();
    } catch (e) {
      this.addError.set(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }

  protected async check(d: StoreDomain): Promise<void> {
    await this.run(d.id + ':check', async () => {
      const fresh = await firstValueFrom(this.api.check(this.ctx.tenantId(), d.id));
      this.toast.success(fresh.status === 'ACTIVE' ? 'Domena działa.' : 'Sprawdzono — domena jeszcze nie jest gotowa.');
    });
  }

  protected async makePrimary(d: StoreDomain): Promise<void> {
    await this.run(d.id + ':primary', async () => {
      await firstValueFrom(this.api.makePrimary(this.ctx.tenantId(), d.id));
      this.ctx.updateStore(await firstValueFrom(this.tenantApi.store(this.ctx.tenantId())));
      this.toast.success(`${d.hostname} jest teraz głównym adresem sklepu.`);
    });
  }

  protected async remove(d: StoreDomain): Promise<void> {
    await this.run(d.id + ':remove', async () => {
      await firstValueFrom(this.api.remove(this.ctx.tenantId(), d.id));
      this.removing.set(null);
      if (d.primary) this.ctx.updateStore(await firstValueFrom(this.tenantApi.store(this.ctx.tenantId())));
      this.toast.success('Usunięto domenę.');
    });
  }

  private async run(key: string, action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(key);
    try {
      await action();
      this.overview.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }
}
