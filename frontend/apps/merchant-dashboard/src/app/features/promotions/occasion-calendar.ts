import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { Promotion } from '@shopivo/api-client';
import { icons } from '@shopivo/shared-ui';
import { OCCASIONS, Occasion, artDates, nextWindow, upcoming, windowLabel } from './occasions';
import { artDataUrl } from './promo-art';

interface Tile { occasion: Occasion; art: string; when: string; running: boolean; existing?: Promotion; }

/**
 * The promotion calendar: popular occasions of the Polish shopping year (Black Week, Mikołajki, Dzień Matki…) with
 * their next dates and a ready graphic. "link" mode starts a new promotion for one; "pick" mode chooses one in the editor.
 */
@Component({
  selector: 'sv-occasion-calendar',
  imports: [RouterLink, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mode() === 'link') {
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 class="text-[15px] font-semibold text-ink">Kalendarz okazji</h2>
          <p class="mt-0.5 text-[12.5px] text-ink-soft">Najpopularniejsze okazje w roku — z gotowym terminem i grafiką. Rabat wybierasz sam.</p>
        </div>
        <button type="button" class="text-[13px] font-medium text-primary-strong hover:underline" [attr.aria-expanded]="all()" (click)="all.set(!all())">
          {{ all() ? 'Pokaż mniej' : 'Cały kalendarz (' + total + ')' }}</button>
      </div>
    }
    @for (group of groups(); track group.title) {
      @if (group.title) {<p class="mb-2 mt-5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-muted">{{ group.title }}</p>}
      <ul class="grid gap-3" [class.mt-3]="!group.title" [class]="mode() === 'pick' ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'">
        @for (t of group.tiles; track t.occasion.key) {
          <li class="min-w-0">
            @if (mode() === 'pick') {
              <button type="button" class="group block w-full rounded-[12px] border p-1.5 text-left transition-colors"
                [class]="selected() === t.occasion.key ? 'border-ink ring-1 ring-ink' : 'border-line hover:border-ink-muted'"
                [attr.aria-pressed]="selected() === t.occasion.key" (click)="picked.emit(t.occasion)">
                <img [src]="t.art" alt="" class="aspect-[1200/628] w-full rounded-[8px]" loading="lazy" />
                <span class="block px-1 pb-0.5 pt-1.5">
                  <span class="block truncate text-[13px] font-semibold text-ink">{{ t.occasion.name }}</span>
                  <span class="block truncate text-[12px] text-ink-muted">{{ t.when }}</span>
                </span>
              </button>
            } @else {
              <div class="flex h-full flex-col rounded-[12px] border border-line bg-card p-1.5">
                <img [src]="t.art" alt="" class="aspect-[1200/628] w-full rounded-[8px]" loading="lazy" />
                <div class="flex flex-1 flex-col px-1.5 pb-1 pt-2">
                  <p class="flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
                    <span class="truncate">{{ t.occasion.name }}</span>
                    @if (t.running) {<span class="shrink-0 rounded-full bg-success-soft px-1.5 py-px text-[11px] font-medium text-success-ink">trwa</span>}
                  </p>
                  <p class="text-[12px] tabular-nums text-ink-soft">{{ t.when }}</p>
                  @if (all()) {<p class="mt-1 text-[12px] leading-snug text-ink-muted">{{ t.occasion.pitch }}</p>}
                  <div class="mt-auto pt-2">
                    @if (t.existing; as e) {
                      <a [routerLink]="[e.id]" class="inline-flex items-center gap-1 text-[12.5px] font-medium text-success-ink hover:underline">
                        <svg [lucideIcon]="icons.check" [size]="14" />{{ e.status === 'ACTIVE' ? 'Promocja trwa' : 'Zaplanowana' }}</a>
                    } @else if (canWrite()) {
                      <a routerLink="nowa" [queryParams]="{ okazja: t.occasion.key }" class="inline-flex items-center gap-1 text-[12.5px] font-medium text-primary-strong hover:underline">
                        <svg [lucideIcon]="icons.plus" [size]="14" />Zaplanuj promocję</a>
                    }
                  </div>
                </div>
              </div>
            }
          </li>
        }
      </ul>
    }
  `,
})
export class OccasionCalendarComponent {
  readonly mode = input<'link' | 'pick'>('link');
  /** The store's promotions (an occasion already planned links to its promotion). */
  readonly promotions = input<Promotion[]>([]);
  readonly canWrite = input(true);
  readonly selected = input<string | null>(null);
  readonly picked = output<Occasion>();
  protected readonly icons = icons;
  protected readonly all = signal(false);
  protected readonly total = OCCASIONS.length;
  private readonly now = Date.now();

  private tile(o: Occasion): Tile {
    const next = nextWindow(o, this.now);
    const existing = this.promotions().find((p) => p.occasion === o.key && p.status !== 'ENDED');
    return {
      occasion: o, running: !!next && !o.relative && next.startsAt <= this.now,
      when: o.relative ? 'Dowolny termin' : next ? windowLabel(next.startsAt, next.endsAt) : '',
      art: artDataUrl({ style: o.art, discount: `−${o.percent}%`, dates: next && !o.relative ? artDates(next.startsAt, next.endsAt) : undefined }),
      existing,
    };
  }

  protected readonly groups = computed(() => {
    const dated = upcoming(this.now).map((u) => this.tile(u.occasion));
    const anyTime = OCCASIONS.filter((o) => !o.window).map((o) => this.tile(o));
    if (this.mode() === 'pick') return [{ title: 'Według kalendarza', tiles: dated }, { title: 'Na każdą okazję', tiles: anyTime }];
    if (!this.all()) return [{ title: '', tiles: dated.slice(0, 4) }];
    return [{ title: 'Najbliższe 12 miesięcy', tiles: dated }, { title: 'Na każdą okazję', tiles: anyTime }];
  });
}
