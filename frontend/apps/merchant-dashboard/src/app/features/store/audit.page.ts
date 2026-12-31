import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { TenantApi } from '@shopivo/api-client';
import { AuditLogEntry } from '@shopivo/shared-models';
import {
  AlertComponent, AvatarComponent, ButtonComponent, EmptyStateComponent, LoadingComponent,
  PagerComponent, ToastService, icons, rxResource, PageHeaderComponent } from '@shopivo/shared-ui';
import { auditIcon } from './audit-icons';
import { StoreContext } from './store-context';
import { auditActionLabel } from '../../shared/audit-labels';

const day = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
});
const clock = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' });

function area(action: string) {
  if (/^(catalog\.promotion|orders\.discount_code|marketing|newsletter)\./.test(action)) return { name: 'Marketing', icon: icons.discount };
  if (/^(orders?|shipping|invoicing)\./.test(action)) return { name: 'Zamówienia', icon: icons.orders };
  if (/^(catalog|product)\./.test(action)) return { name: 'Katalog', icon: icons.products };
  if (action.startsWith('team.')) return { name: 'Zespół', icon: icons.users };
  if (action.startsWith('store.domain.')) return { name: 'Domeny', icon: icons.domains };
  if (/^(subscription|store\.payments?|store\.payment_settings)\./.test(action)) return { name: 'Płatności', icon: icons.payments };
  if (/^(theme|template|content|blog|navigation|seo)\./.test(action)) return { name: 'Witryna', icon: icons.store };
  if (action.startsWith('store.')) return { name: 'Ustawienia', icon: icons.settings };
  return { name: 'Pozostałe', icon: icons.audit };
}

