import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, DiscountCode, DiscountCodesApi, DiscountKind } from '@shopivo/api-client';
import { firstValueFrom } from 'rxjs';
import {
  AlertComponent, BadgeComponent, ButtonComponent, DialogComponent, EmptyStateComponent, LoadingComponent, MenuComponent, MenuItemComponent, PageHeaderComponent, ToastService, icons,
} from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { CODE_STATUS, DiscountTabsComponent, KINDS, KIND_TITLES } from './discount-helpers';
import { PlanLock } from '../store/plan-lock';

/** Discounts: a quiet table (name, status, method, type, uses); "Utwórz rabat" starts by choosing the kind. */
@Component({
  selector: 'sv-discount-codes-page',
  imports: [PlanLock, RouterLink, LucideDynamicIcon, PageHeaderComponent, BadgeComponent, ButtonComponent, AlertComponent, LoadingComponent,
    EmptyStateComponent, DialogComponent, MenuComponent, MenuItemComponent, DiscountTabsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Promocje" description="Kody rabatowe i rabaty naliczane automatycznie w koszyku.">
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
      <div class="mt-6 overflow-x-auto rounded-[12px] border border-line bg-card">
        <table class="w-full min-w-[720px] text-left text-[13px]">
          <thead class="border-b border-line bg-canvas/60 text-[12px] text-ink-muted">
            <tr><th scope="col" class="px-4 py-2.5 font-medium">Tytuł</th><th scope="col" class="px-4 py-2.5 font-medium">Status</th>
              <th scope="col" class="px-4 py-2.5 font-medium">Metoda</th><th scope="col" class="px-4 py-2.5 font-medium">Typ</th>
              <th scope="col" class="px-4 py-2.5 text-right font-medium">Wykorzystano</th><th scope="col" class="w-12"><span class="sr-only">Akcje</span></th></tr>
          </thead>
          <tbody>
            @for (c of list.value(); track c.id) {
              <tr class="cursor-pointer border-b border-line last:border-0 hover:bg-hover" (click)="open(c)">
                <td class="px-4 py-3">
                  <a [routerLink]="[c.id]" class="font-medium text-ink hover:underline" (click)="$event.stopPropagation()">{{ c.code ?? c.title }}</a>
                  <p class="mt-0.5 text-[12px] text-ink-muted">{{ c.label }}</p>
                </td>
                <td class="px-4 py-3"><sv-badge [tone]="status[c.status].tone">{{ status[c.status].label }}</sv-badge></td>
                <td class="px-4 py-3 text-ink-soft">{{ c.method === 'CODE' ? 'Kod rabatowy' : 'Automatyczny' }}</td>
                <td class="px-4 py-3 text-ink-soft"><span class="inline-flex items-center gap-1.5"><svg [lucideIcon]="icon(c.kind)" [size]="14" class="text-ink-muted" />{{ kindTitles[c.kind] }}</span></td>
                <td class="px-4 py-3 text-right tabular-nums text-ink-soft">{{ c.usedCount }}{{ c.usageLimit ? ' / ' + c.usageLimit : '' }}</td>
                <td class="px-2 py-3 text-right" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
                  <sv-menu floating [label]="'Akcje: ' + (c.code ?? c.title)" triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-hover hover:text-ink">
                    <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
                    <a sv-menu-item [routerLink]="[c.id]"><svg [lucideIcon]="icons.pencil" />{{ canWrite ? 'Edytuj' : 'Otwórz' }}</a>
                    @if (c.code) {<button sv-menu-item type="button" (click)="copy(c.code)"><svg [lucideIcon]="icons.copy" />Kopiuj kod</button>}
                    @if (canWrite) {<button sv-menu-item type="button" class="!text-danger-ink" (click)="deleting.set(c)"><svg [lucideIcon]="icons.trash" />Usuń</button>}
                  </sv-menu>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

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
  private readonly toast = inject(ToastService);

  protected async copy(code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      this.toast.success(`Skopiowano kod ${code}.`);
    } catch {
      this.toast.error('Nie udało się skopiować kodu.');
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
