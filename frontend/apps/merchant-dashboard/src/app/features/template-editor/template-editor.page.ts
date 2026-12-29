import { formatDate, rxResource } from '@shopivo/shared-ui';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CatalogApi, ContentApi, OrdersApi, PromotionsApi, StorefrontAdminApi } from '@shopivo/api-client';
import { ProductImage, TemplatePageDoc, TemplateRequirement, TemplateStoreDoc, TemplateResponse, TemplateSectionSchema } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, ButtonComponent, DialogComponent, IconName, MenuComponent, MenuItemComponent, ToastOutletComponent, ToastService, icons,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { buildTree } from '../catalog/category-tree';
import { StoreContext } from '../store/store-context';
import { ImagePickerComponent } from './image-picker';
import { ColorFieldComponent } from './color-field';
import { SectionThumbComponent } from './section-thumb';
import { CategoryOption, LinkOption, SettingFieldsComponent } from './setting-fields';
import {
  Docs, History, Target, add, addBlock, setColors, canAddBlock, duplicate, duplicateBlock, fullDocs, orderedSections, isFixed, move, moveBlock, newSection, scheduleState, setSchedule,
  ownKeys, remove, removeBlock, setSetting, step, stepBlock, storeDoc, toggleBlockHidden, toggleHidden,
} from './template-doc';

type Design = NonNullable<TemplateStoreDoc['design']>;
type Device = 'desktop' | 'tablet' | 'phone';
const DEVICES: { id: Device; label: string; width: number; icon: IconName }[] = [
  { id: 'desktop', label: 'Komputer', width: 1280, icon: 'monitor' },
  { id: 'tablet', label: 'Tablet', width: 820, icon: 'tablet' },
  { id: 'phone', label: 'Telefon', width: 390, icon: 'smartphone' },
];

/** Pages of a template, in the order a merchant thinks of them, with the address shown in the preview. */
type PageGroup = 'Sklep' | 'Zakupy' | 'Konto klienta' | 'Inne';
const PAGES: { id: string; label: string; path: string; group: PageGroup; icon: IconName }[] = [
  { id: 'index', label: 'Strona główna', path: '/', group: 'Sklep', icon: 'house' },
  { id: 'catalog', label: 'Lista produktów', path: '/produkty', group: 'Sklep', icon: 'grid' },
  { id: 'product', label: 'Produkt', path: '/produkty', group: 'Sklep', icon: 'products' },
  { id: 'page', label: 'Strona z treścią', path: '/strona/regulamin', group: 'Sklep', icon: 'pages' },
  { id: 'blog', label: 'Blog', path: '/blog', group: 'Sklep', icon: 'pen' },
  { id: 'cart', label: 'Koszyk', path: '/koszyk', group: 'Zakupy', icon: 'cart' },
  { id: 'checkout', label: 'Zamówienie', path: '/zamowienie', group: 'Zakupy', icon: 'payments' },
  { id: 'order', label: 'Potwierdzenie zamówienia', path: '/zamowienie/potwierdzenie', group: 'Zakupy', icon: 'success' },
  { id: 'favorites', label: 'Ulubione', path: '/ulubione', group: 'Zakupy', icon: 'heart' },
  { id: 'auth', label: 'Logowanie i rejestracja', path: '/konto/logowanie', group: 'Konto klienta', icon: 'lock' },
  { id: 'account', label: 'Konto klienta', path: '/konto', group: 'Konto klienta', icon: 'user' },
  { id: 'account_order', label: 'Zamówienie w koncie', path: '/konto/zamowienia/1002', group: 'Konto klienta', icon: 'receipt' },
  { id: 'newsletter', label: 'Potwierdzenie newslettera', path: '/newsletter', group: 'Inne', icon: 'mail' },
  { id: 'review', label: 'Opinia z zaproszenia', path: '/opinia', group: 'Inne', icon: 'star' },
  { id: 'not_found', label: 'Nie znaleziono (404)', path: '/nie-znaleziono', group: 'Inne', icon: 'search' },
];
const PAGE_GROUPS: { name: PageGroup; pages: typeof PAGES }[] = (['Sklep', 'Zakupy', 'Konto klienta', 'Inne'] as PageGroup[])
  .map((name) => ({ name, pages: PAGES.filter((p) => p.group === name) }));

type Selection = (Target & { group: string }) | null;
type SaveStatus = 'saved' | 'pending' | 'saving' | 'error';
/** What a section needs from the panel: present (ok) or missing — with why and where to set it up. */
interface Requirement { ok: boolean; title?: string; text: string; link: string; linkLabel: string; }
const PLN = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' });
const RELEASE_LABEL = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * Editor of a template package (engine v2): the real storefront in the middle, edited in place (click to select, type
 * to change texts, toolbar to move/duplicate/hide/remove), a list of the page's sections and their elements on the left
 * (drag to reorder), the selected item's settings on the right. Every change is kept as a draft automatically; undo,
 * redo, earlier publications and "Opublikuj" in the top bar.
 */
