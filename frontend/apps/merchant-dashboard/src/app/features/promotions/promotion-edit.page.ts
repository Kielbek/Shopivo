import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CatalogApi, Promotion, PromotionInput, PromotionScope, PromotionType, PromotionsApi } from '@shopivo/api-client';
import {
  AlertComponent, BackIconComponent, BadgeComponent, ButtonComponent, CardComponent, DialogComponent, FieldComponent, LoadingComponent,
  ToastService, formatMoney, icons, moneyInput, parseMoney,
} from '@shopivo/shared-ui';
import { Subject, debounceTime, firstValueFrom, switchMap } from 'rxjs';
import { CategoryTreeSelectComponent } from '../catalog/category-tree';
import { fromWarsaw, timeLeft, toWarsaw } from '../catalog/product-release';
import { StoreContext } from '../store/store-context';
import { NAME_IDEAS, PERCENT_PICKS, SCOPE_TITLES, discountLabel, discounted, duration, endPicks, longDate } from './promotion-helpers';

interface Picked { id: string; name: string; priceMinor?: number; thumbnailUrl?: string | null; }

/**
 * Create / edit a timed promotion in three steps on one screen: the discount, which products, and when. A summary
 * on the side shows the result in plain words (with an example price). Once a promotion runs, only its name and end
 * can change — customers already see its prices (and the Omnibus price depends on them).
 */
