import { AiDescriptionComponent } from './ai-description';
import { ChangeDetectionStrategy, Component, HostListener, OnInit, computed, inject, input, signal } from '@angular/core';
import { ProductReleaseComponent, ReleaseDraft, fromWarsaw, toWarsaw } from './product-release';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CatalogApi, ProductInput, Promotion, PromotionsApi, VariantInput } from '@shopivo/api-client';
import { of } from 'rxjs';
import { PRODUCT_STATUS_LABELS, plainText, Product, ProductImage, ProductStatus, ProductType, VAT_RATES } from '@shopivo/shared-models';
import { PendingImage, ProductImagesComponent } from './product-images';
import { CategoryTreeSelectComponent } from './category-tree';
import { OptionRow, VariantOptionsComponent, optionColors, optionType } from './variant-options';
import { SeoPanelComponent } from './seo-panel';
import { ParcelFieldsComponent } from './parcel-fields';
import { industryOf, storeIndustries } from './industries';
import { StoresApi, StorefrontAdminApi } from '@shopivo/api-client';
import { RichTextEditorComponent } from './rich-text-editor';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DialogComponent, EditHeaderComponent, FieldComponent, HasUnsavedChanges, LoadingComponent,
  MoneyPipe, SelectComponent, SelectOption, ToastService, UnsavedBarComponent, icons, moneyInput, parseMoney, rxResource } from '@shopivo/shared-ui';
import { FormChanges } from '../../shared/form-changes';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { ShowInStoreComponent } from '../storefront/show-in-store';
import { ProductAllegroComponent } from './product-allegro';

interface VariantRow {
  id: string | null;
  key: string;
  optionValues: Record<string, string>;
  title: string;
  price: string;
  compareAt: string;
  cost: string;
  sku: string;
  ean: string;
  stock: string;
  trackInventory: boolean;
  allowBackorder: boolean;
  onHand: number | null;
  lowest: number | null;
}

const MAX_VARIANTS = 100;

function emptyVariant(): VariantRow {
  return { id: null, key: '', optionValues: {}, title: '', price: '', compareAt: '', cost: '', sku: '', ean: '', stock: '0',
    trackInventory: true, allowBackorder: false, onHand: null, lowest: null };
}

