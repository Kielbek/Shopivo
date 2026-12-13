import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, Promotion, PromotionStatus, PromotionsApi } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, BadgeTone, ButtonComponent, CardComponent, DialogComponent, EmptyStateComponent, LoadingComponent, MenuComponent, MenuItemComponent,
  PageHeaderComponent, TabOption, TabsComponent, ToastService, icons, plural,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { DiscountTabsComponent } from './discount-helpers';
import { OccasionCalendarComponent } from './occasion-calendar';
import { occasion } from './occasions';
import { artDataUrl } from './promo-art';
import { artFor, progress, rangeLabel, shortDate } from './promotion-helpers';
import { PlanLock } from '../store/plan-lock';

const STATUS: Record<PromotionStatus, { label: string; tone: BadgeTone }> = {
  ACTIVE: { label: 'Trwa', tone: 'success' }, SCHEDULED: { label: 'Zaplanowana', tone: 'info' }, ENDED: { label: 'Zakończona', tone: 'neutral' },
};

/** Timed promotions: running, scheduled and ended, each with its discount, products and time window. */
@Component({
  selector: 'sv-promotions-page',
  imports: [PlanLock, RouterLink, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent,
    LoadingComponent, EmptyStateComponent, TabsComponent, DialogComponent, MenuComponent, MenuItemComponent, DiscountTabsComponent, OccasionCalendarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Promocje" description="Obniżki na czas — ceny zmieniają się same o wybranej godzinie.">
      @if (canWrite) {<a sv-button routerLink="nowa"><svg [lucideIcon]="icons.plus" />Nowa promocja</a>}
    </sv-page-header>
    <sv-discount-tabs />
    <sv-plan-lock feature="marketing.tools" />

    @if (list.isLoading() && !list.value()) {
      <sv-loading class="mt-6" variant="table" [rows]="4" />
    } @else if (list.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać promocji.</sv-alert>
    } @else if (!list.value()?.length) {
      <sv-card class="mt-6">
        <sv-empty-state icon="discount" illustration="promotions" title="Nie masz jeszcze promocji"
          description="Ustaw rabat, wybierz produkty i termin — ceny w sklepie zmienią się same i same wrócą po końcu. Cena Omnibus liczy się automatycznie.">
          @if (canWrite) {<a sv-button routerLink="nowa" class="mt-4"><svg [lucideIcon]="icons.plus" />Utwórz pierwszą promocję</a>}
        </sv-empty-state>
      </sv-card>
    } @else {
      <sv-tabs class="mt-6 block" label="Promocje" [tabs]="tabs()" [active]="tab()" (activeChange)="tab.set($event)" />
      <ul class="mt-4 grid gap-3">
        @for (p of shown(); track p.id) {
          <li class="relative">
            <a [routerLink]="[p.id]" class="group flex flex-col gap-4 rounded-[var(--radius-card,16px)] border border-line bg-card p-4 pr-14 transition-colors hover:border-ink-muted sm:flex-row sm:items-center sm:p-5 sm:pr-16">
              <img [src]="art(p)" alt="" class="aspect-[1200/628] w-full shrink-0 rounded-[10px] sm:w-36" [class.grayscale]="p.status === 'ENDED'"
                [class.opacity-60]="p.status === 'ENDED'" />
              <span class="min-w-0 flex-1">
                <span class="flex flex-wrap items-center gap-2">
                  <span class="truncate text-[15px] font-semibold text-ink group-hover:text-primary-strong">{{ p.name }}</span>
                  <sv-badge [tone]="status[p.status].tone">{{ status[p.status].label }}</sv-badge>
                </span>
                <span class="mt-1 block text-[13px] font-semibold tabular-nums text-ink">{{ discount(p) }}
                  @if (occasionName(p); as o) {<span class="font-normal text-ink-muted"> · {{ o }}</span>}</span>
                @if (p.scope === 'PRODUCTS' && p.products.length) {
                  <span class="mt-2 flex items-center gap-2">
                    <span class="flex -space-x-2">
                      @for (x of p.products.slice(0, 4); track x.id) {
                        @if (x.thumbnailUrl) {<img [src]="x.thumbnailUrl" alt="" class="size-7 rounded-full border-2 border-card object-cover" [title]="x.name" />}
                        @else {<span class="grid size-7 place-items-center rounded-full border-2 border-card bg-canvas text-[10px] font-semibold text-ink-soft" [title]="x.name">{{ x.name.charAt(0) }}</span>}
                      }
                    </span>
                    <span class="min-w-0 truncate text-[13px] text-ink-soft">{{ productNames(p) }}</span>
                  </span>
                } @else if (p.scope === 'CATEGORIES' && p.categories.length) {
                  <span class="mt-2 flex flex-wrap items-center gap-1.5">
                    @for (c of p.categories.slice(0, 3); track c.id) {
                      <span class="inline-flex items-center gap-1 rounded-full bg-canvas px-2 py-0.5 text-[12px] text-ink-soft"><svg [lucideIcon]="icons.categories" [size]="12" />{{ c.name }}</span>
                    }
                    @if (p.categories.length > 3) {<span class="text-[12px] text-ink-muted">+{{ p.categories.length - 3 }}</span>}
                    @if (p.status !== 'ENDED') {<span class="text-[12.5px] text-ink-muted">· {{ count(p.productCount) }} w sprzedaży</span>}
                  </span>
                } @else {
                  <span class="mt-1 block text-[13px] text-ink-soft">Cały sklep
                    @if (p.status !== 'ENDED') {· <span class="tabular-nums">{{ count(p.productCount) }}</span> w sprzedaży}</span>
                }
                <span class="mt-1 block text-[12.5px] tabular-nums text-ink-muted">{{ date(p.startsAt) }} → {{ date(p.endsAt) }}</span>
              </span>
              <span class="w-full shrink-0 sm:w-48">
                <span class="block text-[12.5px] font-medium" [class]="p.status === 'ACTIVE' ? 'text-success-ink' : 'text-ink-soft'">{{ state(p).text }}</span>
                @if (p.status === 'ACTIVE') {
                  <span class="mt-2 block h-1.5 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-label="Upłynęło z czasu promocji"
                    [attr.aria-valuenow]="pct(p)" aria-valuemin="0" aria-valuemax="100">
                    <span class="block h-full rounded-full bg-success" [style.width.%]="pct(p)"></span></span>
                }
              </span>
            </a>
            <div class="absolute right-3 top-3 sm:bottom-0 sm:right-4 sm:top-0 sm:flex sm:items-center">
            <sv-menu floating [label]="'Akcje: ' + p.name"
              triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-hover hover:text-ink">
              <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
              <a sv-menu-item [routerLink]="[p.id]"><svg [lucideIcon]="icons.pencil" />{{ canWrite && p.status !== 'ENDED' ? 'Edytuj' : 'Otwórz' }}</a>
              @if (canWrite) {
                <a sv-menu-item routerLink="nowa" [queryParams]="{ z: p.id }"><svg [lucideIcon]="icons.copy" />Utwórz podobną</a>
                @if (p.status === 'ACTIVE') {<button sv-menu-item type="button" (click)="ending.set(p)"><svg [lucideIcon]="icons.close" />Zakończ teraz</button>}
                @if (p.deletable) {<button sv-menu-item type="button" class="!text-danger-ink" (click)="deleting.set(p)"><svg [lucideIcon]="icons.trash" />Usuń</button>}
              }
            </sv-menu>
            </div>
          </li>
        } @empty {
          <li><sv-card>
            <sv-empty-state icon="discount" illustration="promotions" [title]="emptyText()"
              [description]="tab() === 'ENDED' ? 'Zakończone promocje pojawią się tu na 30 dni.' : 'Zaplanuj obniżkę z wyprzedzeniem — ceny zmienią się same o wybranej godzinie.'">
              @if (canWrite && tab() !== 'ENDED') {<a sv-button routerLink="nowa"><svg [lucideIcon]="icons.plus" />Nowa promocja</a>}
            </sv-empty-state>
          </sv-card></li>
        }
      </ul>
      <p class="mt-4 flex items-start gap-2 text-[12.5px] leading-snug text-ink-muted">
        <svg [lucideIcon]="icons.info" [size]="15" class="mt-0.5 shrink-0" />
        Gdy na produkt działa kilka promocji, klient płaci najniższą cenę — rabaty się nie sumują. Zakończone promocje zostają tu 30 dni (są potrzebne do ceny Omnibus), potem możesz je usunąć.
      </p>
    }

    @if (list.value(); as all) {
      <sv-card class="mt-6 block"><sv-occasion-calendar [promotions]="all" [canWrite]="canWrite" /></sv-card>
    }

    <sv-dialog heading="Usunąć promocję?" [open]="!!deleting()" (closed)="deleting.set(null)">
      Promocja „{{ deleting()?.name }}” zniknie z listy i kalendarza. Tego nie da się cofnąć.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="deleting.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="remove()">Usuń promocję</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Zakończyć promocję teraz?" [open]="!!ending()" (closed)="ending.set(null)">
      Ceny produktów z promocji „{{ ending()?.name }}” od razu wrócą do zwykłych. Tej promocji nie da się potem wznowić — możesz utworzyć nową.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="ending.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="end()">Zakończ promocję</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class PromotionsPage {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(PromotionsApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly status = STATUS;
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');
  protected readonly tab = signal<string>('ACTIVE');
  protected readonly ending = signal<Promotion | null>(null);
  protected readonly deleting = signal<Promotion | null>(null);
  protected readonly busy = signal(false);
  private readonly now = signal(Date.now());

  protected readonly list = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.list(params) });

  private readonly counts = computed(() => {
    const c = { ACTIVE: 0, SCHEDULED: 0, ENDED: 0 };
    for (const p of this.list.value() ?? []) c[p.status]++;
    return c;
  });
  protected readonly tabs = computed<TabOption[]>(() => [
    { id: 'ACTIVE', label: `Trwające (${this.counts().ACTIVE})` },
    { id: 'SCHEDULED', label: `Zaplanowane (${this.counts().SCHEDULED})` },
    { id: 'ENDED', label: `Zakończone (${this.counts().ENDED})` },
  ]);
  protected readonly shown = computed(() => (this.list.value() ?? []).filter((p) => p.status === this.tab()));
  protected readonly emptyText = computed(() => ({
    ACTIVE: 'Teraz nie trwa żadna promocja.', SCHEDULED: 'Brak zaplanowanych promocji.', ENDED: 'Brak zakończonych promocji.',
  }[this.tab()] ?? ''));

  constructor() {
    // Open on the tab that has something to show (once, when the list first arrives)
    let picked = false;
    effect(() => {
      if (picked || !this.list.value()) return;
      picked = true;
      const c = untracked(this.counts);
      this.tab.set(c.ACTIVE ? 'ACTIVE' : c.SCHEDULED ? 'SCHEDULED' : c.ENDED ? 'ENDED' : 'ACTIVE');
    });
    const timer = setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  private readonly arts = new Map<string, string>();

  protected discount(p: Promotion): string {
    return rangeLabel(p.type, p.valueMin, p.valueMax);
  }

  protected count(n: number): string {
    return plural(n, 'produkt', 'produkty', 'produktów');
  }

  protected occasionName(p: Promotion): string | undefined {
    return occasion(p.occasion)?.name;
  }

  /** The promotion's graphic (cached per version). */
  protected art(p: Promotion): string {
    const key = p.id + ':' + p.version;
    let url = this.arts.get(key);
    if (!url) {
      url = artDataUrl(artFor({ ...p, startsAt: Date.parse(p.startsAt), endsAt: Date.parse(p.endsAt) }, this.ctx.membership()?.name));
      this.arts.set(key, url);
    }
    return url;
  }

  protected date(iso: string): string {
    return shortDate(iso);
  }

  protected state(p: Promotion): { share: number; text: string } {
    return progress(p, this.now());
  }

  protected pct(p: Promotion): number {
    return Math.round(progress(p, this.now()).share * 100);
  }

  protected productNames(p: Promotion): string {
    const names = p.products.map((x) => x.name);
    return names.length <= 2 ? names.join(', ') : `${names.slice(0, 2).join(', ')} i ${names.length - 2} więcej`;
  }

  protected async remove(): Promise<void> {
    const p = this.deleting();
    if (!p) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.remove(this.ctx.tenantId(), p.id));
      this.toast.success(`Usunięto promocję „${p.name}”.`);
      this.deleting.set(null);
      this.list.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async end(): Promise<void> {
    const p = this.ending();
    if (!p) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.end(this.ctx.tenantId(), p.id));
      this.toast.success(`Promocja „${p.name}” zakończona — ceny wróciły do zwykłych.`);
      this.ending.set(null);
      this.list.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