@Component({
  selector: 'sv-promotion-edit-page',
  imports: [FormsModule, RouterLink, LucideDynamicIcon, BackIconComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent,
    FieldComponent, LoadingComponent, DialogComponent, CategoryTreeSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <sv-loading class="mt-2" variant="detail" [rows]="5" label="Wczytywanie promocji…" />
    } @else if (loadError(); as e) {
      <sv-alert tone="error" class="mt-6">{{ e }}</sv-alert>
    } @else {
      <form (ngSubmit)="save()" novalidate>
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex min-w-0 items-center gap-3">
            <a sv-button variant="ghost" size="icon" class="group" [routerLink]="['/sklep', ctx.tenantId(), 'promocje']" aria-label="Wróć do promocji" title="Wróć">
              <sv-back-icon icon="discount" />
            </a>
            <div class="min-w-0">
              <h1 class="truncate text-[22px] font-semibold tracking-[-0.01em] text-ink">{{ isNew() ? 'Nowa promocja' : (name || 'Promocja') }}</h1>
              @if (saved(); as s) {
                <sv-badge class="mt-1" [tone]="s.status === 'ACTIVE' ? 'success' : s.status === 'SCHEDULED' ? 'info' : 'neutral'">
                  {{ s.status === 'ACTIVE' ? 'Trwa' : s.status === 'SCHEDULED' ? 'Zaplanowana' : 'Zakończona' }}</sv-badge>
              }
            </div>
          </div>
          @if (canWrite) {
            <div class="flex shrink-0 flex-wrap gap-2">
              @if (saved()?.status === 'ACTIVE') {
                <button sv-button type="button" variant="ghost" (click)="confirmEnd.set(true)"><svg [lucideIcon]="icons.close" />Zakończ teraz</button>
              }
              @if (saved()?.deletable) {
                <button sv-button type="button" variant="ghost" (click)="confirmDelete.set(true)"><svg [lucideIcon]="icons.trash" />Usuń</button>
              }
              @if (ended()) {
                <button sv-button type="button" (click)="copy()"><svg [lucideIcon]="icons.copy" />Utwórz podobną</button>
              } @else {
                <button sv-button type="submit" [loading]="saving()">{{ isNew() ? (startNow ? 'Uruchom promocję' : 'Zaplanuj promocję') : 'Zapisz zmiany' }}</button>
              }
            </div>
          }
        </div>

        @if (error(); as e) {<sv-alert tone="error" class="mt-5">{{ e }}</sv-alert>}
        @if (running()) {
          <sv-alert tone="info" class="mt-5">Promocja trwa — klienci widzą już jej ceny. Możesz zmienić nazwę i przesunąć koniec. Rabatu i produktów nie da się zmienić: zakończ promocję i utwórz nową.</sv-alert>
        }
        @if (ended()) {
          <sv-alert tone="info" class="mt-5">Ta promocja się zakończyła. Możesz utworzyć podobną z tymi samymi ustawieniami.</sv-alert>
        }

        <div class="mt-5 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <fieldset class="min-w-0 space-y-4" [disabled]="!canWrite || ended()">
            <sv-card heading="1. Rabat">
              <div class="space-y-5">
                <sv-field label="Nazwa promocji" for="pr-name" hint="Widać ją w sklepie przy cenie, np. „Black Week · promocja do 1 grudnia”.">
                  <input id="pr-name" name="name" class="sv-input" maxlength="80" required [(ngModel)]="name" placeholder="np. Black Week" />
                </sv-field>
                @if (!name.trim()) {
                  <div class="-mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Podpowiedzi nazwy">
                    @for (n of nameIdeas; track n) {
                      <button type="button" class="rounded-full border border-line px-2.5 py-1 text-[12px] font-medium text-ink-soft hover:border-ink hover:text-ink" (click)="name = n">{{ n }}</button>
                    }
                  </div>
                }

                <div>
                  <p class="mb-2 text-[13px] font-medium text-ink" id="pr-type-l">Rodzaj rabatu</p>
                  <div class="inline-flex rounded-[10px] border border-line p-0.5" role="radiogroup" aria-labelledby="pr-type-l">
                    @for (t of types; track t.id) {
                      <label class="cursor-pointer rounded-[8px] px-3.5 py-1.5 text-[13px] font-medium transition-colors"
                        [class]="type() === t.id ? 'bg-ink text-white' : 'text-ink-soft hover:text-ink'">
                        <input type="radio" class="sr-only" name="type" [value]="t.id" [disabled]="locked()" [ngModel]="type()" (ngModelChange)="setType($event)" />{{ t.label }}
                      </label>
                    }
                  </div>
                </div>

                <div class="flex flex-wrap items-end gap-3">
                  <sv-field class="w-40" [label]="type() === 'PERCENT' ? 'Rabat (%)' : 'Rabat (zł)'" for="pr-value" [error]="valueError()">
                    <div class="relative">
                      <input id="pr-value" name="value" class="sv-input pr-10 tabular-nums" inputmode="decimal" [disabled]="locked()"
                        [ngModel]="valueText()" (ngModelChange)="valueText.set($event)" [placeholder]="type() === 'PERCENT' ? '20' : '30,00'" />
                      <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-ink-muted">{{ type() === 'PERCENT' ? '%' : 'zł' }}</span>
                    </div>
                  </sv-field>
                  @if (type() === 'PERCENT' && !locked()) {
                    <div class="flex flex-wrap gap-1.5 pb-1.5" role="group" aria-label="Szybki wybór rabatu">
                      @for (v of percentPicks; track v) {
                        <button type="button" class="rounded-full border px-2.5 py-1 text-[12px] font-medium tabular-nums"
                          [class]="valueText() === '' + v ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:border-ink hover:text-ink'"
                          (click)="valueText.set('' + v)">−{{ v }}%</button>
                      }
                    </div>
                  }
                </div>
                @if (type() === 'AMOUNT') {
                  <p class="-mt-2 text-[12px] leading-snug text-ink-muted">Kwota odejmowana od ceny każdej sztuki. Nie obniży produktów tańszych niż rabat — nic nie będzie za darmo.</p>
                }
              </div>
            </sv-card>

            <sv-card heading="2. Produkty">
              <div class="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Których produktów dotyczy promocja">
                @for (s of scopes; track s.id) {
                  <label class="flex cursor-pointer gap-2.5 rounded-[10px] border p-3 transition-colors"
                    [class]="scope() === s.id ? 'border-ink bg-canvas' : 'border-line hover:border-ink-muted'">
                    <input type="radio" name="scope" class="mt-0.5" [value]="s.id" [disabled]="locked()" [ngModel]="scope()" (ngModelChange)="scope.set($event)" />
                    <span><span class="block text-[13px] font-semibold text-ink">{{ s.title }}</span>
                      <span class="block text-[12px] leading-snug text-ink-soft">{{ s.text }}</span></span>
                  </label>
                }
              </div>

              @if (scope() === 'CATEGORIES') {
                <div class="-mx-5 mt-4 border-t border-line pt-3">
                  @if (categories.value()?.length) {
                    <sv-category-tree-select [categories]="categories.value()!" [value]="categoryIds()" (valueChange)="categoryIds.set($event)" [disabled]="locked()" />
                    <p class="px-5 text-[12px] text-ink-muted">Kategoria obejmuje też swoje podkategorie.</p>
                  } @else {
                    <p class="px-5 text-[13px] text-ink-muted">Sklep nie ma jeszcze kategorii. <a class="font-medium text-primary-strong" [routerLink]="['/sklep', ctx.tenantId(), 'kategorie']">Dodaj kategorie</a> albo wybierz produkty.</p>
                  }
                </div>
              }

              @if (scope() === 'PRODUCTS') {
                <div class="mt-4 space-y-3 border-t border-line pt-4">
                  @if (!locked()) {
                    <div class="relative">
                      <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
                      <input class="sv-input pl-9" type="search" name="product-search" placeholder="Szukaj produktu po nazwie lub SKU…" aria-label="Szukaj produktów do promocji"
                        autocomplete="off" [ngModel]="search()" (ngModelChange)="onSearch($event)" />
                    </div>
                    @if (results().length) {
                      <ul class="max-h-72 overflow-y-auto rounded-[10px] border border-line" aria-label="Wyniki wyszukiwania">
                        @for (r of results(); track r.id) {
                          <li class="border-b border-line last:border-0">
                            <button type="button" class="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-hover disabled:opacity-60" [disabled]="isPicked(r.id)" (click)="add(r)">
                              <span class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-canvas text-ink-muted">
                                @if (r.thumbnailUrl) {<img [src]="r.thumbnailUrl" alt="" class="size-full object-cover" />} @else {<svg [lucideIcon]="icons.image" [size]="14" />}
                              </span>
                              <span class="min-w-0 flex-1"><span class="block truncate text-[13px] font-medium text-ink">{{ r.name }}</span>
                                <span class="block text-[12px] tabular-nums text-ink-muted">{{ money(r.priceMinor) }}</span></span>
                              <span class="text-[12px] font-medium" [class]="isPicked(r.id) ? 'text-success-ink' : 'text-primary-strong'">{{ isPicked(r.id) ? 'Dodany' : 'Dodaj' }}</span>
                            </button>
                          </li>
                        }
                      </ul>
                    } @else if (search().trim() && !searching()) {
                      <p class="text-[13px] text-ink-muted">Nie znaleziono produktów pasujących do „{{ search() }}”.</p>
                    }
                  }
                  @if (picked().length) {
                    <p class="text-[12px] font-medium text-ink-soft">W promocji: {{ picked().length }}</p>
                    <ul class="flex flex-wrap gap-1.5" aria-label="Produkty w promocji">
                      @for (p of picked(); track p.id) {
                        <li class="inline-flex max-w-full items-center gap-1 rounded-full bg-primary-soft py-0.5 pl-2.5 pr-1 text-[12px] text-primary-strong">
                          <span class="truncate">{{ p.name }}</span>
                          @if (!locked()) {
                            <button type="button" class="rounded-full p-0.5 hover:bg-primary/15" [attr.aria-label]="'Usuń z promocji: ' + p.name" (click)="remove(p.id)">
                              <svg [lucideIcon]="icons.close" [size]="12" /></button>
                          }
                        </li>
                      }
                    </ul>
                  } @else {
                    <p class="text-[13px] text-ink-muted">Wyszukaj i dodaj produkty, które mają być tańsze.</p>
                  }
                </div>
              }
            </sv-card>

            <sv-card heading="3. Termin">
              <div class="space-y-5">
                <fieldset [disabled]="locked()">
                  <legend class="mb-2 text-[13px] font-medium text-ink">Początek</legend>
                  <div class="flex flex-wrap gap-2">
                    @for (o of startModes; track o.now) {
                      <label class="flex cursor-pointer items-center gap-2 rounded-[10px] border px-3 py-2 text-[13px] font-medium"
                        [class]="startNow === o.now ? 'border-ink bg-canvas text-ink' : 'border-line text-ink-soft hover:border-ink-muted'">
                        <input type="radio" name="start-mode" [value]="o.now" [ngModel]="startNow" (ngModelChange)="setStartNow($event)" />{{ o.label }}
                      </label>
                    }
                  </div>
                  @if (!startNow) {
                    <div class="mt-3 grid max-w-sm grid-cols-[1fr_auto] gap-2">
                      <label class="grid gap-1 text-[12px] font-medium text-ink-soft" for="pr-sd">Dzień
                        <input id="pr-sd" name="start-date" type="date" class="sv-input" [min]="today" [ngModel]="startDate()" (ngModelChange)="startDate.set($event)" /></label>
                      <label class="grid gap-1 text-[12px] font-medium text-ink-soft" for="pr-st">Godzina
                        <input id="pr-st" name="start-time" type="time" step="300" class="sv-input w-[7.5rem]" [ngModel]="startTime()" (ngModelChange)="startTime.set($event)" /></label>
                    </div>
                  }
                </fieldset>
                @if (locked() && saved(); as s) {
                  <p class="-mt-3 text-[12.5px] text-ink-soft">Trwa od {{ long(s.startsAt) }}.</p>
                }

                <div>
                  <p class="mb-2 text-[13px] font-medium text-ink">Koniec</p>
                  <div class="grid max-w-sm grid-cols-[1fr_auto] gap-2">
                    <label class="grid gap-1 text-[12px] font-medium text-ink-soft" for="pr-ed">Dzień
                      <input id="pr-ed" name="end-date" type="date" class="sv-input" [min]="today" [ngModel]="endDate()" (ngModelChange)="endDate.set($event)" /></label>
                    <label class="grid gap-1 text-[12px] font-medium text-ink-soft" for="pr-et">Godzina
                      <input id="pr-et" name="end-time" type="time" step="300" class="sv-input w-[7.5rem]" [ngModel]="endTime()" (ngModelChange)="endTime.set($event)" /></label>
                  </div>
                  <div class="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Szybki wybór końca">
                    @for (q of picks(); track q.label) {
                      <button type="button" class="rounded-full border border-line px-2.5 py-1 text-[12px] font-medium text-ink-soft hover:border-ink hover:text-ink"
                        (click)="endDate.set(q.date); endTime.set(q.time)">{{ q.label }}</button>
                    }
                  </div>
                </div>
                <p class="text-[12px] text-ink-muted">Czas polski. Ceny zmienią się co do sekundy — sam niczego nie musisz przełączać.</p>
              </div>
            </sv-card>
          </fieldset>

          <aside class="min-w-0 space-y-4 xl:sticky xl:top-4 xl:self-start" aria-label="Podsumowanie promocji">
            <sv-card heading="Podsumowanie">
              <div class="space-y-4">
                <div class="flex items-center gap-3">
                  <span class="flex size-14 shrink-0 items-center justify-center rounded-[14px] bg-primary-soft text-[16px] font-bold tabular-nums text-primary-strong">{{ discountText() || '—' }}</span>
                  <div class="min-w-0">
                    <p class="truncate text-[14px] font-semibold text-ink">{{ name.trim() || 'Bez nazwy' }}</p>
                    <p class="text-[12.5px] text-ink-soft">{{ scopeText() }}</p>
                  </div>
                </div>

                @if (example(); as ex) {
                  <div class="rounded-[10px] bg-canvas p-3">
                    <p class="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">{{ ex.label }}</p>
                    <p class="mt-1 flex flex-wrap items-baseline gap-2 tabular-nums">
                      <span class="text-[18px] font-bold text-ink">{{ money(ex.after) }}</span>
                      <del class="text-[13px] text-ink-muted">{{ money(ex.before) }}</del>
                    </p>
                    <p class="mt-1 text-[11.5px] leading-snug text-ink-muted">Pod ceną sklep sam pokaże najniższą cenę z 30 dni przed promocją (Omnibus).</p>
                  </div>
                }

                @if (window(); as w) {
                  <p class="rounded-[10px] px-3 py-2.5 text-[12.5px] leading-snug" role="status"
                    [class]="w.problem ? 'bg-warning-soft text-warning-ink' : 'bg-success-soft text-success-ink'">
                    @if (w.problem) {{{ w.problem }}}
                    @else {
                      Ceny spadną <b>{{ w.start }}</b> i wrócą <b>{{ w.end }}</b> — promocja potrwa {{ w.length }}.
                    }
                  </p>
                }
                @if (saved(); as s) {
                  @if (s.status !== 'ENDED') {
                    <p class="text-[12.5px] text-ink-soft">Obejmuje teraz <b class="tabular-nums text-ink">{{ s.productCount }}</b> {{ s.productCount === 1 ? 'aktywny produkt' : 'aktywnych produktów' }}.</p>
                  }
                }
                <p class="text-[12px] leading-snug text-ink-muted">Gdy na produkt działa kilka promocji, liczy się najniższa cena — rabaty się nie sumują.</p>
              </div>
            </sv-card>
          </aside>
        </div>
      </form>
    }

    <sv-dialog heading="Zakończyć promocję teraz?" [open]="confirmEnd()" (closed)="confirmEnd.set(false)">
      Ceny od razu wrócą do zwykłych. Tej promocji nie da się wznowić — możesz utworzyć nową.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="confirmEnd.set(false)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="end()">Zakończ promocję</button>
      </ng-container>
    </sv-dialog>
    <sv-dialog heading="Usunąć promocję?" [open]="confirmDelete()" (closed)="confirmDelete.set(false)">
      Promocja „{{ name }}” zostanie usunięta.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="confirmDelete.set(false)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="remove_()">Usuń</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class PromotionEditPage implements OnInit {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(PromotionsApi);
  private readonly catalog = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');
  /** Route parameter (absent for a new promotion). */
  readonly promotionId = input<string>();
  /** `?z=<id>`: start a new promotion from an existing one's settings. */
  readonly z = input<string>();

  protected readonly nameIdeas = NAME_IDEAS;
  protected readonly percentPicks = PERCENT_PICKS;
  protected readonly types: { id: PromotionType; label: string }[] = [{ id: 'PERCENT', label: 'Procent' }, { id: 'AMOUNT', label: 'Kwota' }];
  protected readonly scopes: { id: PromotionScope; title: string; text: string }[] = [
    { id: 'ALL', title: SCOPE_TITLES.ALL, text: 'Wszystkie produkty, także dodane w trakcie.' },
    { id: 'CATEGORIES', title: SCOPE_TITLES.CATEGORIES, text: 'Np. „Kurtki” — razem z podkategoriami.' },
    { id: 'PRODUCTS', title: SCOPE_TITLES.PRODUCTS, text: 'Konkretne produkty z listy.' },
  ];
  protected readonly startModes = [{ now: true, label: 'Od razu' }, { now: false, label: 'Zaplanuj' }];
  protected readonly today = toWarsaw(new Date()).date;

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly busy = signal(false);
  protected readonly confirmEnd = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly saved = signal<Promotion | null>(null);

  protected name = '';
  protected startNow = true;
  protected readonly type = signal<PromotionType>('PERCENT');
  protected readonly valueText = signal('20');
  protected readonly scope = signal<PromotionScope>('ALL');
  protected readonly categoryIds = signal<string[]>([]);
  protected readonly picked = signal<Picked[]>([]);
  protected readonly startDate = signal('');
  protected readonly startTime = signal('');
  protected readonly endDate = signal('');
  protected readonly endTime = signal('23:59');
  private readonly startNowSig = signal(true);
  private readonly now = signal(Date.now());

  protected readonly search = signal('');
  protected readonly searching = signal(false);
  protected readonly results = signal<Picked[]>([]);
  private readonly searches = new Subject<string>();

  protected readonly categories = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.catalog.categories(params) });

  protected readonly isNew = computed(() => !this.promotionId());
  protected readonly running = computed(() => this.saved()?.status === 'ACTIVE');
  protected readonly ended = computed(() => this.saved()?.status === 'ENDED');
  /** Discount, products and start are fixed once the promotion runs. */
  protected readonly locked = computed(() => this.running() || this.ended());

  protected readonly value = computed<number | null>(() => {
    const t = this.valueText().trim();
    if (!t) return null;
    if (this.type() === 'PERCENT') return /^\d{1,2}$/.test(t) ? Number(t) : NaN;
    const m = parseMoney(t);
    return m === undefined ? NaN : m;
  });
  protected readonly valueError = computed(() => {
    const v = this.value();
    if (v === null) return null;
    if (this.type() === 'PERCENT') return Number.isNaN(v) || v < 1 || v > 90 ? 'Od 1 do 90%.' : null;
    return Number.isNaN(v) || v < 1 ? 'Podaj kwotę, np. 30,00.' : null;
  });
  protected readonly discountText = computed(() => {
    const v = this.value();
    return v === null || Number.isNaN(v) || this.valueError() ? '' : discountLabel(this.type(), v);
  });
  protected readonly scopeText = computed(() => {
    if (this.scope() === 'ALL') return 'Cały sklep';
    if (this.scope() === 'CATEGORIES') {
      const all = this.categories.value() ?? [];
      const names = this.categoryIds().map((id) => all.find((c) => c.id === id)?.name).filter(Boolean);
      return names.length ? `Kategorie: ${names.join(', ')}` : 'Wybierz kategorie';
    }
    const n = this.picked().length;
    return n ? (n === 1 ? this.picked()[0].name : `${n} wybranych produktów`) : 'Wybierz produkty';
  });
  protected readonly example = computed(() => {
    const v = this.value();
    if (v === null || Number.isNaN(v) || this.valueError()) return null;
    const withPrice = this.picked().find((p) => p.priceMinor);
    const before = withPrice?.priceMinor ?? 10_000;
    const after = discounted(this.type(), v, before);
    return { label: withPrice ? withPrice.name : 'Przykład: produkt za 100 zł', before, after };
  });

  private readonly startMs = computed(() => {
    const s = this.saved();
    if (s && s.status !== 'SCHEDULED') return Date.parse(s.startsAt);
    if (this.startNowSig()) return this.now();
    return fromWarsaw(this.startDate(), this.startTime())?.getTime() ?? null;
  });
  protected readonly picks = computed(() => endPicks(Math.max(this.startMs() ?? this.now(), this.now())));
  protected readonly window = computed(() => {
    const start = this.startMs();
    const end = fromWarsaw(this.endDate(), this.endTime())?.getTime() ?? null;
    if (start === null) return { problem: 'Wybierz dzień i godzinę początku.' };
    if (end === null) return { problem: 'Wybierz, kiedy promocja ma się skończyć.' };
    if (end <= Math.max(start, this.now())) return { problem: 'Koniec musi być po początku i w przyszłości.' };
    if (!this.startNowSig() && !this.locked() && start < this.now() - 60_000) return { problem: 'Początek już minął — wybierz „Od razu” albo późniejszą godzinę.' };
    const startText = this.locked() ? 'od ' + longDate(new Date(start)) : this.startNowSig() ? 'od razu po zapisaniu' : longDate(new Date(start));
    return { start: startText, end: longDate(new Date(end)), length: duration(start, end), left: timeLeft(end - this.now()) };
  });

  constructor() {
    const sub = this.searches.pipe(debounceTime(250), switchMap((q) => {
      this.searching.set(true);
      return this.catalog.products(this.ctx.tenantId(), { q, page: 0, size: 12, sort: 'NAME' });
    })).subscribe({
      next: (page) => {
        this.searching.set(false);
        this.results.set(page.items.map((r) => ({ id: r.id, name: r.name, priceMinor: r.minPriceMinor, thumbnailUrl: r.thumbnailUrl })));
      },
      error: () => this.searching.set(false),
    });
    const timer = setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => { sub.unsubscribe(); clearInterval(timer); });
  }

  ngOnInit(): void {
    const id = this.promotionId();
    if (id) {
      void this.load(id);
      return;
    }
    // A new promotion: from now until the end of Sunday (the usual weekend sale)
    const pick = endPicks(Date.now()).find((p) => p.label === 'Do niedzieli') ?? endPicks(Date.now())[0];
    if (pick) { this.endDate.set(pick.date); this.endTime.set(pick.time); }
    const tomorrow = toWarsaw(new Date(Date.now() + 86_400_000));
    this.startDate.set(tomorrow.date);
    this.startTime.set('00:00');
    const source = this.z();
    if (source) void this.copyFrom(source);
  }

  private async copyFrom(id: string): Promise<void> {
    try {
      const p = await firstValueFrom(this.api.get(this.ctx.tenantId(), id));
      this.name = p.name;
      this.type.set(p.type);
      this.valueText.set(p.type === 'PERCENT' ? String(p.value) : moneyInput(p.value));
      this.scope.set(p.scope);
      this.categoryIds.set(p.categories.map((c) => c.id));
      this.picked.set(p.products.map((x) => ({ id: x.id, name: x.name })));
    } catch {
      // nothing to copy: an empty form
    }
  }

  private async load(id: string): Promise<void> {
    this.loading.set(true);
    try {
      this.fill(await firstValueFrom(this.api.get(this.ctx.tenantId(), id)));
    } catch (e) {
      this.loadError.set(ApiError.from(e).message);
    } finally {
      this.loading.set(false);
    }
  }

  private fill(p: Promotion): void {
    this.saved.set(p);
    this.name = p.name;
    this.type.set(p.type);
    this.valueText.set(p.type === 'PERCENT' ? String(p.value) : moneyInput(p.value));
    this.scope.set(p.scope);
    this.categoryIds.set(p.categories.map((c) => c.id));
    this.picked.set(p.products.map((x) => ({ id: x.id, name: x.name })));
    const start = toWarsaw(p.startsAt);
    this.startDate.set(start.date);
    this.startTime.set(start.time);
    this.setStartNow(false);
    const end = toWarsaw(p.endsAt);
    this.endDate.set(end.date);
    this.endTime.set(end.time);
  }

  protected setType(t: PromotionType): void {
    this.type.set(t);
    this.valueText.set(t === 'PERCENT' ? '20' : '');
  }

  protected setStartNow(on: boolean): void {
    this.startNow = on;
    this.startNowSig.set(on);
    this.now.set(Date.now());
  }

  protected onSearch(q: string): void {
    this.search.set(q);
    if (!q.trim()) {
      this.results.set([]);
      return;
    }
    this.searches.next(q);
  }

  protected isPicked(id: string): boolean {
    return this.picked().some((p) => p.id === id);
  }

  protected add(p: Picked): void {
    if (!this.isPicked(p.id)) this.picked.set([...this.picked(), p]);
  }

  protected remove(id: string): void {
    this.picked.set(this.picked().filter((p) => p.id !== id));
  }

  protected money(minor: number | undefined): string {
    return formatMoney(minor ?? null);
  }

  protected long(iso: string): string {
    return longDate(iso);
  }

  /** A new promotion with the same settings (an ended one cannot be restarted). */
  protected copy(): void {
    const p = this.saved();
    if (p) void this.router.navigate(['/sklep', this.ctx.tenantId(), 'promocje', 'nowa'], { queryParams: { z: p.id } });
  }

  private input(): PromotionInput | null {
    const v = this.value();
    if (!this.name.trim()) { this.error.set('Podaj nazwę promocji.'); return null; }
    if (v === null || Number.isNaN(v) || this.valueError()) { this.error.set('Podaj poprawny rabat.'); return null; }
    if (this.scope() === 'CATEGORIES' && !this.categoryIds().length) { this.error.set('Wybierz kategorie objęte promocją.'); return null; }
    if (this.scope() === 'PRODUCTS' && !this.picked().length) { this.error.set('Dodaj produkty do promocji.'); return null; }
    const w = this.window();
    if ('problem' in w && w.problem) { this.error.set(w.problem); return null; }
    return {
      name: this.name.trim(), type: this.type(), value: v, scope: this.scope(),
      productIds: this.scope() === 'PRODUCTS' ? this.picked().map((p) => p.id) : [],
      categoryIds: this.scope() === 'CATEGORIES' ? this.categoryIds() : [],
      startsAt: this.startNow ? null : `${this.startDate()}T${this.startTime()}`,
      endsAt: `${this.endDate()}T${this.endTime()}`,
      version: this.saved()?.version,
    };
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    this.now.set(Date.now());
    const input = this.input();
    if (!input) return;
    this.saving.set(true);
    try {
      const id = this.promotionId();
      const p = await firstValueFrom(id ? this.api.update(this.ctx.tenantId(), id, input) : this.api.create(this.ctx.tenantId(), input));
      this.toast.success(p.status === 'ACTIVE' ? (id ? 'Zapisano zmiany.' : `Promocja „${p.name}” trwa — ceny w sklepie już są obniżone.`)
        : `Promocja „${p.name}” zaplanowana: ${longDate(p.startsAt)}.`);
      if (id) this.fill(p);
      else void this.router.navigate(['/sklep', this.ctx.tenantId(), 'promocje']);
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }

  protected async end(): Promise<void> {
    const id = this.promotionId();
    if (!id) return;
    this.busy.set(true);
    try {
      this.fill(await firstValueFrom(this.api.end(this.ctx.tenantId(), id)));
      this.toast.success('Promocja zakończona — ceny wróciły do zwykłych.');
      this.confirmEnd.set(false);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove_(): Promise<void> {
    const id = this.promotionId();
    if (!id) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.remove(this.ctx.tenantId(), id));
      this.toast.success('Promocja usunięta.');
      void this.router.navigate(['/sklep', this.ctx.tenantId(), 'promocje']);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.confirmDelete.set(false);
    } finally {
      this.busy.set(false);
    }
  }
}