@Component({
  selector: 'sv-audit-page',
  imports: [PageHeaderComponent, AvatarComponent, PagerComponent, LucideDynamicIcon, ButtonComponent, LoadingComponent, AlertComponent, EmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Dziennik zdarzeń" description="Kto i kiedy zmienił coś w sklepie." class="mb-6">
      <button sv-button variant="secondary" size="sm" [disabled]="logs.isLoading()" (click)="refresh()">
        <svg [lucideIcon]="icons.refresh" [size]="15" />Odśwież
      </button>
    </sv-page-header>
    <section class="sv-card" aria-label="Zdarzenia w sklepie" [attr.aria-busy]="logs.isLoading()">
      @if (logs.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać dziennika.
          <button class="underline" (click)="refresh()">Spróbuj ponownie</button>
        </sv-alert></div>
      } @else if (logs.isLoading() && !logs.hasValue()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (logs.value(); as data) {
        @if (data.items.length || page()) {
          <div class="filters">
            <label class="search">
              <svg [lucideIcon]="icons.search" [size]="17" />
              <input type="search" aria-label="Szukaj zdarzenia, osoby lub adresu IP" placeholder="Szukaj zdarzenia, osoby lub IP"
                #search [value]="query()" (input)="query.set(search.value)" />
            </label>
            <select aria-label="Obszar sklepu" #scope [value]="category()" (change)="category.set(scope.value)">
              <option value="">Wszystkie obszary</option>
              @for (name of categories(); track name) { <option [value]="name">{{ name }}</option> }
            </select>
            <select aria-label="Wykonawca" #source [value]="actor()" (change)="actor.set(source.value)">
              <option value="">Wszyscy</option>
              <option value="USER">Zespół</option>
              <option value="SYSTEM">Automatyczne</option>
              <option value="PLATFORM_ADMIN">Pomoc techniczna</option>
              <option value="ANONYMOUS">Bez logowania</option>
            </select>
          </div>
          @if (data.totalPages > 1 || filtering()) {
            <div class="info" role="status">
              <span>Wyniki na tej stronie · {{ matches().length }} z {{ data.items.length }}</span>
              @if (filtering()) { <button class="text-primary font-medium" (click)="clear()">Wyczyść filtry</button> }
            </div>
          }
          @for (group of groups(); track group[0]) {
            <h2>{{ group[0] }}</h2>
            @for (row of group[1]; track row.entry.id) {
              @let entry = row.entry;
              <details>
                <summary>
                  <span class="symbol"><svg [lucideIcon]="row.icon" [size]="18" /></span>
                  <span class="event">{{ row.label }}</span>
                  <span class="actor">
                    @if (entry.actorName) { <sv-avatar [name]="row.actor" [src]="photo(entry)" size="sm" /> }
                    @else { <svg [lucideIcon]="icons.settings" [size]="16" /> }
                    {{ row.actor }}
                  </span>
                  <time [attr.datetime]="entry.createdAt">{{ row.time }}</time>
                  <svg class="arrow" [lucideIcon]="icons.chevronDown" [size]="16" />
                </summary>
                <dl>
                  <div><dt>Obszar</dt><dd>{{ row.area.name }}</dd></div>
                  <div><dt>Adres IP</dt><dd>{{ entry.ipAddress || 'Brak danych' }}</dd></div>
                  <div><dt>Kod zdarzenia</dt><dd>{{ entry.action }}</dd></div>
                  @if (entry.targetId) {
                    <div class="wide"><dt>Identyfikator obiektu</dt><dd>{{ entry.targetId }}</dd></div>
                  }
                  <div class="wide"><dt>Identyfikator zdarzenia</dt><dd>{{ entry.id }}
                    <button aria-label="Kopiuj identyfikator zdarzenia" title="Kopiuj identyfikator" (click)="copy(entry.id)">
                      <svg [lucideIcon]="icons.copy" [size]="15" />
                    </button>
                  </dd></div>
                </dl>
              </details>
            }
          } @empty {
            <sv-empty-state icon="audit" illustration="audit" title="Brak pasujących zdarzeń" description="Zmień zapytanie lub wybierz inne filtry." />
          }
          <sv-pager [(page)]="page" [totalPages]="data.totalPages">Łącznie zdarzeń · {{ data.totalItems }}</sv-pager>
        } @else {
          <sv-empty-state icon="audit" illustration="audit" title="Brak zdarzeń" description="Tutaj zobaczysz, kto i kiedy wprowadził zmiany w sklepie." />
        }
      }
    </section>
  `,
  styles: `
    :host {display:block;container:audit / inline-size;color:var(--color-ink);font-size:13px}
    header,.filters,.search,.actor,.symbol,.info {display:flex;align-items:center;gap:10px}
    header,.info {justify-content:space-between;flex-wrap:wrap}
    header {margin-bottom:20px}
    h1 {font-size:24px;letter-spacing:-.03em;font-weight:600}
    .filters {padding:16px 19px}
    .info {padding:0 20px 14px;font-size:12px;color:var(--color-ink-soft)}
    .search,select {min-width:0;height:36px;border:1px solid var(--color-line);border-radius:10px;padding:0 11px;background:var(--color-card)}
    .search {flex:1;color:var(--color-ink-muted)}
    input {flex:1;min-width:0;color:var(--color-ink);outline:none}
    .search:focus-within,select:focus-visible,summary:focus-visible {outline:2px solid var(--color-primary);outline-offset:-2px}
    h2 {padding:9px 20px;background:var(--color-table-head);font-size:12px;font-weight:550;color:var(--color-ink-soft);border-block:1px solid var(--color-line)}
    h2::first-letter {text-transform:uppercase}
    details + details {border-top:1px solid var(--color-line)}
    summary {display:grid;grid-template-columns:34px minmax(0,1fr) 26% 50px 16px;align-items:center;gap:14px;padding:13px 20px;cursor:pointer;list-style:none}
    summary::-webkit-details-marker {display:none}
    summary:hover,details[open] {background:var(--color-table-head)}
    .symbol {width:34px;height:34px;border-radius:12px;background:var(--color-primary-soft);color:var(--color-primary);justify-content:center}
    .event {font-weight:500}
    .actor,time,.arrow,dt {color:var(--color-ink-soft)}
    .actor {gap:8px}
    time {text-align:right;font-size:12px;font-variant-numeric:tabular-nums}
    details[open] .arrow {transform:rotate(180deg)}
    dl {display:grid;grid-template-columns:1fr 1fr 2fr;gap:14px;padding:4px 20px 18px 68px;font-size:12px}
    .wide {grid-column:1/-1}
    dd {margin-top:3px}
    dd button {vertical-align:middle;padding:4px}
    summary,dl {overflow-wrap:anywhere}
    @container audit (max-width:660px) {
      .filters {display:grid;grid-template-columns:1.2fr 1fr;padding:12px;gap:8px}
      .search {grid-column:1/-1}
      select {padding:0 5px;font-size:12px}
      summary {grid-template-columns:34px minmax(0,1fr) auto 15px;gap:4px 9px;padding:13px}
      .symbol,.arrow {grid-row:1/3}
      .arrow {grid-column:4}
      .event {grid-column:2/4}
      .actor {grid-column:2;font-size:12px}
      .actor sv-avatar,.actor svg {display:none}
      time {grid-column:3}
      dl {grid-template-columns:1fr 1fr;padding:4px 14px 15px}
      dl div:nth-child(3) {grid-column:1/-1}
      h2,.info {padding-inline:13px}
    }
    @container audit (max-width:340px) {
      h1 {font-size:19px}
      .filters {grid-template-columns:1fr}
    }
  `,
})
export class AuditPage {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(TenantApi);
  private readonly toast = inject(ToastService);
  protected readonly page = signal(0);
  protected readonly icons = icons;
  protected readonly query = signal('');
  protected readonly category = signal('');
  protected readonly actor = signal('');
  protected readonly filtering = computed(() => !!(this.query() || this.category() || this.actor()));
  protected readonly logs = rxResource({
    params: () => ({ tenantId: this.ctx.tenantId(), page: this.page() }),
    stream: ({ params }) => this.api.auditLogs(params.tenantId, params.page),
  });

  private readonly rows = computed(() => {
    const items = this.logs.hasValue() ? this.logs.value()?.items ?? [] : [];
    return items.map(entry => {
      const date = new Date(entry.createdAt);
      const actor = entry.actorName || this.actorFallback(entry);
      const label = auditActionLabel(entry.action);
      const text = [actor, label, entry.ipAddress, entry.action, entry.id, entry.targetId].join(' ').toLocaleLowerCase('pl');
      const section = area(entry.action);
      return {
        entry, actor, label, text, area: section, icon: auditIcon(entry.action) ?? section.icon,
        day: day.format(date), time: clock.format(date),
      };
    });
  });
  protected readonly categories = computed(() => [...new Set([...this.rows().map(r => r.area.name), this.category()])]
    .filter(Boolean).sort((a, b) => a.localeCompare(b, 'pl')));
  protected readonly matches = computed(() => {
    const q = this.query().trim().toLocaleLowerCase('pl');
    return this.rows().filter(row => (!this.actor() || row.entry.actorType === this.actor())
      && (!this.category() || row.area.name === this.category()) && row.text.includes(q));
  });
  protected readonly groups = computed(() => {
    const rows = this.matches();
    const groups = new Map<string, typeof rows>();
    for (const row of rows) {
      if (!groups.has(row.day)) groups.set(row.day, []);
      groups.get(row.day)!.push(row);
    }
    return [...groups];
  });

  protected clear(): void {
    this.query.set('');
    this.category.set('');
    this.actor.set('');
  }

  protected refresh(): void {
    if (this.page()) this.page.set(0);
    else this.logs.reload();
  }

  protected async copy(id: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(id);
      this.toast.success('Skopiowano identyfikator zdarzenia.');
    } catch {
      this.toast.error('Nie udało się skopiować. Zaznacz identyfikator i skopiuj go ręcznie.');
    }
  }

  protected photo(entry: AuditLogEntry): string | null {
    return entry.actorAvatarVersion && entry.actorUserId
      ? `/api/v1/tenants/${this.ctx.tenantId()}/members/${entry.actorUserId}/avatar?v=${entry.actorAvatarVersion}`
      : null;
  }

  protected actorFallback(entry: AuditLogEntry): string {
    switch (entry.actorType) {
      case 'PLATFORM_ADMIN': return 'Pomoc techniczna Sklepoo';
      case 'SYSTEM': return 'Automatycznie';
      case 'ANONYMOUS': return 'Bez logowania';
      default: return 'Usunięte konto';
    }
  }
}
