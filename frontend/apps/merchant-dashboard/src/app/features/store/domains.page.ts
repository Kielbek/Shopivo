import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, DomainStatus, DomainsApi, StoreDomain, StoresApi, TenantApi } from '@shopivo/api-client';
import {
  AlertComponent, BadgeTone, ButtonComponent, DialogComponent, MenuComponent, MenuItemComponent, LoadingComponent, ToastService, icons, rxResource, PageHeaderComponent } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { normalizeDomain } from './domain-name';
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
  imports: [PageHeaderComponent, FormsModule, LucideDynamicIcon, AlertComponent, ButtonComponent, DialogComponent,
    LoadingComponent, PlanLock, MenuComponent, MenuItemComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Domeny" description="Adres sklepu w platformie i podłączone domeny własne." class="mb-6">
      @if (canAdd()) {
        <button sv-button type="button" (click)="openAdd()"><svg [lucideIcon]="icons.plus" [size]="17" />Podłącz domenę</button>
      }
    </sv-page-header>
    <sv-plan-lock feature="domains.custom" text="Sklep działa pod adresem platformy. Własne domeny możesz sprawdzić lub usunąć." />
    @if (overview.isLoading() && !overview.hasValue()) {
      <sv-loading variant="table" [rows]="3" />
    } @else if (overview.error()) {
      <sv-alert tone="error">Nie udało się wczytać domen.
        <button class="underline" (click)="overview.reload()">Spróbuj ponownie</button>
      </sv-alert>
    } @else if (overview.value(); as o) {
      @if (!o.available) {
        <sv-alert class="block mb-4">Podłączanie własnych domen jest obecnie niedostępne.</sv-alert>
      }
      @for (d of ordered(); track d.id) {
        @let main = primary()?.id === d.id;
        @let custom = d.type === 'CUSTOM';
        @let active = d.status === 'ACTIVE';
        @let locked = custom && !planAllows();
        @if (!main && $index === (primary() ? 1 : 0)) {
          <h2 class="others">Pozostałe adresy</h2>
        }
        <article class="sv-card" [class.main]="main" [attr.aria-label]="d.hostname">
          @if (main) {
            <div class="top">
              <h2>Adres główny</h2>
              @if (canManage && primaryChoices().length) {
                <button sv-button variant="secondary" size="sm" (click)="selectPrimary(primaryChoices()[0])">Zmień adres główny</button>
              }
            </div>
          }
          <div class="address">
            <span class="symbol"><svg [lucideIcon]="main ? icons.domains : custom ? icons.link : icons.store" [size]="main ? 23 : 19" /></span>
            <div class="name">
              <h3>
                @if (active && !locked) {
                  <a [href]="url(d)" target="_blank" rel="noopener">{{ d.hostname }} <svg [lucideIcon]="icons.external" [size]="14" /></a>
                } @else { {{ d.hostname }} }
              </h3>
              <p>{{ custom ? 'Domena własna' : 'Adres platformy' }}
                @if (active && !locked && (d.sslStatus === 'active' || !custom) && url(d).startsWith('https://')) {
                  <span class="secure"><svg [lucideIcon]="icons.lock" [size]="13" /> HTTPS</span>
                }
              </p>
            </div>
            <span class="state" [attr.data-tone]="locked ? 'neutral' : status[d.status].tone">
              {{ locked ? 'Poza planem' : status[d.status].label }}
            </span>
            <div class="tools">
              @if (active && !locked) {
                <button class="copy" [attr.aria-label]="'Kopiuj adres ' + d.hostname" title="Kopiuj adres sklepu" (click)="copy(url(d))">
                  <svg [lucideIcon]="icons.copy" [size]="16" />
                </button>
              }
              @if (canManage && (custom || !main)) {
                <sv-menu floating [label]="'Akcje: ' + d.hostname" triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-hover">
                  <svg menu-trigger [lucideIcon]="icons.more" [size]="18" />
                  @if (!main && active && !locked) {
                    <button sv-menu-item (click)="selectPrimary(d)"><svg [lucideIcon]="icons.star" />Ustaw jako główną</button>
                  }
                  @if (custom && o.available) {
                    <button sv-menu-item (click)="check(d)"><svg [lucideIcon]="icons.refresh" />Sprawdź teraz</button>
                  }
                  @if (custom) {
                    <button sv-menu-item class="!text-danger-ink" (click)="removing.set(d)"><svg [lucideIcon]="icons.trash" />Usuń domenę</button>
                  }
                </sv-menu>
              }
            </div>
          </div>
          @if (main) {
            <p class="footnote">Ten adres pojawia się w wiadomościach do klientów i w linkach po płatności.</p>
          }
          @if (custom && !active && !locked && o.available) {
            <div class="setup">
              @if (d.status === 'VERIFIED') {
                <h4>Trwa wystawianie certyfikatu SSL</h4>
                <p>Domena jest zweryfikowana. Certyfikat włączy się automatycznie.</p>
              } @else {
                <h4>{{ d.status === 'FAILED' ? 'Sprawdź konfigurację DNS' : 'Skonfiguruj DNS u operatora domeny' }}</h4>
                <p>W strefie DNS dodaj poniższy rekord i zapisz zmiany. Pozostaw domyślną wartość TTL.</p>
                @for (record of records(d, o.cnameTarget); track record.type) {
                  @if (record.type === 'CNAME') {
                    <ng-container [ngTemplateOutlet]="dns" />
                    @if (hostPart(d.hostname); as short) {
                      <p class="hint">Jeśli panel dopisuje <code>.{{ registered(d.hostname) }}</code>, w polu nazwy wpisz tylko <b>{{ short }}</b>.</p>
                    } @else {
                      <p class="hint">Jeśli operator nie obsługuje CNAME dla domeny głównej, podłącz <b>www.{{ d.hostname }}</b> i ustaw przekierowanie u operatora.</p>
                    }
                  } @else {
                    <details>
                      <summary>Potwierdź własność przez TXT <span>Opcjonalnie</span></summary>
                      <p>Gdy domena kieruje do innego sklepu, możesz najpierw potwierdzić własność przez TXT. Ruch przełączysz później rekordem CNAME.</p>
                      <ng-container [ngTemplateOutlet]="dns" />
                    </details>
                  }
                  <ng-template #dns>
                    <dl class="record">
                      <div><dt>Typ</dt><dd>{{ record.type }}</dd></div>
                      @for (field of record.fields; track field.label) {
                        <div>
                          <dt>{{ field.label }}</dt>
                          <dd><code>{{ field.value }}</code>
                            <button class="copy" [attr.aria-label]="'Kopiuj ' + field.copy + ' ' + record.type" (click)="copy(field.value)">
                              <svg [lucideIcon]="icons.copy" [size]="15" />
                            </button>
                          </dd>
                        </div>
                      }
                    </dl>
                  </ng-template>
                }
              }
              @if (d.lastError) { <p class="problem" role="alert">{{ d.lastError }}</p> }
              <div class="verify">
                <div>
                  <p>{{ d.lastCheckedAt ? 'Ostatnie sprawdzenie · ' + checkedAt(d.lastCheckedAt) : 'Oczekiwanie na pierwsze sprawdzenie' }}</p>
                  <small>Zmiany DNS mogą potrwać kilka godzin.</small>
                </div>
                @if (canManage) {
                  <button sv-button size="sm" variant="secondary" [loading]="busy() === d.id + ':check'" [disabled]="!!busy()" (click)="check(d)">
                    <svg [lucideIcon]="icons.refresh" [size]="15" />Sprawdź teraz
                  </button>
                }
              </div>
            </div>
          }
        </article>
      }
      @if (o.available && planAllows()) {
        <div class="limit">
          <span>Domeny własne · {{ customCount() }} z {{ o.limit }}</span>
          @if (customCount() >= o.limit) { <span>Limit osiągnięty. Aby podłączyć kolejny adres, usuń jeden z obecnych.</span> }
        </div>
        @if (!customCount() && canManage) {
          <section class="sv-card guide">
            <h2>Jak podłączyć własną domenę?</h2>
            <ol>
              <li>Wybierz „Podłącz domenę” i wpisz adres, który masz u operatora.</li>
              <li>Skopiuj pokazany rekord CNAME do ustawień DNS u operatora.</li>
              <li>Po weryfikacji DNS i aktywacji SSL możesz ustawić nowy adres jako główny.</li>
            </ol>
          </section>
        }
      }
    }

    <sv-dialog heading="Podłącz domenę" [open]="adding()" (closed)="adding.set(false)" [width]="490" [sheet]="true">
      @if (adding()) {
        <form id="domain-form" (ngSubmit)="add()" class="mt-2">
          <label for="hostname" class="sv-label">Adres domeny</label>
          <input id="hostname" name="hostname" class="sv-input" placeholder="www.twojsklep.pl" inputmode="url"
            autocomplete="off" autocapitalize="none" spellcheck="false" [disabled]="!!busy()"
            [ngModel]="hostname()" (ngModelChange)="hostname.set($event); addError.set(null)" />
          @if (normalized() && normalized() !== hostname().trim()) {
            <p class="mt-2">Podłączymy <b>{{ normalized() }}</b></p>
          }
          @if (apexTyped(); as apex) {
            <div class="note">Nie każdy operator obsługuje CNAME dla domeny bez „www”.
              <button type="button" class="block font-medium text-primary" (click)="hostname.set('www.' + apex); addError.set(null)">Użyj www.{{ apex }}</button>
            </div>
          }
          <p class="mt-3">Po dodaniu adresu pokażemy rekord DNS do skopiowania. Adres główny sklepu pozostanie bez zmian.</p>
          @if (addError(); as e) { <sv-alert tone="error" class="block mt-3">{{ e }}</sv-alert> }
        </form>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" (click)="adding.set(false)">Anuluj</button>
        <button sv-button type="submit" form="domain-form" [loading]="busy() === 'add'" [disabled]="!hostname().trim() || !canAdd()">Dodaj domenę</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Zmień adres główny" [open]="!!selected()" (closed)="selected.set(null)" [sheet]="true">
      <p>Wybierz aktywną domenę dla nowych linków w sklepie i wiadomościach do klientów.</p>
      @for (d of primaryChoices(); track d.id) {
        <label class="choice"><input type="radio" name="primary" [checked]="selected() === d.id" (change)="selected.set(d.id)" />{{ d.hostname }}</label>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" (click)="selected.set(null)">Anuluj</button>
        <button sv-button [disabled]="!chosen()" [loading]="!!busy()" (click)="makePrimary()">Zapisz zmianę</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Usunąć domenę?" [open]="!!removing()" (closed)="removing.set(null)" [sheet]="true">
      @if (removing(); as d) {
        <p><strong>{{ d.hostname }}</strong> przestanie otwierać sklep.
          @if (d.primary) { Adresem głównym będzie <strong>{{ platform()?.hostname }}</strong>. }
          Rekordy DNS u operatora pozostaną bez zmian.</p>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" (click)="removing.set(null)">Anuluj</button>
        <button sv-button variant="danger" [loading]="!!busy()" (click)="remove()">Usuń domenę</button>
      </ng-container>
    </sv-dialog>
  `,
  styles: `
    :host { display:block; container: domains / inline-size; color:var(--color-ink); }
    header, .top, .verify, .limit, .tools, .state, .copy, .choice, dd, summary { display:flex; align-items:center; gap:10px; }
    header, .top, .verify, .limit { flex-wrap:wrap; justify-content:space-between; }
    header { margin-bottom:21px; }
    h2 { font-size:16px; font-weight:600; letter-spacing:-.02em; }
    .top, .guide { padding:18px 21px; }
    .top { border-bottom:1px solid var(--color-line); }
    .others { margin:25px 0 12px; }
    article + article { margin-top:12px; }
    .address { display:grid; grid-template-columns:auto minmax(0,1fr) auto auto; align-items:center; gap:14px; padding:19px 21px; }
    .symbol { display:grid; place-items:center; width:38px; height:38px; border-radius:12px; background:var(--color-chip); color:var(--color-ink-soft); }
    .main .symbol { width:46px; height:46px; color:var(--color-primary); background:var(--color-primary-soft); border-radius:12px; }
    h3 { font-weight:550; font-size:14px; }
    .main h3 { font-size:17px; letter-spacing:-.02em; }
    h3 svg { display:inline; margin-left:3px; color:var(--color-ink-soft); }
    h3 a:hover { text-decoration:underline; }
    p, h3, code, .choice, .note { overflow-wrap:anywhere; }
    .name p, small, .limit { font-size:12.5px; color:var(--color-ink-soft); }
    .name p { margin-top:3px; }
    .secure { display:inline-flex; gap:4px; align-items:center; margin-left:9px; vertical-align:middle; }
    .state { border-radius:30px; background:var(--color-chip); font-size:12px; font-weight:500; gap:6px; padding:4px 10px; }
    .state:before { content:''; width:6px; height:6px; border-radius:50%; background:currentColor; }
    [data-tone=success] { color:var(--color-success-ink); background:var(--color-success-soft); }
    [data-tone=warning] { color:var(--color-warning-ink); background:var(--color-warning-soft); }
    [data-tone=info], .note { color:var(--color-primary); background:var(--color-primary-soft); }
    [data-tone=danger], .problem { color:var(--color-danger-ink); background:var(--color-danger-soft); }
    .tools { gap:3px; }
    .copy { flex:none; width:32px; height:32px; border-radius:50%; justify-content:center; cursor:pointer; color:var(--color-ink-soft); }
    .copy:hover { background:var(--color-chip); color:var(--color-primary); }
    .footnote { padding:0 21px 19px; color:var(--color-ink-soft); font-size:13px; }
    .setup { border-top:1px solid var(--color-line); padding:19px 21px 16px; font-size:13px; color:var(--color-ink-soft); }
    h4 { font-size:14px; font-weight:550; margin-bottom:4px; color:var(--color-ink); }
    .record { display:grid; grid-template-columns:auto minmax(0,1fr) minmax(0,1.3fr); gap:18px; margin:15px 0 9px;
      border-radius:12px; padding:12px 15px; background:var(--color-table-head); }
    dt { font-size:12px; margin-bottom:2px; }
    dd { min-height:32px; font-weight:500; justify-content:space-between; color:var(--color-ink); }
    code { font-size:12.5px; user-select:all; }
    .hint { font-size:12.5px; }
    summary { cursor:pointer; font-weight:500; color:var(--color-ink); margin:16px 0 6px; }
    summary:before { content:''; width:7px; height:7px; border-right:1.5px solid; border-bottom:1.5px solid; transform:rotate(-45deg); }
    details[open] summary:before { transform:rotate(45deg); }
    summary span { color:var(--color-ink-muted); font-weight:400; font-size:12px; }
    .verify { margin-top:17px; padding-top:16px; border-top:1px solid var(--color-line); }
    .verify p { color:var(--color-ink); font-size:12.5px; }
    .limit { margin:14px 0; }
    .note, .problem { padding:12px; border-radius:10px; margin-top:12px; }
    .choice { padding:12px; margin-top:10px; border:1px solid var(--color-line); border-radius:10px; cursor:pointer; color:var(--color-ink); }
    .choice:has(:checked) { border-color:var(--color-primary); background:var(--color-primary-soft); }
    .choice input { accent-color:#245ab8; }
    ol { list-style:decimal; padding-left:19px; color:var(--color-ink-soft); font-size:13px; }
    li { padding-left:4px; margin-top:10px; }
    @container domains (max-width:580px) {
      .address { grid-template-columns:auto minmax(0,1fr) auto; gap:10px; padding:16px; }
      .tools { grid-column:3; grid-row:1; }
      .state { grid-column:2/-1; justify-self:start; }
      .main .symbol { width:36px; height:36px; }
      .main h3 { font-size:15px; }
      .top,.guide,.setup { padding:16px; }
      .footnote { padding:0 16px 16px; }
      .record { grid-template-columns:minmax(0,1fr); gap:8px; }
      .record > div:first-child { display:flex; align-items:center; gap:14px; }
      summary { flex-wrap:wrap; }
    }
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

  private readonly configApi = inject(StoresApi);
  private readonly config = rxResource({ stream: () => this.configApi.config() });
  private readonly data = computed(() => this.overview.hasValue() ? this.overview.value() : null);
  private readonly domains = computed(() => this.data()?.domains.filter(d => d.status !== 'REMOVED') ?? []);
  protected readonly platform = computed(() => this.domains().find(d => d.type === 'PLATFORM_SUBDOMAIN'));
  protected readonly customCount = computed(() => this.domains().filter(d => d.type === 'CUSTOM').length);
  protected readonly planAllows = computed(() => this.ctx.hasFeature('domains.custom'));
  protected readonly primary = computed(() => (this.planAllows() && this.domains().find(d => d.primary)) || this.platform());
  protected readonly ordered = computed(() => {
    const main = this.primary();
    return main ? [main, ...this.domains().filter(d => d.id !== main.id)] : this.domains();
  });
  protected readonly primaryChoices = computed(() => this.domains().filter(d =>
    d.id !== this.primary()?.id && d.status === 'ACTIVE' && (d.type !== 'CUSTOM' || this.planAllows())));
  protected readonly selected = signal<string | null>(null);
  protected readonly chosen = computed(() => this.primaryChoices().find(d => d.id === this.selected()));
  protected readonly canAdd = computed(() => {
    const o = this.data();
    return this.canManage && !!o?.available && this.planAllows() && this.customCount() < o.limit;
  });
  protected readonly normalized = computed(() => normalizeDomain(this.hostname()));
  protected readonly apexTyped = computed(() => {
    const h = this.normalized();
    return h && this.isApex(h) ? h : null;
  });
  private readonly waiting = computed(() => this.data()?.available && this.planAllows() &&
    this.domains().some(d => d.type === 'CUSTOM' && d.status !== 'ACTIVE'));

  protected url(d: StoreDomain): string {
    const template = d.type === 'PLATFORM_SUBDOMAIN' && this.config.hasValue() ? this.config.value().storefrontUrlTemplate : null;
    return (template || 'https://{host}').replace('{host}', d.hostname);
  }

  protected records(d: StoreDomain, target: string) {
    const record = (type: string, name: string, value: string) => ({ type, fields: [
      { label: 'Nazwa / host', copy: 'nazwę', value: name },
      { label: 'Wartość', copy: 'wartość', value },
    ] });
    const rows = [record('CNAME', d.hostname, target)];
    if (d.ownershipTxtName && d.ownershipTxtValue) rows.push(record('TXT', d.ownershipTxtName, d.ownershipTxtValue));
    return rows;
  }

  protected selectPrimary(d: StoreDomain): void {
    this.selected.set(d.id);
  }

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

  protected async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toast.success('Skopiowano do schowka.');
    } catch {
      this.toast.error('Nie udało się skopiować. Zaznacz tekst i skopiuj go ręcznie.');
    }
  }

  protected async add(): Promise<void> {
    if (!this.canAdd() || this.busy()) return;
    const host = this.normalized();
    if (!host) {
      this.addError.set('Wpisz poprawną domenę, np. www.twojsklep.pl, bez portu i danych logowania.');
      return;
    }
    if (this.domains().some(d => d.hostname.toLowerCase() === host)) {
      this.addError.set('Ten adres jest już na liście domen sklepu.');
      return;
    }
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
    if (!this.canManage || !this.data()?.available) return;
    await this.run(d.id + ':check', async () => {
      const fresh = await firstValueFrom(this.api.check(this.ctx.tenantId(), d.id));
      if (fresh.status === 'FAILED') this.toast.error(fresh.lastError || 'Sprawdź konfigurację DNS.');
      else this.toast.success(this.status[fresh.status].label + ' · ' + fresh.hostname);
    });
  }

  protected async makePrimary(): Promise<void> {
    const d = this.chosen();
    if (!d || !this.canManage) return;
    await this.run(d.id + ':primary', async () => {
      await firstValueFrom(this.api.makePrimary(this.ctx.tenantId(), d.id));
      this.selected.set(null);
      await this.refreshStore();
      this.toast.success(`${d.hostname} jest teraz głównym adresem sklepu.`);
    });
  }

  protected async remove(): Promise<void> {
    const d = this.domains().find(item => item.id === this.removing()?.id);
    if (!d || d.type !== 'CUSTOM' || !this.canManage) return;
    await this.run(d.id + ':remove', async () => {
      await firstValueFrom(this.api.remove(this.ctx.tenantId(), d.id));
      this.removing.set(null);
      if (d.primary) await this.refreshStore();
      this.toast.success('Usunięto domenę.');
    });
  }

  private async refreshStore(): Promise<void> {
    try {
      this.ctx.updateStore(await firstValueFrom(this.tenantApi.store(this.ctx.tenantId())));
    } catch {
      this.toast.error('Zapisano zmianę, ale nie udało się odświeżyć danych sklepu.');
    }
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