/** Create / edit a product. Variants are generated from the options (all combinations, max. 100). */
@Component({
  selector: 'sv-product-edit-page',
  imports: [AiDescriptionComponent, ProductReleaseComponent, ShowInStoreComponent, ProductAllegroComponent, RichTextEditorComponent, EditHeaderComponent, UnsavedBarComponent, FormsModule, RouterLink, LucideDynamicIcon, CardComponent, BadgeComponent, ButtonComponent, AlertComponent,
    FieldComponent, LoadingComponent, SelectComponent, DialogComponent, MoneyPipe, ProductImagesComponent, CategoryTreeSelectComponent,
    VariantOptionsComponent, SeoPanelComponent, ParcelFieldsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <sv-loading class="mt-2" variant="detail" [rows]="6" label="Wczytywanie produktu…" />
    } @else if (loadError(); as e) {
      <sv-alert tone="error" class="mt-6">{{ e }}</sv-alert>
    } @else {
      <form (ngSubmit)="save()" (input)="changes.touch()" (change)="changes.touch()" (click)="changes.touch()" novalidate>
        @if (!isNew()) {
          <sv-unsaved-bar [dirty]="canWrite && changes.dirty()" [saving]="saving()" label="Niezapisane zmiany" saveLabel="Zapisz" (save)="save()" (discard)="discard()" />
        }
        <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'produkty']" parent="Produkty" icon="products" [title]="isNew() ? 'Nowy produkt' : (name || 'Produkt')">
          @if (!isNew()) {<sv-badge edit-badge [tone]="status === 'ACTIVE' ? 'success' : status === 'ARCHIVED' ? 'warning' : 'neutral'">{{ statusLabels[status] }}</sv-badge>}
          @if (canWrite && isNew()) {
            <ng-container edit-actions>
              <a sv-button variant="ghost" size="sm" [routerLink]="['/sklep', ctx.tenantId(), 'produkty']">Anuluj</a>
              <button sv-button type="button" variant="secondary" size="sm" [disabled]="saving()" (click)="saveAs('DRAFT')">Zapisz jako szkic</button>
              <button sv-button type="button" size="sm" [loading]="saving()" (click)="saveAs('ACTIVE')"><svg [lucideIcon]="icons.check" />Opublikuj</button>
            </ng-container>
          }
          @if (canWrite && !isNew()) {
            <ng-container edit-actions>
              @if (productUrl(); as u) {<a sv-button variant="secondary" size="sm" [href]="u" target="_blank" rel="noopener"><svg [lucideIcon]="icons.eye" />Podgląd</a>}
              <button sv-button type="button" variant="secondary" size="sm" (click)="duplicate()" [loading]="duplicating()"><svg [lucideIcon]="icons.copy" />Duplikuj</button>
              <button sv-button type="button" variant="secondary" size="sm" (click)="confirmDelete.set(true)"><svg [lucideIcon]="icons.trash" />Usuń</button>
              @if (saved?.status === 'DRAFT' && !changes.dirty()) {
                <button sv-button type="button" size="sm" [loading]="saving()" (click)="saveAs('ACTIVE')"><svg [lucideIcon]="icons.check" />Opublikuj</button>
              }
            </ng-container>
          }
        </sv-edit-header>

        @if (error(); as e) {<sv-alert tone="error" class="mt-5">{{ e }}</sv-alert>}

        <fieldset class="mt-5 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]" [disabled]="!canWrite">
          <div class="min-w-0 space-y-4">
            <sv-card heading="Podstawowe informacje">
              <div class="space-y-4">
                <sv-field label="Nazwa produktu" for="p-name" info="Krótko i konkretnie: co to jest + najważniejsza cecha. Tak klienci szukają w Google, np. „Kubek ceramiczny 350 ml oliwkowy”.">
                  <input id="p-name" name="name" class="sv-input" maxlength="200" required [(ngModel)]="name" placeholder="np. Koszulka z bawełny organicznej" />
                </sv-field>
                <div>
                  <div class="mb-1.5 flex items-center justify-between gap-2">
                    <p class="sv-label">Opis <span class="font-normal text-ink-muted">(opcjonalnie)</span></p>
                    <sv-ai-description [name]="name" [category]="firstCategoryName()" [brand]="brandName()" [knownFacts]="optionFacts()"
                      [hasText]="!!plain(description).trim()" [disabled]="!canWrite" (generated)="description = $event; changes.touch()" />
                  </div>
                  <sv-rich-text-editor label="Opis produktu" placeholder="Materiał, wymiary, zastosowanie, pielęgnacja…" [value]="description" [disabled]="!canWrite"
                    (valueChange)="description = $event; changes.touch()" />
                  <p class="mt-1.5 text-[12px] text-ink-muted">Nagłówki i listy pomagają klientom szybko znaleźć ważne informacje. Pierwsze zdania pokażą się też w Google.</p>
                </div>
              </div>
            </sv-card>

            <sv-product-images [tenantId]="ctx.tenantId()" [productId]="productId() ?? null" [canWrite]="canWrite" [(images)]="images" [(pending)]="pendingImages" />

            @if (!hasOptions()) {
              @let v = variants()[0];
              <sv-card heading="Cena">
                <div class="grid gap-4 sm:grid-cols-3">
                  <sv-field label="Cena (brutto)" for="v0-price">
                    <div class="relative"><input id="v0-price" name="v0-price" class="sv-input pr-9" inputmode="decimal" placeholder="0,00" [(ngModel)]="v.price" />
                      <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-ink-muted">zł</span></div>
                  </sv-field>
                  <sv-field label="Cena przed obniżką" for="v0-compare" [optional]="true"
                    info="Wpisz, gdy produkt jest w promocji — klient zobaczy przekreśloną starą cenę. Zgodnie z dyrektywą Omnibus sklep pokaże też najniższą cenę z 30 dni przed obniżką (liczymy ją sami).">
                    <div class="relative"><input id="v0-compare" name="v0-compare" class="sv-input pr-9" inputmode="decimal" placeholder="0,00" [(ngModel)]="v.compareAt" />
                      <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-ink-muted">zł</span></div>
                  </sv-field>
                  <sv-field label="Koszt zakupu" for="v0-cost" [optional]="true" info="Ile płacisz dostawcy za sztukę. Widzisz go tylko Ty — służy do liczenia zysku i marży.">
                    <div class="relative"><input id="v0-cost" name="v0-cost" class="sv-input pr-9" inputmode="decimal" placeholder="0,00" [(ngModel)]="v.cost" />
                      <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-ink-muted">zł</span></div>
                  </sv-field>
                </div>
                @let pm = profit(v.price, v.cost);
                <div class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-[10px] bg-canvas px-3.5 py-2.5 text-[12.5px] text-ink-soft">
                  @if (pm) {
                    <span>Zysk na sztuce <strong class="ml-1 font-semibold tabular-nums" [class]="pm.profit < 0 ? 'text-danger-ink' : 'text-ink'">{{ pm.profit | svMoney }}</strong></span>
                    <span>Marża <strong class="ml-1 font-semibold tabular-nums" [class]="pm.margin < 0 ? 'text-danger-ink' : 'text-ink'">{{ pm.margin }}%</strong></span>
                  } @else {
                    <span class="flex items-center gap-1.5"><svg [lucideIcon]="icons.info" [size]="13" class="text-ink-muted" />Wpisz cenę i koszt zakupu, a policzymy zysk i marżę.</span>
                  }
                  @if (v.compareAt && v.lowest !== null) {
                    <span>Omnibus: najniższa cena z 30 dni <strong class="ml-1 font-semibold tabular-nums text-ink">{{ v.lowest | svMoney }}</strong></span>
                  }
                </div>
              </sv-card>

              <sv-card heading="Magazyn">
                <div class="grid gap-4 sm:grid-cols-2">
                  <sv-field label="SKU" for="v0-sku" [optional]="true" info="Twój wewnętrzny kod produktu, np. KUB-350-OLI. Ułatwia magazyn i zamówienia. Widzisz go tylko Ty."><input id="v0-sku" name="v0-sku" class="sv-input" maxlength="64" placeholder="np. KUB-350-OLI" [(ngModel)]="v.sku" /></sv-field>
                  <sv-field label="Kod kreskowy (EAN / GTIN)" for="v0-ean" [optional]="true" info="Kod kreskowy z opakowania producenta (8–14 cyfr). Pomaga w Google Shopping i porównywarkach. Nie masz — zostaw puste."><input id="v0-ean" name="v0-ean" class="sv-input" inputmode="numeric" maxlength="14" placeholder="8–14 cyfr z opakowania" [(ngModel)]="v.ean" /></sv-field>
                </div>
                <div class="-mx-5 mt-5 border-t border-line px-5 pt-4">
                  <label class="flex items-start gap-3">
                    <input type="checkbox" role="switch" class="sv-switch mt-0.5" name="v0-track" [(ngModel)]="v.trackInventory" />
                    <span><span class="block text-[13px] font-medium text-ink">Śledź stan magazynowy</span>
                      <span class="block text-[12px] text-ink-muted">Stan zmniejsza się przy każdym zamówieniu, a przy braku produkt jest niedostępny.</span></span>
                  </label>
                  @if (v.trackInventory) {
                    <div class="mt-4 grid items-start gap-4 sm:grid-cols-2">
                      <sv-field [label]="v.id ? 'Stan magazynowy' : 'Ilość na start'" for="v0-stock"
                        [hint]="v.id ? 'Zmiana zapisze się w historii magazynu jako korekta.' : undefined">
                        <div class="relative"><input id="v0-stock" name="v0-stock" class="sv-input pr-11" type="number" min="0" step="1" inputmode="numeric" [(ngModel)]="v.stock" />
                          <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-ink-muted">szt.</span></div></sv-field>
                      <label class="flex items-start gap-3 sm:pt-6">
                        <input type="checkbox" role="switch" class="sv-switch mt-0.5" name="v0-back" [(ngModel)]="v.allowBackorder" />
                        <span><span class="block text-[13px] font-medium text-ink">Sprzedawaj, gdy brak</span>
                          <span class="block text-[12px] text-ink-muted">Przyjmuj zamówienia mimo zerowego stanu.</span></span>
                      </label>
                    </div>
                  }
                </div>
              </sv-card>
            }

            <sv-card heading="Warianty" [subheading]="options().length ? 'Z opcji powstają wszystkie kombinacje (maks. 100) — cenę i stan ustawisz dla każdej.' : 'Masz kilka rozmiarów, kolorów lub pojemności? Dodaj opcje — każda kombinacja dostanie własną cenę i stan.'">
              <sv-variant-options [options]="options()" (optionsChange)="options.set($event); rebuild()" [industry]="industries()" [disabled]="!canWrite" />
              @if (options().length) {
                @if (tooMany()) {
                  <sv-alert tone="warning" class="mt-4">Za dużo kombinacji ({{ combinations() }}). Produkt może mieć najwyżej 100 wariantów.</sv-alert>
                } @else if (variants().length && hasOptions()) {
                  <div class="mt-5 flex flex-wrap items-end gap-2 rounded-[10px] bg-canvas p-3">
                    <p class="w-full text-[12px] font-medium text-ink-soft">Ustaw dla {{ bulkScopeLabel() }}:</p>
                    @if (bulkGroups().length > 1) {
                      <select class="sv-input !h-9 w-auto !text-[13px]" aria-label="Których wariantów dotyczy zmiana" [value]="bulkScope()" (change)="bulkScope.set($any($event.target).value)">
                        <option value="">wszystkich wariantów</option>
                        @for (g of bulkGroups(); track g) {<option [value]="g">tylko: {{ g }}</option>}
                      </select>
                    }
                    <input class="sv-input !h-9 w-28" inputmode="decimal" placeholder="Cena" aria-label="Cena dla zaznaczonych wariantów" [value]="bulkPrice()" (input)="bulkPrice.set($any($event.target).value)" />
                    @if (allTracked()) {
                      <input class="sv-input !h-9 w-24" type="number" min="0" placeholder="Stan (szt.)" aria-label="Stan dla zaznaczonych wariantów" [value]="bulkStock()" (input)="bulkStock.set($any($event.target).value)" />
                    }
                    <button sv-button type="button" size="sm" variant="secondary" [disabled]="!bulkPrice().trim() && !bulkStock().trim()" (click)="applyBulk(bulkPrice(), bulkStock())">Zastosuj</button>
                  </div>
                  <div class="-mx-5 mt-4 overflow-x-auto border-t border-line px-5 pt-3">
                    <table class="sv-table min-w-[640px]">
                      <thead><tr><th scope="col">Wariant</th><th scope="col">Cena (brutto)</th><th scope="col">Stan</th><th scope="col">Przed obniżką</th><th scope="col">SKU</th><th scope="col">EAN</th></tr></thead>
                      <tbody>
                        @for (v of variants(); track v.key; let i = $index) {
                          <tr>
                            <td class="whitespace-nowrap font-medium text-ink">{{ v.title }}</td>
                            <td><input class="sv-input !h-9 w-24" inputmode="decimal" [name]="'vp-' + i" [attr.aria-label]="'Cena ' + v.title" [(ngModel)]="v.price" /></td>
                            <td>
                              @if (!v.trackInventory) {<span class="whitespace-nowrap text-[12px] text-ink-muted">bez limitu</span>}
                              @else {<div class="relative w-24"><input class="sv-input !h-9 w-full pr-9" type="number" min="0" step="1" inputmode="numeric" [name]="'vq-' + i"
                                [attr.aria-label]="'Stan ' + v.title + ' (sztuki)'" [(ngModel)]="v.stock" />
                                <span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[12px] text-ink-muted">szt.</span></div>}
                            </td>
                            <td><input class="sv-input !h-9 w-24" inputmode="decimal" [name]="'vc-' + i" [attr.aria-label]="'Cena przed obniżką ' + v.title" [(ngModel)]="v.compareAt" />
                              @if (v.compareAt && v.lowest !== null) {<span class="mt-1 block text-[11px] text-ink-muted">min. 30 dni: {{ v.lowest | svMoney }}</span>}</td>
                            <td><input class="sv-input !h-9 w-28" maxlength="64" [name]="'vs-' + i" [attr.aria-label]="'SKU ' + v.title" [(ngModel)]="v.sku" /></td>
                            <td><input class="sv-input !h-9 w-32" inputmode="numeric" maxlength="14" [name]="'ve-' + i" [attr.aria-label]="'EAN ' + v.title" [(ngModel)]="v.ean" /></td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <div class="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
                    <label class="flex items-center gap-2.5 text-[13px] text-ink"><input type="checkbox" role="switch" class="sv-switch" name="all-track"
                      [ngModel]="allTracked()" (ngModelChange)="setTracking($event)" />Śledź stany</label>
                    <label class="flex items-center gap-2.5 text-[13px] text-ink"><input type="checkbox" role="switch" class="sv-switch" name="all-back"
                      [ngModel]="allBackorder()" (ngModelChange)="setBackorder($event)" />Sprzedawaj przy braku</label>
                  </div>
                }
              }
            </sv-card>

            @if (type === 'PHYSICAL') {
              <sv-parcel-fields class="block" [(weight)]="weight" [(length)]="length" [(width)]="width" [(height)]="height" [industry]="industry()"
                [disabled]="!canWrite" [variantsNote]="hasOptions()" />
            }

            <sv-seo-panel [name]="name" [text]="plain(description)" [brand]="brandName()" [storeName]="ctx.store()?.name ?? ''" [host]="ctx.store()?.primaryHostname ?? ''"
              [(slug)]="slug" [(title)]="seoTitle" [(description)]="seoDescription" [disabled]="!canWrite" />
          </div>

          <div class="min-w-0 space-y-4">
            <sv-card heading="Status">
              <sv-select inputId="p-status" name="status" [options]="statusOptions" [(ngModel)]="status" ariaLabel="Status produktu" />
              <p class="mt-3 flex items-start gap-2 text-[12.5px] leading-snug text-ink-soft">
                <span class="mt-1 size-2 shrink-0 rounded-full" [class]="status === 'ACTIVE' ? 'bg-success' : status === 'ARCHIVED' ? 'bg-warning' : 'bg-ink-muted'"></span>
                {{ status === 'ACTIVE' ? 'Widoczny w sklepie internetowym i dostępny do kupienia.' : status === 'ARCHIVED' ? 'Ukryty w sklepie; zostaje w historii zamówień.' : 'Szkic — klienci go nie widzą, dopóki nie ustawisz „Aktywny”.' }}
              </p>
              @if (productUrl(); as u) {
                <a [href]="u" target="_blank" rel="noopener" class="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-primary-strong hover:underline">
                  <svg [lucideIcon]="icons.external" [size]="13" />Zobacz w sklepie</a>
              }
            </sv-card>

            <sv-card heading="Organizacja">
              <div class="space-y-4">
                <sv-field label="Typ produktu" for="p-type">
                  <sv-select inputId="p-type" name="type" [options]="typeOptions" [(ngModel)]="type" ariaLabel="Typ produktu" />
                </sv-field>
                <sv-field label="Stawka VAT" for="p-vat">
                  <sv-select inputId="p-vat" name="vat" [options]="vatOptions" [(ngModel)]="vat" ariaLabel="Stawka VAT" />
                </sv-field>
                <sv-field label="Marka" for="p-brand" [optional]="true">
                  <sv-select inputId="p-brand" name="brand" [options]="brandOptions()" [(ngModel)]="brandId" ariaLabel="Marka" />
                </sv-field>
                @if (canWrite) {
                  @if (brandFormOpen()) {
                    <div class="-mt-1 flex gap-2">
                      <input class="sv-input !h-9" name="newBrand" placeholder="Nazwa nowej marki" aria-label="Nazwa nowej marki" maxlength="120" [(ngModel)]="newBrand"
                        (keydown.enter)="$event.preventDefault(); newBrand.trim() && addBrand()" />
                      <button sv-button type="button" size="sm" variant="secondary" [disabled]="!newBrand.trim()" (click)="addBrand()">Dodaj</button>
                    </div>
                  } @else {
                    <button type="button" class="-mt-1 inline-flex items-center gap-1 text-[12.5px] font-medium text-primary-strong hover:underline" (click)="brandFormOpen.set(true)">
                      <svg [lucideIcon]="icons.plus" [size]="13" />Nowa marka</button>
                  }
                }
              </div>
            </sv-card>

            <sv-card heading="Kategorie" [flush]="true">
              <div card-actions><a class="sv-link text-[12px]" [routerLink]="['/sklep', ctx.tenantId(), 'kategorie']">Zarządzaj</a></div>
              @if (!categories.value()?.length) {
                <p class="px-5 pb-5 text-[13px] text-ink-muted">Nie masz jeszcze kategorii — pomagają klientom znaleźć produkt.
                  <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'kategorie']">Utwórz kategorie</a></p>
              } @else {
                <div class="border-t border-line pt-3">
                  <sv-category-tree-select [categories]="categories.value() ?? []" [value]="categoryIds()" (valueChange)="categoryIds.set($event)" [disabled]="!canWrite" />
                </div>
              }
            </sv-card>

            <sv-card heading="Premiera (drop)">
              <sv-product-release [(value)]="release" [status]="status" [disabled]="!canWrite" [saved]="savedRelease"
                [promotions]="promotions.value() ?? []" [productId]="productId() ?? null" [productCategoryIds]="categoryIds()"
                (promotionChosen)="joinPromotion = $event" />
              @if (drop(); as d) {<sv-show-in-store class="mt-4" kind="DROP" [ref]="d.slug" [offer]="d.offer" />}
            </sv-card>

            @if (productId(); as pid) {
              <sv-card heading="Allegro"><sv-product-allegro [productId]="pid" /></sv-card>
            }
          </div>
        </fieldset>
      </form>
    }

    <sv-dialog heading="Usunąć produkt?" [open]="confirmDelete()" (closed)="confirmDelete.set(false)">
      Produkt „{{ name }}” zostanie usunięty razem z wariantami i historią stanów. Tej operacji nie można cofnąć —
      jeśli chcesz tylko ukryć produkt, zmień status na „Zarchiwizowany”.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="confirmDelete.set(false)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="saving()" (click)="remove()">Usuń produkt</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Opublikować z brakami?" [width]="480" [open]="!!publishCheck()" (closed)="publishCheck.set(null)">
      <p>Produkt będzie widoczny w sklepie, ale brakuje w nim rzeczy, które pomagają go sprzedać:</p>
      <ul class="mt-3 space-y-2">
        @for (w of publishCheck() ?? []; track w.label) {
          <li class="flex gap-2.5 rounded-[10px] bg-canvas px-3 py-2.5">
            <svg [lucideIcon]="icons.alert" [size]="16" class="mt-0.5 shrink-0" style="color:#d97706" />
            <span><span class="font-medium text-ink">{{ w.label }}</span><span class="block text-[12.5px] text-ink-muted">{{ w.hint }}</span></span>
          </li>
        }
      </ul>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="publishCheck.set(null)">Uzupełnię</button>
        <button sv-button type="button" [loading]="saving()" (click)="publishCheck.set(null); save(true)">Opublikuj mimo to</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Wyjść bez zapisywania?" [open]="!!leaveTo()" (closed)="leaveTo.set(null)">
      <p>Nowy produkt nie został zapisany. Jeśli wyjdziesz, wpisane dane i dodane zdjęcia przepadną.</p>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="leaveTo.set(null)">Zostań</button>
        <button sv-button variant="secondary" type="button" [disabled]="saving()" (click)="leaveTo.set(null); saveAs('DRAFT')">Zapisz jako szkic</button>
        <button sv-button variant="danger" type="button" (click)="leaveNow()">Wyjdź bez zapisu</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class ProductEditPage implements OnInit, HasUnsavedChanges {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CatalogApi);
  private readonly promotionsApi = inject(PromotionsApi);
  /** Timed promotions a drop can start with (only for those who may change promotions). */
  protected readonly promotions = rxResource({
    params: () => (this.ctx.can('PRODUCTS_WRITE') ? this.ctx.tenantId() : undefined),
    stream: ({ params }) => (params ? this.promotionsApi.list(params) : of([] as Promotion[])),
  });
  /** Chosen in the drop card: the product is added to it after saving (when it doesn't cover the product yet). */
  protected joinPromotion: Promotion | null = null;
  private readonly media = inject(StorefrontAdminApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly storesApi = inject(StoresApi);
  protected readonly icons = icons;
  protected readonly statusLabels = PRODUCT_STATUS_LABELS;
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');

  /** Route parameter; absent for "nowy". */
  readonly productId = input<string>();
  /** `?pokaz=1`: just created with a release — ask whether to show its countdown in the store. */
  readonly pokaz = input<string>();

  protected readonly statusOptions: SelectOption[] = [
    { value: 'DRAFT', label: 'Szkic', description: 'Niewidoczny w sklepie' },
    { value: 'ACTIVE', label: 'Aktywny', description: 'Widoczny i dostępny do kupienia' },
    { value: 'ARCHIVED', label: 'Zarchiwizowany', description: 'Ukryty, nie wlicza się do limitu planu' },
  ];
  protected readonly typeOptions: SelectOption[] = [
    { value: 'PHYSICAL', label: 'Fizyczny', description: 'Wymaga wysyłki' },
    { value: 'DIGITAL', label: 'Cyfrowy', description: 'Plik lub usługa, bez wysyłki' },
  ];
  protected readonly vatOptions: SelectOption[] = VAT_RATES.map((r) => ({ value: String(r.bps), label: r.label }));

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly duplicating = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly brandFormOpen = signal(false);

  protected name = '';
  protected description = '';
  protected slug = '';
  protected seoTitle = '';
  protected seoDescription = '';
  protected status: ProductStatus = 'DRAFT';
  protected release: ReleaseDraft = { on: false, date: '', time: '', preview: true };
  protected savedRelease: string | null = null;
  /** An announced, upcoming drop of an active product can get a countdown on the home page; `offer` asks right after it was set. */
  protected readonly drop = signal<{ slug: string; offer: boolean } | null>(null);
  protected type: ProductType = 'PHYSICAL';
  protected vat = '2300';
  protected brandId = '';
  protected newBrand = '';
  protected weight: number | null = null;
  protected length: number | null = null;
  protected width: number | null = null;
  protected height: number | null = null;
  private version = 0;

  protected readonly options = signal<OptionRow[]>([]);
  protected readonly variants = signal<VariantRow[]>([emptyVariant()]);
  protected readonly categoryIds = signal<string[]>([]);
  protected readonly pendingImages = signal<PendingImage[]>([]);
  protected readonly industry = computed(() => this.ctx.store()?.industry ?? null);
  protected readonly industries = computed(() => storeIndustries(this.ctx.store()));
  protected readonly images = signal<ProductImage[]>([]);
  protected readonly combinations = signal(1);

  protected readonly categories = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.categories(params) });
  protected readonly brands = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.brands(params) });

  protected readonly isNew = computed(() => !this.productId());
  protected readonly hasOptions = computed(() => this.parsedOptions().length > 0);
  protected readonly tooMany = computed(() => this.combinations() > MAX_VARIANTS);
  protected readonly allTracked = computed(() => this.variants().every((v) => v.trackInventory));
  protected readonly allBackorder = computed(() => this.variants().every((v) => v.allowBackorder));
  protected readonly brandOptions = computed<SelectOption[]>(() => [
    { value: '', label: 'Bez marki' }, ...(this.brands.value() ?? []).map((b) => ({ value: b.id, label: b.name })),
  ]);

  ngOnInit(): void {
    const id = this.productId();
    if (id) {
      void this.load(id);
    } else {
      this.type = industryOf(this.industry())?.productType ?? 'PHYSICAL';
      this.changes.markSaved();
    }
  }

  protected firstCategoryName(): string | null {
    const id = this.categoryIds()[0];
    return id ? (this.categories.value() ?? []).find((c) => c.id === id)?.name ?? null : null;
  }

  /** Variant options as facts for the AI assistant, e.g. "Rozmiar: S, M, L". */
  protected optionFacts(): string[] {
    return this.options().filter((o) => o.name.trim() && o.values.length).map((o) => `${o.name.trim()}: ${o.values.join(', ')}`);
  }

  protected brandName(): string | null {
    return (this.brands.value() ?? []).find((b) => b.id === this.brandId)?.name ?? null;
  }

  private async load(id: string): Promise<void> {
    this.loading.set(true);
    try {
      this.fill(await firstValueFrom(this.api.product(this.ctx.tenantId(), id)));
    } catch (e) {
      this.loadError.set(ApiError.from(e).message);
    } finally {
      this.loading.set(false);
    }
  }

  /** How many times the form was filled from the server (the first fill is loading, later ones are saves). */
  private fills = 0;

  private fill(p: Product): void {
    this.name = p.name;
    this.description = p.description ?? '';
    this.slug = p.slug;
    this.seoTitle = p.seoTitle ?? '';
    this.seoDescription = p.seoDescription ?? '';
    this.status = p.status;
    this.release = p.release ? { on: true, ...toWarsaw(p.release.at), preview: p.release.preview } : { on: false, date: '', time: '', preview: true };
    const newRelease = !!p.release && (this.fills > 0 ? p.release.at !== this.savedRelease : this.pokaz() === '1');
    this.savedRelease = p.release?.at ?? null;
    this.fills++;
    const upcoming = !!p.release && p.release.preview && Date.parse(p.release.at) > Date.now() && p.status === 'ACTIVE';
    this.drop.set(upcoming ? { slug: p.slug, offer: newRelease } : null);
    this.type = p.type;
    this.vat = String(p.vatRateBps);
    this.brandId = p.brand?.id ?? '';
    this.version = p.version;
    const first = p.variants[0];
    this.weight = first?.weightGrams ?? null;
    this.length = first?.lengthMm ?? null;
    this.width = first?.widthMm ?? null;
    this.height = first?.heightMm ?? null;
    this.options.set(p.options.map((o) => ({ name: o.name, values: [...o.values], type: o.type, colors: { ...(o.colors ?? {}) } })));
    this.categoryIds.set(p.categories.map((c) => c.id));
    this.images.set(p.images ?? []);
    this.variants.set(p.variants.map((v) => ({
      id: v.id, key: keyOf(v.optionValues), optionValues: v.optionValues, title: v.title || 'Domyślny',
      price: moneyInput(v.priceMinor), compareAt: moneyInput(v.compareAtMinor), cost: moneyInput(v.costMinor), sku: v.sku ?? '',
      ean: v.ean ?? '', stock: String(v.trackInventory ? v.onHand ?? 0 : 0), trackInventory: v.trackInventory, allowBackorder: v.allowBackorder,
      onHand: v.trackInventory ? v.onHand : null, lowest: v.compareAtMinor ? v.lowestPrice30dMinor : null,
    })));
    this.combinations.set(this.variants().length);
    this.saved = p;
    this.changes.markSaved();
  }

  protected saved: Product | null = null;
  private readonly config = rxResource({ stream: () => this.storesApi.config() });
  /** The product's page in the store (saved, active and the store published). */
  protected readonly productUrl = computed(() => {
    this.changes.dirty();
    const host = this.ctx.store()?.primaryHostname;
    const tpl = this.config.value()?.storefrontUrlTemplate;
    if (!this.saved || this.saved.status !== 'ACTIVE' || !host || !tpl || this.ctx.store()?.status !== 'PUBLISHED') return null;
    return tpl.replace('{host}', host) + '/produkt/' + encodeURIComponent(this.saved.slug);
  });

  protected plain(md: string): string {
    return plainText(md, 5000);
  }

  /** Profit per unit and margin (of the gross price), when both prices are typed. */
  protected profit(price: string, cost: string): { profit: number; margin: number } | null {
    const p = parseMoney(price ?? '');
    const c = parseMoney(cost ?? '');
    if (p === undefined || p === null || c === undefined || c === null || !p || !cost?.trim()) return null;
    return { profit: p - c, margin: Math.round(((p - c) / p) * 100) };
  }
  /** Everything the form holds (photos are saved on their own, except those waiting for a new product). */
  protected readonly changes = new FormChanges(() => JSON.stringify([this.name, this.description, this.slug, this.seoTitle, this.seoDescription,
    this.status, this.release, this.type, this.vat, this.brandId, this.newBrand, this.weight, this.length, this.width, this.height,
    this.options(), this.variants(), this.categoryIds(), this.pendingImages().length]));
  /** Set right before leaving on purpose (saved, deleted, discarded). */
  private leaving = false;

  hasUnsavedChanges(): boolean {
    return this.canWrite && !this.leaving && this.changes.dirty();
  }

  protected discard(): void {
    if (this.saved) {
      this.fill(this.saved);
      this.error.set(null);
    } else {
      void this.leave(['/sklep', this.ctx.tenantId(), 'produkty']);
    }
  }

  private async leave(path: unknown[], replaceUrl = false, queryParams?: Record<string, string>): Promise<void> {
    this.leaving = true;
    if (!(await this.router.navigate(path, { replaceUrl, queryParams }))) this.leaving = false;
  }

  private parsedOptions(): { name: string; values: string[]; type: 'text' | 'color'; colors: Record<string, string> }[] {
    return this.options()
      .map((o) => {
        const values = [...new Set(o.values.map((v) => v.trim()).filter(Boolean))];
        const type = optionType(o);
        return { name: o.name.trim(), values, type, colors: type === 'color' ? optionColors(o, values) : {} };
      })
      .filter((o) => o.name && o.values.length);
  }

  /** Regenerates the variant rows from the options, keeping what was typed for combinations that still exist. */
  protected rebuild(): void {
    const opts = this.parsedOptions();
    const total = opts.reduce((n, o) => n * o.values.length, 1);
    this.combinations.set(total);
    if (total > MAX_VARIANTS) return;
    const previous = new Map(this.variants().map((v) => [v.key, v]));
    const template = this.variants()[0] ?? emptyVariant();
    let combos: Record<string, string>[] = [{}];
    for (const o of opts) combos = combos.flatMap((c) => o.values.map((v) => ({ ...c, [o.name]: v })));
    if (!opts.length) {
      // Back to a single variant: keep the first one (with its id, so its stock and history are preserved).
      this.variants.set([{ ...template, key: '', optionValues: {}, title: 'Domyślny' }]);
      return;
    }
    const single = previous.size === 1 && previous.has('') ? previous.get('')! : null;
    this.variants.set(combos.map((values, i) => {
      const key = keyOf(values);
      const existing = previous.get(key) ?? (i === 0 && single ? single : undefined);
      return existing
        ? { ...existing, key, optionValues: values, title: Object.values(values).join(' / ') }
        : { ...emptyVariant(), key, optionValues: values, title: Object.values(values).join(' / '), price: template.price,
            trackInventory: template.trackInventory, allowBackorder: template.allowBackorder };
    }));
  }

  /** Bulk edit scope: all variants or those with one value of the first option (e.g. only size M). */
  protected readonly bulkScope = signal('');
  protected readonly bulkPrice = signal('');
  protected readonly bulkStock = signal('');
  protected readonly bulkGroups = computed(() => this.parsedOptionsSignal()[0]?.values ?? []);
  protected bulkScopeLabel(): string {
    const scope = this.bulkScope();
    const first = this.parsedOptionsSignal()[0]?.name;
    return scope && first ? `wariantów: ${first} ${scope}` : 'wszystkich wariantów';
  }

  private parsedOptionsSignal() {
    this.options();
    return this.parsedOptions();
  }

  protected applyBulk(priceText: string, stockText: string): void {
    const first = this.parsedOptions()[0]?.name;
    const scope = this.bulkScope();
    const price = priceText.trim() ? parseMoney(priceText) : null;
    if (priceText.trim() && (price === null || price === undefined)) {
      this.toast.error('Podaj prawidłową cenę, np. 79,90.');
      return;
    }
    const stock = stockText.trim();
    this.variants.update((vs) => vs.map((v) => {
      if (scope && first && v.optionValues[first] !== scope) return v;
      return { ...v, price: price !== null && price !== undefined ? priceText.trim() : v.price,
        stock: stock ? String(Math.max(0, Math.floor(Number(stock) || 0))) : v.stock };
    }));
    this.bulkPrice.set('');
    this.bulkStock.set('');
  }

  protected setTracking(on: boolean): void {
    this.variants.update((vs) => vs.map((v) => ({ ...v, trackInventory: on, allowBackorder: on ? v.allowBackorder : false })));
  }

  protected setBackorder(on: boolean): void {
    this.variants.update((vs) => vs.map((v) => ({ ...v, allowBackorder: on })));
  }

  protected async addBrand(): Promise<void> {
    try {
      const brand = await firstValueFrom(this.api.createBrand(this.ctx.tenantId(), this.newBrand.trim()));
      this.newBrand = '';
      this.brandFormOpen.set(false);
      this.brands.reload();
      this.brandId = brand.id;
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }

  private buildInput(): ProductInput | string {
    if (!this.name.trim()) return 'Podaj nazwę produktu.';
    if (this.tooMany()) return 'Za dużo wariantów — ogranicz liczbę wartości opcji.';
    const opts = this.parsedOptions();
    if (this.options().length !== opts.length) return 'Każda opcja musi mieć nazwę i co najmniej jedną wartość.';
    const variants: VariantInput[] = [];
    for (const v of this.variants()) {
      const label = v.title && opts.length ? ` (${v.title})` : '';
      const price = parseMoney(v.price);
      if (price === null || price === undefined) return `Podaj prawidłową cenę${label}, np. 79,90.`;
      const compareAt = parseMoney(v.compareAt);
      const cost = parseMoney(v.cost);
      if (compareAt === undefined || cost === undefined) return `Nieprawidłowa kwota${label}.`;
      const wanted = Number(v.stock || 0);
      if (v.trackInventory && (!Number.isInteger(wanted) || wanted < 0 || wanted > 1_000_000)) return `Stan musi być liczbą całkowitą od 0${label}.`;
      // new variants get it at creation; saved ones are corrected in the inventory after saving
      const stock = v.trackInventory && v.id === null ? wanted : null;
      variants.push({
        id: v.id, optionValues: v.optionValues, sku: v.sku.trim() || null, ean: v.ean.trim() || null, priceMinor: price,
        compareAtMinor: compareAt, costMinor: cost, weightGrams: num(this.weight), lengthMm: num(this.length),
        widthMm: num(this.width), heightMm: num(this.height), trackInventory: v.trackInventory, allowBackorder: v.allowBackorder,
        initialStock: stock,
      });
    }
    if (this.release.on && !fromWarsaw(this.release.date, this.release.time)) return 'Wybierz dzień i godzinę premiery albo ją wyłącz.';
    return {
      release: { at: this.release.on ? `${this.release.date}T${this.release.time}` : null, preview: this.release.preview },
      name: this.name.trim(), slug: this.slug.trim() || null, description: this.description.trim() || null, status: this.status,
      type: this.type, brandId: this.brandId || null, vatRateBps: Number(this.vat), categoryIds: [...this.categoryIds()],
      seoTitle: this.seoTitle.trim() || null, seoDescription: this.seoDescription.trim() || null, options: opts, variants,
      version: this.version,
    };
  }

  /** What a product being published lacks (asked once before it goes live; the merchant may publish anyway). */
  protected readonly publishCheck = signal<{ label: string; hint: string }[] | null>(null);
  /** A new product the merchant tried to leave: where to (asked in a dialog instead of the unsaved bar). */
  protected readonly leaveTo = signal<string | null>(null);

  @HostListener('window:sv-unsaved-attempt', ['$event'])
  protected onLeaveAttempt(e: Event): void {
    if (!this.isNew()) return;
    this.leaveTo.set((e as CustomEvent<{ url: string | null }>).detail?.url ?? '/sklep/' + this.ctx.tenantId() + '/produkty');
  }

  protected leaveNow(): void {
    const url = this.leaveTo();
    this.leaveTo.set(null);
    this.leaving = true;
    for (const p of this.pendingImages()) URL.revokeObjectURL(p.url);
    void this.router.navigateByUrl(url ?? '/').then((ok) => { if (!ok) this.leaving = false; });
  }

  /** Header buttons: save with this status (publishing goes through the missing-data check). */
  protected saveAs(status: ProductStatus): void {
    this.status = status;
    this.changes.touch();
    void this.save();
  }

  private missingForSale(): { label: string; hint: string }[] {
    const out: { label: string; hint: string }[] = [];
    if (!this.images().length && !this.pendingImages().length) out.push({ label: 'Brak zdjęć', hint: 'Produkty ze zdjęciem sprzedają się dużo lepiej; zdjęcie trafia też do Google i porównywarek.' });
    if (!this.categoryIds().length) out.push({ label: 'Brak kategorii', hint: 'Bez kategorii produkt nie pojawi się w menu sklepu ani w filtrach.' });
    if (plainText(this.description, 5000).trim().length < 30) out.push({ label: 'Brak opisu lub bardzo krótki opis', hint: 'Opisz materiał, wymiary i zastosowanie — klient i wyszukiwarki tego szukają.' });
    const soldOut = this.variants().every((v) => v.trackInventory && !v.allowBackorder && Number(v.stock || 0) <= 0);
    if (soldOut) out.push({ label: 'Stan magazynu: 0', hint: 'Klient zobaczy produkt jako niedostępny i nie doda go do koszyka.' });
    return out;
  }

  protected async save(force = false): Promise<void> {
    if (this.saving()) return;
    const input = this.buildInput();
    if (typeof input === 'string') {
      this.error.set(input);
      return;
    }
    // Going live (new, or from draft/archive): say what is missing first
    if (!force && input.status === 'ACTIVE' && this.saved?.status !== 'ACTIVE') {
      const missing = this.missingForSale();
      if (missing.length) {
        this.publishCheck.set(missing);
        return;
      }
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      const tenant = this.ctx.tenantId();
      const id = this.productId();
      const stockBefore = this.variants().filter((v) => v.id && v.trackInventory).map((v) => ({ id: v.id!, wanted: Number(v.stock || 0), loaded: v.onHand }));
      const staged = !id && input.status === 'ACTIVE' && this.pendingImages().length > 0;
      let saved = id ? await firstValueFrom(this.api.updateProduct(tenant, id, input))
        : await firstValueFrom(this.api.createProduct(tenant, staged ? { ...input, status: 'DRAFT' } : input));
      if (!id) {
        const ready = await this.uploadPending(tenant, saved.id);
        if (!ready) {
          await this.leave(['/sklep', tenant, 'produkty', saved.id], true);
          return;
        }
        if (staged) {
          try {
            await firstValueFrom(this.api.bulk(tenant, [saved.id], 'ACTIVATE'));
          } catch (e) {
            this.toast.error('Zapisano produkt. Sprawdź stan publikacji. ' + ApiError.from(e).message);
            await this.leave(['/sklep', tenant, 'produkty', saved.id], true);
            return;
          }
        }
      }
      if (await this.correctStock(tenant, saved, stockBefore)) saved = await firstValueFrom(this.api.product(tenant, saved.id));
      this.toast.success(id ? (input.status === 'ACTIVE' && this.saved?.status !== 'ACTIVE' ? 'Produkt opublikowany.' : 'Zapisano zmiany.')
        : input.status === 'ACTIVE' ? 'Produkt dodany i opublikowany.' : 'Produkt zapisany jako szkic.');
      await this.addToPromotion(tenant, saved.id, saved.release?.at ?? null);
      if (id) {
        this.fill(saved);
      } else {
        // A new drop opens with the question whether to count down to it on the home page
        await this.leave(['/sklep', tenant, 'produkty', saved.id], true, saved.release ? { pokaz: '1' } : undefined);
      }
    } catch (e) {
      const err = ApiError.from(e);
      this.error.set(err.message);
      if (err.code === 'VERSION_CONFLICT') this.toast.error(err.message);
    } finally {
      this.saving.set(false);
    }
  }

  /**
   * Stock typed for saved variants: set in the inventory (as a correction, in its history) when the merchant changed it,
   * or when tracking was just switched on. Untouched values are left alone, so sales since the page opened stay counted.
   */
  private async correctStock(tenant: string, saved: Product, rows: { id: string; wanted: number; loaded: number | null }[]): Promise<boolean> {
    let changed = false;
    for (const r of rows) {
      const now = saved.variants.find((v) => v.id === r.id);
      if (!now?.trackInventory || (r.loaded !== null && r.wanted === r.loaded) || now.onHand === r.wanted) continue;
      try {
        await firstValueFrom(this.api.adjust(tenant, r.id, 'SET', r.wanted, 'CORRECTION', 'Zmiana w edytorze produktu'));
        changed = true;
      } catch (e) {
        this.toast.error(`Stan „${now.title}” nie został zmieniony: ${ApiError.from(e).message}`);
      }
    }
    return changed;
  }

  /** The drop starts with a promotion that doesn't include the product yet: add it there (same discount as the rest). */
  private async addToPromotion(tenant: string, productId: string, releaseAt: string | null): Promise<void> {
    const p = this.joinPromotion;
    this.joinPromotion = null;
    if (!p || !releaseAt || Date.parse(releaseAt) !== Date.parse(p.startsAt) || p.scope !== 'PRODUCTS') return;
    if (p.products.some((x) => x.id === productId)) return;
    const local = (iso: string) => { const w = toWarsaw(iso); return `${w.date}T${w.time}`; };
    const productValues: Record<string, number> = {};
    for (const x of p.products) if (x.value !== null && x.value !== p.value) productValues[x.id] = x.value;
    try {
      await firstValueFrom(this.promotionsApi.update(tenant, p.id, {
        name: p.name, type: p.type, value: p.value, scope: p.scope, productIds: [...p.products.map((x) => x.id), productId], categoryIds: [],
        startsAt: local(p.startsAt), endsAt: local(p.endsAt), version: p.version, productValues, occasion: p.occasion,
      }));
      this.toast.success(`Dodano produkt do promocji „${p.name}”.`);
      this.promotions.reload();
    } catch (e) {
      this.toast.error(`Produkt zapisany, ale nie udało się dodać go do promocji: ${ApiError.from(e).message}`);
    }
  }

  /** Photos chosen before the product existed: uploaded in order once it is created; failures are reported, not fatal. */
  private async uploadPending(tenant: string, productId: string): Promise<boolean> {
    const pending = this.pendingImages();
    let failed = 0;
    for (const p of pending) {
      try {
        await firstValueFrom(this.media.uploadImage(tenant, productId, p.file, p.alt.trim() || null));
      } catch {
        failed++;
      } finally {
        URL.revokeObjectURL(p.url);
      }
    }
    this.pendingImages.set([]);
    if (failed) this.toast.error(`Zapisano szkic. Dodaj ponownie brakujące zdjęcia (${failed}) przed publikacją.`);
    return failed === 0;
  }

  protected async duplicate(): Promise<void> {
    this.duplicating.set(true);
    try {
      const copy = await firstValueFrom(this.api.duplicateProduct(this.ctx.tenantId(), this.productId()!));
      this.toast.success('Utworzono kopię jako szkic.');
      await this.leave(['/sklep', this.ctx.tenantId(), 'produkty', copy.id]);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.duplicating.set(false);
    }
  }

  protected async remove(): Promise<void> {
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.deleteProduct(this.ctx.tenantId(), this.productId()!));
      this.toast.success('Usunięto produkt.');
      await this.leave(['/sklep', this.ctx.tenantId(), 'produkty']);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
      this.confirmDelete.set(false);
    }
  }
}

function keyOf(values: Record<string, string>): string {
  return Object.entries(values).map(([k, v]) => `${k.toLowerCase()}=${v.toLowerCase()}`).join('|');
}

function num(v: number | string | null): number | null {
  if (v === null || v === '' || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}
