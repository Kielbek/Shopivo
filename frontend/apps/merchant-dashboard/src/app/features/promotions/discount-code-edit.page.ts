import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  ApiError, CatalogApi, DiscountCode, DiscountCodeInput, DiscountCodesApi, DiscountKind, DiscountScope, DiscountValueType,
} from '@shopivo/api-client';
import {
  AlertComponent, BackIconComponent, BadgeComponent, ButtonComponent, CardComponent, DialogComponent, FieldComponent, LoadingComponent,
  ToastService, icons, moneyInput, parseMoney,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { CategoryTreeSelectComponent } from '../catalog/category-tree';
import { fromWarsaw, toWarsaw } from '../catalog/product-release';
import { StoreContext } from '../store/store-context';
import { CODE_PATTERN, CODE_STATUS, KINDS, conditions, discountLabel, generateCode, normalizeCode } from './discount-helpers';
import { PickedProduct, ProductPickerComponent } from './product-picker';
import { longDate } from './promotion-helpers';

const KIND_VALUES: DiscountKind[] = ['PRODUCTS', 'ORDER', 'BUY_X_GET_Y', 'FREE_SHIPPING'];

/**
 * One discount code. The form follows the kind chosen in "Wybierz typ rabatu": what it gives, which products, then
 * the optional limits (minimum order, dates, number of uses). A summary on the side shows it as the customer will see it.
 */
@Component({
  selector: 'sv-discount-code-edit-page',
  imports: [FormsModule, RouterLink, LucideDynamicIcon, BackIconComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent,
    FieldComponent, LoadingComponent, DialogComponent, CategoryTreeSelectComponent, ProductPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <sv-loading class="mt-2" variant="detail" [rows]="5" label="Wczytywanie kodu…" />
    } @else if (loadError(); as e) {
      <sv-alert tone="error" class="mt-6">{{ e }}</sv-alert>
    } @else {
      <form (ngSubmit)="save()" novalidate>
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex min-w-0 items-center gap-3">
            <a sv-button variant="ghost" size="icon" class="group" [routerLink]="['/sklep', ctx.tenantId(), 'promocje', 'kody']" aria-label="Wróć do kodów rabatowych" title="Wróć">
              <sv-back-icon icon="discount" />
            </a>
            <div class="min-w-0">
              <p class="text-[12px] font-medium text-ink-muted">{{ kindInfo().title }}</p>
              <h1 class="truncate text-[22px] font-semibold tracking-[-0.01em] text-ink">{{ isNew() ? 'Nowy kod rabatowy' : code() }}</h1>
              @if (saved(); as s) {<sv-badge class="mt-1" [tone]="statusInfo[s.status].tone">{{ statusInfo[s.status].label }}</sv-badge>}
            </div>
          </div>
          @if (canWrite) {
            <div class="flex shrink-0 gap-2">
              @if (!isNew()) {<button sv-button type="button" variant="ghost" (click)="confirmDelete.set(true)"><svg [lucideIcon]="icons.trash" />Usuń</button>}
              <button sv-button type="submit" [loading]="saving()">{{ isNew() ? 'Utwórz kod' : 'Zapisz zmiany' }}</button>
            </div>
          }
        </div>
        @if (error(); as e) {<sv-alert tone="error" class="mt-5">{{ e }}</sv-alert>}
        @if (saved()?.usedCount) {
          <sv-alert tone="info" class="mt-5">Kod użyto już {{ saved()!.usedCount }} razy. Zmiany dotyczą tylko nowych zamówień — złożone zachowują swój rabat.</sv-alert>
        }

        <div class="mt-5 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <fieldset class="min-w-0 space-y-4" [disabled]="!canWrite">
            <sv-card heading="Kod">
              <sv-field label="Kod, który wpisze klient" for="dc-code" hint="Litery A–Z, cyfry, myślnik. Wielkość liter nie ma znaczenia." [error]="codeError()">
                <div class="flex gap-2">
                  <input id="dc-code" name="code" class="sv-input font-mono uppercase tracking-wide" maxlength="40" autocomplete="off" spellcheck="false"
                    [ngModel]="code()" (ngModelChange)="code.set($event)" (blur)="code.set(normalize(code()))" placeholder="np. LATO10" />
                  <button sv-button type="button" variant="secondary" (click)="code.set(generate())"><svg [lucideIcon]="icons.sparkles" />Generuj</button>
                </div>
              </sv-field>
            </sv-card>

            @if (kind() === 'PRODUCTS' || kind() === 'ORDER') {
              <sv-card [heading]="kind() === 'ORDER' ? 'Wartość rabatu (na całe zamówienie)' : 'Wartość rabatu (na produkty)'">
                <div class="space-y-4">
                  <div class="inline-flex rounded-[10px] border border-line p-0.5" role="radiogroup" aria-label="Procent czy kwota">
                    @for (t of valueTypes; track t.id) {
                      <label class="cursor-pointer rounded-[8px] px-3.5 py-1.5 text-[13px] font-medium transition-colors"
                        [class]="valueType() === t.id ? 'bg-ink text-white' : 'text-ink-soft hover:text-ink'">
                        <input type="radio" class="sr-only" name="value-type" [value]="t.id" [ngModel]="valueType()" (ngModelChange)="setValueType($event)" />{{ t.label }}
                      </label>
                    }
                  </div>
                  <div class="flex flex-wrap items-end gap-3">
                    <sv-field class="w-40" [label]="valueType() === 'PERCENT' ? 'Rabat (%)' : 'Rabat (zł)'" for="dc-value" [error]="valueError()">
                      <div class="relative">
                        <input id="dc-value" name="value" class="sv-input pr-10 tabular-nums" inputmode="decimal" [ngModel]="valueText()" (ngModelChange)="valueText.set($event)" />
                        <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-ink-muted">{{ valueType() === 'PERCENT' ? '%' : 'zł' }}</span>
                      </div>
                    </sv-field>
                    @if (valueType() === 'PERCENT') {
                      <div class="flex flex-wrap gap-1.5 pb-1.5" role="group" aria-label="Szybki wybór">
                        @for (v of [5, 10, 15, 20, 30]; track v) {
                          <button type="button" class="rounded-full border px-2.5 py-1 text-[12px] font-medium tabular-nums"
                            [class]="valueText() === '' + v ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:border-ink hover:text-ink'"
                            (click)="valueText.set('' + v)">−{{ v }}%</button>
                        }
                      </div>
                    }
                  </div>
                  @if (valueType() === 'AMOUNT') {
                    <p class="-mt-2 text-[12px] text-ink-muted">{{ kind() === 'ORDER' ? 'Odejmowana raz od wartości produktów w zamówieniu.' : 'Odejmowana od ceny każdej sztuki objętego produktu (nie poniżej zera).' }}</p>
                  }
                </div>
              </sv-card>
            }

            @if (kind() === 'BUY_X_GET_Y') {
              <sv-card heading="Kup X, odbierz Y">
                <div class="space-y-4">
                  <div class="flex flex-wrap items-end gap-3 text-[13px]">
                    <sv-field class="w-28" label="Klient kupuje" for="dc-buy"><input id="dc-buy" name="buy" type="number" min="1" max="50" class="sv-input tabular-nums" [ngModel]="buy()" (ngModelChange)="buy.set(+$event)" /></sv-field>
                    <span class="pb-2.5 text-ink-soft">szt., a</span>
                    <sv-field class="w-28" label="dostaje" for="dc-get"><input id="dc-get" name="get" type="number" min="1" max="50" class="sv-input tabular-nums" [ngModel]="get()" (ngModelChange)="get.set(+$event)" /></sv-field>
                    <span class="pb-2.5 text-ink-soft">szt.</span>
                  </div>
                  <div>
                    <p class="mb-2 text-[13px] font-medium text-ink">Odbierane sztuki</p>
                    <div class="flex flex-wrap items-center gap-2">
                      @for (o of [{ v: '100', l: 'Gratis' }, { v: '50', l: '−50%' }, { v: '30', l: '−30%' }]; track o.v) {
                        <button type="button" class="rounded-full border px-3 py-1 text-[12.5px] font-medium"
                          [class]="valueText() === o.v ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:border-ink hover:text-ink'"
                          (click)="valueText.set(o.v)">{{ o.l }}</button>
                      }
                      <label class="flex items-center gap-1.5 text-[12.5px] text-ink-soft">albo
                        <input name="get-percent" class="sv-input !h-8 w-16 tabular-nums" inputmode="numeric" [ngModel]="valueText()" (ngModelChange)="valueText.set($event)" aria-label="Rabat na odbierane sztuki (%)" />%</label>
                    </div>
                    @if (valueError(); as e) {<p class="mt-1 text-[12px] text-danger-ink">{{ e }}</p>}
                  </div>
                  <p class="text-[12px] text-ink-muted">W każdej grupie {{ buy() + get() }} sztuk taniej są najtańsze — np. przy 2 + 1 klient płaci za 2 droższe.</p>
                </div>
              </sv-card>
            }

            @if (kind() === 'PRODUCTS' || kind() === 'BUY_X_GET_Y') {
              <sv-card heading="Produkty objęte kodem">
                <div class="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Których produktów dotyczy kod">
                  @for (s of scopes; track s.id) {
                    <label class="flex cursor-pointer gap-2.5 rounded-[10px] border p-3 transition-colors"
                      [class]="scope() === s.id ? 'border-ink bg-canvas' : 'border-line hover:border-ink-muted'">
                      <input type="radio" name="scope" class="mt-0.5" [value]="s.id" [ngModel]="scope()" (ngModelChange)="scope.set($event)" />
                      <span class="text-[13px] font-semibold text-ink">{{ s.title }}</span>
                    </label>
                  }
                </div>
                @if (scope() === 'CATEGORIES') {
                  <div class="-mx-5 mt-4 border-t border-line pt-3">
                    @if (categories.value()?.length) {
                      <sv-category-tree-select [categories]="categories.value()!" [value]="categoryIds()" (valueChange)="categoryIds.set($event)" />
                      <p class="px-5 text-[12px] text-ink-muted">Kategoria obejmuje też swoje podkategorie.</p>
                    } @else {
                      <p class="px-5 text-[13px] text-ink-muted">Sklep nie ma jeszcze kategorii.</p>
                    }
                  </div>
                }
                @if (scope() === 'PRODUCTS') {
                  <div class="mt-4 border-t border-line pt-4"><sv-product-picker [(value)]="products" label="Szukaj produktów objętych kodem" /></div>
                }
              </sv-card>
            }

            <sv-card heading="Warunki i limity">
              <div class="space-y-4">
                <sv-field label="Minimalna wartość zamówienia" for="dc-min" [optional]="true" hint="Liczy się wartość produktów (bez dostawy)." [error]="minError()">
                  <div class="relative w-44">
                    <input id="dc-min" name="min" class="sv-input pr-10 tabular-nums" inputmode="decimal" placeholder="np. 100" [ngModel]="minText()" (ngModelChange)="minText.set($event)" />
                    <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-ink-muted">zł</span>
                  </div>
                </sv-field>
                @if (kind() !== 'FREE_SHIPPING') {
                  <label class="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" class="sv-checkbox mt-0.5" name="exclude-sale" [ngModel]="excludeSale()" (ngModelChange)="excludeSale.set($event)" />
                    <span><span class="block text-[13.5px] font-medium text-ink">Nie łącz z przecenami</span>
                      <span class="block text-[12.5px] text-ink-soft">Kod nie obniży produktów, które już są w promocji lub mają cenę przed obniżką.</span></span>
                  </label>
                }
                <div class="flex flex-wrap items-end gap-4">
                  <sv-field class="w-44" label="Łączna liczba użyć" for="dc-limit" [optional]="true" hint="Puste = bez limitu.">
                    <input id="dc-limit" name="limit" type="number" min="1" class="sv-input tabular-nums" placeholder="bez limitu" [ngModel]="limit()" (ngModelChange)="limit.set($event === '' || $event === null ? null : +$event)" />
                  </sv-field>
                  <label class="flex cursor-pointer items-center gap-2.5 pb-2.5 text-[13.5px] font-medium text-ink">
                    <input type="checkbox" class="sv-checkbox" name="once" [ngModel]="once()" (ngModelChange)="once.set($event)" />Raz na klienta (adres e-mail)
                  </label>
                </div>
              </div>
            </sv-card>

            <sv-card heading="Ważność">
              <div class="space-y-4">
                <div class="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p class="mb-1.5 text-[12px] font-medium text-ink-soft">Od (opcjonalnie)</p>
                    <div class="flex gap-2">
                      <input name="start-date" type="date" class="sv-input" aria-label="Początek — dzień" [ngModel]="startDate()" (ngModelChange)="startDate.set($event)" />
                      <input name="start-time" type="time" step="300" class="sv-input w-[7.5rem]" aria-label="Początek — godzina" [ngModel]="startTime()" (ngModelChange)="startTime.set($event)" />
                    </div>
                  </div>
                  <div>
                    <p class="mb-1.5 text-[12px] font-medium text-ink-soft">Do (opcjonalnie)</p>
                    <div class="flex gap-2">
                      <input name="end-date" type="date" class="sv-input" aria-label="Koniec — dzień" [ngModel]="endDate()" (ngModelChange)="endDate.set($event)" />
                      <input name="end-time" type="time" step="300" class="sv-input w-[7.5rem]" aria-label="Koniec — godzina" [ngModel]="endTime()" (ngModelChange)="endTime.set($event)" />
                    </div>
                  </div>
                </div>
                <p class="text-[12px] text-ink-muted">Czas polski. Bez dat kod działa od razu i bezterminowo.</p>
                <label class="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" role="switch" class="sv-switch" name="active" [ngModel]="active()" (ngModelChange)="active.set($event)" />
                  <span class="text-[13.5px] font-medium text-ink">Kod aktywny</span>
                </label>
              </div>
            </sv-card>
          </fieldset>

          <aside class="min-w-0 space-y-4 xl:sticky xl:top-4 xl:self-start" aria-label="Podsumowanie kodu">
            <sv-card heading="Podsumowanie">
              <div class="space-y-3">
                <div class="flex items-center gap-2">
                  <span class="rounded-[8px] border border-dashed border-ink/40 bg-canvas px-3 py-1.5 font-mono text-[16px] font-bold tracking-wider text-ink">{{ normalize(code()) || 'KOD' }}</span>
                  @if (normalize(code())) {
                    <button type="button" class="rounded-[8px] p-1.5 text-ink-muted hover:bg-hover hover:text-ink" aria-label="Kopiuj kod" title="Kopiuj" (click)="copy()"><svg [lucideIcon]="icons.copy" [size]="16" /></button>
                  }
                </div>
                <p class="text-[15px] font-semibold text-ink">{{ preview() }}</p>
                <ul class="space-y-1 text-[12.5px] text-ink-soft">
                  @for (c of previewConditions(); track c) {<li class="flex gap-2"><span aria-hidden="true">•</span>{{ c }}</li>}
                  <li class="flex gap-2"><span aria-hidden="true">•</span>{{ windowText() }}</li>
                </ul>
                @if (saved(); as s) {
                  <p class="border-t border-line pt-3 text-[12.5px] text-ink-soft">Użyto <b class="tabular-nums text-ink">{{ s.usedCount }}</b>{{ s.usageLimit ? ' z ' + s.usageLimit : '' }} razy (bez anulowanych zamówień).</p>
                }
                <p class="text-[12px] leading-snug text-ink-muted">Klient wpisuje kod w zamówieniu, w polu „Masz kod rabatowy?”. Rabat liczy serwer i sprawdza go ponownie przy składaniu zamówienia.</p>
              </div>
            </sv-card>
          </aside>
        </div>
      </form>
    }

    <sv-dialog heading="Usunąć kod?" [open]="confirmDelete()" (closed)="confirmDelete.set(false)">
      Kod {{ code() }} przestanie działać. Złożone zamówienia zachowają swój rabat i nazwę kodu.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="confirmDelete.set(false)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="remove()">Usuń kod</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class DiscountCodeEditPage implements OnInit {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(DiscountCodesApi);
  private readonly catalog = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly statusInfo = CODE_STATUS;
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');
  /** Route parameter (absent for a new code). */
  readonly codeId = input<string>();
  /** `?typ=` from "Wybierz typ rabatu". */
  readonly typ = input<string>();

  protected readonly valueTypes: { id: DiscountValueType; label: string }[] = [{ id: 'PERCENT', label: 'Procent' }, { id: 'AMOUNT', label: 'Kwota' }];
  protected readonly scopes: { id: DiscountScope; title: string }[] = [
    { id: 'ALL', title: 'Wszystkie produkty' }, { id: 'CATEGORIES', title: 'Wybrane kategorie' }, { id: 'PRODUCTS', title: 'Wybrane produkty' },
  ];

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly busy = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly saved = signal<DiscountCode | null>(null);

  protected readonly kind = signal<DiscountKind>('ORDER');
  protected readonly code = signal('');
  protected readonly valueType = signal<DiscountValueType>('PERCENT');
  protected readonly valueText = signal('10');
  protected readonly buy = signal(2);
  protected readonly get = signal(1);
  protected readonly scope = signal<DiscountScope>('ALL');
  protected readonly categoryIds = signal<string[]>([]);
  protected readonly products = signal<PickedProduct[]>([]);
  protected readonly excludeSale = signal(false);
  protected readonly minText = signal('');
  protected readonly limit = signal<number | null>(null);
  protected readonly once = signal(false);
  protected readonly startDate = signal('');
  protected readonly startTime = signal('00:00');
  protected readonly endDate = signal('');
  protected readonly endTime = signal('23:59');
  protected readonly active = signal(true);

  protected readonly categories = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.catalog.categories(params) });

  protected readonly isNew = computed(() => !this.codeId());
  protected readonly kindInfo = computed(() => KINDS.find((k) => k.kind === this.kind())!);
  protected readonly codeError = computed(() => {
    const c = this.normalize(this.code());
    return c && !CODE_PATTERN.test(c) ? '3–40 znaków: litery A–Z, cyfry, myślnik lub podkreślenie.' : null;
  });
  protected readonly value = computed<number>(() => {
    if (this.kind() === 'FREE_SHIPPING') return 0;
    const t = this.valueText().trim();
    if (this.kind() === 'BUY_X_GET_Y' || this.valueType() === 'PERCENT') return /^\d{1,3}$/.test(t) ? Number(t) : NaN;
    const m = parseMoney(t);
    return m === undefined || m === null ? NaN : m;
  });
  protected readonly valueError = computed(() => {
    if (this.kind() === 'FREE_SHIPPING' || !this.valueText().trim()) return null;
    const v = this.value();
    if (this.kind() === 'BUY_X_GET_Y' || this.valueType() === 'PERCENT') return Number.isNaN(v) || v < 1 || v > 100 ? 'Od 1 do 100%.' : null;
    return Number.isNaN(v) || v < 1 ? 'Podaj kwotę, np. 20,00.' : null;
  });
  protected readonly minError = computed(() => (this.minText().trim() && parseMoney(this.minText()) === undefined ? 'Podaj kwotę, np. 100.' : null));
  protected readonly preview = computed(() => {
    const v = this.value();
    if (this.kind() !== 'FREE_SHIPPING' && (Number.isNaN(v) || this.valueError())) return this.kindInfo().title;
    return discountLabel(this.kind(), this.kind() === 'BUY_X_GET_Y' ? 'PERCENT' : this.kind() === 'FREE_SHIPPING' ? null : this.valueType(), v, this.buy(), this.get());
  });
  protected readonly previewConditions = computed(() => conditions({
    kind: this.kind(), scope: this.scope(), products: this.products(),
    categories: this.categoryIds().map((id) => ({ id, name: this.categories.value()?.find((c) => c.id === id)?.name ?? '' })),
    minSubtotalMinor: parseMoney(this.minText()) ?? null, excludeSale: this.excludeSale(), usageLimit: this.limit(), oncePerCustomer: this.once(),
  }));
  protected readonly windowText = computed(() => {
    const s = this.startDate() ? fromWarsaw(this.startDate(), this.startTime()) : null;
    const e = this.endDate() ? fromWarsaw(this.endDate(), this.endTime()) : null;
    if (!this.active()) return 'Wyłączony — klienci nie mogą go użyć';
    if (s && e) return `Od ${longDate(s)} do ${longDate(e)}`;
    if (s) return `Od ${longDate(s)}, bezterminowo`;
    if (e) return `Ważny do ${longDate(e)}`;
    return 'Działa od razu, bezterminowo';
  });

  ngOnInit(): void {
    const id = this.codeId();
    if (id) {
      void this.load(id);
      return;
    }
    const kind = KIND_VALUES.find((k) => k === this.typ()) ?? 'ORDER';
    this.kind.set(kind);
    if (kind === 'BUY_X_GET_Y') this.valueText.set('100');
    this.code.set(kind === 'FREE_SHIPPING' ? generateCode('DOSTAWA') : generateCode());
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

  private fill(c: DiscountCode): void {
    this.saved.set(c);
    this.kind.set(c.kind);
    this.code.set(c.code);
    this.valueType.set(c.valueType ?? 'PERCENT');
    this.valueText.set(c.valueType === 'AMOUNT' ? moneyInput(c.value) : String(c.value || ''));
    this.buy.set(c.buyQuantity ?? 2);
    this.get.set(c.getQuantity ?? 1);
    this.scope.set(c.scope);
    this.categoryIds.set(c.categories.map((x) => x.id));
    this.products.set(c.products.map((x) => ({ id: x.id, name: x.name })));
    this.excludeSale.set(c.excludeSale);
    this.minText.set(c.minSubtotalMinor ? moneyInput(c.minSubtotalMinor) : '');
    this.limit.set(c.usageLimit);
    this.once.set(c.oncePerCustomer);
    const s = c.startsAt ? toWarsaw(c.startsAt) : null;
    this.startDate.set(s?.date ?? '');
    this.startTime.set(s?.time ?? '00:00');
    const e = c.endsAt ? toWarsaw(c.endsAt) : null;
    this.endDate.set(e?.date ?? '');
    this.endTime.set(e?.time ?? '23:59');
    this.active.set(c.active);
  }

  protected normalize(v: string): string {
    return normalizeCode(v);
  }

  protected generate(): string {
    return generateCode(this.kind() === 'FREE_SHIPPING' ? 'DOSTAWA' : 'RABAT');
  }

  protected setValueType(t: DiscountValueType): void {
    this.valueType.set(t);
    this.valueText.set(t === 'PERCENT' ? '10' : '');
  }

  protected copy(): void {
    void navigator.clipboard?.writeText(this.normalize(this.code())).then(() => this.toast.success('Skopiowano kod.'));
  }

  private input(): DiscountCodeInput | null {
    const code = this.normalize(this.code());
    if (!CODE_PATTERN.test(code)) { this.error.set('Podaj kod: 3–40 znaków — litery A–Z, cyfry, myślnik lub podkreślenie.'); return null; }
    const kind = this.kind();
    const v = this.value();
    if (kind !== 'FREE_SHIPPING' && (Number.isNaN(v) || this.valueError())) { this.error.set('Podaj poprawną wartość rabatu.'); return null; }
    if (this.minError()) { this.error.set('Popraw minimalną wartość zamówienia.'); return null; }
    const targeted = kind === 'PRODUCTS' || kind === 'BUY_X_GET_Y';
    if (targeted && this.scope() === 'CATEGORIES' && !this.categoryIds().length) { this.error.set('Wybierz kategorie objęte kodem.'); return null; }
    if (targeted && this.scope() === 'PRODUCTS' && !this.products().length) { this.error.set('Dodaj produkty objęte kodem.'); return null; }
    if ((this.startDate() && !fromWarsaw(this.startDate(), this.startTime())) || (this.endDate() && !fromWarsaw(this.endDate(), this.endTime()))) {
      this.error.set('Uzupełnij datę i godzinę ważności.');
      return null;
    }
    return {
      code, kind, valueType: kind === 'FREE_SHIPPING' ? null : kind === 'BUY_X_GET_Y' ? 'PERCENT' : this.valueType(), value: kind === 'FREE_SHIPPING' ? 0 : v,
      scope: targeted ? this.scope() : 'ALL',
      productIds: targeted && this.scope() === 'PRODUCTS' ? this.products().map((p) => p.id) : [],
      categoryIds: targeted && this.scope() === 'CATEGORIES' ? this.categoryIds() : [],
      buyQuantity: kind === 'BUY_X_GET_Y' ? this.buy() : null, getQuantity: kind === 'BUY_X_GET_Y' ? this.get() : null,
      excludeSale: kind !== 'FREE_SHIPPING' && this.excludeSale(), minSubtotalMinor: parseMoney(this.minText()) ?? null,
      startsAt: this.startDate() ? `${this.startDate()}T${this.startTime() || '00:00'}` : null,
      endsAt: this.endDate() ? `${this.endDate()}T${this.endTime() || '23:59'}` : null,
      usageLimit: this.limit(), oncePerCustomer: this.once(), active: this.active(), version: this.saved()?.version,
    };
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    const input = this.input();
    if (!input) return;
    this.saving.set(true);
    try {
      const id = this.codeId();
      const c = await firstValueFrom(id ? this.api.update(this.ctx.tenantId(), id, input) : this.api.create(this.ctx.tenantId(), input));
      this.toast.success(id ? 'Zapisano zmiany.' : `Kod ${c.code} gotowy — klienci mogą go wpisać w zamówieniu.`);
      if (id) this.fill(c);
      else void this.router.navigate(['/sklep', this.ctx.tenantId(), 'promocje', 'kody']);
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const id = this.codeId();
    if (!id) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.remove(this.ctx.tenantId(), id));
      this.toast.success('Kod usunięty.');
      void this.router.navigate(['/sklep', this.ctx.tenantId(), 'promocje', 'kody']);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.confirmDelete.set(false);
    } finally {
      this.busy.set(false);
    }
  }
}
