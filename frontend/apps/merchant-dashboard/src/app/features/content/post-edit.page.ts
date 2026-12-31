import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CatalogApi, ContentApi, StorefrontAdminApi, StoresApi } from '@shopivo/api-client';
import { BlogCategory, ContentEntry, ContentInput, ContentStatus, ProductImage, RICH_PRODUCT, plainText } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DatePipe, DialogComponent, EditHeaderComponent, FieldComponent, HasUnsavedChanges,
  LoadingComponent, SelectComponent, SelectOption, TabOption, TabsComponent, ToastService, UnsavedBarComponent, DropZoneComponent, formatMoney, icons, slugify, rxResource } from '@shopivo/shared-ui';
import { Subject, catchError, debounceTime, firstValueFrom, of, switchMap } from 'rxjs';
import { FormChanges } from '../../shared/form-changes';
import { EditorEmbeds, EmbeddedImage, RichTextEditorComponent } from '../catalog/rich-text-editor';
import { SeoPanelComponent } from '../catalog/seo-panel';
import { fromWarsaw, timeLeft, toWarsaw } from '../catalog/product-release';
import { PickedProduct, ProductPickerComponent } from '../promotions/product-picker';
import { ContentTranslationsComponent } from './content-translations';
import { StoreContext } from '../store/store-context';
import { BlogCategoriesComponent, CategoryChange } from './blog-categories';
import { DevicePreviewComponent } from './device-preview';

interface PostForm {
  title: string; slug: string; excerpt: string; body: string; seoTitle: string; seoDescription: string;
  coverImageId: string | null; categoryId: string; authorName: string; tags: string[]; related: string[];
}
type ProductInfo = { name: string; price: string; priceMinor?: number; thumbnailUrl: string | null; hidden?: boolean } | null;

const MAX_TAGS = 10;
const MAX_RELATED = 8;
const MAX_FILE = 10 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png'];
const WHEN = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const EMPTY: PostForm = { title: '', slug: '', excerpt: '', body: '', seoTitle: '', seoDescription: '', coverImageId: null, categoryId: '', authorName: '', tags: [], related: [] };

/**
 * Blog post editor (routes `blog/nowy`, `blog/:id`): cover, text with photos, quotes and product cards, category, tags,
 * author, related products, SEO, and publishing now, later (scheduled) or as a draft.
 */
