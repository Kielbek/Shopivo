import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, DiscountCode, DiscountCodesApi, DiscountKind, StoresApi } from '@shopivo/api-client';
import { catchError, firstValueFrom, of } from 'rxjs';
import {
  AlertComponent, BadgeComponent, ButtonComponent, DialogComponent, EmptyStateComponent, LoadingComponent, MenuComponent, MenuItemComponent, PageHeaderComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { CODE_STATUS, DiscountTabsComponent, KINDS, KIND_TITLES, generateCode, toInput } from './discount-helpers';
import { DiscountPrintDialog } from './discount-print';
import { PlanLock } from '../store/plan-lock';

type Filter = 'ALL' | 'ACTIVE' | 'SCHEDULED' | 'ENDED';
const ENDED = new Set(['EXPIRED', 'USED_UP', 'DISABLED']);
const DAY = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Discounts: a short summary, filters and search over a quiet table (discount, status, type, validity, usage). The row
 * menu copies the code or a link that types it in at checkout, prints a card, duplicates, switches on/off and deletes.
 */
@Component({
  selector: 'sv-discount-codes-page',
  imports: [PlanLock, FormsModule, RouterLink, LucideDynamicIcon, DiscountPrintDialog, PageHeaderComponent, BadgeComponent, ButtonComponent, AlertComponent, LoadingComponent,
    EmptyStateComponent, DialogComponent, MenuComponent, MenuItemComponent, DiscountTabsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Rabaty i kody" description="Kody rabatowe i rabaty naliczane automatycznie w koszyku.">
      @if (canWrite) {<button sv-button type="button" (click)="choosing.set(true)">Utwórz rabat</button>}
    </sv-page-header>
    <sv-discount-tabs />
    <sv-plan-lock feature="marketing.tools" />

    @if (list.isLoading() && !list.value()) {
      <sv-loading class="mt-6" variant="table" [rows]="4" />
    } @else if (list.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać rabatów.</sv-alert>
    } @else if (!list.value()?.length) {
      <div class="mt-6 rounded-[12px] border border-line bg-card">
        <sv-empty-state icon="discount" illustration="discounts" title="Nie masz jeszcze rabatów"
          description="Kod LATO10 na −10% zamówienia, 2 + 1 gratis albo darmowa dostawa od 200 zł — kodem przy kasie albo automatycznie.">
          @if (canWrite) {<button sv-button type="button" class="mt-4" (click)="choosing.set(true)">Utwórz rabat</button>}
        </sv-empty-state>
      </div>
    } @else {
      @let all = list.value() ?? [];
      <div class="mt-6 grid grid-cols-2 overflow-hidden rounded-[12px] border border-line bg-card sm:grid-cols-4">
        @for (st of stats(); track st.label; let i = $index) {
          <div class="border-line px-4 py-3.5" [class]="['', 'border-l', 'max-sm:border-t sm:border-l', 'max-sm:border-t border-l'][i]">
            <p class="text-[12px] text-ink-muted">{{ st.label }}</p>
            <p class="mt-1 text-[20px] font-semibold tabular-nums tracking-[-0.01em] text-ink">{{ st.value }}</p>
          </div>
        }
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div class="inline-flex max-w-full overflow-x-auto rounded-[9px] bg-chip p-0.5" role="tablist" aria-label="Filtr statusu">
          @for (f of filters; track f.id) {
            <button type="button" role="tab" class="shrink-0 whitespace-nowrap rounded-[7px] px-3 py-1.5 text-[13px] font-medium transition"
              [class]="filter() === f.id ? 'bg-card text-ink shadow-[0_1px_2px_rgb(0_0_0/.12)]' : 'text-ink-soft hover:text-ink'"
              [attr.aria-selected]="filter() === f.id" (click)="filter.set(f.id)">{{ f.label }} <span class="tabular-nums text-ink-muted">{{ count(f.id) }}</span></button>
          }
        </div>
        <label class="relative w-full sm:w-64">
          <span class="sr-only">Szukaj rabatu</span>
          <svg [lucideIcon]="icons.search" [size]="15" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input type="search" class="sv-input h-[34px] pl-9 text-[13px]" placeholder="Szukaj kodu lub nazwy" [ngModel]="query()" (ngModelChange)="query.set($event)" />
        </label>
      </div>

      <div class="mt-3 overflow-x-auto rounded-[12px] border border-line bg-card">
        <table class="w-full min-w-[820px] text-left text-[13px]">
          <thead class="border-b border-line bg-table-head text-[12px] text-ink-muted">
            <tr><th scope="col" class="px-4 py-2.5 font-medium">Rabat</th><th scope="col" class="px-4 py-2.5 font-medium">Status</th>
              <th scope="col" class="px-4 py-2.5 font-medium">Typ</th><th scope="col" class="px-4 py-2.5 font-medium">Ważność</th>
              <th scope="col" class="px-4 py-2.5 font-medium">Wykorzystanie</th><th scope="col" class="w-12"><span class="sr-only">Akcje</span></th></tr>
          </thead>
          <tbody>
            @for (c of visible(); track c.id) {
              <tr class="cursor-pointer border-b border-line last:border-0 hover:bg-hover" (click)="open(c)">
                <td class="max-w-[320px] px-4 py-3">
                  <div class="flex items-center gap-2">
                    <a [routerLink]="[c.id]" class="truncate font-medium text-ink hover:underline" [class.font-mono]="!!c.code" [class.tracking-[0.02em]]="!!c.code" (click)="$event.stopPropagation()">{{ c.code ?? c.title }}</a>
                    @if (c.code) {
                      <button type="button" class="grid size-6 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-chip hover:text-ink" [attr.aria-label]="'Kopiuj kod ' + c.code" (click)="$event.stopPropagation(); copy(c.code, 'kod')">
                        <svg [lucideIcon]="icons.copy" [size]="13" /></button>
                    } @else {<span class="shrink-0 rounded-full bg-chip px-2 py-px text-[11.5px] text-ink-soft">Automatyczny</span>}
                  </div>
                  <p class="mt-0.5 truncate text-[12px] text-ink-muted">{{ c.label }}{{ c.uniqueTotal ? ' · ' + c.uniqueTotal + ' kodów jednorazowych' : '' }}</p>
                </td>
                <td class="px-4 py-3"><sv-badge [tone]="status[c.status].tone">{{ status[c.status].label }}</sv-badge></td>
                <td class="px-4 py-3 text-ink-soft"><span class="inline-flex items-center gap-1.5"><svg [lucideIcon]="icon(c.kind)" [size]="14" class="text-ink-muted" />{{ kindTitles[c.kind] }}</span></td>
                <td class="whitespace-nowrap px-4 py-3 text-ink-soft">{{ validity(c) }}</td>
                <td class="px-4 py-3">
                  <span class="tabular-nums text-ink">{{ c.usedCount }}</span><span class="tabular-nums text-ink-muted">{{ c.usageLimit ? ' / ' + c.usageLimit : '' }}</span>
                  @if (c.usageLimit) {
                    <span class="mt-1.5 block h-1 w-24 overflow-hidden rounded-full bg-chip" aria-hidden="true">
                      <span class="block h-full rounded-full bg-ink" [style.width.%]="Math.min(100, (c.usedCount / c.usageLimit) * 100)"></span></span>
                  }
                </td>
                <td class="px-2 py-3 text-right" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
                  <sv-menu floating [label]="'Akcje: ' + (c.code ?? c.title)" triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-hover hover:text-ink">
                    <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
                    <a sv-menu-item [routerLink]="[c.id]"><svg [lucideIcon]="icons.pencil" />{{ canWrite ? 'Edytuj' : 'Otwórz' }}</a>
                    @if (c.code) {
                      <button sv-menu-item type="button" (click)="copy(c.code, 'kod')"><svg [lucideIcon]="icons.copy" />Kopiuj kod</button>
                      @if (storeUrl()) {<button sv-menu-item type="button" (click)="copy(codeLink(c.code), 'link')"><svg [lucideIcon]="icons.link" />Kopiuj link z kodem</button>}
                      <button sv-menu-item type="button" (click)="printing.set(c)"><svg [lucideIcon]="icons.printer" />Karta do druku</button>
                    }
                    @if (canWrite) {
                      <button sv-menu-item type="button" (click)="duplicate(c)"><svg [lucideIcon]="icons.folderPlus" />Duplikuj</button>
                      <button sv-menu-item type="button" (click)="toggle(c)"><svg [lucideIcon]="c.active ? icons.eyeOff : icons.eye" />{{ c.active ? 'Wyłącz' : 'Włącz' }}</button>
                      <button sv-menu-item type="button" class="!text-danger-ink" (click)="deleting.set(c)"><svg [lucideIcon]="icons.trash" />Usuń</button>
                    }
                  </sv-menu>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="px-4 py-10 text-center text-ink-muted">
                Brak rabatów dla tego filtra{{ query() ? ' i wyszukiwania „' + query() + '”' : '' }}.
                <button type="button" class="ml-1 font-medium text-ink underline underline-offset-2" (click)="filter.set('ALL'); query.set('')">Pokaż wszystkie</button>
              </td></tr>
            }
          </tbody>
        </table>
      </div>
      @if (all.length) {<p class="mt-3 text-[12px] text-ink-muted">Wykorzystanie liczy złożone zamówienia bez anulowanych.</p>}
    }

    <sv-discount-print [discount]="printing()" [open]="!!printing()" (closed)="printing.set(null)" />

    <sv-dialog heading="Usunąć rabat?" [open]="!!deleting()" (closed)="deleting.set(null)">
      Rabat „{{ deleting()?.code ?? deleting()?.title }}” przestanie działać od razu{{ deleting()?.usedCount ? ' — złożone już zamówienia zachowają naliczony rabat' : '' }}. Tego nie da się cofnąć.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="deleting.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="remove()">Usuń rabat</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Wybierz typ rabatu" [width]="600" [open]="choosing()" (closed)="choosing.set(false)">
      <ul class="-mx-3 -mt-1">
        @for (k of kinds; track k.kind) {
          <li class="border-b border-line last:border-0">
            <button type="button" class="flex w-full items-center gap-3 rounded-[8px] px-3 py-3 text-left hover:bg-hover focus-visible:bg-hover focus-visible:outline-none" (click)="start(k.kind)">
              <svg [lucideIcon]="icons[k.icon]" [size]="16" class="shrink-0 text-ink-soft" />
              <span class="min-w-0 flex-1"><span class="block text-[13.5px] font-medium text-ink">{{ k.title }}</span>
                <span class="block text-[12.5px] text-ink-muted">{{ k.text }}</span></span>
              <svg [lucideIcon]="icons.chevronRight" [size]="15" class="shrink-0 text-ink-muted" />
            </button>
          </li>
        }
      </ul>
      <ng-container dialog-actions>
        <button sv-button size="sm" variant="secondary" type="button" (click)="choosing.set(false)">Anuluj</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class DiscountCodesPage {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(DiscountCodesApi);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly kinds = KINDS;
  protected readonly kindTitles = KIND_TITLES;
  protected readonly status = CODE_STATUS;
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');
  protected readonly choosing = signal(false);
  protected readonly deleting = signal<DiscountCode | null>(null);
  protected readonly busy = signal(false);
  protected readonly printing = signal<DiscountCode | null>(null);
  protected readonly filter = signal<Filter>('ALL');
  protected readonly query = signal('');
  protected readonly Math = Math;
  private readonly toast = inject(ToastService);
  private readonly stores = inject(StoresApi);
  private readonly config = rxResource({ stream: () => this.stores.config().pipe(catchError(() => of(null))) });

  protected readonly filters: { id: Filter; label: string }[] = [
    { id: 'ALL', label: 'Wszystkie' }, { id: 'ACTIVE', label: 'Aktywne' }, { id: 'SCHEDULED', label: 'Zaplanowane' }, { id: 'ENDED', label: 'Zakończone' },
  ];

  protected readonly storeUrl = computed(() => {
    const host = this.ctx.store()?.primaryHostname;
    return host ? (this.config.value()?.storefrontUrlTemplate ?? 'https://{host}').replace('{host}', host).replace(/\/+$/, '') : null;
  });

  protected readonly stats = computed(() => {
    const all = this.list.value() ?? [];
    return [
      { label: 'Aktywne', value: all.filter((c) => c.status === 'ACTIVE').length },
      { label: 'Zaplanowane', value: all.filter((c) => c.status === 'SCHEDULED').length },
      { label: 'Kody do wpisania', value: all.filter((c) => c.method === 'CODE').length },
      { label: 'Wykorzystania łącznie', value: all.reduce((n, c) => n + c.usedCount, 0) },
    ];
  });

  protected readonly visible = computed(() => {
    const q = this.query().trim().toLowerCase();
    return (this.list.value() ?? []).filter((c) => this.matches(c, this.filter()))
      .filter((c) => !q || [c.code, c.title, c.label].some((v) => v?.toLowerCase().includes(q)));
  });

  protected count(f: Filter): number {
    return (this.list.value() ?? []).filter((c) => this.matches(c, f)).length;
  }

  private matches(c: DiscountCode, f: Filter): boolean {
    return f === 'ALL' || (f === 'ENDED' ? ENDED.has(c.status) : c.status === f);
  }

  protected validity(c: DiscountCode): string {
    const start = c.startsAt ? new Date(c.startsAt) : null, end = c.endsAt ? new Date(c.endsAt) : null;
    if (start && start.getTime() > Date.now()) return end ? `${DAY.format(start)} – ${DAY.format(end)}` : `Od ${DAY.format(start)}`;
    if (end) return end.getTime() < Date.now() ? `Zakończony ${DAY.format(end)}` : `Do ${DAY.format(end)}`;
    return 'Bez daty końca';
  }

  protected codeLink(code: string): string {
    return `${this.storeUrl()}/?kod=${encodeURIComponent(code)}`;
  }

  protected async duplicate(c: DiscountCode): Promise<void> {
    const input = { ...toInput(c), active: false, version: undefined };
    if (c.method === 'CODE') input.code = generateCode(c.kind === 'FREE_SHIPPING' ? 'DOSTAWA' : 'RABAT');
    else input.title = `${c.title ?? 'Rabat'} (kopia)`.slice(0, 80);
    try {
      const copy = await firstValueFrom(this.api.create(this.ctx.tenantId(), input));
      this.toast.success('Utworzono kopię rabatu — jest wyłączona, sprawdź ją i włącz.');
      void this.router.navigate(['/sklep', this.ctx.tenantId(), 'promocje', 'kody', copy.id]);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }

  protected async toggle(c: DiscountCode): Promise<void> {
    try {
      await firstValueFrom(this.api.update(this.ctx.tenantId(), c.id, { ...toInput(c), active: !c.active }));
      this.toast.success(c.active ? 'Rabat wyłączony.' : 'Rabat włączony.');
      this.list.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }

  protected async copy(text: string, what: 'kod' | 'link'): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toast.success(what === 'kod' ? `Skopiowano kod ${text}.` : 'Skopiowano link — kod wpisze się przy kasie.');
    } catch {
      this.toast.error('Nie udało się skopiować.');
    }
  }

  protected async remove(): Promise<void> {
    const c = this.deleting();
    if (!c) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.remove(this.ctx.tenantId(), c.id));
      this.toast.success('Rabat usunięty.');
      this.deleting.set(null);
      this.list.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected readonly list = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.list(params) });

  protected icon(kind: DiscountKind) {
    return icons[KINDS.find((k) => k.kind === kind)!.icon];
  }

  protected open(c: DiscountCode): void {
    void this.router.navigate(['/sklep', this.ctx.tenantId(), 'promocje', 'kody', c.id]);
  }

  protected start(kind: DiscountKind): void {
    this.choosing.set(false);
    void this.router.navigate(['/sklep', this.ctx.tenantId(), 'promocje', 'kody', 'nowy'], { queryParams: { typ: kind } });
  }
}
