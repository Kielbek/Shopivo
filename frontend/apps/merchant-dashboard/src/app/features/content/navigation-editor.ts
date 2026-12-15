import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CatalogApi, ContentApi } from '@shopivo/api-client';
import { NavigationItem } from '@shopivo/shared-models';
import {
  AlertComponent, ButtonComponent, CardComponent, FieldComponent, IconName, LoadingComponent, SelectComponent, SelectOption, ToastService, icons, rxResource,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

const MAX_ITEMS = 12;

interface Target { item: NavigationItem; label: string; kind: string; icon: IconName }
/** What a menu item points at, and why the storefront would leave it out (null = shown). */
interface Row extends NavigationItem { kind: string; icon: IconName; problem: string | null }

/**
 * Header menu of the storefront: up to 12 links to places in the store (never external), with a preview of the bar.
 * The footer's link columns belong to the template (edited in the appearance editor); this tab says so instead of
 * offering a second, competing switch.
 */
@Component({
  selector: 'sv-navigation-editor',
  imports: [FormsModule, RouterLink, LucideDynamicIcon, CardComponent, ButtonComponent, AlertComponent, LoadingComponent, FieldComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (menu.isLoading() && !menu.value()) {
      <sv-loading class="mt-6" />
    } @else if (menu.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać menu.</sv-alert>
    } @else {
      <div class="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div class="min-w-0 space-y-6">
          <sv-card heading="Menu w nagłówku" subheading="Linki widoczne w górnym pasku sklepu (na telefonie — w rozwijanym menu). Tylko adresy w Twoim sklepie.">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
              <span class="text-ink-muted">{{ custom() ? 'Własne menu' : 'Menu domyślne: główne kategorie' }}</span>
              <span class="tabular-nums text-ink-muted">{{ items().length }} z {{ max }} pozycji</span>
            </div>

            @if (!custom()) {
              <div class="rounded-[12px] border border-dashed border-line-strong p-4">
                <p class="text-[13px] text-ink">Nie masz jeszcze własnego menu. W nagłówku pokazujemy teraz główne kategorie{{ defaultItems().length ? ':' : '.' }}</p>
                @if (defaultItems().length) {
                  <p class="mt-1 text-[13px] text-ink-muted">{{ defaultLabels() }}</p>
                } @else {
                  <p class="mt-1 text-[13px] text-ink-muted">Sklep nie ma jeszcze widocznych kategorii, więc pasek menu jest pusty.</p>
                }
                @if (canWrite) {
                  <div class="mt-3 flex flex-wrap gap-2">
                    @if (defaultItems().length) {<button sv-button variant="secondary" size="sm" (click)="startFromDefault()"><svg [lucideIcon]="icons.pencil" />Edytuj to menu</button>}
                    <span class="self-center text-[12px] text-ink-muted">albo dodaj pozycje poniżej</span>
                  </div>
                }
              </div>
            }

            @if (items().length) {
              <ol class="space-y-2" [class.mt-4]="!custom()" aria-label="Pozycje menu">
                @for (it of rows(); track $index; let i = $index; let last = $last) {
                  <li class="rounded-[12px] border bg-card transition-[border-color,box-shadow]"
                    [class]="dragOver() === i ? 'border-[#2e59ae] shadow-[0_0_0_3px_#2e59ae1f]' : 'border-line'"
                    [attr.draggable]="canWrite" (dragstart)="dragFrom = i" (dragend)="dragFrom = null; dragOver.set(null)"
                    (dragover)="$event.preventDefault(); dragOver.set(i)" (dragleave)="dragOver.set(null)" (drop)="drop(i)">
                    <div class="flex flex-wrap items-center gap-2 px-2.5 py-2 sm:flex-nowrap">
                      @if (canWrite) {<span class="hidden cursor-grab text-ink-muted sm:block" aria-hidden="true"><svg [lucideIcon]="icons.grip" [size]="16" /></span>}
                      <span class="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-canvas text-ink-soft ring-1 ring-line" [title]="it.kind"><svg [lucideIcon]="icons[it.icon]" [size]="15" /></span>
                      <div class="min-w-0 flex-1">
                        <label class="sr-only" [for]="'nav-label-' + i">Nazwa pozycji {{ i + 1 }}</label>
                        <input [id]="'nav-label-' + i" class="sv-input !h-9 w-full sm:max-w-[260px]" maxlength="40" [disabled]="!canWrite"
                          [ngModel]="it.label" (ngModelChange)="rename(i, $event)" />
                        <p class="mt-1 truncate text-[12px] text-ink-muted">{{ it.kind }} · <code>{{ it.path }}</code></p>
                      </div>
                      @if (canWrite) {
                        <div class="flex shrink-0 items-center">
                          <button sv-button variant="ghost" size="icon" [disabled]="i === 0" [attr.aria-label]="'Przesuń wyżej: ' + it.label" (click)="move(i, -1)"><svg [lucideIcon]="icons.moveUp" /></button>
                          <button sv-button variant="ghost" size="icon" [disabled]="last" [attr.aria-label]="'Przesuń niżej: ' + it.label" (click)="move(i, 1)"><svg [lucideIcon]="icons.chevronDown" /></button>
                          <button sv-button variant="ghost" size="icon" [attr.aria-label]="'Usuń: ' + it.label" (click)="remove(i)"><svg [lucideIcon]="icons.trash" /></button>
                        </div>
                      }
                    </div>
                    @if (it.problem; as p) {
                      <p class="flex items-start gap-1.5 border-t border-line bg-[#FFF8E6] px-3 py-2 text-[12px] text-[#7A5A00]"><svg class="mt-px shrink-0" [lucideIcon]="icons.alert" [size]="13" />{{ p }}</p>
                    }
                  </li>
                }
              </ol>
            } @else if (custom()) {
              <p class="rounded-[12px] border border-dashed border-line-strong px-4 py-3 text-[13px] text-ink-soft">Lista jest pusta. Dodaj pozycje — albo odrzuć zmiany, a w sklepie zostaną kategorie.</p>
            }

            @if (canWrite && items().length < max) {
              <div class="mt-5 border-t border-line pt-5">
                <p class="text-[13px] font-semibold text-ink">Dodaj pozycję</p>
                @if (quick().length) {
                  <div class="mt-2 flex flex-wrap gap-2">
                    @for (q of quick(); track q.key) {
                      <button type="button" class="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[12.5px] text-ink transition-colors hover:border-line-strong hover:bg-hover" (click)="addTarget(q.key)">
                        <svg [lucideIcon]="icons.plus" [size]="13" />{{ q.label }}</button>
                    }
                  </div>
                }
                <div class="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <sv-field label="Kategoria, strona lub inny adres" for="nav-add">
                    <sv-select inputId="nav-add" ariaLabel="Dodaj pozycję menu" [options]="sources()" [(value)]="choice" placeholder="Wybierz…" />
                  </sv-field>
                  <button sv-button variant="secondary" [disabled]="!choice()" (click)="add()"><svg [lucideIcon]="icons.plus" />Dodaj</button>
                </div>
                @if (choice() === 'custom') {
                  <div class="mt-3 grid gap-3 sm:grid-cols-2">
                    <sv-field label="Nazwa" for="nav-c-label"><input id="nav-c-label" class="sv-input" maxlength="40" [(ngModel)]="customLabel" /></sv-field>
                    <sv-field label="Adres w sklepie" for="nav-c-path" hint="np. /produkt/kubek albo /szukaj?q=prezent"><input id="nav-c-path" class="sv-input" maxlength="300" placeholder="/" [(ngModel)]="customPath" /></sv-field>
                  </div>
                }
              </div>
            }

            @if (error(); as e) {<sv-alert tone="error" class="mt-4">{{ e }}</sv-alert>}

            @if (canWrite) {
              <div class="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <button sv-button [loading]="saving()" [disabled]="!dirty()" (click)="save(items())">Zapisz menu</button>
                @if (dirty()) {<button sv-button variant="ghost" [disabled]="saving()" (click)="discard()">Odrzuć zmiany</button>}
                @if (saved() && !dirty()) {<button sv-button variant="ghost" [disabled]="saving()" (click)="save([])">Przywróć domyślne (kategorie)</button>}
                @if (dirty()) {<span class="ml-auto text-[12px] text-ink-muted">Niezapisane zmiany</span>}
              </div>
            }
          </sv-card>

          <sv-card heading="Stopka" subheading="Kolumny linków w stopce są częścią szablonu sklepu.">
            <ul class="space-y-3 text-[13px]">
              <li class="flex gap-3">
                <span class="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-canvas text-ink-soft ring-1 ring-line"><svg [lucideIcon]="icons.appearance" [size]="15" /></span>
                <span><span class="font-semibold text-ink">Kolumny linków</span> — nagłówki i linki (np. „Pomoc”: Dostawa, Zwroty, FAQ) zmieniasz w edytorze wyglądu, w sekcji Stopka. Przy linku możesz wybrać stronę z listy.</span>
              </li>
              <li class="flex gap-3">
                <span class="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-canvas text-ink-soft ring-1 ring-line"><svg [lucideIcon]="icons.shield" [size]="15" /></span>
                <span><span class="font-semibold text-ink">Dokumenty prawne</span> — opublikowany regulamin, polityka prywatności, zwroty i dostawa trafiają do stopki same; nie musisz ich dodawać.</span>
              </li>
            </ul>
            <a sv-button variant="secondary" class="mt-4" [routerLink]="['/sklep', ctx.tenantId(), 'edytor-wygladu']"><svg [lucideIcon]="icons.appearance" />Otwórz edytor wyglądu</a>
          </sv-card>
        </div>

        <aside class="min-w-0 xl:sticky xl:top-6" aria-label="Podgląd menu">
          <sv-card heading="Podgląd" subheading="Tak menu ułoży się w sklepie. Wygląd (czcionka, kolory) zależy od szablonu.">
            <p class="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Komputer</p>
            <div class="mt-2 overflow-hidden rounded-[10px] border border-line bg-white">
              <div class="flex items-center gap-3 border-b border-line px-3 py-2.5">
                <span class="max-w-[90px] truncate text-[12px] font-bold text-ink">{{ storeName() }}</span>
                <span class="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-soft">
                  @for (l of shown(); track $index) {<span class="whitespace-nowrap">{{ l }}</span>} @empty {<span class="italic text-ink-muted">brak pozycji</span>}
                </span>
                <svg class="shrink-0 text-ink-muted" [lucideIcon]="icons.cart" [size]="14" />
              </div>
              <div class="h-10 bg-canvas"></div>
            </div>
            <p class="mt-4 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Telefon</p>
            <div class="mx-auto mt-2 w-[200px] overflow-hidden rounded-[14px] border border-line bg-white">
              <div class="flex items-center justify-between border-b border-line px-3 py-2">
                <svg class="text-ink" [lucideIcon]="icons.menu" [size]="14" />
                <span class="max-w-[100px] truncate text-[11px] font-bold text-ink">{{ storeName() }}</span>
                <svg class="text-ink-muted" [lucideIcon]="icons.cart" [size]="13" />
              </div>
              <ul class="divide-y divide-line text-[11.5px] text-ink">
                @for (l of shown(); track $index) {<li class="truncate px-3 py-2">{{ l }}</li>} @empty {<li class="px-3 py-2 italic text-ink-muted">brak pozycji</li>}
              </ul>
            </div>
            @if (hiddenCount()) {
              <p class="mt-3 text-[12px] text-[#7A5A00]">{{ hiddenCount() }} {{ hiddenCount() === 1 ? 'pozycja nie wyświetli się' : 'pozycje nie wyświetlą się' }} w sklepie — zobacz uwagi przy liście.</p>
            }
          </sv-card>
        </aside>
      </div>
    }
  `,
})
export class NavigationEditorComponent {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  private readonly catalog = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('CONTENT_WRITE');
  protected readonly max = MAX_ITEMS;

  protected readonly menu = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.navigation(params) });
  private readonly categories = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.catalog.categories(params) });
  private readonly pages = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.list(params, 'PAGE', '', 0) });
  private readonly blog = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.blogSettings(params) });
  private readonly faqSettings = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.faqSettings(params) });
  private readonly faq = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.faq(params) });

  protected readonly items = signal<NavigationItem[]>([]);
  /** True once the merchant works on an own menu (saved one, or "Edytuj to menu" / first added item). */
  private readonly editing = signal(false);
  protected readonly choice = signal<string | null>(null);
  protected readonly dragOver = signal<number | null>(null);
  protected dragFrom: number | null = null;
  protected customLabel = '';
  protected customPath = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly storeName = computed(() => this.ctx.store()?.name ?? 'Sklep');
  /** Like the storefront: a saved empty list means the default menu (categories). */
  private readonly saved = computed(() => (this.menu.value()?.items.length ?? 0) > 0);
  protected readonly custom = computed(() => this.saved() || this.editing());
  private readonly savedJson = computed(() => JSON.stringify(this.menu.value()?.items ?? []));
  protected readonly dirty = computed(() => this.custom() && (JSON.stringify(this.items()) !== this.savedJson() || (!this.saved() && this.editing())));

  /** The storefront's fallback when no own menu is saved: visible top-level categories. */
  protected readonly defaultItems = computed<NavigationItem[]>(() =>
    (this.categories.value() ?? []).filter((c) => c.visible && c.depth === 0).map((c) => ({ label: c.name.slice(0, 40), path: '/kategoria/' + c.slug })));
  protected readonly defaultLabels = computed(() => this.defaultItems().map((i) => i.label).join(' · '));

  private readonly faqOn = computed(() => !!this.faqSettings.value()?.enabled && (this.faq.value() ?? []).some((q) => q.visible));

  /** Places in the store that can be linked, keyed for the select. */
  private readonly targets = computed(() => {
    const map = new Map<string, Target>();
    map.set('all', { item: { label: 'Wszystkie produkty', path: '/produkty' }, label: 'Wszystkie produkty', kind: 'Lista produktów', icon: 'grid' });
    map.set('sale', { item: { label: 'Promocje', path: '/produkty?promocje=tak' }, label: 'Promocje', kind: 'Produkty w obniżonej cenie', icon: 'tag' });
    map.set('drops', { item: { label: 'Premiery', path: '/premiery' }, label: 'Premiery', kind: 'Zapowiedziane premiery', icon: 'calendar' });
    for (const c of this.categories.value() ?? []) {
      if (c.visible) map.set('cat:' + c.id, { item: { label: c.name, path: '/kategoria/' + c.slug }, label: '— '.repeat(c.depth) + c.name, kind: 'Kategoria', icon: 'categories' });
    }
    for (const p of this.pages.value()?.items ?? []) {
      if (p.status === 'PUBLISHED' && p.slug !== 'kontakt' && p.slug !== 'faq') map.set('page:' + p.id, { item: { label: p.title, path: p.path }, label: p.title, kind: 'Strona', icon: 'pages' });
    }
    map.set('contact', { item: { label: 'Kontakt', path: '/kontakt' }, label: 'Kontakt', kind: 'Strona wbudowana', icon: 'mail' });
    map.set('faq', { item: { label: 'FAQ', path: '/faq' }, label: 'FAQ', kind: 'Strona wbudowana', icon: 'help' });
    map.set('blog', { item: { label: 'Blog', path: '/blog' }, label: 'Blog', kind: 'Strona wbudowana', icon: 'pen' });
    return map;
  });
  protected readonly sources = computed<SelectOption[]>(() => [
    ...[...this.targets()].map(([value, t]) => ({ value, label: t.label, description: t.kind })),
    { value: 'custom', label: 'Inny adres w sklepie…' },
  ]);
  /** One-click additions: common places not in the menu yet. */
  protected readonly quick = computed(() => {
    const used = new Set(this.items().map((i) => i.path));
    return ['all', 'sale', 'contact', 'faq', 'blog'].map((key) => ({ key, t: this.targets().get(key)! }))
      .filter((q) => q.t && !used.has(q.t.item.path) && !this.offReason(q.t.item.path)).map((q) => ({ key: q.key, label: q.t.label }));
  });

  protected readonly rows = computed<Row[]>(() => this.items().map((it) => ({ ...it, ...this.describe(it.path), problem: this.offReason(it.path) })));
  protected readonly shown = computed(() => (this.custom() ? this.rows().filter((r) => !r.problem).map((r) => r.label) : this.defaultItems().map((i) => i.label)));
  protected readonly hiddenCount = computed(() => (this.custom() ? this.rows().filter((r) => r.problem).length : 0));

  constructor() {
    effect(() => {
      const m = this.menu.value();
      if (m) {
        this.items.set(m.items.map((i) => ({ ...i })));
        this.editing.set(false);
      }
    });
  }

  private describe(path: string): { kind: string; icon: IconName } {
    for (const t of this.targets().values()) if (t.item.path === path) return { kind: t.kind, icon: t.icon };
    if (path.startsWith('/kategoria/')) return { kind: 'Kategoria', icon: 'categories' };
    if (path.startsWith('/strona/')) return { kind: 'Strona', icon: 'pages' };
    if (path.startsWith('/produkt/')) return { kind: 'Produkt', icon: 'products' };
    if (path.startsWith('/blog')) return { kind: 'Blog', icon: 'pen' };
    return { kind: 'Adres w sklepie', icon: 'link' };
  }

  /** Why the storefront would not show (or would break) this link; null when it works. */
  private offReason(path: string): string | null {
    const bare = path.split(/[?#]/)[0];
    if (bare === '/blog' || bare.startsWith('/blog/')) {
      return this.blog.value()?.enabled === false ? 'Blog jest wyłączony — sklep ukrywa tę pozycję, dopóki go nie włączysz (zakładka Blog).' : null;
    }
    if (bare === '/faq') return this.faq.hasValue() && this.faqSettings.hasValue() && !this.faqOn() ? 'FAQ jest wyłączone albo nie ma widocznych pytań — sklep ukrywa tę pozycję.' : null;
    if (bare.startsWith('/kategoria/') && this.categories.hasValue()) {
      const c = this.categories.value().find((x) => '/kategoria/' + x.slug === bare);
      if (!c) return 'Nie ma takiej kategorii — link prowadzi do strony „nie znaleziono”.';
      if (!c.visible) return 'Kategoria jest ukryta — link prowadzi do strony „nie znaleziono”.';
    }
    if (bare.startsWith('/strona/') && this.pages.hasValue()) {
      const p = this.pages.value().items.find((x) => x.path === bare);
      if (!p) return 'Nie ma takiej strony — link prowadzi do strony „nie znaleziono”.';
      if (p.status !== 'PUBLISHED') return 'Strona nie jest opublikowana — link prowadzi do strony „nie znaleziono”.';
    }
    return null;
  }

  protected startFromDefault(): void {
    this.items.set(this.defaultItems().slice(0, MAX_ITEMS).map((i) => ({ ...i })));
    this.editing.set(true);
  }

  protected addTarget(key: string): void {
    const t = this.targets().get(key);
    if (!t) return;
    this.push({ label: t.item.label.slice(0, 40), path: t.item.path });
  }

  protected add(): void {
    const c = this.choice();
    if (!c) return;
    if (c === 'custom') {
      if (!this.customLabel.trim() || !this.customPath.trim()) {
        this.error.set('Podaj nazwę i adres pozycji.');
        return;
      }
      if (!this.customPath.trim().startsWith('/')) {
        this.error.set('Adres musi prowadzić do Twojego sklepu i zaczynać się od / (np. /kategoria/kubki).');
        return;
      }
      this.push({ label: this.customLabel.trim().slice(0, 40), path: this.customPath.trim() });
      this.customLabel = '';
      this.customPath = '';
    } else {
      this.addTarget(c);
    }
    this.choice.set(null);
  }

  private push(item: NavigationItem): void {
    if (this.items().length >= MAX_ITEMS) return;
    this.error.set(null);
    this.editing.set(true);
    this.items.update((l) => [...l, item]);
  }

  protected rename(i: number, label: string): void {
    this.items.update((l) => l.map((it, j) => (j === i ? { ...it, label } : it)));
  }

  protected move(i: number, delta: number): void {
    this.items.update((l) => {
      const copy = [...l];
      const [it] = copy.splice(i, 1);
      copy.splice(i + delta, 0, it);
      return copy;
    });
  }

  protected drop(to: number): void {
    const from = this.dragFrom;
    this.dragOver.set(null);
    this.dragFrom = null;
    if (from === null || from === to) return;
    this.move(from, to - from);
  }

  protected remove(i: number): void {
    this.items.update((l) => l.filter((_, j) => j !== i));
  }

  protected discard(): void {
    this.items.set((this.menu.value()?.items ?? []).map((i) => ({ ...i })));
    this.editing.set(false);
    this.error.set(null);
  }

  protected async save(items: NavigationItem[]): Promise<void> {
    const empty = items.filter((i) => !i.label.trim());
    if (empty.length) {
      this.error.set('Każda pozycja menu musi mieć nazwę.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.saveNavigation(this.ctx.tenantId(), items.map((i) => ({ label: i.label.trim(), path: i.path })), this.menu.value()?.version ?? -1));
      this.toast.success(items.length ? 'Zapisano menu sklepu.' : 'Przywrócono domyślne menu (kategorie).');
      this.menu.reload();
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }
}