@Component({
  selector: 'sv-template-editor-page',
  imports: [LucideDynamicIcon, MenuComponent, MenuItemComponent, AlertComponent, BadgeComponent, ButtonComponent, DialogComponent, ToastOutletComponent,
    ImagePickerComponent, SettingFieldsComponent, SectionThumbComponent, ColorFieldComponent],
  providers: [StoreContext],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex h-dvh flex-col bg-canvas', '(window:keydown)': 'keys($event)', '(window:message)': 'message($event)', '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    <sv-toast-outlet />
    <header class="te-top">
      <div class="flex min-w-0 items-center gap-2">
        <button type="button" class="group te-btn te-exit" title="Wróć do panelu (Wygląd sklepu)" aria-label="Wyjdź z edytora" (click)="exit()">
          <svg [lucideIcon]="icons.arrowLeft" [size]="16" class="transition-transform group-hover:-translate-x-0.5" aria-hidden="true" /><span class="studio-brand">Shopivo Studio</span></button>
        <span class="te-sep hidden md:block"></span>
        <div class="hidden min-w-0 xl:block">
          <p class="truncate text-[13.5px] font-semibold leading-[1.2] text-ink">{{ tpl()?.name }}</p>
          <p class="flex items-center gap-1.5 whitespace-nowrap text-[11.5px] leading-[1.3] text-ink-muted" role="status" aria-live="polite">
            <span class="te-dot" [attr.data-state]="dotState()" aria-hidden="true"></span>{{ statusText() }}</p>
        </div>
      </div>
        <div class="te-seg studio-devices" role="radiogroup" aria-label="Widok urządzenia">
          @for (d of devices; track d.id) {
            <button type="button" role="radio" [attr.aria-checked]="device() === d.id" [attr.aria-label]="d.label" [title]="d.label" (click)="widthOverride.set(null); device.set(d.id); pane.set('preview')"><svg [lucideIcon]="icons[d.icon]" [size]="15" />{{ d.label }}</button>
          }
        </div>
      <div class="flex items-center justify-end gap-1.5">
        <div class="hidden items-center sm:flex">
          <button type="button" class="te-icon" title="Cofnij (Ctrl+Z)" aria-label="Cofnij" [disabled]="!canUndo()" (click)="undo()"><svg [lucideIcon]="icons.undo" [size]="16" /></button>
          <button type="button" class="te-icon" title="Ponów (Ctrl+Shift+Z)" aria-label="Ponów" [disabled]="!canRedo()" (click)="redo()"><svg [lucideIcon]="icons.redo" [size]="16" /></button>
        </div>
        <span class="te-sep hidden md:block"></span>
        <button type="button" class="te-icon" title="Historia publikacji" aria-label="Historia publikacji" (click)="historyOpen.set(true)" [disabled]="!tpl()?.versions?.length"><svg [lucideIcon]="icons.history" [size]="16" /></button>
        @if (previewHref(); as href) {
          <a class="te-btn studio-preview" aria-label="Podgląd w nowej karcie" [href]="href" target="_blank" rel="noopener" title="Szkic w nowej karcie, tak jak zobaczą go klienci"><span>Podgląd</span><svg [lucideIcon]="icons.external" [size]="13" /></a>
        }
        @if (canWrite) {
          <button sv-button size="sm" class="te-publish" [loading]="publishing()" [disabled]="status() === 'saving' || (!unpublished() && status() === 'saved')" (click)="reviewing.set(true)">Sprawdź zmiany</button>
        }
      </div>
    </header>

    @if (res.error(); as e) {
      <div class="p-6"><sv-alert tone="error">{{ errorText(e) }}</sv-alert></div>
    } @else if (!tpl()) {
      <div class="flex flex-1 gap-3 p-3"><span class="sv-shimmer w-72 rounded-[12px]"></span><span class="sv-shimmer flex-1 rounded-[12px]"></span></div>
    } @else {
      @if (conflict()) {<div class="border-b border-line bg-card px-4 py-2"><sv-alert tone="warning">Wygląd sklepu zmieniono w innym oknie. <button type="button" class="font-semibold underline" (click)="reload()">Wczytaj najnowszą wersję</button> (zmiany z tego okna od ostatniego zapisu zostaną utracone).</sv-alert></div>}
      <div class="te-body flex min-h-0 flex-1" [attr.data-pane]="pane()" [class.studio-focus]="focusMode()">
        <!-- Left: sections of the page -->
        <aside class="te-side" aria-label="Sekcje strony">
      <div class="te-pagemenu hidden lg:block"><sv-menu label="Edytowana strona" align="start" floating triggerClass="te-page">
        <span menu-trigger class="contents">
          <svg [lucideIcon]="icons[currentPage().icon]" [size]="15" class="shrink-0 text-ink-muted" aria-hidden="true" />
          <span class="min-w-0 flex-1 truncate text-left text-[13px] font-semibold text-ink">{{ currentPage().label }}</span>
          <svg [lucideIcon]="icons.chevronsUpDown" [size]="14" class="shrink-0 text-ink-muted" aria-hidden="true" />
        </span>
        <div class="te-pagelist">
          @for (g of pageGroups; track g.name) {
            <p class="te-pagegroup" role="presentation">{{ g.name }}</p>
            @for (p of g.pages; track p.id) {
              <button sv-menu-item type="button" [active]="p.id === page()" [attr.aria-current]="p.id === page() ? 'page' : null" (click)="openPage(p.id)">
                <svg [lucideIcon]="icons[p.icon]" />
                <span class="min-w-0 flex-1 truncate">{{ p.label }}</span>
                @if (p.id === page()) {<svg [lucideIcon]="icons.check" class="!text-[var(--te-brand)]" />}
              </button>
            }
          }
        </div>
      </sv-menu></div>
          <div class="studio-tools">
            <div class="flex items-center justify-between"><strong>Warstwy</strong>
              @if (canWrite) {<button class="te-link" (click)="addTo.set('page'); adding.set(true)">+ Dodaj element</button>}
            </div>
            <input type="search" class="sv-input" placeholder="Szukaj warstwy" aria-label="Szukaj warstwy" [value]="layers()" (input)="layers.set($any($event.target).value)" />
          </div>
          <div class="border-b border-line p-3 lg:hidden">
            <select class="sv-input" [value]="page()" (change)="openPage($any($event.target).value)" aria-label="Edytowana strona">
              @for (g of pageGroups; track g.name) {<optgroup [label]="g.name">@for (p of g.pages; track p.id) {<option [value]="p.id">{{ p.label }}</option>}</optgroup>}
            </select>
          </div>
          <div class="min-h-0 flex-1 overflow-y-auto px-2.5 pb-4 pt-2.5">
            @for (g of groupsInOrder; track g) {
              @let doc = docs()[g === 'page' ? page() : g];
              <div class="te-group">
                <p class="te-group-label"><span>{{ g === 'header' ? 'Nagłówek' : g === 'footer' ? 'Stopka' : pageLabel() }}</span><span class="tabular-nums">{{ doc.order.length }}</span></p>
                <ul [attr.aria-label]="g === 'header' ? 'Nagłówek' : g === 'footer' ? 'Stopka' : 'Sekcje strony'" class="space-y-px">
                  @for (id of doc.order; track id; let i = $index) {
                    @let s = doc.sections[id];
                    @let schema = schemas()[s.type];
                    @let isSel = sel()?.group === g && sel()?.section === id && !sel()?.block;
                    <li [class.opacity-50]="s.disabled" [hidden]="!(schema?.name ?? s.type).toLowerCase().includes(layers().trim().toLowerCase())">
                      <div class="te-row group" [class.is-sel]="isSel" [class.is-drop]="dropAt() === g + ':' + i" [attr.draggable]="!isFixed(s.type) && canWrite"
                        (dragstart)="drag = { group: g, id }" (dragover)="dragOver($event, g, i)" (drop)="dropSection($event, g, i)" (dragend)="drag = null; dropAt.set(null)">
                        <span class="te-grip" [class.invisible]="isFixed(s.type) || !canWrite" aria-hidden="true"><svg [lucideIcon]="icons.grip" [size]="13" /></span>
                        <span class="te-ico" aria-hidden="true"><svg [lucideIcon]="icons[sectionIcon(s.type)]" [size]="13" /></span>
                        <button type="button" class="min-w-0 flex-1 truncate py-[7px] pl-0.5 text-left" (click)="select({ group: g, section: id })">{{ schema?.name ?? s.type }}</button>
                        @if (scheduleState(s.schedule); as st) {
                          <span class="grid size-6 place-items-center rounded" [class]="st === 'live' ? 'text-primary' : 'text-ink-muted'"
                            [title]="st === 'upcoming' ? 'Zaplanowana — jeszcze niewidoczna' : st === 'ended' ? 'Czas wyświetlania minął' : 'Widoczna w zaplanowanym czasie'"
                            [attr.aria-label]="st === 'upcoming' ? 'Zaplanowana' : st === 'ended' ? 'Czas wyświetlania minął' : 'Wyświetlana wg harmonogramu'"><svg [lucideIcon]="icons.schedule" [size]="13" /></span>
                        }
                        @if (!isFixed(s.type) && canWrite) {
                          <button type="button" class="te-row-act" [class.is-on]="s.disabled" [attr.aria-label]="(s.disabled ? 'Pokaż: ' : 'Ukryj: ') + schema?.name" [title]="s.disabled ? 'Pokaż' : 'Ukryj'" (click)="act('hide', { group: g, section: id })">
                            <svg [lucideIcon]="s.disabled ? icons.eyeOff : icons.eye" [size]="14" /></button>
                        }
                      </div>
                      @if (schema?.blocks?.length && (isSel || sel()?.section === id)) {
                        <ul class="te-blocks">
                          @for (bid of s.block_order ?? []; track bid; let j = $index) {
                            @let b = s.blocks![bid];
                            @let bSel = sel()?.section === id && sel()?.block === bid;
                            <li class="te-sub group" [class.is-sel]="bSel" [class.opacity-50]="b.disabled"
                              [attr.draggable]="canWrite" (dragstart)="drag = { group: g, id, block: bid }" (dragover)="dragOver($event, g, j, id)" (drop)="dropBlock($event, g, id, j)" (dragend)="drag = null; dropAt.set(null)">
                              <span class="te-grip" aria-hidden="true"><svg [lucideIcon]="icons.grip" [size]="12" /></span>
                              <button type="button" class="min-w-0 flex-1 truncate py-1.5 text-left" (click)="select({ group: g, section: id, block: bid })">{{ blockLabel(schema, b) }}</button>
                            </li>
                          }
                          @if (canWrite && canAddBlock(schema, s)) {
                            @for (bt of schema!.blocks; track bt.type) {<li><button type="button" class="te-add te-add-sm" (click)="addBlockTo(g, id, bt.type)"><svg [lucideIcon]="icons.plus" [size]="13" />Dodaj: {{ bt.name.toLowerCase() }}</button></li>}
                          }
                        </ul>
                      }
                    </li>
                  }
                </ul>
                @if (g === 'page' && canWrite) {
                  <button type="button" class="te-add te-add-main" (click)="addTo.set('page'); adding.set(true)"><svg [lucideIcon]="icons.plus" [size]="14" />Dodaj sekcję</button>
                } @else if (canWrite && hasShared()) {
                  <button type="button" class="te-add" (click)="addTo.set(g); adding.set(true)" [title]="g === 'header' ? 'Np. pasek kampanii nad nagłówkiem' : ''">
                    <svg [lucideIcon]="icons.plus" [size]="13" />{{ g === 'header' ? 'Dodaj do nagłówka' : 'Dodaj do stopki' }}</button>
                }
              </div>
            }
          </div>
        </aside>

        <!-- Middle: the storefront -->
        <main class="te-stage" #stage>
          <div class="studio-bar">
            <span class="truncate">{{ currentPage().label }}</span>
            <label><input type="number" min="320" max="2560" aria-label="Szerokość podglądu" [value]="deviceWidth()" (change)="setWidth($any($event.target))" /> px</label>
            <button type="button" class="te-btn" [attr.aria-pressed]="focusMode()" (click)="focusMode.set(!focusMode())">{{ focusMode() ? 'Pokaż panele' : 'Ukryj panele' }}</button>
          </div>
          @if (frameUrl(); as url) {
            <div class="te-frame" [style.width.px]="deviceWidth()" [style.height.px]="frameHeight()" [style.transform]="'scale(' + scale() + ')'">
              <iframe #frame [src]="url" title="Podgląd sklepu — kliknij element, aby go edytować" class="size-full" (load)="frameLoaded()"></iframe>
            </div>
          } @else {
            <span class="sv-shimmer size-full rounded-[12px]"></span>
          }
          @if (frameUrl()) {
            <p class="te-meta" aria-live="polite">
              @if (frameReady()) {{{ deviceLabel() }} · {{ deviceWidth() }} px · {{ zoomLabel() }}} @else {<span class="te-spin" aria-hidden="true"></span>Wczytywanie podglądu…}
            </p>
          }
        </main>

        <!-- Right: settings of the selection -->
        <aside class="te-panel" aria-label="Ustawienia">
          <div class="studio-tabs">
            <button type="button" [attr.aria-pressed]="!colorsOpen()" (click)="colorsOpen.set(false)">Element</button>
            <button type="button" [attr.aria-pressed]="colorsOpen()" (click)="colorsOpen.set(true)">Styl sklepu</button>
          </div>
          @if (colorsOpen()) {
            <div class="te-panel-head">
              <div class="min-w-0"><p class="te-eyebrow">Cały sklep</p><h2 class="te-title">Styl sklepu</h2></div>
              <button type="button" class="te-icon" aria-label="Zamknij styl sklepu" (click)="colorsOpen.set(false)"><svg [lucideIcon]="icons.close" [size]="16" /></button>
            </div>
            <div class="te-panel-body">
              <label class="te-label">Krój pisma
                <select class="sv-input mt-2" [disabled]="!canWrite" [value]="design().font ?? ''" (change)="setDesign('font', $any($event.target).value)">
                  <option value="">Z szablonu</option><option value="system">Systemowy</option><option value="sans">Arial</option>
                  <option value="serif">Georgia</option><option value="mono">Monospace</option>
                </select>
              </label>
              <div class="my-5">
                <label class="te-label">Zaokrąglenia · {{ design().radius === undefined ? 'Z szablonu' : design().radius + ' px' }}
                  <input class="block w-full my-2" type="range" min="0" max="32" [value]="design().radius ?? 0" [disabled]="!canWrite" (input)="setDesign('radius', $any($event.target).value)" />
                </label>
                <p class="te-note">Przyciski, pola formularzy i karty produktów</p>
                @if (canWrite && design().radius !== undefined) {<button class="te-link mt-2" (click)="setDesign('radius', '')">Przywróć kształt z szablonu</button>}
              </div>
              @if (tpl()?.colors?.length) {
              <h3 class="te-title">Kolory szablonu</h3>
              <p class="te-note">Kolor zmienia się na całej stronie: w nagłówku, sekcjach, kartach produktów, przyciskach i w koszyku. Pojedynczej sekcji nadasz inne kolory w jej ustawieniach.</p>
              <div class="mt-4 space-y-3.5">
                @for (c of tpl()?.colors ?? []; track c.id) {
                  <div>
                    <p class="te-label">{{ c.label }}</p>
                    <sv-color-field [label]="c.label" [value]="paletteValue(c.id)" [fallback]="c.defaultValue" [disabled]="!canWrite" (valueChange)="changePalette(c.id, $event)" />
                  </div>
                }
              </div>
              }
              @if (canWrite && paletteCount()) {
                <button type="button" class="te-link mt-5" (click)="resetPalette()">Przywróć kolory szablonu</button>
              }
            </div>
          } @else if (selected(); as x) {
            <div class="te-panel-head">
              <div class="min-w-0"><p class="te-eyebrow">{{ x.block ? x.sectionName : 'Sekcja' }}</p><h2 class="te-title">{{ x.title }}</h2></div>
              <button type="button" class="te-icon" aria-label="Zamknij ustawienia" title="Zamknij" (click)="select(null)"><svg [lucideIcon]="icons.close" [size]="16" /></button>
            </div>
            @if (canWrite && !x.fixed) {
              <div class="te-tools" role="toolbar" [attr.aria-label]="'Działania: ' + x.title">
                @for (a of tools; track a.id) {
                  <button type="button" [class.is-danger]="a.id === 'remove'" [title]="a.id === 'hide' ? (x.hidden ? 'Pokaż' : 'Ukryj') : a.label" [attr.aria-label]="a.id === 'hide' ? (x.hidden ? 'Pokaż' : 'Ukryj') : a.label" (click)="act(a.id)">
                    <svg [lucideIcon]="icons[a.id === 'hide' && x.hidden ? 'eyeOff' : a.icon]" [size]="15" /><span aria-hidden="true">{{ a.id === 'hide' && x.hidden ? 'Pokaż' : a.short }}</span></button>
                }
              </div>
            }
            <div class="te-panel-body">
              @if (x.type === 'header' && ctx.can('STORE_READ')) {
                <p class="mb-5 rounded-[10px] bg-primary-soft px-3 py-2.5 text-[12px] leading-relaxed text-ink-soft">Domyślnie menu pokazuje główne kategorie z produktami.
                  <a class="te-link block" [href]="'/sklep/' + tenantId() + '/menu-sklepu'" target="_blank" rel="noopener">Ustaw linki i ich kolejność ↗</a></p>
              }
              @if (x.type === 'newsletter' && ctx.can('CUSTOMERS_READ')) {
                <p class="mb-5 rounded-[10px] bg-primary-soft px-3 py-2.5 text-[12px] leading-relaxed text-ink-soft">Formularz zapisuje klientów na listę sklepu.
                  <a class="te-link block" [href]="'/sklep/' + tenantId() + '/newsletter'" target="_blank" rel="noopener">Zobacz subskrybentów ↗</a></p>
              }
              @if (x.requires; as r) {
                @let need = requirements()[r];
                @if (need.ok) {
                  <p class="mb-5 flex gap-2 rounded-[10px] bg-primary-soft px-3 py-2.5 text-[12px] leading-snug text-ink-soft">
                    <svg class="mt-px shrink-0 text-primary" [lucideIcon]="icons.check" [size]="14" />
                    <span>{{ need.text }} <a class="te-link" [href]="need.link" target="_blank" rel="noopener">{{ need.linkLabel }}</a></span></p>
                } @else {
                  <div class="mb-5 rounded-[10px] border border-warning-ink/25 bg-warning-soft px-3 py-3 text-[12.5px] leading-snug text-warning-ink" role="status">
                    <p class="font-semibold">{{ need.title }}</p>
                    <p class="mt-1">{{ need.text }}</p>
                    <a class="mt-2 inline-flex items-center gap-1 rounded-[8px] bg-ink px-3 py-1.5 text-[12.5px] font-semibold text-card hover:opacity-90" [href]="need.link" target="_blank" rel="noopener">
                      {{ need.linkLabel }}<svg [lucideIcon]="icons.external" [size]="13" /></a>
                    <p class="mt-2 text-[11.5px] opacity-80">Otworzy się w nowej karcie. Po powrocie podgląd odświeży się sam.</p>
                  </div>
                }
              }
              @if (x.settings.length) {
                <sv-setting-fields [settings]="x.settings" [values]="x.values" [idPrefix]="x.key" [links]="linkOptions()" [categories]="categoryOptions()" [products]="x.requires === 'release' ? releaseOptions() : productOptions()" [promotions]="promotionOptions()"
                  [imageUrl]="imageUrlFn" (changed)="changeSetting($event.id, $event.value)" (pickImage)="picking.set($event)" />
              } @else {<p class="te-note">Ta część nie ma ustawień. Teksty zmienisz, klikając je na podglądzie.</p>}
            </div>
            @if (canWrite && !x.block && !x.fixed) {
              @let sc = x.schedule ?? {};
              <details class="te-disc" [open]="!!x.schedule">
                <summary><svg [lucideIcon]="icons.schedule" [size]="15" /><span class="flex-1">Pokazuj od–do</span>
                  @if (scheduleState(x.schedule); as st) {<span class="te-chip" [class.is-live]="st === 'live'">{{ st === 'upcoming' ? 'zaplanowana' : st === 'ended' ? 'zakończona' : 'widoczna' }}</span>}
                  <svg class="te-chev" [lucideIcon]="icons.chevronDown" [size]="15" /></summary>
                <div class="space-y-3 px-4 pb-4 text-[12px] text-ink-soft">
                  <label class="block"><span class="te-label">Od</span><input type="datetime-local" class="sv-input" [value]="sc.from ?? ''" (change)="changeSchedule({ ...sc, from: $any($event.target).value })" /></label>
                  <label class="block"><span class="te-label">Do</span><input type="datetime-local" class="sv-input" [value]="sc.to ?? ''" [attr.min]="sc.from || null" (change)="changeSchedule({ ...sc, to: $any($event.target).value })" /></label>
                  <p class="text-[11.5px] leading-snug text-ink-muted">Czas polski. Poza tym czasem klienci nie widzą sekcji; w edytorze zostaje widoczna z opisem terminu. Puste pole = bez ograniczenia.</p>
                  @if (x.schedule) {<button type="button" class="te-link" (click)="changeSchedule(null)">Pokazuj zawsze</button>}
                </div>
              </details>
            }
            @if (canWrite && !x.block && tpl()?.colors?.length) {
              @let own = sectionColorCount(x.colors);
              <details class="te-disc" [open]="own > 0">
                <summary><svg [lucideIcon]="icons.appearance" [size]="15" /><span class="flex-1">Kolory tej sekcji</span>
                  @if (own) {<span class="te-chip is-live">{{ own }} własne</span>}
                  <svg class="te-chev" [lucideIcon]="icons.chevronDown" [size]="15" /></summary>
                <div class="space-y-3 px-4 pb-4">
                  <p class="text-[11.5px] leading-snug text-ink-muted">Puste pole = kolor ze sklepu („Kolory szablonu”).</p>
                  @for (c of tpl()!.colors; track c.id) {
                    <div>
                      <p class="te-label">{{ c.label }}</p>
                      <sv-color-field [label]="c.label" [value]="x.colors[c.id] ?? ''" [fallback]="paletteValue(c.id) || c.defaultValue" (valueChange)="changeSectionColor(c.id, $event)" />
                    </div>
                  }
                </div>
              </details>
            }
          } @else {
            <div class="te-panel-body pt-5">
              <span class="grid size-10 place-items-center rounded-[12px] bg-primary-soft text-primary"><svg [lucideIcon]="icons.appearance" [size]="19" /></span>
              <h2 class="mt-3 text-[15px] font-semibold text-ink">Edycja na podglądzie</h2>
              <p class="mt-1 text-[13px] leading-snug text-ink-soft">Wybierz sekcję na podglądzie albo na liście po lewej.</p>
              <ul class="mt-5 divide-y divide-line border-y border-line">
                @for (h of hints; track h.text) {
                  <li class="flex gap-3 py-3 text-[12.5px] leading-snug text-ink-soft">
                    <span class="grid size-7 shrink-0 place-items-center rounded-[8px] bg-canvas text-ink"><svg [lucideIcon]="icons[h.icon]" [size]="14" /></span>
                    <span class="pt-[5px]">{{ h.text }}</span>
                  </li>
                }
              </ul>
              <p class="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-ink-muted"><span><kbd class="te-kbd">Ctrl</kbd>+<kbd class="te-kbd">Z</kbd> cofnij</span><span><kbd class="te-kbd">Esc</kbd> odznacz</span></p>
            </div>
          }
        </aside>
      </div>
      <!-- Narrow screens: one pane at a time -->
      <nav class="te-panes" aria-label="Widok edytora">
        @for (v of paneTabs; track v.id) {
          @if (v.id === 'settings') {
            @if (canWrite) {<button type="button" class="studio-plus" (click)="addTo.set('page'); adding.set(true)"><svg [lucideIcon]="icons.plus" [size]="18" />Dodaj</button>}
            <button type="button" [attr.aria-pressed]="pane() === 'settings' && colorsOpen()" (click)="colorsOpen.set(true); pane.set('settings')"><svg [lucideIcon]="icons.appearance" [size]="18" />Styl</button>
          }
          <button type="button" [attr.aria-pressed]="pane() === v.id && (v.id !== 'settings' || !colorsOpen())" (click)="pane.set(v.id); colorsOpen.set(false)">
            <svg [lucideIcon]="icons[v.icon]" [size]="18" />{{ v.label }}
            @if (v.id === 'settings' && selected()) {<span class="te-panes-dot" aria-hidden="true"></span>}
          </button>
        }
      </nav>
    }

    <sv-dialog [open]="reviewing()" heading="Sprawdź zmiany" (closed)="reviewing.set(false)">
      <p class="text-sm text-ink-soft">Po publikacji klienci zobaczą nowy wygląd sklepu.</p>
      <ul class="my-4 divide-y divide-line">
        @for (area of changedAreas(); track area) {<li class="py-2 text-sm">{{ area }}</li>}
        @empty {<li class="py-2 text-sm">Aktualny szkic szablonu {{ tpl()?.name }}</li>}
      </ul>
      <div dialog-actions>
        <button sv-button variant="secondary" (click)="reviewing.set(false)">Wróć</button>
        <button sv-button [disabled]="publishing() || conflict()" (click)="reviewing.set(false); publish()">Opublikuj</button>
      </div>
    </sv-dialog>
    <sv-dialog [open]="adding()" [width]="1040" [heading]="addTo() === 'header' ? 'Dodaj do nagłówka' : addTo() === 'footer' ? 'Dodaj do stopki' : 'Dodaj sekcję'" (closed)="adding.set(false)">
      @if (adding()) {
        <div class="-mt-1 flex flex-wrap items-center justify-between gap-3">
          <p class="text-[13px] text-ink-soft">Tak sekcja wygląda w Twoim szablonie. Treści i zdjęcia zmienisz po dodaniu.</p>
          @if (addable().length > 6) {
            <label class="relative w-full sm:w-64">
              <svg [lucideIcon]="icons.search" [size]="15" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input type="search" class="sv-input !h-9 pl-9" placeholder="Szukaj sekcji…" aria-label="Szukaj sekcji" [value]="sectionQuery()" (input)="sectionQuery.set($any($event.target).value)" />
            </label>
          }
        </div>
        <ul class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          @for (t of addableShown(); track t.type) {
            <li>
              <button type="button" class="group block w-full overflow-hidden rounded-[12px] border border-line bg-card text-left transition-[border-color,box-shadow] hover:border-ink-muted hover:shadow-[0_6px_20px_-12px_rgb(0_0_0/0.35)] focus-visible:border-ink"
                (click)="addSection(t.type)">
                @if (thumbUrl(t.type); as u) {
                  <sv-section-thumb class="border-b border-line" [src]="u" [image]="previewImage(t.type)" />
                } @else {
                  <span class="block aspect-[16/9] border-b border-line bg-canvas"></span>
                }
                <span class="flex items-center gap-2 px-3 py-2.5">
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-[13.5px] font-semibold text-ink">{{ t.name }}</span>
                    @if (t.requires && !requirements()[t.requires].ok) {
                      <span class="block truncate text-[12px] font-medium text-warning-ink">{{ requirements()[t.requires].title }}</span>
                    } @else {
                      <span class="block truncate text-[12px] text-ink-muted">{{ t.blocks.length ? 'Z elementami: ' + t.blocks[0].name.toLowerCase() : plural(t.settings.length) }}</span>
                    }
                  </span>
                  <span class="grid size-7 shrink-0 place-items-center rounded-full bg-canvas text-ink-soft transition-colors group-hover:bg-ink group-hover:text-card" aria-hidden="true">
                    <svg [lucideIcon]="icons.plus" [size]="15" /></span>
                </span>
              </button>
            </li>
          } @empty {
            <li class="col-span-full py-8 text-center text-[13px] text-ink-muted">Brak sekcji pasujących do „{{ sectionQuery() }}”.</li>
          }
        </ul>
      }
    </sv-dialog>

    <sv-dialog [open]="historyOpen()" heading="Historia publikacji" (closed)="historyOpen.set(false)">
      <p class="mb-3 text-[13px] text-ink-soft">Wybrana wersja wróci jako szkic. Klienci zobaczą ją po kliknięciu „Opublikuj”.</p>
      <ul class="space-y-2">
        @for (v of tpl()?.versions ?? []; track v.id; let first = $first) {
          <li class="flex items-center justify-between gap-3 rounded-[10px] border border-line px-3 py-2 text-[13px]">
            <span>{{ date(v.createdAt) }}@if (first) { <sv-badge tone="success">obecnie opublikowana</sv-badge>}</span>
            @if (canWrite) {<button sv-button variant="secondary" size="sm" (click)="restore(v.id)">Przywróć</button>}
          </li>
        }
      </ul>
    </sv-dialog>

    @if (picking(); as setting) {
      <sv-image-picker [tenantId]="ctx.tenantId()" [open]="true" [selected]="null" (chosen)="imageChosen($event)" (cleared)="picking.set(null)" (closed)="picking.set(null)" />
    }
  `,
  styles: `
    :host { --te-brand: #2e59ae; --te-brand-soft: #edf3fc; --te-brand-line: #c9d9f3; }
    .te-top { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 12px; height: 56px; flex-shrink: 0;
      padding: 0 12px; background: var(--color-card); border-bottom: 1px solid var(--color-line); }
    .te-sep { width: 1px; height: 22px; background: var(--color-line); flex: none; }
    .te-btn { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 10px; border-radius: 8px; font-size: 13px; font-weight: 500;
      color: var(--color-ink-soft); white-space: nowrap; transition: background-color .15s, color .15s; }
    .te-btn:hover { background: var(--color-hover); color: var(--color-ink); }
    .te-icon { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 8px; color: var(--color-ink-soft); flex: none;
      transition: background-color .15s, color .15s; }
    .te-icon:hover:not(:disabled) { background: var(--color-hover); color: var(--color-ink); }
    .te-icon:disabled { opacity: .35; cursor: default; }
    .te-dot { width: 7px; height: 7px; border-radius: 50%; background: #a3a3a3; flex: none; }
    .te-dot[data-state="draft"] { background: #e0a100; }
    .te-dot[data-state="live"] { background: #1f9d55; }
    .te-dot[data-state="busy"] { background: var(--te-brand); animation: te-pulse 1s ease-in-out infinite; }
    .te-dot[data-state="error"] { background: #d93025; }
    @keyframes te-pulse { 50% { opacity: .35; } }
    .te-pagemenu { justify-self: center; }
    :host ::ng-deep .te-page { gap: 8px; height: 36px; width: 280px; padding: 0 10px; border: 1px solid var(--color-line);
      border-radius: 10px; background: var(--color-card); transition: border-color .15s, box-shadow .15s; }
    :host ::ng-deep .te-page:hover { border-color: var(--color-field-hover); }
    :host ::ng-deep .te-page[aria-expanded="true"] { border-color: var(--te-brand); box-shadow: 0 0 0 3px #2e59ae1f; }
    .te-pagelist { width: 280px; max-height: min(520px, calc(100vh - 90px)); overflow-y: auto; }
    .te-pagegroup { padding: 10px 10px 4px; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--color-ink-muted); }
    .te-pagegroup:first-child { padding-top: 4px; }
    .te-seg { padding: 3px; gap: 2px; border-radius: 10px; background: var(--color-canvas); }
    .te-seg button { display: grid; place-items: center; width: 34px; height: 28px; border-radius: 7px; color: var(--color-ink-muted); transition: all .15s; }
    .te-seg button:hover { color: var(--color-ink); }
    .te-seg button[aria-checked="true"] { background: var(--color-card); color: var(--color-ink); box-shadow: 0 1px 2px rgb(0 0 0 / .08), 0 0 0 1px rgb(0 0 0 / .04); }
    .te-publish { background: var(--te-brand) !important; color: #fff !important; border-color: transparent !important; padding-inline: 16px !important; }
    .te-publish:hover:not(:disabled) { background: #24478c !important; }
    .te-publish:disabled { background: var(--color-disabled) !important; color: var(--color-disabled-text) !important; }

    .te-side { display: flex; flex-direction: column; width: 288px; flex-shrink: 0; background: var(--color-card); border-right: 1px solid var(--color-line); }
    .te-colors { display: flex; width: 100%; align-items: center; gap: 10px; padding: 10px; margin-bottom: 6px; border: 1px solid var(--color-line);
      border-radius: 12px; text-align: left; transition: border-color .15s, background-color .15s; }
    .te-colors:hover { background: var(--color-hover); }
    .te-colors.is-sel { border-color: var(--te-brand-line); background: var(--te-brand-soft); }
    .te-group { padding: 10px 0 8px; border-bottom: 1px solid var(--color-line); }
    .te-group:last-child { border-bottom: 0; }
    .te-group-label { display: flex; justify-content: space-between; padding: 4px 8px 6px; font-size: 11px; font-weight: 600; letter-spacing: .07em;
      text-transform: uppercase; color: var(--color-ink-muted); }
    .te-row { position: relative; display: flex; align-items: center; gap: 4px; padding-right: 4px; border-radius: 8px; font-size: 13px; font-weight: 500;
      color: var(--color-ink-soft); transition: background-color .12s, color .12s; }
    .te-row:hover { background: var(--color-hover); color: var(--color-ink); }
    .te-row.is-sel { background: var(--te-brand-soft); color: var(--color-ink); }
    .te-row.is-sel::before { content: ""; position: absolute; left: -10px; top: 6px; bottom: 6px; width: 3px; border-radius: 0 3px 3px 0; background: var(--te-brand); }
    .te-row.is-drop { box-shadow: inset 0 2px 0 var(--te-brand); }
    .te-grip { display: grid; place-items: center; width: 16px; flex: none; cursor: grab; color: var(--color-ink-muted); opacity: 0; transition: opacity .12s; }
    .group:hover > .te-grip { opacity: 1; }
    .te-ico { display: grid; place-items: center; width: 24px; height: 24px; flex: none; border-radius: 7px; background: var(--color-canvas); color: var(--color-ink-soft); }
    .te-row.is-sel .te-ico { background: var(--te-brand); color: #fff; }
    .te-row-act { display: none; place-items: center; width: 26px; height: 26px; border-radius: 6px; color: var(--color-ink-muted); }
    .te-row-act:hover { color: var(--color-ink); background: rgb(0 0 0 / .05); }
    .te-row:hover .te-row-act, .te-row-act.is-on { display: grid; }
    .te-blocks { margin: 2px 0 6px 31px; padding-left: 8px; border-left: 1px solid var(--color-line); }
    .te-sub { display: flex; align-items: center; gap: 2px; border-radius: 6px; font-size: 12.5px; color: var(--color-ink-soft); }
    .te-sub:hover { background: var(--color-hover); color: var(--color-ink); }
    .te-sub.is-sel { background: var(--te-brand-soft); color: var(--color-ink); font-weight: 500; }
    .te-add { display: flex; width: 100%; align-items: center; gap: 8px; margin-top: 2px; padding: 7px 8px; border-radius: 8px; font-size: 12.5px;
      font-weight: 500; color: var(--color-ink-muted); text-align: left; transition: background-color .12s, color .12s; }
    .te-add:hover { background: var(--color-hover); color: var(--color-ink); }
    .te-add-sm { padding: 6px 8px; margin-top: 0; }
    .te-add-main { margin-top: 6px; justify-content: center; border: 1px dashed var(--color-line-strong); color: var(--te-brand); font-weight: 600; font-size: 13px; }
    .te-add-main:hover { border-color: var(--te-brand); background: var(--te-brand-soft); color: var(--te-brand); }

    .te-stage { position: relative; display: flex; flex: 1; min-width: 0; align-items: flex-start; justify-content: center; overflow: hidden; padding: 12px 12px 44px;
      background-color: var(--color-canvas); background-image: radial-gradient(#d9dcd5 1px, transparent 1px); background-size: 18px 18px; }
    .te-frame { flex-shrink: 0; transform-origin: top center; overflow: hidden; border-radius: 12px; background: var(--color-card);
      box-shadow: 0 0 0 1px rgb(15 18 16 / .08), 0 12px 32px -12px rgb(15 18 16 / .22); }
    .te-meta { position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%); display: inline-flex; align-items: center; gap: 8px; height: 26px;
      padding: 0 12px; border-radius: 999px; background: rgb(255 255 255 / .92); box-shadow: 0 0 0 1px rgb(15 18 16 / .07), 0 2px 8px -2px rgb(15 18 16 / .12);
      font-size: 11.5px; font-weight: 500; color: var(--color-ink-soft); white-space: nowrap; font-variant-numeric: tabular-nums; }
    .te-spin { width: 11px; height: 11px; border-radius: 50%; border: 2px solid #d6e4f8; border-top-color: var(--te-brand); animation: te-rot .7s linear infinite; }
    @keyframes te-rot { to { transform: rotate(360deg); } }

    .te-panel { display: flex; flex-direction: column; width: 324px; flex-shrink: 0; overflow-y: auto; background: var(--color-card); border-left: 1px solid var(--color-line); }
    .te-panel-head { position: sticky; top: 0; z-index: 2; display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;
      padding: 14px 12px 12px 16px; background: var(--color-card); border-bottom: 1px solid var(--color-line); }
    .te-eyebrow { font-size: 11px; font-weight: 600; letter-spacing: .07em; text-transform: uppercase; color: var(--color-ink-muted); }
    .te-title { margin-top: 2px; font-size: 15.5px; font-weight: 600; line-height: 1.25; color: var(--color-ink); }
    .te-tools { display: flex; gap: 2px; padding: 6px 10px; border-bottom: 1px solid var(--color-line); }
    .te-tools button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; flex: 1; height: 44px; border-radius: 8px; font-size: 10.5px; font-weight: 500; color: var(--color-ink-soft); transition: background-color .12s, color .12s; }
    .te-tools button:hover { background: var(--color-hover); color: var(--color-ink); }
    .te-tools button.is-danger:hover { background: var(--color-danger-soft); color: var(--color-danger-ink); }
    .te-panel-body { padding: 16px; }
    .te-note { font-size: 12.5px; line-height: 1.45; color: var(--color-ink-soft); }
    .te-label { display: block; margin-bottom: 6px; font-size: 12px; font-weight: 600; color: var(--color-ink-soft); }
    .te-link { font-size: 12.5px; font-weight: 600; color: var(--te-brand); }
    .te-link:hover { text-decoration: underline; text-underline-offset: 3px; }
    .te-disc { border-top: 1px solid var(--color-line); }
    .te-disc:last-of-type { border-bottom: 1px solid var(--color-line); }
    .te-disc summary { display: flex; align-items: center; gap: 10px; padding: 13px 16px; font-size: 13px; font-weight: 600; color: var(--color-ink);
      cursor: pointer; list-style: none; }
    .te-disc summary::-webkit-details-marker { display: none; }
    .te-disc summary:hover { background: var(--color-hover); }
    .te-disc summary > svg:first-child { color: var(--color-ink-soft); }
    .te-chev { color: var(--color-ink-muted); transition: transform .15s; }
    .te-disc[open] .te-chev { transform: rotate(180deg); }
    .te-chip { padding: 2px 8px; border-radius: 999px; background: var(--color-canvas); font-size: 11px; font-weight: 500; color: var(--color-ink-soft); }
    .te-chip.is-live { background: var(--te-brand-soft); color: var(--te-brand); }
    .te-kbd { display: inline-block; min-width: 20px; padding: 1px 5px; border: 1px solid var(--color-line); border-bottom-width: 2px; border-radius: 5px;
      background: var(--color-card); font: 600 10.5px/1.4 ui-monospace, monospace; color: var(--color-ink-soft); text-align: center; }
    @media (max-width: 1365px) { .te-side { width: 256px; } .te-panel { width: 296px; } :host ::ng-deep .te-page { width: 236px; } }
    .te-panes { display: none; }
    @media (max-width: 1023.98px) {
      .te-body > .te-side, .te-body > .te-stage, .te-body > .te-panel { display: none; }
      .te-body[data-pane='sections'] > .te-side, .te-body[data-pane='settings'] > .te-panel { display: flex; width: 100%; border: 0; }
      .te-body[data-pane='preview'] > .te-stage { display: flex; }
      .te-panes { display: grid; grid-template-columns: repeat(3, 1fr); flex-shrink: 0; background: var(--color-card); border-top: 1px solid var(--color-line); padding-bottom: env(safe-area-inset-bottom); }
      .te-panes button { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 4px 9px; font-size: 11.5px; font-weight: 500; color: var(--color-ink-soft); }
      .te-panes button[aria-pressed='true'] { color: var(--color-ink); box-shadow: inset 0 2px 0 var(--color-ink); }
      .te-panes-dot { position: absolute; top: 7px; left: calc(50% + 10px); width: 7px; height: 7px; border-radius: 50%; background: var(--color-primary); }
    }
    .te-top { height:64px; padding:0 16px; }
    .studio-brand { font-size:15px; font-weight:650; color:var(--color-ink); letter-spacing:-.04em; }
    .studio-devices { display:flex; background:var(--color-canvas); padding:4px; border-radius:12px; }
    .studio-devices button { display:flex; justify-content:center; width:auto; padding:0 13px; gap:7px; height:32px; font-size:12px; }
    .studio-devices button[aria-checked=true] { color:var(--te-brand); font-weight:600; }
    .te-top .te-publish:not(:disabled) { background:#141519!important; border-radius:24px; }
    .te-pagemenu { margin:16px 14px 0; }
    :host ::ng-deep .te-pagemenu sv-menu { display:block; width:100%; }
    :host ::ng-deep .te-pagemenu .te-page { width:100%; height:42px; background:var(--color-canvas); }
    .studio-tools { padding:16px 14px 4px; font-size:13px; }
    .studio-tools input { margin-top:12px; height:36px; font-size:13px; }
    .te-group-label { text-transform:none; letter-spacing:0; font-size:12px; }
    .te-stage { background:var(--color-canvas); padding:48px 16px 40px; }
    .te-frame { box-shadow:0 0 0 1px var(--color-line),0 4px 16px #17243c08; }
    .studio-bar { position:absolute; inset:6px 16px auto; display:flex; gap:8px; align-items:center; font-size:12px; font-weight:550; }
    .studio-bar span { margin-right:auto; }
    .studio-bar label { white-space:nowrap; color:var(--color-ink-soft); }
    .studio-bar input { background:var(--color-card); width:68px; border:1px solid var(--color-line); border-radius:8px; padding:6px; }
    .te-meta { bottom:7px; color:var(--color-ink-soft); background:var(--color-card); box-shadow:none; }
    .studio-tabs { display:flex; border-bottom:1px solid var(--color-line); gap:18px; padding:0 16px; }
    .studio-tabs button { font-size:13px; min-height:50px; font-weight:550; color:var(--color-ink-soft); }
    .studio-tabs button[aria-pressed=true] { color:var(--color-ink); box-shadow:inset 0 -2px currentColor; }
    @media (min-width:1024px) { .studio-focus > aside { display:none; } }
    @media (max-width:1199px) { .studio-devices button { padding:0 8px; } }
    @media (max-width:1023.98px) {
      .te-top { grid-template-columns:1fr auto; height:auto; gap:8px; padding:8px 10px; }
      .studio-devices { grid-column:1/-1; grid-row:2; }
      .studio-devices button { flex:1; height:36px; padding:0 3px; gap:4px; }
      .te-stage { padding:48px 8px 36px; }
      .studio-bar { inset:5px 10px auto; }
      .studio-bar button { display:none; }
      .te-panes { grid-template-columns:none; grid-auto-columns:1fr; grid-auto-flow:column; }
      .te-panes button { padding-inline:0; font-size:11px; }
      .te-panes button[aria-pressed=true] { color:var(--te-brand); box-shadow:inset 0 2px var(--te-brand); }
      .te-panes .studio-plus { color:var(--te-brand); }
      .studio-tools input { font-size:16px; }
    }
    @media (max-width:1199px) {
      .studio-preview span { display:none; }
      .studio-preview { padding:0; justify-content:center; width:32px; }
      .studio-preview svg { height:16px; width:16px; }
    }
    @media (max-width:560px) {
      .studio-brand { font-size:0; }
      .studio-brand::after { content:"Studio"; font-size:15px; }
      .te-exit { padding:0 4px; }
      .te-publish { padding-inline:11px!important; }
    }
    @media (prefers-reduced-motion: reduce) { .te-dot, .te-spin { animation: none; } }
  `,
})
export class TemplateEditorPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(StorefrontAdminApi);
  private readonly catalog = inject(CatalogApi);
  private readonly promotionsApi = inject(PromotionsApi);
  private readonly orders = inject(OrdersApi);
  private readonly content = inject(ContentApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly icons = icons;
  protected readonly devices = DEVICES;
  protected readonly pages = PAGES;
  protected readonly pageGroups = PAGE_GROUPS;
  protected readonly currentPage = computed(() => PAGES.find((p) => p.id === this.page()) ?? PAGES[0]);
  protected readonly groupsInOrder = ['header', 'page', 'footer'];
  protected readonly tools: { id: string; label: string; short: string; icon: IconName }[] = [
    { id: 'up', label: 'Przesuń wyżej', short: 'Wyżej', icon: 'chevronUp' }, { id: 'down', label: 'Przesuń niżej', short: 'Niżej', icon: 'chevronDown' },
    { id: 'duplicate', label: 'Powiel', short: 'Powiel', icon: 'copy' }, { id: 'hide', label: 'Ukryj', short: 'Ukryj', icon: 'eye' }, { id: 'remove', label: 'Usuń', short: 'Usuń', icon: 'trash' },
  ];
  protected readonly hints: { icon: IconName; text: string }[] = [
    { icon: 'pencil', text: 'Kliknij tekst na podglądzie, aby go poprawić od razu na stronie.' },
    { icon: 'image', text: 'Kliknij zdjęcie, aby je wymienić.' },
    { icon: 'grip', text: 'Przeciągaj sekcje na liście, aby zmienić ich kolejność.' },
    { icon: 'plus', text: '„Dodaj sekcję” pokazuje, jak każda sekcja wygląda w Twoim szablonie.' },
    { icon: 'eye', text: 'Zmiany zapisują się same jako szkic — klienci zobaczą je po „Opublikuj”.' },
  ];

  /** Icon of a section in the list, from its kind. */
  protected sectionIcon(type: string): IconName {
    const rules: [RegExp, IconName][] = [
      [/header/, 'menu'], [/footer/, 'pages'], [/announcement|need-strip/, 'bell'], [/campaign|promo/, 'discount'], [/countdown/, 'schedule'],
      [/newsletter/, 'mail'], [/faq/, 'help'], [/categor/, 'categories'], [/catalog|featured|arrivals|product|tabs/, 'products'],
      [/hero|editorial|textures/, 'image'], [/combo|set/, 'box'], [/about|story|why|steps|benefits|features/, 'pages'], [/main-/, 'appearance'],
    ];
    return rules.find(([re]) => re.test(type))?.[1] ?? 'grid';
  }
  protected readonly isFixed = isFixed;
  protected readonly canAddBlock = canAddBlock;

  readonly tenantId = input.required<string>();
  protected get canWrite(): boolean {
    return this.ctx.can('THEMES_WRITE');
  }

  protected readonly res = rxResource({ params: () => this.ctx.tenantId() || undefined, stream: ({ params }) => this.api.template(params) });
  private readonly link = rxResource({ params: () => this.ctx.tenantId() || undefined, stream: ({ params }) => this.api.previewLink(params) });
  private readonly categoriesRes = rxResource({ params: () => this.ctx.tenantId() || undefined, stream: ({ params }) => this.catalog.categories(params) });
  private readonly pagesRes = rxResource({ params: () => this.ctx.tenantId() || undefined, stream: ({ params }) => this.content.list(params, 'PAGE', '', 0) });
  private readonly productRes = rxResource({ params: () => this.ctx.tenantId() || undefined, stream: ({ params }) => this.catalog.products(params, { page: 0, size: 100, status: 'ACTIVE' }) });
  private readonly libraryRes = rxResource({ params: () => this.ctx.tenantId() || undefined, stream: ({ params }) => this.api.themeImages(params) });

  protected readonly tpl = signal<TemplateResponse | null>(null);
  protected readonly docs = signal<Docs>({});
  private own = new Set<string>();
  /** The store's palette (role id → #rrggbb); roles not here keep the template's colour. */
  protected readonly palette = signal<Record<string, string>>({});
  protected readonly colorsOpen = signal(false);
  private version = -1;
  protected readonly page = signal('index');
  protected readonly sel = signal<Selection>(null);
  protected readonly status = signal<SaveStatus>('saved');
  protected readonly unpublished = signal(false);
  protected readonly publishing = signal(false);
  protected readonly conflict = signal(false);
  protected readonly adding = signal(false);
  protected readonly historyOpen = signal(false);
  protected readonly picking = signal<string | null>(null);
  /** On a phone or small tablet the editor shows one pane at a time and starts with the phone-width preview. */
  protected readonly device = signal<Device>(typeof window !== 'undefined' && window.innerWidth < 1024 ? 'phone' : 'desktop');
  protected readonly pane = signal<'sections' | 'preview' | 'settings'>('preview');
  protected readonly paneTabs: { id: 'sections' | 'preview' | 'settings'; label: string; icon: IconName }[] = [
    { id: 'sections', label: 'Warstwy', icon: 'list' }, { id: 'preview', label: 'Podgląd', icon: 'eye' }, { id: 'settings', label: 'Edycja', icon: 'settings' },
  ];
  protected readonly dropAt = signal<string | null>(null);
  protected drag: { group: string; id: string; block?: string } | null = null;
  private readonly history = new History<{ docs: Docs; own: string[]; palette: Record<string, string>; design: Design }>();
  protected readonly canUndo = signal(false);
  protected readonly canRedo = signal(false);
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private renderTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');
  private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
  protected readonly frameReady = signal(false);
  private readonly stageSize = signal({ width: 1000, height: 700 });

  protected readonly schemas = computed<Record<string, TemplateSectionSchema>>(() => this.tpl()?.sections ?? {});
  protected readonly pageLabel = computed(() => PAGES.find((p) => p.id === this.page())?.label ?? '');
  /** Where "Dodaj sekcję" adds: the page, or (shared sections only) the header or footer. */
  protected readonly addTo = signal<string>('page');
  protected readonly addable = computed(() => Object.values(this.schemas())
    .filter((s) => s.type !== 'district-index' && !isFixed(s.type) && (this.addTo() === 'page' || s.shared)).sort((a, b) => a.name.localeCompare(b.name, 'pl')));
  protected readonly sectionQuery = signal('');
  protected readonly addableShown = computed(() => {
    const q = this.sectionQuery().trim().toLowerCase();
    return q ? this.addable().filter((s) => s.name.toLowerCase().includes(q)) : this.addable();
  });
  private readonly thumbs = new Map<string, SafeResourceUrl>();
  /** The section rendered on its own by the store (preview token), for the "Dodaj sekcję" tiles. */
  protected thumbUrl(type: string): SafeResourceUrl | null {
    const u = this.link.hasValue() ? this.link.value() : null;
    if (!u || !this.origin()) return null;
    const key = u.token + ':' + type;
    let url = this.thumbs.get(key);
    if (!url) {
      const x = new URL('/_shop/editor/section', this.origin()!);
      x.searchParams.set('type', type);
      x.searchParams.set('podglad', u.token);
      url = this.sanitizer.bypassSecurityTrustResourceUrl(x.toString());
      this.thumbs.set(key, url);
    }
    return url;
  }

  /** The prepared WebP of a section (templates/<name>/assets/previews/), served with the template's files. */
  protected previewImage(type: string): string | null {
    const t = this.tpl();
    return t && this.origin() ? `${this.origin()}/_t/${t.code.toLowerCase()}/${t.templateVersion}/previews/${encodeURIComponent(type)}.webp` : null;
  }

  protected plural(n: number): string {
    return n === 1 ? '1 ustawienie' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? `${n} ustawienia` : `${n} ustawień`;
  }
  protected readonly hasShared = computed(() => Object.values(this.schemas()).some((s) => s.shared));
  protected readonly scheduleState = scheduleState;
  protected readonly deviceWidth = computed(() => this.widthOverride() ?? DEVICES.find((d) => d.id === this.device())!.width);
  protected readonly scale = computed(() => Math.min(1, Math.max(1, this.stageSize().width) / this.deviceWidth()));
  protected readonly frameHeight = computed(() => this.stageSize().height / this.scale());
  protected readonly deviceLabel = computed(() => DEVICES.find((d) => d.id === this.device())!.label);
  protected readonly zoomLabel = computed(() => `${Math.round(this.scale() * 100)}%`);
  /** The save state as a dot and a short line under the template's name. */
  protected readonly dotState = computed(() => {
    const st = this.status();
    if (st === 'error') return 'error';
    if (st !== 'saved') return 'busy';
    return this.unpublished() ? 'draft' : 'live';
  });
  protected readonly statusText = computed(() => {
    switch (this.status()) {
      case 'saving': return 'Zapisywanie…';
      case 'pending': return 'Zmiany w toku…';
      case 'error': return 'Nie zapisano — spróbuj ponownie';
      default: return this.unpublished() ? 'Szkic zapisany · niewidoczny dla klientów' : 'Opublikowany · wszystko aktualne';
    }
  });
  /** The draft in a new tab, without the editing overlay. */
  protected readonly previewHref = computed(() => {
    const u = this.link.hasValue() ? this.link.value() : null;
    if (!u || !this.origin()) return null;
    const url = new URL(this.framePath(), this.origin()!);
    url.searchParams.set('podglad', u.token);
    return url.toString();
  });

  // ---- preview -------------------------------------------------------------------------------------------------------
  private readonly origin = computed(() => {
    const u = this.link.hasValue() ? this.link.value()?.url : null;
    try {
      return u ? new URL(u).origin : null;
    } catch {
      return null;
    }
  });
  private readonly framePath = computed(() => {
    const p = PAGES.find((x) => x.id === this.page())!;
    if (p.id === 'product') {
      const slug = this.productRes.hasValue() ? this.productRes.value().items[0]?.slug : null;
      return slug ? '/produkt/' + encodeURIComponent(slug) : '/produkty';
    }
    if (p.id === 'page') {
      const first = this.pagesRes.hasValue() ? this.pagesRes.value().items[0] : null;
      return first?.path ?? p.path;
    }
    return p.path;
  });
  protected readonly frameUrl = computed(() => {
    const u = this.link.hasValue() ? this.link.value() : null;
    if (!u || !this.origin()) return null;
    const url = new URL(this.framePath(), this.origin()!);
    url.searchParams.set('podglad', u.token);
    url.searchParams.set('edycja', '1');
    return this.sanitizer.bypassSecurityTrustResourceUrl(url.toString());
  });

  // ---- selection -----------------------------------------------------------------------------------------------------
  protected readonly selected = computed(() => {
    const s = this.sel();
    if (!s) return null;
    const doc = this.docs()[s.group === 'page' ? this.page() : s.group];
    const section = doc?.sections[s.section];
    if (!section) return null;
    const schema = this.schemas()[section.type];
    if (s.block) {
      const b = section.blocks?.[s.block];
      const bs = schema?.blocks.find((x) => x.type === b?.type);
      if (!b || !bs) return null;
      return { type: section.type, title: this.blockLabel(schema, b), sectionName: schema?.name ?? '', block: true, fixed: false, hidden: !!b.disabled,
        settings: bs.settings, values: b.settings, key: `${s.section}-${s.block}`, schedule: undefined, colors: {} as Record<string, string>,
        requires: null as TemplateRequirement | null };
    }
    return { type: section.type, title: schema?.name ?? section.type, sectionName: '', block: false, fixed: isFixed(section.type), hidden: !!section.disabled,
      settings: schema?.settings ?? [], values: section.settings, key: s.section, schedule: section.schedule, colors: section.colors ?? {},
      requires: schema?.requires ?? null };
  });

  // ---- store data some sections depend on (promotion, product release, free-shipping threshold) ---------------------
  private readonly shippingRes = rxResource({ params: () => this.ctx.tenantId() || undefined, stream: ({ params }) => this.orders.shippingMethods(params) });
  /** Products with an upcoming release (drops), for the countdown. */
  protected readonly releaseOptions = computed<CategoryOption[]>(() => (this.productRes.hasValue() ? this.productRes.value().items : [])
    .filter((p) => p.releaseAt && Date.parse(p.releaseAt) > Date.now())
    .map((p) => ({ slug: p.slug, label: `${p.name} — premiera ${RELEASE_LABEL.format(new Date(p.releaseAt!))}` })));
  /** Whether the panel has what a section needs; if not, why and where to set it up. */
  protected readonly requirements = computed<Record<TemplateRequirement, Requirement>>(() => {
    const t = this.ctx.tenantId();
    const base = `/sklep/${t}`;
    const promos = (this.promotionList.value() ?? []).filter((p) => p.status !== 'ENDED');
    const releases = this.releaseOptions();
    const free = (this.shippingRes.value() ?? []).filter((m) => m.active && m.freeFromMinor != null).map((m) => m.freeFromMinor!);
    const min = free.length ? Math.min(...free) : null;
    return {
      promotion: promos.length
        ? { ok: true, text: `Promocje do wyboru: ${promos.length}. Baner pokazuje się tylko w czasie wybranej promocji.`, link: base + '/promocje', linkLabel: 'Promocje' }
        : { ok: false, title: 'Brak promocji czasowej', text: 'Baner pokazuje rabat, odliczanie i produkty promocji z panelu, więc bez niej nie pojawi się w sklepie. Zaplanuj promocję — np. z kalendarza okazji (Black Week, Mikołajki…).',
          link: base + '/promocje/nowa', linkLabel: 'Zaplanuj promocję' },
      release: releases.length
        ? { ok: true, text: `Produkty z premierą: ${releases.length}. Odliczanie liczy do daty premiery z karty produktu.`, link: base + '/produkty', linkLabel: 'Produkty' }
        : { ok: false, title: 'Żaden produkt nie ma zaplanowanej premiery', text: 'Odliczanie liczy do premiery produktu (drop), więc bez niej nie pojawi się w sklepie. Otwórz produkt i w karcie „Premiera (drop)” ustaw datę oraz „Zapowiedź z odliczaniem”.',
          link: base + '/produkty', linkLabel: 'Przejdź do produktów' },
      free_shipping: min != null
        ? { ok: true, text: `Próg z ustawień wysyłki: ${PLN.format(min / 100).replace(',00', '')}. Zmienisz go w Wysyłce — pasek zaktualizuje się sam.`, link: base + '/wysylka', linkLabel: 'Wysyłka' }
        : { ok: false, title: 'Brak progu darmowej dostawy', text: 'Kwota na pasku pochodzi z ustawień wysyłki, nie wpisuje się jej tutaj. Żadna aktywna metoda dostawy nie ma progu „Darmowa od”, więc pasek nie pojawi się w sklepie.',
          link: base + '/wysylka', linkLabel: 'Ustaw próg w Wysyłce' },
    };
  });

  /** Back from setting something up in another tab: fresh lists, and the preview renders again with the new data. */
  @HostListener('window:focus')
  protected refreshStoreData(): void {
    if (!this.tpl()) return;
    this.promotionList.reload();
    this.productRes.reload();
    this.shippingRes.reload();
    this.renderPreview();
  }

  protected readonly categoryOptions = computed<CategoryOption[]>(() =>
    buildTree(this.categoriesRes.hasValue() ? this.categoriesRes.value() : []).map((n) => ({ slug: n.category.slug, label: n.path.join(' › ') })));
  private readonly promotionList = rxResource({ params: () => this.ctx.tenantId() || undefined, stream: ({ params }) => this.promotionsApi.list(params!) });
  protected readonly promotionOptions = computed<LinkOption[]>(() => (this.promotionList.value() ?? []).map((p) => ({
    value: p.id, label: `${p.name} (${p.status === 'ACTIVE' ? 'trwa' : p.status === 'SCHEDULED' ? 'zaplanowana' : 'zakończona'})`,
  })));
  protected readonly productOptions = computed<CategoryOption[]>(() =>
    (this.productRes.hasValue() ? this.productRes.value().items : []).map((p) => ({ slug: p.slug, label: p.name })));
  protected readonly linkOptions = computed<LinkOption[]>(() => [
    { value: '/', label: 'Strona główna' }, { value: '/produkty', label: 'Wszystkie produkty' }, { value: '/produkty?promocje=tak', label: 'Promocje' },
    { value: '/premiery', label: 'Premiery (zapowiedziane produkty)' }, { value: '/kontakt', label: 'Kontakt (formularz)' },
    ...this.categoryOptions().map((c) => ({ value: '/kategoria/' + c.slug, label: 'Kategoria: ' + c.label })),
    ...(this.pagesRes.hasValue() ? this.pagesRes.value().items : []).map((p) => ({ value: p.path, label: 'Strona: ' + p.title })),
    { value: '/blog', label: 'Blog' }, { value: '/konto', label: 'Konto klienta' }, { value: '/koszyk', label: 'Koszyk' },
    { value: 'legal:TERMS', label: 'Regulamin (strona sklepu)' }, { value: 'legal:PRIVACY', label: 'Polityka prywatności' },
    { value: 'legal:RETURNS', label: 'Zwroty' }, { value: 'legal:SHIPPING', label: 'Dostawa' },
  ]);
  protected readonly imageUrlFn = (ref: unknown): string | null => {
    if (typeof ref !== 'string' || !ref) return null;
    const t = this.tpl();
    if (ref.startsWith('asset:')) return t && this.origin() ? `${this.origin()}/_t/${t.code.toLowerCase()}/${t.templateVersion}/${encodeURIComponent(ref.slice(6))}` : null;
    return (this.libraryRes.hasValue() ? this.libraryRes.value() : []).find((i) => i.id === ref)?.urls['w400'] ?? null;
  };

  constructor() {
    effect(() => void this.ctx.load(this.tenantId()));
    // Narrow screens: picking a section in the list (or the colours) opens its settings.
    effect(() => {
      const picked = !!this.sel() || this.colorsOpen();
      untracked(() => { if (picked && this.pane() === 'sections') this.pane.set('settings'); });
    });
    effect(() => {
      if (!this.res.hasValue()) return;
      const t = this.res.value();
      if (this.tpl()) return; // keep the working copy; a reload is explicit
      this.load(t);
    });
    const destroy = inject(DestroyRef);
    const ro = new ResizeObserver(([e]) => this.stageSize.set({ width: e.contentRect.width, height: e.contentRect.height }));
    effect(() => {
      const el = this.stage()?.nativeElement;
      if (el) ro.observe(el);
    });
    destroy.onDestroy(() => {
      ro.disconnect();
      clearTimeout(this.saveTimer);
    });
  }

  private load(t: TemplateResponse): void {
    this.tpl.set(t);
    this.docs.set(fullDocs(t.defaults, t.state.draft));
    this.design.set(t.state.draft.design ?? {});
    this.own = ownKeys(t.state.draft);
    this.palette.set({ ...(t.state.draft.colors ?? {}) });
    this.version = t.state.version;
    this.unpublished.set(t.state.unpublishedChanges);
    this.status.set('saved');
    this.conflict.set(false);
  }

  protected reload(): void {
    this.tpl.set(null);
    this.res.reload();
  }

  protected errorText(e: unknown): string {
    const err = ApiError.from(e);
    return err.code === 'NOT_A_TEMPLATE_PACKAGE' ? 'Ten szablon korzysta z poprzedniego edytora.' : 'Nie udało się wczytać szablonu. ' + err.message;
  }

  protected blockLabel(schema: TemplateSectionSchema | undefined, b: { type: string; settings: Record<string, unknown> }): string {
    const bs = schema?.blocks.find((x) => x.type === b.type);
    const text = ['title', 'label', 'heading', 'question', 'text'].map((k) => b.settings[k]).find((v) => typeof v === 'string' && v.trim());
    return (text as string | undefined)?.slice(0, 40) ?? bs?.name ?? b.type;
  }

  protected date(iso: string): string {
    return formatDate(iso);
  }

  // ---- changes -------------------------------------------------------------------------------------------------------

  private keyOf(group: string): string {
    return group === 'page' ? this.page() : group;
  }

  private snapshot(): { docs: Docs; own: string[]; palette: Record<string, string>; design: Design } {
    return { docs: this.docs(), own: [...this.own], palette: this.palette(), design: this.design() };
  }

  protected readonly design = signal<Design>({});
  protected readonly layers = signal('');
  protected readonly focusMode = signal(false);
  protected readonly reviewing = signal(false);
  protected readonly widthOverride = signal<number | null>(null);
  protected readonly changedAreas = computed(() => {
    const t = this.tpl();
    if (!t) return [];
    const live = t.state.published ?? {};
    const before = fullDocs(t.defaults, live);
    const areas = [...PAGES, { id: 'header', label: 'Nagłówek' }, { id: 'footer', label: 'Stopka' }]
      .filter(p => JSON.stringify(before[p.id]) !== JSON.stringify(this.docs()[p.id])).map(p => p.label);
    if (JSON.stringify(this.palette()) !== JSON.stringify(live.colors ?? {})) areas.push('Kolory sklepu');
    if (this.design().font !== live.design?.font) areas.push('Krój pisma');
    if (this.design().radius !== live.design?.radius) areas.push('Zaokrąglenia');
    return areas;
  });

  private draftDoc(): TemplateStoreDoc {
    const doc = storeDoc(this.docs(), this.own, this.palette());
    return Object.keys(this.design()).length ? { ...doc, design: this.design() } : doc;
  }

  protected setDesign(key: keyof Design, value: string): void {
    if (!this.canWrite) return;
    const next = { ...this.design() };
    if (!value) delete next[key];
    else if (key === 'radius') next.radius = Number(value);
    else next.font = value as Design['font'];
    this.history.push(this.snapshot(), 'style:' + key);
    this.design.set(next);
    this.afterChange(true);
  }

  protected setWidth(input: HTMLInputElement): void {
    const width = Math.min(2560, Math.max(320, Math.round(input.valueAsNumber || this.deviceWidth())));
    this.widthOverride.set(width);
    input.value = String(width);
  }

  protected readonly paletteCount = computed(() => Object.keys(this.palette()).length);

  protected sectionColorCount(c: Record<string, string>): number {
    return Object.keys(c ?? {}).length;
  }

  /** The store's colour for a role (the template's when not chosen). */
  protected paletteValue(id: string): string {
    return this.palette()[id] ?? '';
  }

  /** A colour of the whole store's palette ("" = back to the template's). */
  protected changePalette(id: string, value: string): void {
    if (!this.canWrite) return;
    this.history.push(this.snapshot(), 'palette:' + id);
    this.palette.update((p) => {
      const next = { ...p };
      if (value) next[id] = value; else delete next[id];
      return next;
    });
    this.afterChange(true);
  }

  protected resetPalette(): void {
    if (!this.canWrite || !Object.keys(this.palette()).length) return;
    this.history.push(this.snapshot(), null);
    this.palette.set({});
    this.afterChange(true);
  }

  /** A colour of the selected section only ("" = the store's palette). */
  protected changeSectionColor(id: string, value: string): void {
    const s = this.sel();
    if (!s || s.block) return;
    const doc = this.docs()[this.keyOf(s.group)];
    const current = { ...(doc.sections[s.section]?.colors ?? {}) };
    if (value) current[id] = value; else delete current[id];
    this.change(s.group, setColors(doc, s.section, current), { mergeKey: `${s.section}:color:${id}` });
  }

  /** One change to one page/group: undo point, draft save, preview update. */
  private change(group: string, next: TemplatePageDoc, opts: { mergeKey?: string; render?: boolean } = {}): void {
    if (!this.canWrite) return;
    const key = this.keyOf(group);
    this.history.push(this.snapshot(), opts.mergeKey ?? null);
    this.docs.update((d) => ({ ...d, [key]: orderedSections(next) }));
    this.own.add(key);
    this.afterChange(opts.render !== false);
  }

  private afterChange(render: boolean): void {
    this.canUndo.set(this.history.canUndo);
    this.canRedo.set(this.history.canRedo);
    this.status.set('pending');
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.save(), 700);
    if (render) this.renderPreview();
  }

  protected undo(): void {
    const prev = this.history.undo(this.snapshot());
    if (!prev) return;
    this.docs.set(prev.docs);
    this.own = new Set(prev.own);
    this.palette.set(prev.palette);
    this.design.set(prev.design);
    this.afterChange(true);
  }

  protected redo(): void {
    const next = this.history.redo(this.snapshot());
    if (!next) return;
    this.docs.set(next.docs);
    this.own = new Set(next.own);
    this.palette.set(next.palette);
    this.design.set(next.design);
    this.afterChange(true);
  }

  private async save(): Promise<void> {
    if (this.status() === 'saving') {
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => void this.save(), 400);
      return;
    }
    this.status.set('saving');
    try {
      const state = await firstValueFrom(this.api.saveTemplateDraft(this.ctx.tenantId(), this.draftDoc(), this.version));
      this.version = state.version;
      this.unpublished.set(state.unpublishedChanges);
      if (this.status() === 'saving') this.status.set('saved');
    } catch (e) {
      const err = ApiError.from(e);
      this.status.set('error');
      if (err.code === 'VERSION_CONFLICT') this.conflict.set(true);
      else this.toast.error(err.message);
    }
  }

  protected changeSetting(id: string, value: unknown): void {
    const s = this.sel();
    if (!s) return;
    const doc = this.docs()[this.keyOf(s.group)];
    this.change(s.group, setSetting(doc, s, id, value), { mergeKey: `${s.section}/${s.block ?? ''}:${id}` });
  }

  protected act(action: string, target: Selection = this.sel()): void {
    if (!target) return;
    const doc = this.docs()[this.keyOf(target.group)];
    const section = doc?.sections[target.section];
    if (!section) return;
    if (target.block) {
      const b = target.block;
      switch (action) {
        case 'up': return this.change(target.group, stepBlock(doc, target.section, b, -1));
        case 'down': return this.change(target.group, stepBlock(doc, target.section, b, 1));
        case 'hide': return this.change(target.group, toggleBlockHidden(doc, target.section, b));
        case 'remove':
          this.change(target.group, removeBlock(doc, target.section, b));
          return this.select({ group: target.group, section: target.section });
        case 'duplicate': {
          const d = duplicateBlock(doc, target.section, b);
          this.change(target.group, d.doc);
          return this.select({ ...target, block: d.id });
        }
      }
      return;
    }
    if (isFixed(section.type)) {
      if (action !== 'settings') this.toast.info('Tej części nie można przesuwać ani usuwać — jest stałym elementem strony.');
      return;
    }
    switch (action) {
      case 'up': return this.change(target.group, step(doc, target.section, -1));
      case 'down': return this.change(target.group, step(doc, target.section, 1));
      case 'hide': return this.change(target.group, toggleHidden(doc, target.section));
      case 'remove':
        this.change(target.group, remove(doc, target.section));
        return this.select(null);
      case 'duplicate': {
        const d = duplicate(doc, target.section);
        this.change(target.group, d.doc);
        return this.select({ group: target.group, section: d.id });
      }
    }
  }

  protected addSection(type: string): void {
    const t = this.tpl();
    if (!t) return;
    const group = this.addTo();
    const after = this.sel()?.group === group ? this.sel()!.section : null;
    const r = add(this.docs()[this.keyOf(group)], newSection(type, t.defaults), after);
    this.change(group, r.doc);
    this.adding.set(false);
    this.select({ group, section: r.id });
  }

  protected changeSchedule(schedule: { from?: string; to?: string } | null): void {
    const s = this.sel();
    if (!s || s.block) return;
    if (schedule?.from && schedule.to && schedule.to <= schedule.from) {
      this.toast.error('Koniec wyświetlania musi być po początku.');
      return;
    }
    this.change(s.group, setSchedule(this.docs()[this.keyOf(s.group)], s.section, schedule));
  }

  protected addBlockTo(group: string, section: string, type: string): void {
    const r = addBlock(this.docs()[this.keyOf(group)], section, type);
    this.change(group, r.doc);
    this.select({ group, section, block: r.id });
  }

  // ---- drag & drop in the list ---------------------------------------------------------------------------------------

  protected dragOver(e: DragEvent, group: string, index: number, section?: string): void {
    if (!this.drag || this.drag.group !== group || (!!this.drag.block !== !!section) || (section && this.drag.id !== section)) return;
    e.preventDefault();
    this.dropAt.set(group + ':' + index);
  }

  protected dropSection(e: DragEvent, group: string, index: number): void {
    e.preventDefault();
    const d = this.drag;
    this.dropAt.set(null);
    this.drag = null;
    if (!d || d.block || d.group !== group) return;
    const doc = this.docs()[this.keyOf(group)];
    const target = doc.sections[doc.order[index]];
    if (target && isFixed(target.type) && group !== 'page') return;
    this.change(group, move(doc, d.id, index));
  }

  protected dropBlock(e: DragEvent, group: string, section: string, index: number): void {
    e.preventDefault();
    e.stopPropagation();
    const d = this.drag;
    this.dropAt.set(null);
    this.drag = null;
    if (!d?.block || d.id !== section) return;
    this.change(group, moveBlock(this.docs()[this.keyOf(group)], section, d.block, index));
  }

  // ---- images --------------------------------------------------------------------------------------------------------

  protected imageChosen(img: ProductImage): void {
    const setting = this.picking();
    this.picking.set(null);
    if (setting) this.changeSetting(setting, img.id);
  }

  // ---- selection, pages ----------------------------------------------------------------------------------------------

  protected select(s: Selection): void {
    if (s) {
      this.colorsOpen.set(false);
      this.focusMode.set(false);
    }
    this.sel.set(s);
    this.post({ type: 'shop:selected', section: s?.section ?? null, block: s?.block ?? null });
  }

  protected openPage(id: string): void {
    if (!PAGES.some((p) => p.id === id)) return;
    this.layers.set('');
    this.pane.set('preview');
    if (this.page() === id) return;
    this.page.set(id);
    this.sel.set(null);
    this.frameReady.set(false);
  }

  // ---- preview messages ----------------------------------------------------------------------------------------------

  private post(m: Record<string, unknown>): void {
    const w = this.frame()?.nativeElement.contentWindow;
    const o = this.origin();
    if (w && o && this.frameReady()) w.postMessage(m, o);
  }

  private renderPreview(): void {
    clearTimeout(this.renderTimer);
    this.renderTimer = setTimeout(() => {
      const d = this.docs();
      this.post({ type: 'shop:render', doc: { pages: { [this.page()]: d[this.page()] }, groups: { header: d['header'], footer: d['footer'] }, colors: this.palette(), design: this.design() } });
    }, 120);
  }

  protected frameLoaded(): void {
    // The overlay announces itself (shop:ready); nothing to do until then.
  }

  protected message(e: MessageEvent): void {
    if (e.origin !== this.origin() || e.source !== this.frame()?.nativeElement.contentWindow || !e.data || typeof e.data.type !== 'string') return;
    const m = e.data as { type: string; section?: string; block?: string; setting?: string; value?: unknown; action?: string };
    const group = (id: string | undefined): string => {
      if (!id) return 'page';
      for (const g of ['header', 'footer']) if (this.docs()[g]?.sections[id]) return g;
      return 'page';
    };
    switch (m.type) {
      case 'shop:ready':
        this.frameReady.set(true);
        this.post({ type: 'shop:names', sections: Object.fromEntries(Object.values(this.schemas()).map((s) => [s.type, s.name])) });
        if (Object.keys(this.design()).length || this.own.size || Object.keys(this.palette()).length || this.status() !== 'saved') this.renderPreview();
        if (this.sel()) this.select(this.sel());
        break;
      case 'shop:render-error':
        this.toast.error('Nie udało się odświeżyć podglądu. Zapis szkicu działa niezależnie — spróbuj ponownie lub przeładuj podgląd.');
        break;
      case 'shop:select':
        if (typeof m.section === 'string') this.select({ group: group(m.section), section: m.section, ...(typeof m.block === 'string' ? { block: m.block } : {}) });
        break;
      case 'shop:text': {
        if (typeof m.section !== 'string' || typeof m.setting !== 'string' || typeof m.value !== 'string') return;
        const g = group(m.section);
        const doc = this.docs()[this.keyOf(g)];
        const target: Target = { section: m.section, ...(typeof m.block === 'string' ? { block: m.block } : {}) };
        // Already on screen: save it, do not re-render under the cursor
        this.change(g, setSetting(doc, target, m.setting, m.value), { mergeKey: `${m.section}/${m.block ?? ''}:${m.setting}`, render: false });
        break;
      }
      case 'shop:pin': {
        // A point dragged on a picture in the preview: already on screen, saved without re-rendering
        const p = m.value as { x?: unknown; y?: unknown } | undefined;
        if (typeof m.section !== 'string' || typeof m.setting !== 'string' || !p || typeof p.x !== 'number' || typeof p.y !== 'number') return;
        const pct = (n: number) => Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
        const g = group(m.section);
        const target: Target = { section: m.section, ...(typeof m.block === 'string' ? { block: m.block } : {}) };
        this.sel.set({ group: g, ...target });
        this.change(g, setSetting(this.docs()[this.keyOf(g)], target, m.setting, { x: pct(p.x), y: pct(p.y) }), { render: false });
        break;
      }
      case 'shop:action':
        if (typeof m.section === 'string' && typeof m.action === 'string') {
          this.act(m.action, { group: group(m.section), section: m.section, ...(typeof m.block === 'string' ? { block: m.block } : {}) });
        }
        break;
      case 'shop:image':
        if (typeof m.section === 'string' && typeof m.setting === 'string') {
          this.select({ group: group(m.section), section: m.section, ...(typeof m.block === 'string' ? { block: m.block } : {}) });
          if (this.canWrite) this.picking.set(m.setting);
        }
        break;
    }
  }

  // ---- publish, history, leaving -------------------------------------------------------------------------------------

  protected async publish(): Promise<void> {
    this.publishing.set(true);
    try {
      clearTimeout(this.saveTimer);
      if (this.status() !== 'saved') await this.save();
      if (this.status() !== 'saved') return;
      const state = await firstValueFrom(this.api.publishTemplate(this.ctx.tenantId()));
      this.version = state.version;
      this.unpublished.set(false);
      this.tpl.update(x => x ? { ...x, state } : x);
      this.toast.success('Opublikowano — klienci widzą nowy wygląd.');
      const t = await firstValueFrom(this.api.template(this.ctx.tenantId()));
      this.tpl.update((x) => (x ? { ...x, versions: t.versions } : x));
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.publishing.set(false);
    }
  }

  protected async restore(id: string): Promise<void> {
    try {
      clearTimeout(this.saveTimer);
      if (this.status() !== 'saved') await this.save();
      if (this.status() !== 'saved') return;
      await firstValueFrom(this.api.restoreTemplateVersion(this.ctx.tenantId(), id, this.version));
      this.historyOpen.set(false);
      this.load(await firstValueFrom(this.api.template(this.ctx.tenantId())));
      this.renderPreview();
      this.toast.success('Przywrócono wersję jako szkic.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }

  protected keys(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    if (this.reviewing() || target?.tagName === 'SELECT') return;
    if (e.key === 'Escape' && this.focusMode() && !this.adding()) { this.focusMode.set(false); return; }
    if (e.key === 'Escape' && !this.adding() && !this.historyOpen() && !this.picking()) {
      if (this.colorsOpen()) this.colorsOpen.set(false); else if (this.sel()) this.select(null);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.redo(); else this.undo();
    }
  }

  protected beforeUnload(e: BeforeUnloadEvent): void {
    if (this.status() !== 'saved') e.preventDefault();
  }

  protected async exit(): Promise<void> {
    clearTimeout(this.saveTimer);
    if (this.status() === 'saving') {
      this.toast.error('Trwa zapisywanie. Zaczekaj na potwierdzenie i spróbuj ponownie.');
      return;
    }
    if (this.status() !== 'saved') await this.save();
    if (this.status() !== 'saved') return;
    await this.router.navigate(['/sklep', this.ctx.tenantId(), 'wyglad', 'szablony']);
  }
}