@Component({
  selector: 'sv-post-edit-page',
  imports: [ContentTranslationsComponent, FormsModule, LucideDynamicIcon, DatePipe, EditHeaderComponent, UnsavedBarComponent, CardComponent, BadgeComponent, ButtonComponent, AlertComponent, DropZoneComponent,
    LoadingComponent, DialogComponent, TabsComponent, FieldComponent, RichTextEditorComponent, SeoPanelComponent, DevicePreviewComponent, ProductPickerComponent, SelectComponent,
    BlogCategoriesComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(input)': 'touch()', '(change)': 'touch()', '(click)': 'touch()' },
  template: `
    @if (id() && entry.isLoading() && !entry.value()) {
      <sv-loading class="mt-2" variant="detail" />
    } @else if (id() && entry.error()) {
      <sv-alert tone="error" class="mt-6">Nie znaleziono wpisu. Mógł zostać usunięty.</sv-alert>
    } @else {
      <sv-unsaved-bar [dirty]="canWrite && changes.dirty()" [saving]="!!saving()" [label]="current() ? 'Niezapisane zmiany' : 'Niezapisany wpis'"
        [saveLabel]="barLabel()" (save)="save(barStatus())" (discard)="discard()" />
      <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'blog']" parent="Blog" icon="pen" [title]="current()?.title ?? 'Nowy wpis'">
        @if (current(); as e) {
          <sv-badge edit-badge [tone]="e.status === 'PUBLISHED' ? 'success' : e.status === 'SCHEDULED' ? 'info' : 'neutral'">{{ statusLabel(e.status) }}</sv-badge>
        }
      </sv-edit-header>
      @if (error(); as e) {<sv-alert tone="error" class="mt-5">{{ e }}</sv-alert>}

      <input #coverFile type="file" class="hidden" accept="image/jpeg,image/png" (change)="picked($event, 'cover')" />
      <input #bodyFile type="file" class="hidden" accept="image/jpeg,image/png" (change)="picked($event, 'body')" />

      <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div class="min-w-0 space-y-6">
          <section class="sv-card overflow-hidden" aria-label="Treść wpisu">
            <!-- Cover -->
            <sv-drop-zone title="Upuść okładkę tutaj" hint="JPG lub PNG do 10 MB, najlepiej poziome, ok. 1600 × 900 px"
              [disabled]="!canWrite || !!uploading()" (files)="upload($event[0], 'cover')">
            @if (cover(); as c) {
              <div class="group relative aspect-[16/9] bg-canvas">
                <img [src]="c.urls['w1200'] ?? c.urls['w400']" [alt]="c.alt ?? ''" class="size-full object-cover" />
                @if (canWrite) {
                  <div class="absolute bottom-3 right-3 flex gap-1.5">
                    <button sv-button size="sm" variant="secondary" (click)="coverFile.click()"><svg [lucideIcon]="icons.refresh" />Zmień</button>
                    <button sv-button size="sm" variant="secondary" class="!text-danger-ink" (click)="removeCover()"><svg [lucideIcon]="icons.trash" />Usuń okładkę</button>
                  </div>
                }
              </div>
              <div class="border-b border-line px-5 py-3 sm:px-7">
                <label for="cover-alt" class="text-[12.5px] font-medium text-ink">Opis okładki <span class="font-normal text-ink-muted">— czytają go niewidomi klienci i Google Grafika</span></label>
                <input id="cover-alt" class="sv-input mt-1 !h-9" maxlength="200" placeholder="Np. Pluszowy miś na drewnianej półce w pokoju dziecka" [disabled]="!canWrite"
                  [(ngModel)]="coverAlt" (blur)="saveCoverAlt()" (keydown.enter)="saveCoverAlt()" />
              </div>
            } @else {
              <button type="button" class="flex w-full flex-col items-center justify-center gap-1.5 border-b border-dashed px-6 py-9 text-center transition-colors border-line-strong bg-canvas/60 hover:bg-hover"
                [disabled]="!canWrite || !!uploading()" (click)="coverFile.click()">
                @if (uploading() === 'cover') {
                  <span class="text-[13.5px] font-medium text-ink">Wysyłamy okładkę…</span>
                } @else {
                  <span class="grid size-10 place-items-center rounded-full bg-card text-ink-soft ring-1 ring-line"><svg [lucideIcon]="icons.imagePlus" [size]="18" /></span>
                  <span class="text-[13.5px] font-medium text-ink">Dodaj okładkę</span>
                  <span class="text-[12.5px] text-ink-muted">Przeciągnij zdjęcie albo kliknij · JPG lub PNG do 10 MB · najlepiej poziome, ok. 1600 × 900 px</span>
                }
              </button>
            }
            </sv-drop-zone>

            <div class="p-5 sm:p-7">
              <label class="sr-only" for="p-title">Tytuł</label>
              <input id="p-title" name="title" class="w-full bg-transparent text-[28px] font-semibold leading-tight tracking-[-0.01em] text-ink outline-none placeholder:text-ink-muted/50"
                maxlength="200" autocomplete="off" placeholder="Tytuł wpisu" [disabled]="!canWrite" [(ngModel)]="f.title" />
              <p class="mt-1.5 truncate text-[12.5px] text-ink-muted">{{ host() }}/blog/<span class="text-ink-soft">{{ f.slug || slugPreview() }}</span></p>

              <div class="mt-5">
                <div class="flex items-baseline justify-between gap-3">
                  <label for="p-excerpt" class="text-[13px] font-medium text-ink">Zajawka <span class="font-normal text-ink-muted">(opcjonalnie)</span></label>
                  <span class="text-[12px] tabular-nums text-ink-muted">{{ f.excerpt.length }} / 300</span>
                </div>
                <textarea id="p-excerpt" name="excerpt" class="sv-input mt-1.5 !h-[72px] py-2" maxlength="300"
                  placeholder="Dwa zdania zachęty — pokażemy je na liście wpisów. Bez zajawki weźmiemy początek tekstu."
                  [disabled]="!canWrite" [(ngModel)]="f.excerpt"></textarea>
              </div>

              <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
                <sv-tabs label="Widok treści" [tabs]="viewTabs" [active]="view()" (activeChange)="view.set($any($event))" />
                <span class="text-[12px] tabular-nums text-ink-muted">{{ stats().words }} słów · ok. {{ stats().minutes }} min czytania</span>
              </div>
              @if (view() === 'edycja') {
                <div role="tabpanel" id="panel-edycja" aria-labelledby="tab-edycja" class="mt-3">
                  @if (uploading() === 'body') {<p class="mb-2 text-[12.5px] text-ink-soft" role="status">Wysyłamy zdjęcie…</p>}
                  <sv-drop-zone title="Upuść zdjęcie do tekstu" hint="Wstawimy je tam, gdzie stoi kursor · JPG lub PNG do 10 MB"
                    [backdrop]="false" [disabled]="!canWrite || !!uploading()" (files)="dropBody($event)">
                  <sv-rich-text-editor #editor [long]="true" label="Treść wpisu" placeholder="Zacznij pisać wpis…" [embeds]="embeds()"
                    [disabled]="!canWrite" [value]="f.body" (valueChange)="onBody($event)"
                    (imageRequested)="bodyFile.click()" (productRequested)="openProductDialog()" (imageEdit)="editImage($event)" />
                  </sv-drop-zone>
                  <p class="mt-2 text-[12px] text-ink-muted">Pasek nad tekstem dodaje nagłówki, cytaty, zdjęcia i karty produktów. Wklejony tekst trafia bez formatowania.</p>
                </div>
              } @else {
                <div role="tabpanel" id="panel-sklep" aria-labelledby="tab-sklep" class="mt-3">
                  @if (current(); as e) {
                    <p class="mb-3 text-[12px] text-ink-muted">Tak wpis widzą klienci — w wyglądzie Twojego sklepu. Pokazuje zapisaną wersję; po zmianach zapisz i kliknij „Odśwież”.</p>
                    <sv-device-preview [url]="previewUrl()" [title]="'Podgląd: ' + e.title" />
                  } @else {
                    <p class="rounded-[10px] bg-canvas px-4 py-6 text-center text-[13px] text-ink-muted">Zapisz wpis jako szkic, aby zobaczyć go w wyglądzie sklepu.</p>
                  }
                </div>
              }
            </div>
          </section>

          <sv-seo-panel idPrefix="p" kind="post" pathPrefix="/blog/" [name]="f.title" [text]="seoText()"
            [storeName]="ctx.store()?.name ?? ''" [host]="ctx.store()?.primaryHostname ?? ''" [disabled]="!canWrite"
            [(slug)]="f.slug" [(title)]="f.seoTitle" [(description)]="f.seoDescription" />

          @if (current(); as e) {
            <sv-content-translations class="block" [entryId]="e.id" [post]="true" [polishTitle]="e.title" [polishBody]="e.body"
              [embeds]="embeds()" [canWrite]="canWrite" />
          }
        </div>

        <div class="space-y-6">
          <!-- Publishing -->
          <sv-card heading="Publikacja">
            @if (blogSettings.value()?.enabled === false) {
              <sv-alert tone="warning" class="mb-4">Blog jest wyłączony w sklepie. Wpisy możesz pisać i publikować, ale klienci zobaczą je dopiero
                po włączeniu bloga w zakładce Blog.</sv-alert>
            }
            @let e = current();
            @if (e?.status === 'SCHEDULED') {
              <div class="rounded-[10px] bg-primary-soft px-3.5 py-3 text-[13px] text-primary-strong">
                <p class="font-semibold">Zaplanowany</p>
                <p class="mt-0.5">{{ whenLabel(e!.scheduledAt!) }} · {{ left(e!.scheduledAt!) }}</p>
              </div>
            } @else if (e?.status === 'PUBLISHED') {
              <dl class="space-y-1.5 text-[13px]">
                <div class="flex justify-between gap-2"><dt class="text-ink-muted">Status</dt><dd class="font-medium text-success-ink">Opublikowany</dd></div>
                @if (e!.publishedAt) {<div class="flex justify-between gap-2"><dt class="text-ink-muted">Data publikacji</dt><dd class="text-ink">{{ e!.publishedAt | svDate }}</dd></div>}
              </dl>
            } @else {
              <p class="text-[13px] text-ink-muted">{{ e ? 'Szkic — widzisz go tylko Ty.' : 'Nowy wpis — zapisz szkic, opublikuj od razu albo zaplanuj.' }}</p>
            }

            @if (canWrite && e?.status !== 'PUBLISHED') {
              <fieldset class="mt-4">
                <legend class="sr-only">Kiedy opublikować</legend>
                <div class="grid grid-cols-2 gap-1 rounded-[10px] bg-canvas p-1">
                  <label class="cursor-pointer rounded-[8px] px-2 py-1.5 text-center text-[12.5px] font-medium has-[:checked]:bg-card has-[:checked]:text-ink has-[:checked]:shadow-sm text-ink-soft">
                    <input type="radio" class="sr-only" name="when" value="now" [(ngModel)]="when" />Od razu</label>
                  <label class="cursor-pointer rounded-[8px] px-2 py-1.5 text-center text-[12.5px] font-medium has-[:checked]:bg-card has-[:checked]:text-ink has-[:checked]:shadow-sm text-ink-soft">
                    <input type="radio" class="sr-only" name="when" value="later" [(ngModel)]="when" />Zaplanuj</label>
                </div>
                @if (when === 'later') {
                  <div class="mt-3 grid grid-cols-[1fr_96px] gap-2">
                    <div><label for="s-date" class="text-[12px] font-medium text-ink-soft">Dzień</label>
                      <input id="s-date" type="date" class="sv-input mt-1 !h-9" [min]="today" [(ngModel)]="schedule.date" /></div>
                    <div><label for="s-time" class="text-[12px] font-medium text-ink-soft">Godzina</label>
                      <input id="s-time" type="time" class="sv-input mt-1 !h-9" step="300" [(ngModel)]="schedule.time" /></div>
                  </div>
                  <div class="mt-2 flex flex-wrap gap-1.5">
                    @for (q of quickPicks; track q.label) {
                      <button type="button" class="rounded-full border border-line px-2.5 py-1 text-[12px] text-ink-soft hover:border-field-hover hover:text-ink" (click)="pick(q.days, q.time)">{{ q.label }}</button>
                    }
                  </div>
                  <p class="mt-2 text-[12px]" [class]="scheduleError() ? 'text-danger-ink' : 'text-ink-muted'" aria-live="polite">
                    {{ scheduleError() ?? ('Pojawi się w sklepie ' + scheduleSummary() + '. Czas polski.') }}</p>
                }
              </fieldset>
            }

            @if (canWrite) {
              <div class="mt-4 flex flex-col gap-2">
                @if (e?.status === 'PUBLISHED') {
                  <button sv-button [loading]="saving() === 'PUBLISHED'" (click)="save('PUBLISHED')">Zapisz i opublikuj zmiany</button>
                  <button sv-button variant="secondary" [loading]="saving() === 'DRAFT'" (click)="save('DRAFT')">Wycofaj publikację</button>
                } @else if (when === 'later') {
                  <button sv-button variant="accent" [loading]="saving() === 'SCHEDULED'" [disabled]="!!scheduleError()" (click)="save('SCHEDULED')">
                    <svg [lucideIcon]="icons.schedule" />{{ e?.status === 'SCHEDULED' ? 'Zapisz zmiany' : 'Zaplanuj publikację' }}</button>
                  @if (e?.status === 'SCHEDULED') {
                    <button sv-button variant="secondary" [loading]="saving() === 'PUBLISHED'" (click)="save('PUBLISHED')">Opublikuj teraz</button>
                    <button sv-button variant="ghost" [loading]="saving() === 'DRAFT'" (click)="save('DRAFT')">Anuluj planowanie (szkic)</button>
                  } @else {
                    <button sv-button variant="secondary" [loading]="saving() === 'DRAFT'" (click)="save('DRAFT')">Zapisz szkic</button>
                  }
                } @else {
                  <button sv-button variant="accent" [loading]="saving() === 'PUBLISHED'" (click)="save('PUBLISHED')">Opublikuj</button>
                  <button sv-button variant="secondary" [loading]="saving() === 'DRAFT'" (click)="save('DRAFT')">{{ e?.status === 'SCHEDULED' ? 'Anuluj planowanie (szkic)' : 'Zapisz szkic' }}</button>
                }
              </div>
            }
            @if (e) {
              <div class="mt-4 flex flex-col gap-2 border-t border-line pt-4">
                @if (e.status === 'PUBLISHED') {
                  <a sv-button variant="ghost" [href]="storeUrl() + e.path" target="_blank" rel="noopener"><svg [lucideIcon]="icons.external" />Zobacz w sklepie</a>
                } @else if (canPreview) {
                  <button sv-button variant="ghost" (click)="preview(e.path)"><svg [lucideIcon]="icons.eye" />Podgląd w sklepie</button>
                }
                @if (canWrite) {<button sv-button variant="ghost" class="!text-danger-ink" (click)="confirmDelete.set(true)"><svg [lucideIcon]="icons.trash" />Usuń wpis</button>}
              </div>
            }
          </sv-card>

          <!-- Organisation -->
          <sv-card heading="Porządek">
            <div class="space-y-4">
              <sv-field label="Kategoria" for="p-cat">
                @if (addingCategory()) {
                  <div class="flex gap-1.5">
                    <input id="p-cat" class="sv-input !h-9 flex-1" maxlength="60" placeholder="Nazwa kategorii" [(ngModel)]="newCategory"
                      (keydown.enter)="$event.preventDefault(); createCategory()" (keydown.escape)="addingCategory.set(false)" />
                    <button sv-button size="sm" [loading]="creatingCategory()" [disabled]="!newCategory.trim()" (click)="createCategory()">Dodaj</button>
                    <button sv-button size="sm" variant="ghost" (click)="addingCategory.set(false)">Anuluj</button>
                  </div>
                } @else {
                  <sv-select inputId="p-cat" [options]="categoryOptions()" [value]="f.categoryId" [disabled]="!canWrite"
                    leadingIcon="categories" (valueChange)="categoryChange($event ?? '')" />
                }
                @if (canWrite && !addingCategory()) {
                  <button type="button" class="mt-1.5 inline-flex items-center gap-1 text-[12.5px] font-medium text-primary hover:underline" title="Zmień nazwę, kolejność albo usuń kategorie"
                    (click)="managingCategories.set(true)">Zarządzaj kategoriami</button>
                }
              </sv-field>

              <div>
                <label for="p-tag" class="text-[13px] font-medium text-ink">Tagi <span class="font-normal text-ink-muted">({{ f.tags.length }}/{{ maxTags }})</span></label>
                @if (f.tags.length) {
                  <ul class="mt-1.5 flex flex-wrap gap-1.5" aria-label="Tagi wpisu">
                    @for (t of f.tags; track t) {
                      <li class="inline-flex items-center gap-1 rounded-full bg-canvas py-0.5 pl-2.5 pr-1 text-[12px] text-ink ring-1 ring-line">#{{ t }}
                        @if (canWrite) {<button type="button" class="rounded-full p-0.5 hover:bg-hover" [attr.aria-label]="'Usuń tag ' + t" (click)="removeTag(t)"><svg [lucideIcon]="icons.close" [size]="12" /></button>}
                      </li>
                    }
                  </ul>
                }
                @if (canWrite && f.tags.length < maxTags) {
                  <input id="p-tag" class="sv-input mt-1.5 !h-9" maxlength="30" placeholder="Wpisz i naciśnij Enter" [(ngModel)]="tagDraft"
                    (keydown.enter)="$event.preventDefault(); addTag()" (keydown)="tagKey($event)" (blur)="addTag()" />
                }
                <p class="mt-1 text-[12px] text-ink-muted">Np. prezent, zima, poradnik. Klienci klikają tag i widzą wpisy z nim.</p>
              </div>

              <sv-field label="Autor" for="p-author" [optional]="true" hint="Imię lub podpis, np. „Ania z zespołu Bawiloo”.">
                <input id="p-author" class="sv-input" maxlength="80" [disabled]="!canWrite" [(ngModel)]="f.authorName" />
              </sv-field>
            </div>
          </sv-card>

          <sv-card heading="Polecane produkty" subheading="Pokażemy je pod wpisem (do 8). Kartę produktu możesz też wstawić w tekst.">
            <sv-product-picker label="Szukaj produktów do polecenia" [disabled]="!canWrite" [value]="relatedPicked()" (valueChange)="setRelated($event)" />
          </sv-card>
        </div>
      </div>
    }

    <sv-dialog heading="Usunąć wpis?" [open]="confirmDelete()" (closed)="confirmDelete.set(false)">
      „{{ f.title || 'Wpis bez tytułu' }}” zniknie ze sklepu razem ze zdjęciami. Tej operacji nie można cofnąć.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="confirmDelete.set(false)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="deleting()" (click)="remove()">Usuń</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Opis i podpis zdjęcia" [open]="!!imageForm()" [width]="520" (closed)="imageForm.set(null)">
      @if (imageForm(); as im) {
        <div class="space-y-4">
          @if (imageUrl(im.id); as url) {<img [src]="url" alt="" class="max-h-48 w-full rounded-[10px] bg-canvas object-contain" />}
          <sv-field label="Opis zdjęcia (tekst alternatywny)" for="im-alt" hint="Co widać na zdjęciu — czytają to niewidomi klienci i Google Grafika.">
            <input id="im-alt" class="sv-input" maxlength="200" placeholder="Np. Miś Bruno w czapce Mikołaja" [(ngModel)]="im.alt" />
          </sv-field>
          <sv-field label="Podpis pod zdjęciem" for="im-caption" [optional]="true" hint="Widoczny dla wszystkich, np. źródło albo krótki komentarz.">
            <input id="im-caption" class="sv-input" maxlength="200" [(ngModel)]="im.caption" (keydown.enter)="applyImage()" />
          </sv-field>
        </div>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="imageForm.set(null)">{{ imageIsNew() ? 'Pomiń' : 'Anuluj' }}</button>
        <button sv-button type="button" (click)="applyImage()">Zapisz</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Wstaw kartę produktu" [open]="productDialog()" [width]="560" (closed)="productDialog.set(false)">
      <p class="text-[13px] text-ink-soft">Karta pokaże zdjęcie, nazwę i cenę — klient przejdzie z niej prosto do produktu. Cena zawsze jest aktualna.</p>
      <div class="relative mt-3">
        <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
        <label class="sr-only" for="pp-q">Szukaj produktu</label>
        <input id="pp-q" type="search" class="sv-input pl-9" placeholder="Szukaj po nazwie lub SKU…" autocomplete="off" [ngModel]="productQuery()" (ngModelChange)="searchProducts($event)" />
      </div>
      <ul class="mt-3 max-h-80 overflow-y-auto rounded-[10px] border border-line empty:hidden" aria-label="Produkty">
        @for (r of productResults(); track r.id) {
          <li class="border-b border-line last:border-0">
            <button type="button" class="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-hover" (click)="insertProduct(r)">
              <span class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-canvas text-ink-muted">
                @if (r.thumbnailUrl) {<img [src]="r.thumbnailUrl" alt="" class="size-full object-cover" />} @else {<svg [lucideIcon]="icons.image" [size]="14" />}
              </span>
              <span class="min-w-0 flex-1"><span class="block truncate text-[13px] font-medium text-ink">{{ r.name }}</span>
                <span class="block text-[12px] tabular-nums text-ink-muted">{{ money(r.priceMinor) }}</span></span>
              <span class="text-[12px] font-medium text-primary-strong">Wstaw</span>
            </button>
          </li>
        }
      </ul>
      @if (!productResults().length) {
        <p class="mt-3 text-[13px] text-ink-muted">{{ searchingProducts() ? 'Szukamy…' : productQuery().trim() ? 'Nie znaleziono produktów.' : 'Brak produktów w katalogu.' }}</p>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="productDialog.set(false)">Zamknij</button>
      </ng-container>
    </sv-dialog>

    <sv-blog-categories [open]="managingCategories()" [categories]="categories.value()" [loading]="categories.isLoading()" [canWrite]="canWrite"
      (closed)="managingCategories.set(false)" (changed)="categoriesChanged($event)" />
  `,
})
export class PostEditPage implements OnInit, HasUnsavedChanges {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  private readonly catalog = inject(CatalogApi);
  private readonly admin = inject(StorefrontAdminApi);
  private readonly storesApi = inject(StoresApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('CONTENT_WRITE');
  protected readonly canPreview = this.ctx.can('THEMES_WRITE');
  protected readonly viewTabs: TabOption[] = [{ id: 'edycja', label: 'Edycja' }, { id: 'sklep', label: 'Podgląd w sklepie' }];
  protected readonly maxTags = MAX_TAGS;
  private readonly editor = viewChild<RichTextEditorComponent>('editor');

  /** Route param (absent for a new post). */
  readonly id = input<string>();

  protected f: PostForm = { ...EMPTY, tags: [], related: [] };
  /** Bumped on edits of the plain form object, so computed values re-read it. */
  private readonly rev = signal(0);
  protected when: 'now' | 'later' = 'now';
  protected schedule = { date: '', time: '09:00' };
  protected readonly today = toWarsaw(new Date()).date;
  protected readonly quickPicks = [
    { label: 'Jutro, 9:00', days: 1, time: '09:00' }, { label: 'Jutro, 18:00', days: 1, time: '18:00' }, { label: 'Za tydzień, 9:00', days: 7, time: '09:00' },
  ];

  protected readonly view = signal<'edycja' | 'sklep'>('edycja');
  protected readonly saving = signal<ContentStatus | null>(null);
  protected readonly deleting = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly uploading = signal<'cover' | 'body' | null>(null);
  private readonly saved = signal<ContentEntry | null>(null);
  protected readonly images = signal<ProductImage[]>([]);
  private readonly productInfo = signal<Record<string, ProductInfo>>({});
  private readonly pending = new Set<string>();

  protected readonly entry = rxResource({
    params: () => (this.id() ? { t: this.ctx.tenantId(), id: this.id()! } : undefined),
    stream: ({ params }) => this.api.get(params.t, params.id),
  });
  protected readonly blogSettings = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.blogSettings(params) });
  protected readonly categories = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.blogCategories(params) });
  private readonly config = rxResource({ stream: () => this.storesApi.config() });
  protected readonly current = computed(() => this.saved() ?? (this.entry.hasValue() ? this.entry.value() : null));
  protected readonly host = computed(() => this.ctx.store()?.primaryHostname ?? '');
  protected readonly storeUrl = computed(() =>
    (this.config.value()?.storefrontUrlTemplate ?? 'https://{host}').replace('{host}', this.ctx.store()?.primaryHostname ?? ''));
  private readonly previewLink = rxResource({
    params: () => (this.view() === 'sklep' ? this.ctx.tenantId() : undefined),
    stream: ({ params }) => this.admin.previewLink(params),
  });
  protected readonly previewUrl = computed(() => {
    const e = this.current();
    const link = this.previewLink.hasValue() ? this.previewLink.value()?.url : null;
    if (!e || !link) return null;
    const url = new URL(link);
    url.pathname = e.path;
    return url.toString();
  });

  protected readonly cover = computed(() => {
    this.rev();
    return this.images().find((i) => i.id === this.f.coverImageId) ?? null;
  });
  protected coverAlt = '';
  protected readonly embeds = computed<EditorEmbeds>(() => ({
    images: Object.fromEntries(this.images().map((i) => [i.id, { url: i.urls['w1200'] ?? i.urls['w400'], alt: i.alt }])),
    products: this.productInfo(),
  }));
  protected readonly relatedPicked = computed<PickedProduct[]>(() => {
    this.rev();
    const info = this.productInfo();
    return this.f.related.map((id) => {
      const p = info[id];
      return { id, name: p ? (p.hidden ? `${p.name} (nieaktywny)` : p.name) : p === null ? 'Produkt niedostępny' : 'Wczytywanie…', priceMinor: p?.priceMinor, thumbnailUrl: p?.thumbnailUrl };
    });
  });

  /** Words and reading time (about 200 words a minute), like the store shows. */
  protected readonly stats = computed(() => {
    this.rev();
    const words = plainText(this.f.body, 1_000_000).split(/\s+/).filter((w) => /\p{L}|\d/u.test(w)).length;
    return { words, minutes: Math.max(1, Math.round(words / 200)) };
  });

  /** What the form holds, to tell whether anything changed since loading or saving. */
  protected readonly changes = new FormChanges(() => {
    this.rev();
    return JSON.stringify([this.f, this.when, this.when === 'later' ? this.schedule : null]);
  });
  private leaving = false;
  private loadedId: string | null = null;

  private readonly productSearches = new Subject<string>();
  protected readonly productDialog = signal(false);
  protected readonly productQuery = signal('');
  protected readonly productResults = signal<PickedProduct[]>([]);
  protected readonly searchingProducts = signal(false);

  constructor() {
    effect(() => {
      const e = this.current();
      if (e && e.id !== this.loadedId) untracked(() => this.load(e));
    });
    // Names, prices and photos of the products in the text and the related list
    effect(() => {
      this.rev();
      const ids = new Set([...this.f.related, ...this.bodyProducts()]);
      untracked(() => this.fetchProducts([...ids]));
    });
    const sub = this.productSearches.pipe(debounceTime(200), switchMap((q) => {
      this.searchingProducts.set(true);
      return this.catalog.products(this.ctx.tenantId(), { q, page: 0, size: 12, sort: 'NAME' }).pipe(catchError(() => of(null)));
    })).subscribe((page) => {
      this.searchingProducts.set(false);
      this.productResults.set((page?.items ?? []).map((r) => ({ id: r.id, name: r.name, priceMinor: r.minPriceMinor, thumbnailUrl: r.thumbnailUrl })));
    });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }

  ngOnInit(): void {
    if (!this.id()) this.changes.markSaved();
  }

  hasUnsavedChanges(): boolean {
    return this.canWrite && !this.leaving && this.changes.dirty();
  }

  private load(e: ContentEntry): void {
    this.loadedId = e.id;
    this.f = {
      title: e.title, slug: e.slug, excerpt: e.excerpt ?? '', body: e.body, seoTitle: e.seoTitle ?? '', seoDescription: e.seoDescription ?? '',
      coverImageId: e.coverImageId, categoryId: e.categoryId ?? '', authorName: e.authorName ?? '', tags: [...(e.tags ?? [])], related: [...(e.relatedProductIds ?? [])],
    };
    this.images.set(e.images ?? []);
    this.coverAlt = (e.images ?? []).find((i) => i.id === e.coverImageId)?.alt ?? '';
    if (e.status === 'SCHEDULED' && e.scheduledAt) {
      this.when = 'later';
      this.schedule = toWarsaw(e.scheduledAt);
    } else {
      this.when = 'now';
    }
    this.rev.update((v) => v + 1);
    this.changes.markSaved();
  }

  private bodyProducts(): string[] {
    return this.f.body.split('\n').map((l) => RICH_PRODUCT.exec(l.trimEnd())?.[1]?.toLowerCase()).filter((id): id is string => !!id);
  }

  private fetchProducts(ids: string[]): void {
    const known = this.productInfo();
    for (const id of ids) {
      if (id in known || this.pending.has(id)) continue;
      this.pending.add(id);
      this.catalog.product(this.ctx.tenantId(), id).subscribe({
        next: (p) => {
          const prices = p.variants.map((v) => v.priceMinor);
          const min = prices.length ? Math.min(...prices) : undefined;
          this.remember(id, { name: p.name, price: formatMoney(min ?? null), priceMinor: min, thumbnailUrl: p.images[0]?.urls['w400'] ?? null, hidden: p.status !== 'ACTIVE' });
        },
        error: () => this.remember(id, null),
      });
    }
  }

  private remember(id: string, info: ProductInfo): void {
    this.pending.delete(id);
    this.productInfo.update((m) => ({ ...m, [id]: info }));
  }

  protected touch(): void {
    this.rev.update((v) => v + 1);
    this.changes.touch();
  }

  protected onBody(md: string): void {
    this.f.body = md;
    this.touch();
  }

  protected discard(): void {
    const e = this.current();
    if (!e) {
      void this.leave(['/sklep', this.ctx.tenantId(), 'blog']);
      return;
    }
    this.loadedId = null;
    this.load(e);
  }

  private async leave(path: unknown[]): Promise<void> {
    this.leaving = true;
    if (!(await this.router.navigate(path))) this.leaving = false;
  }

  protected statusLabel(s: ContentStatus): string {
    return s === 'PUBLISHED' ? 'Opublikowany' : s === 'SCHEDULED' ? 'Zaplanowany' : 'Szkic';
  }
  protected barStatus(): ContentStatus {
    const s = this.current()?.status;
    return s === 'PUBLISHED' ? 'PUBLISHED' : s === 'SCHEDULED' && this.when === 'later' ? 'SCHEDULED' : 'DRAFT';
  }
  protected barLabel(): string {
    return { PUBLISHED: 'Zapisz i opublikuj', SCHEDULED: 'Zapisz zmiany', DRAFT: 'Zapisz szkic' }[this.barStatus()];
  }

  protected seoText(): string {
    return this.f.excerpt.trim() || plainText(this.f.body, 400);
  }
  protected slugPreview(): string {
    return slugify(this.f.title) || 'adres-z-tytulu-wpisu';
  }

  // ------------------------------------------------------------------------------------------------ scheduling

  private scheduledAt(): Date | null {
    return fromWarsaw(this.schedule.date, this.schedule.time);
  }
  protected scheduleError(): string | null {
    this.rev();
    if (!this.schedule.date || !this.schedule.time) return 'Wybierz dzień i godzinę.';
    const at = this.scheduledAt();
    if (!at) return 'Wybierz dzień i godzinę.';
    if (at.getTime() < Date.now() + 60_000) return 'Ta godzina już minęła — wybierz późniejszą albo opublikuj od razu.';
    if (at.getTime() > Date.now() + 730 * 86_400_000) return 'Wpis można zaplanować najwyżej 2 lata naprzód.';
    return null;
  }
  protected scheduleSummary(): string {
    const at = this.scheduledAt();
    return at ? `${WHEN.format(at)} (${timeLeft(at.getTime() - Date.now())})` : '';
  }
  protected whenLabel(iso: string): string {
    return WHEN.format(new Date(iso));
  }
  protected left(iso: string): string {
    return timeLeft(Date.parse(iso) - Date.now());
  }
  protected pick(days: number, time: string): void {
    this.schedule = { date: toWarsaw(new Date(Date.now() + days * 86_400_000)).date, time };
    this.touch();
  }

  // ------------------------------------------------------------------------------------------------ category, tags, related

  protected readonly addingCategory = signal(false);
  protected readonly creatingCategory = signal(false);
  protected newCategory = '';

  protected categoryOptions(): SelectOption[] {
    return [{ value: '', label: 'Bez kategorii' }, ...(this.categories.value() ?? []).map((c) => ({ value: c.id, label: c.name })),
      ...(this.canWrite ? [{ value: '__new', label: '+ Nowa kategoria…' }] : [])];
  }

  protected readonly managingCategories = signal(false);

  protected categoriesChanged(e: { change: CategoryChange; id: string }): void {
    this.categories.reload();
    // the server has already cleared the deleted category on its posts; the form follows
    if (e.change === 'removed' && this.f.categoryId === e.id) {
      this.f.categoryId = '';
      this.touch();
    }
  }

  protected categoryChange(value: string): void {
    if (value === '__new') {
      this.newCategory = '';
      this.addingCategory.set(true);
      setTimeout(() => document.getElementById('p-cat')?.focus());
      return;
    }
    this.f.categoryId = value;
    this.touch();
  }

  protected async createCategory(): Promise<void> {
    const name = this.newCategory.trim();
    if (!name) return;
    this.creatingCategory.set(true);
    try {
      const c: BlogCategory = await firstValueFrom(this.api.createBlogCategory(this.ctx.tenantId(), name));
      this.categories.reload();
      this.f.categoryId = c.id;
      this.addingCategory.set(false);
      this.touch();
      this.toast.success(`Dodano kategorię „${c.name}”.`);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.creatingCategory.set(false);
    }
  }

  protected tagDraft = '';
  protected tagKey(e: KeyboardEvent): void {
    if (e.key === ',') {
      e.preventDefault();
      this.addTag();
    } else if (e.key === 'Backspace' && !this.tagDraft && this.f.tags.length) {
      this.f.tags = this.f.tags.slice(0, -1);
      this.touch();
    }
  }
  protected addTag(): void {
    const tag = this.tagDraft.replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, 30);
    this.tagDraft = '';
    if (!tag || this.f.tags.length >= MAX_TAGS) return;
    if (this.f.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return;
    this.f.tags = [...this.f.tags, tag];
    this.touch();
  }
  protected removeTag(tag: string): void {
    this.f.tags = this.f.tags.filter((t) => t !== tag);
    this.touch();
  }

  protected setRelated(list: PickedProduct[]): void {
    if (list.length > MAX_RELATED) {
      this.toast.error(`Możesz polecić najwyżej ${MAX_RELATED} produktów.`);
      return;
    }
    this.f.related = list.map((p) => p.id);
    this.touch();
  }

  // ------------------------------------------------------------------------------------------------ photos

  protected imageUrl(id: string): string | null {
    const i = this.images().find((x) => x.id === id);
    return i ? (i.urls['w1200'] ?? i.urls['w400']) : null;
  }

  protected picked(e: Event, purpose: 'cover' | 'body'): void {
    const el = e.target as HTMLInputElement;
    const file = el.files?.[0];
    el.value = '';
    if (file) void this.upload(file, purpose);
  }

  protected async dropBody(files: File[]): Promise<void> {
    for (const file of files.slice(0, 10)) await this.upload(file, 'body');
  }

  protected async upload(file: File, purpose: 'cover' | 'body'): Promise<void> {
    if (!TYPES.includes(file.type)) {
      this.toast.error('Wybierz zdjęcie JPG lub PNG.');
      return;
    }
    if (file.size > MAX_FILE) {
      this.toast.error('Zdjęcie jest większe niż 10 MB — zmniejsz je i spróbuj ponownie.');
      return;
    }
    this.uploading.set(purpose);
    try {
      const post = await this.ensureSaved();
      if (!post) return;
      const image = await firstValueFrom(this.api.uploadImage(this.ctx.tenantId(), post.id, file));
      this.images.update((list) => [...list, image]);
      if (purpose === 'cover') {
        this.f.coverImageId = image.id;
        this.coverAlt = image.alt ?? '';
        this.touch();
        setTimeout(() => document.getElementById('cover-alt')?.focus());
      } else {
        this.editor()?.insertImage({ id: image.id, alt: '', caption: '', wide: false });
        this.imageIsNew.set(true);
        this.imageForm.set({ id: image.id, alt: '', caption: '' });
      }
    } catch (err) {
      this.toast.error(ApiError.from(err).message);
    } finally {
      this.uploading.set(null);
    }
  }

  /** Photos belong to a saved post: a new one is first saved as a draft (the address bar follows). */
  private async ensureSaved(): Promise<ContentEntry | null> {
    const e = this.current();
    if (e) return e;
    const result = await firstValueFrom(this.api.create(this.ctx.tenantId(), this.input('DRAFT', true)));
    this.saved.set(result);
    this.loadedId = result.id;
    this.location.replaceState(this.router.serializeUrl(this.router.createUrlTree(['/sklep', this.ctx.tenantId(), 'blog', result.id])));
    this.toast.success('Zapisaliśmy szkic wpisu, żeby dodać zdjęcia.');
    // The draft holds what was typed so far; the photo itself is still an unsaved change
    this.changes.markSaved();
    return result;
  }

  protected removeCover(): void {
    this.f.coverImageId = null;
    this.coverAlt = '';
    this.touch();
  }

  protected async saveCoverAlt(): Promise<void> {
    const c = this.cover();
    const post = this.current();
    const alt = this.coverAlt.trim();
    if (!c || !post || alt === (c.alt ?? '')) return;
    try {
      const updated = await firstValueFrom(this.api.describeImage(this.ctx.tenantId(), post.id, c.id, alt));
      this.images.update((list) => list.map((i) => (i.id === updated.id ? updated : i)));
      this.toast.success('Zapisano opis okładki.');
    } catch (err) {
      this.toast.error(ApiError.from(err).message);
    }
  }

  protected readonly imageForm = signal<{ id: string; alt: string; caption: string } | null>(null);
  protected readonly imageIsNew = signal(false);

  protected editImage(image: EmbeddedImage): void {
    this.imageIsNew.set(false);
    this.imageForm.set({ id: image.id, alt: image.alt, caption: image.caption });
  }

  protected applyImage(): void {
    const im = this.imageForm();
    if (!im) return;
    this.editor()?.updateImage(im.id, im.alt.trim(), im.caption.trim());
    this.imageForm.set(null);
  }

  // ------------------------------------------------------------------------------------------------ product cards

  protected openProductDialog(): void {
    this.productDialog.set(true);
    this.searchProducts(this.productQuery());
  }
  protected searchProducts(q: string): void {
    this.productQuery.set(q);
    this.productSearches.next(q.trim());
  }
  protected insertProduct(p: PickedProduct): void {
    this.editor()?.insertProduct(p.id);
    this.productDialog.set(false);
  }
  protected money(minor: number | undefined): string {
    return formatMoney(minor ?? null);
  }

  // ------------------------------------------------------------------------------------------------ saving

  private input(status: ContentStatus, draftOnly = false): ContentInput {
    const e = this.current();
    const title = this.f.title.trim();
    // A draft saved for its first photo keeps following the title until it gets one
    const slug = this.f.slug.trim() || (e && title && !e.publishedAt ? slugify(title) : '') || null;
    return {
      kind: 'POST', title: title || (draftOnly ? 'Wpis bez tytułu' : ''), slug, excerpt: this.f.excerpt.trim() || null, body: this.f.body, status,
      showInFooter: false, seoTitle: this.f.seoTitle.trim() || null, seoDescription: this.f.seoDescription.trim() || null, version: e?.version ?? 0,
      coverImageId: this.f.coverImageId, categoryId: this.f.categoryId || null, authorName: this.f.authorName.trim() || null, tags: this.f.tags,
      relatedProductIds: this.f.related, scheduledAt: status === 'SCHEDULED' ? this.scheduledAt()?.toISOString() ?? null : null,
    };
  }

  protected async save(status: ContentStatus): Promise<void> {
    this.error.set(null);
    this.addTag();
    if (!this.f.title.trim()) {
      this.error.set('Podaj tytuł wpisu.');
      document.getElementById('p-title')?.focus();
      return;
    }
    if (status === 'SCHEDULED' && this.scheduleError()) {
      this.error.set(this.scheduleError());
      return;
    }
    this.saving.set(status);
    const e = this.current();
    try {
      const result = await firstValueFrom(e ? this.api.update(this.ctx.tenantId(), e.id, this.input(status)) : this.api.create(this.ctx.tenantId(), this.input(status)));
      this.saved.set(result);
      this.loadedId = null;
      this.load(result);
      this.toast.success(status === 'PUBLISHED' ? 'Opublikowano wpis.'
        : status === 'SCHEDULED' ? `Zaplanowano: ${this.whenLabel(result.scheduledAt!)}.`
        : e && e.status !== 'DRAFT' ? 'Wpis jest teraz szkicem — zniknął ze sklepu.' : 'Zapisano szkic.');
      if (!e) this.location.replaceState(this.router.serializeUrl(this.router.createUrlTree(['/sklep', this.ctx.tenantId(), 'blog', result.id])));
    } catch (err) {
      this.error.set(ApiError.from(err).message);
    } finally {
      this.saving.set(null);
    }
  }

  protected async remove(): Promise<void> {
    const e = this.current();
    if (!e) return;
    this.deleting.set(true);
    try {
      await firstValueFrom(this.api.delete(this.ctx.tenantId(), e.id));
      this.toast.success('Usunięto wpis.');
      await this.leave(['/sklep', this.ctx.tenantId(), 'blog']);
    } catch (err) {
      this.confirmDelete.set(false);
      this.error.set(ApiError.from(err).message);
    } finally {
      this.deleting.set(false);
    }
  }

  protected async preview(path: string): Promise<void> {
    const tab = window.open('', '_blank');
    try {
      const link = new URL((await firstValueFrom(this.admin.previewLink(this.ctx.tenantId()))).url);
      link.pathname = path;
      if (tab) {
        tab.opener = null;
        tab.location.href = link.toString();
      } else {
        window.location.assign(link.toString());
      }
    } catch (err) {
      tab?.close();
      this.toast.error(ApiError.from(err).message);
    }
  }
}
