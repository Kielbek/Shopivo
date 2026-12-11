import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, DomainStatus, DomainsApi, StoreDomain, TenantApi } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, BadgeTone, ButtonComponent, DialogComponent, LoadingComponent, PageHeaderComponent, ToastService, icons,
} from '@shopivo/shared-ui';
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
    LoadingComponent, PlanLock],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Domeny" description="Adresy, pod którymi klienci otwierają Twój sklep." />
    <sv-plan-lock feature="domains.custom" text="Sklep działa pod adresem w domenie platformy. Podłączone domeny przestają działać, ale możesz je sprawdzić i usunąć." />

    @if (overview.isLoading() && !overview.hasValue()) {
      <sv-loading class="mt-6" variant="table" [rows]="2" />
    } @else if (overview.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać domen.</sv-alert>
    } @else if (overview.value(); as o) {
      @if (!o.available) {
        <sv-alert class="mt-6">Podłączanie własnych domen nie jest jeszcze włączone na tej platformie. Sklep działa pod adresem
          {{ platform()?.hostname }}.</sv-alert>
      }

      <section class="mt-6 overflow-hidden rounded-[12px] border border-line bg-card" aria-label="Domeny sklepu">
        @for (d of o.domains; track d.id) {
          <article class="border-b border-line p-5 last:border-0">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
              <svg [lucideIcon]="icons.domains" [size]="17" class="text-ink-soft" aria-hidden="true" />
              <h2 class="min-w-0 break-all text-[14.5px] font-semibold text-ink">
                @if (d.status === 'ACTIVE') {
                  <a [href]="'https://' + d.hostname" target="_blank" rel="noopener" class="hover:underline">{{ d.hostname }}</a>
                } @else {{{ d.hostname }}}
              </h2>
              @if (d.primary) {<sv-badge tone="brand">Główna</sv-badge>}
              @if (d.type === 'PLATFORM_SUBDOMAIN') {<sv-badge>Adres platformy</sv-badge>}
              @else {<sv-badge [tone]="status[d.status].tone">{{ status[d.status].label }}</sv-badge>}
              <span class="flex-1"></span>
              @if (canManage) {
                @if (!d.primary && d.status === 'ACTIVE') {
                  <button sv-button variant="secondary" size="sm" type="button" [loading]="busy() === d.id + ':primary'"
                    (click)="makePrimary(d)">Ustaw jako główną</button>
                }
                @if (d.type === 'CUSTOM') {
                  @if (o.available) {
                    <button sv-button variant="ghost" size="sm" type="button" [loading]="busy() === d.id + ':check'" (click)="check(d)">
                      <svg [lucideIcon]="icons.refresh" [size]="14" />Sprawdź teraz</button>
                  }
                  <button sv-button variant="ghost" size="sm" type="button" [attr.aria-label]="'Usuń domenę ' + d.hostname"
                    (click)="removing.set(d)"><svg [lucideIcon]="icons.trash" [size]="14" /></button>
                }
              }
            </div>

            @if (d.type === 'CUSTOM' && d.status !== 'ACTIVE') {
              <div class="mt-4 rounded-[10px] border border-line bg-canvas/60 p-4">
                <p class="text-[13px] font-medium text-ink">{{ d.status === 'VERIFIED'
                  ? 'Domena wskazuje na sklep. Cloudflare wydaje certyfikat SSL — to trwa zwykle kilka minut.'
                  : 'Dodaj ten rekord u operatora domeny (np. home.pl, OVH, nazwa.pl), w ustawieniach DNS:' }}</p>
                @if (d.status !== 'VERIFIED') {
                  <div class="mt-3 overflow-x-auto">
                    <table class="w-full min-w-[520px] text-left text-[12.5px]">
                      <thead class="text-ink-muted"><tr>
                        <th scope="col" class="pb-1.5 pr-4 font-medium">Typ</th><th scope="col" class="pb-1.5 pr-4 font-medium">Nazwa</th>
                        <th scope="col" class="pb-1.5 pr-4 font-medium">Wartość</th><th scope="col" class="pb-1.5 font-medium"><span class="sr-only">Kopiuj</span></th>
                      </tr></thead>
                      <tbody class="font-mono text-ink">
                        <tr>
                          <td class="py-1.5 pr-4">CNAME</td><td class="break-all py-1.5 pr-4">{{ d.hostname }}</td>
                          <td class="break-all py-1.5 pr-4">{{ o.cnameTarget }}</td>
                          <td class="py-1.5 text-right"><button sv-button variant="ghost" size="sm" type="button" (click)="copy(o.cnameTarget)"
                            aria-label="Kopiuj wartość CNAME"><svg [lucideIcon]="icons.copy" [size]="14" /></button></td>
                        </tr>
                        @if (d.ownershipTxtName && d.ownershipTxtValue) {
                          <tr class="text-ink-soft">
                            <td class="py-1.5 pr-4">TXT</td><td class="break-all py-1.5 pr-4">{{ d.ownershipTxtName }}</td>
                            <td class="break-all py-1.5 pr-4">{{ d.ownershipTxtValue }}</td>
                            <td class="py-1.5 text-right"><button sv-button variant="ghost" size="sm" type="button" (click)="copy(d.ownershipTxtValue)"
                              aria-label="Kopiuj wartość TXT"><svg [lucideIcon]="icons.copy" [size]="14" /></button></td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <p class="mt-2 text-[12.5px] leading-relaxed text-ink-muted">Rekord TXT jest opcjonalny — pozwala potwierdzić domenę, zanim
                    przełączysz na nią ruch. Zmiany DNS rozchodzą się od kilku minut do kilku godzin; sprawdzamy je automatycznie.
                    @if (isApex(d.hostname)) {<br /><strong class="text-ink-soft">To domena bez „www”.</strong> Wielu operatorów nie pozwala
                      ustawić CNAME dla samej domeny — użyj wtedy adresu www.{{ d.hostname }}, a domenę bez „www” przekieruj na niego u operatora.}
                  </p>
                }
                @if (d.lastError) {<p class="mt-2 text-[12.5px] text-danger-ink">Ostatni komunikat Cloudflare: {{ d.lastError }}</p>}
                @if (d.lastCheckedAt) {<p class="mt-1 text-[12px] text-ink-muted">Sprawdzono {{ checkedAt(d.lastCheckedAt) }}.</p>}
              </div>
            }
          </article>
        }
      </section>

      @if (canManage && o.available) {
        <section class="sv-card mt-5 p-5" aria-labelledby="add-domain">
          <h2 id="add-domain" class="text-[14px] font-semibold text-ink">Podłącz własną domenę</h2>
          <p class="mt-1 text-[13px] text-ink-soft">Domenę kupujesz u dowolnego operatora. Najprościej podłączyć adres z „www” albo subdomenę,
            np. www.twojsklep.pl lub sklep.twojafirma.pl.</p>
          @if (customCount() >= o.limit) {
            <p class="mt-3 text-[13px] text-ink-muted">Sklep ma już {{ o.limit }} domeny własne — usuń którąś, aby dodać kolejną.</p>
          } @else {
            <form class="mt-4 flex flex-col gap-3 sm:flex-row" (ngSubmit)="add()">
              <label for="hostname" class="sr-only">Nazwa domeny</label>
              <input id="hostname" name="hostname" class="sv-input flex-1" placeholder="www.twojsklep.pl" autocomplete="off" spellcheck="false"
                [ngModel]="hostname()" (ngModelChange)="hostname.set($event)" [disabled]="!planAllows()" maxlength="253" />
              <button sv-button type="submit" [loading]="busy() === 'add'" [disabled]="!planAllows() || !hostname().trim()">Dodaj domenę</button>
            </form>
            @if (addError(); as e) {<sv-alert tone="error" class="mt-3">{{ e }}</sv-alert>}
          }
        </section>
      }
    }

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

  protected readonly platform = computed(() => this.overview.value()?.domains.find((d) => d.type === 'PLATFORM_SUBDOMAIN') ?? null);
  protected readonly customCount = computed(() => this.overview.value()?.domains.filter((d) => d.type === 'CUSTOM').length ?? 0);
  protected readonly planAllows = computed(() => this.ctx.hasFeature('domains.custom'));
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
      this.toast.success('Dodano domenę. Teraz ustaw rekord DNS.');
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
