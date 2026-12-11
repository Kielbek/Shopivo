import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CatalogApi, Promotion, PromotionInput, PromotionScope, PromotionType, PromotionsApi } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, DialogComponent, EditHeaderComponent, FieldComponent, HasUnsavedChanges,
  LoadingComponent, ToastService, UnsavedBarComponent, formatMoney, icons, moneyInput, parseMoney,
} from '@shopivo/shared-ui';
import { Subject, debounceTime, firstValueFrom, switchMap } from 'rxjs';
import { CategoryTreeSelectComponent } from '../catalog/category-tree';
import { fromWarsaw, timeLeft, toWarsaw } from '../catalog/product-release';
import { StoreContext } from '../store/store-context';
import { ShowInStoreComponent } from '../storefront/show-in-store';
import { OccasionCalendarComponent } from './occasion-calendar';
import { Occasion, nextWindow, occasion } from './occasions';
import { ArtFormat, artDataUrl, downloadArt } from './promo-art';
import { NAME_IDEAS, PERCENT_PICKS, SCOPE_TITLES, artFor, discountLabel, discounted, duration, endPicks, longDate, rangeLabel } from './promotion-helpers';
import { PlanLock } from '../store/plan-lock';

/** A chosen product; {@code value}: its own discount as typed (empty: the promotion's). */
interface Picked { id: string; name: string; priceMinor?: number | null; thumbnailUrl?: string | null; value: string; }

/**
 * Create / edit a timed promotion in three steps on one screen: the discount, which products, and when. A summary
 * on the side shows the result in plain words (with an example price). Once a promotion runs, only its name and end
 * can change — customers already see its prices (and the Omnibus price depends on them).
 */
@Component({
  selector: 'sv-promotion-edit-page',
  imports: [PlanLock, FormsModule, RouterLink, LucideDynamicIcon, CardComponent, BadgeComponent, ButtonComponent, AlertComponent,
    FieldComponent, LoadingComponent, DialogComponent, CategoryTreeSelectComponent, OccasionCalendarComponent, EditHeaderComponent, UnsavedBarComponent,
    ShowInStoreComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <sv-loading class="mt-2" variant="detail" [rows]="5" label="Wczytywanie promocji…" />
    } @else if (loadError(); as e) {
      <sv-alert tone="error" class="mt-6">{{ e }}</sv-alert>
    } @else {
      <sv-plan-lock class="mt-2 block" feature="marketing.tools" />
      <form (ngSubmit)="save()" novalidate>
        <sv-unsaved-bar [dirty]="canWrite && !ended() && dirty()" [saving]="saving()" [label]="isNew() ? 'Niezapisana promocja' : 'Niezapisane zmiany'"
          [saveLabel]="isNew() ? (startNow ? 'Uruchom' : 'Zaplanuj') : 'Zapisz'" (save)="save()" (discard)="discard()" />
        <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'promocje']" parent="Promocje" icon="schedule" [title]="isNew() ? 'Nowa promocja' : (name() || 'Promocja')">
          @if (saved(); as s) {
            <sv-badge edit-badge [tone]="s.status === 'ACTIVE' ? 'success' : s.status === 'SCHEDULED' ? 'info' : 'neutral'">
              {{ s.status === 'ACTIVE' ? 'Trwa' : s.status === 'SCHEDULED' ? 'Zaplanowana' : 'Zakończona' }}</sv-badge>
          }
          @if (canWrite) {
            <ng-container edit-actions>
              @if (saved()?.status === 'ACTIVE') {
                <button sv-button type="button" variant="secondary" size="sm" (click)="confirmEnd.set(true)"><svg [lucideIcon]="icons.close" />Zakończ teraz</button>
              }
              @if (saved()?.deletable) {
                <button sv-button type="button" variant="secondary" size="sm" (click)="confirmDelete.set(true)"><svg [lucideIcon]="icons.trash" />Usuń</button>
              }
              @if (ended() || saved()) {
                <button sv-button type="button" variant="secondary" size="sm" (click)="copy()"><svg [lucideIcon]="icons.copy" />Utwórz podobną</button>
              }
            </ng-container>
          }
        </sv-edit-header>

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
                <div>
                  <p class="mb-2 text-[13px] font-medium text-ink">Okazja <span class="font-normal text-ink-muted">(opcjonalnie)</span></p>
                  @if (occ(); as o) {
                    <div class="flex items-center gap-3 rounded-[12px] border border-line p-2">
                      <img [src]="occArt()" alt="" class="aspect-[1200/628] w-24 shrink-0 rounded-[8px]" />
                      <div class="min-w-0 flex-1">
                        <p class="truncate text-[13.5px] font-semibold text-ink">{{ o.name }}</p>
                        <p class="text-[12px] leading-snug text-ink-muted">{{ o.pitch }}</p>
                      </div>
                      @if (canWrite && !ended()) {
                        <button sv-button type="button" size="sm" variant="secondary" (click)="choosing.set(true)">Zmień</button>
                        <button sv-button type="button" size="icon" variant="ghost" aria-label="Bez okazji" title="Bez okazji" (click)="occasionKey.set(null)">
                          <svg [lucideIcon]="icons.close" [size]="16" /></button>
                      }
                    </div>
                  } @else {
                    <button type="button" class="flex w-full items-center gap-3 rounded-[12px] border border-dashed border-line px-3 py-2.5 text-left hover:border-ink-muted"
                      (click)="choosing.set(true)">
                      <span class="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-canvas text-ink-soft"><svg [lucideIcon]="icons.calendar" [size]="17" /></span>
                      <span class="min-w-0"><span class="block text-[13px] font-medium text-ink">Wybierz z kalendarza okazji</span>
                        <span class="block text-[12px] text-ink-muted">Black Week, Mikołajki, Dzień Matki… — podpowie termin i doda grafikę.</span></span>
                    </button>
                  }
                </div>

                <sv-field label="Nazwa promocji" for="pr-name" hint="Widać ją w sklepie przy cenie, np. „Black Week · promocja do 1 grudnia”.">
                  <input id="pr-name" name="name" class="sv-input" maxlength="80" required [ngModel]="name()" (ngModelChange)="name.set($event)" placeholder="np. Black Week" />
                </sv-field>
                @if (!name().trim()) {
                  <div class="-mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Podpowiedzi nazwy">
                    @for (n of nameIdeas; track n) {
                      <button type="button" class="rounded-full border border-line px-2.5 py-1 text-[12px] font-medium text-ink-soft hover:border-ink hover:text-ink" (click)="name.set(n)">{{ n }}</button>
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
                  <sv-field class="w-40" [label]="(type() === 'PERCENT' ? 'Rabat (%)' : 'Rabat (zł)') + (scope() === 'PRODUCTS' ? ' domyślny' : '')" for="pr-value" [error]="valueError()">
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
                @if (scope() === 'PRODUCTS') {
                  <p class="-mt-2 text-[12px] leading-snug text-ink-muted">Przy wybranych produktach każdy może mieć własny rabat (np. −5%, −15%, −30%) — ustawisz go w kroku 2.</p>
                }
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
                    <div class="flex flex-wrap items-baseline justify-between gap-2">
                      <p class="text-[12px] font-medium text-ink-soft">W promocji: {{ picked().length }}</p>
                      <p class="text-[12px] text-ink-muted">Puste pole = rabat domyślny ({{ discountText() || '—' }})</p>
                    </div>
                    <ul class="divide-y divide-line rounded-[10px] border border-line" aria-label="Produkty w promocji">
                      @for (p of picked(); track p.id) {
                        <li class="flex flex-wrap items-center gap-3 px-3 py-2 sm:flex-nowrap">
                          <span class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-canvas text-ink-muted">
                            @if (p.thumbnailUrl) {<img [src]="p.thumbnailUrl" alt="" class="size-full object-cover" />} @else {<svg [lucideIcon]="icons.image" [size]="14" />}
                          </span>
                          <span class="min-w-0 flex-1">
                            <span class="block truncate text-[13px] font-medium text-ink">{{ p.name }}</span>
                            @if (p.priceMinor) {
                              <span class="flex flex-wrap gap-x-1.5 text-[12px] tabular-nums text-ink-muted">
                                @if (after(p); as a) {<b class="font-semibold text-ink">{{ money(a) }}</b><del>{{ money(p.priceMinor) }}</del>} @else {<span>{{ money(p.priceMinor) }}</span>}
                              </span>
                            }
                          </span>
                          <label class="relative w-28 shrink-0">
                            <span class="sr-only">Rabat dla: {{ p.name }}</span>
                            <input class="sv-input h-9 pr-9 text-right tabular-nums" inputmode="decimal" [name]="'v-' + p.id" [disabled]="locked()"
                              [class.border-danger]="!!ownError(p)" [attr.aria-invalid]="!!ownError(p)" [title]="ownError(p) ?? ''"
                              [placeholder]="defaultPlaceholder()" [ngModel]="p.value" (ngModelChange)="setOwn(p.id, $event)" />
                            <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-muted">{{ type() === 'PERCENT' ? '%' : 'zł' }}</span>
                          </label>
                          @if (!locked()) {
                            <button type="button" class="shrink-0 rounded-[8px] p-1.5 text-ink-muted hover:bg-hover hover:text-ink" [attr.aria-label]="'Usuń z promocji: ' + p.name" (click)="remove(p.id)">
                              <svg [lucideIcon]="icons.close" [size]="15" /></button>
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
                <div>
                  <p class="truncate text-[14px] font-semibold text-ink">{{ name().trim() || 'Bez nazwy' }}</p>
                  <p class="text-[12.5px] text-ink-soft"><b class="font-semibold tabular-nums text-ink">{{ rangeText() || '—' }}</b> · {{ scopeText() }}</p>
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
            @if (saved(); as s) {
              @if (s.status !== 'ENDED') {<sv-show-in-store kind="PROMOTION" [ref]="s.id" [offer]="pokaz() === '1'" />}
            }
            @if (art(); as a) {
              <sv-card heading="Grafika promocji">
                <img [src]="a" alt="Grafika promocji" class="aspect-[1200/628] w-full rounded-[10px] border border-line" />
                <p class="mt-2 text-[12px] leading-snug text-ink-muted">Tworzy się sama z okazji, rabatu i terminu. Pobierz ją do social mediów albo newslettera.</p>
                <div class="mt-3 flex flex-wrap gap-2">
                  <button sv-button type="button" size="sm" variant="secondary" (click)="download('wide')"><svg [lucideIcon]="icons.download" />Baner 1200×628</button>
                  <button sv-button type="button" size="sm" variant="secondary" (click)="download('square')"><svg [lucideIcon]="icons.download" />Post 1080×1080</button>
                </div>
              </sv-card>
            }
          </aside>
        </div>
      </form>
    }

    <sv-dialog heading="Kalendarz okazji" [width]="760" [open]="choosing()" (closed)="choosing.set(false)">
      <p class="-mt-1 mb-1 text-[13px] text-ink-soft">Wybierz okazję — podpowiemy nazwę, najbliższy termin i dobierzemy grafikę. Wszystko możesz potem zmienić.</p>
      <sv-occasion-calendar mode="pick" [selected]="occasionKey()" (picked)="applyOccasion($event)" />
    </sv-dialog>
    <sv-dialog heading="Zakończyć promocję teraz?" [open]="confirmEnd()" (closed)="confirmEnd.set(false)">
      Ceny od razu wrócą do zwykłych. Tej promocji nie da się wznowić — możesz utworzyć nową.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="confirmEnd.set(false)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="end()">Zakończ promocję</button>
      </ng-container>
    </sv-dialog>
    <sv-dialog heading="Usunąć promocję?" [open]="confirmDelete()" (closed)="confirmDelete.set(false)">
      Promocja „{{ name() }}” zostanie usunięta.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="confirmDelete.set(false)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="remove_()">Usuń</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class PromotionEditPage implements OnInit, HasUnsavedChanges {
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
  /** `?okazja=<key>`: a new promotion for an occasion of the calendar. */
  readonly okazja = input<string>();
  /** `?pokaz=1`: just created — ask whether to show its banner in the store. */
  readonly pokaz = input<string>();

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
  protected readonly choosing = signal(false);
  protected readonly occasionKey = signal<string | null>(null);
  protected readonly saved = signal<Promotion | null>(null);

  protected readonly name = signal('');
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
  protected readonly defaultPlaceholder = computed(() => {
    const v = this.value();
    return v === null || Number.isNaN(v) ? '' : this.type() === 'PERCENT' ? String(v) : moneyInput(v);
  });
  /** Discounts actually given: the default, or each chosen product's own. */
  private readonly values = computed<number[]>(() => {
    const v = this.value();
    if (v === null || Number.isNaN(v) || this.valueError()) return [];
    if (this.scope() !== 'PRODUCTS' || !this.picked().length) return [v];
    return this.picked().map((p) => this.own(p) ?? v).filter((x) => !Number.isNaN(x));
  });
  protected readonly rangeText = computed(() => {
    const vs = this.values();
    return vs.length ? rangeLabel(this.type(), Math.min(...vs), Math.max(...vs)) : '';
  });
  protected readonly occ = computed(() => occasion(this.occasionKey()));
  protected readonly occArt = computed(() => {
    const o = this.occ();
    return o ? artDataUrl({ style: o.art, discount: this.discountText() || `−${o.percent}%` }) : '';
  });
  protected readonly art = computed(() => {
    const vs = this.values();
    if (!vs.length) return '';
    const start = this.startMs() ?? 0;
    const end = fromWarsaw(this.endDate(), this.endTime())?.getTime() ?? 0;
    return artDataUrl(artFor({ occasion: this.occasionKey(), type: this.type(), valueMin: Math.min(...vs), valueMax: Math.max(...vs),
      startsAt: start, endsAt: end > start ? end : 0 }, this.ctx.membership()?.name));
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
    const after = discounted(this.type(), (withPrice && this.own(withPrice)) || v, before);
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
        this.results.set(page.items.map((r) => ({ id: r.id, name: r.name, priceMinor: r.minPriceMinor, thumbnailUrl: r.thumbnailUrl, value: '' })));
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
    // A blank promotion is not "changed" yet; one started from the calendar or a copy is
    this.initial.set(this.snapshot());
    const source = this.z();
    if (source) void this.copyFrom(source);
    const o = occasion(this.okazja());
    if (o && !source) this.applyOccasion(o);
  }

  /** Occasion chosen: its name (unless the merchant typed one), next dates and typical discount for a new promotion. */
  protected applyOccasion(o: Occasion): void {
    const previous = occasion(this.occasionKey());
    this.occasionKey.set(o.key);
    this.choosing.set(false);
    const n = this.name();
    if (!n.trim() || n === previous?.name || NAME_IDEAS.includes(n)) this.name.set(o.name);
    if (this.locked()) return;
    if (this.isNew() && this.type() === 'PERCENT' && (!previous || this.valueText() === String(previous.percent) || this.valueText() === '20')) {
      this.valueText.set(String(o.percent));
    }
    const w = nextWindow(o);
    if (!w) return;
    if (w.startsAt <= Date.now() + 60_000) {
      this.setStartNow(true);
    } else {
      this.setStartNow(false);
      this.startDate.set(w.window.startDate);
      this.startTime.set(w.window.startTime);
    }
    this.endDate.set(w.window.endDate);
    this.endTime.set(w.window.endTime);
  }

  private toPicked(p: Promotion): Picked[] {
    return p.products.map((x) => ({ id: x.id, name: x.name, priceMinor: x.priceMinor, thumbnailUrl: x.thumbnailUrl,
      value: x.value === null ? '' : p.type === 'PERCENT' ? String(x.value) : moneyInput(x.value) }));
  }

  /** A product's own discount (undefined: the default; NaN: not a valid value). */
  protected own(p: Picked): number | undefined {
    const t = p.value.trim();
    if (!t) return undefined;
    if (this.type() === 'PERCENT') {
      const n = /^\d{1,2}$/.test(t) ? Number(t) : NaN;
      return n >= 1 && n <= 90 ? n : NaN;
    }
    const m = parseMoney(t);
    return m === undefined || m === null || m < 1 ? NaN : m;
  }

  protected ownError(p: Picked): string | null {
    return Number.isNaN(this.own(p)) ? (this.type() === 'PERCENT' ? 'Od 1 do 90%.' : 'Podaj kwotę, np. 30,00.') : null;
  }

  protected after(p: Picked): number | null {
    const v = this.own(p) ?? this.value();
    if (!p.priceMinor || v === null || v === undefined || Number.isNaN(v)) return null;
    const a = discounted(this.type(), v, p.priceMinor);
    return a < p.priceMinor ? a : null;
  }

  protected setOwn(id: string, value: string): void {
    this.picked.set(this.picked().map((p) => (p.id === id ? { ...p, value } : p)));
  }

  protected async download(format: ArtFormat): Promise<void> {
    const vs = this.values();
    if (!vs.length) return;
    const start = this.startMs() ?? 0;
    const end = fromWarsaw(this.endDate(), this.endTime())?.getTime() ?? 0;
    const input = artFor({ occasion: this.occasionKey(), type: this.type(), valueMin: Math.min(...vs), valueMax: Math.max(...vs),
      startsAt: start, endsAt: end > start ? end : 0 }, this.ctx.membership()?.name);
    const slug = (this.name().trim() || 'promocja').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'promocja';
    try {
      await downloadArt(input, format, `${slug}-${format === 'wide' ? '1200x628' : '1080x1080'}.png`);
    } catch {
      this.toast.error('Nie udało się przygotować grafiki. Spróbuj ponownie.');
    }
  }

  private async copyFrom(id: string): Promise<void> {
    try {
      const p = await firstValueFrom(this.api.get(this.ctx.tenantId(), id));
      this.name.set(p.name);
      this.type.set(p.type);
      this.valueText.set(p.type === 'PERCENT' ? String(p.value) : moneyInput(p.value));
      this.scope.set(p.scope);
      this.categoryIds.set(p.categories.map((c) => c.id));
      this.picked.set(this.toPicked(p));
      this.occasionKey.set(p.occasion);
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
    this.name.set(p.name);
    this.type.set(p.type);
    this.valueText.set(p.type === 'PERCENT' ? String(p.value) : moneyInput(p.value));
    this.scope.set(p.scope);
    this.categoryIds.set(p.categories.map((c) => c.id));
    this.picked.set(this.toPicked(p));
    this.occasionKey.set(p.occasion);
    const start = toWarsaw(p.startsAt);
    this.startDate.set(start.date);
    this.startTime.set(start.time);
    this.setStartNow(false);
    const end = toWarsaw(p.endsAt);
    this.endDate.set(end.date);
    this.endTime.set(end.time);
    this.initial.set(this.snapshot());
  }

  /** Everything the form holds, to tell whether anything changed. */
  private readonly snapshot = computed(() => JSON.stringify([this.name(), this.type(), this.valueText(), this.scope(), this.categoryIds(),
    this.picked().map((p) => [p.id, p.value]), this.startNowSig(), this.startDate(), this.startTime(), this.endDate(), this.endTime(), this.occasionKey()]));
  private readonly initial = signal('');
  protected readonly dirty = computed(() => this.snapshot() !== this.initial());
  /** Set right before leaving on purpose (saved, deleted, discarded). */
  private leaving = false;

  hasUnsavedChanges(): boolean {
    return this.canWrite && !this.ended() && !this.leaving && this.dirty();
  }

  protected discard(): void {
    const s = this.saved();
    if (s) this.fill(s);
    else this.leave(['/sklep', this.ctx.tenantId(), 'promocje']);
  }

  private leave(path: unknown[], extras?: { queryParams: Record<string, string> }): void {
    this.leaving = true;
    void this.router.navigate(path, extras).then((ok) => { if (!ok) this.leaving = false; });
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

  protected money(minor: number | null | undefined): string {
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
    if (!this.name().trim()) { this.error.set('Podaj nazwę promocji.'); return null; }
    if (v === null || Number.isNaN(v) || this.valueError()) { this.error.set('Podaj poprawny rabat.'); return null; }
    if (this.scope() === 'CATEGORIES' && !this.categoryIds().length) { this.error.set('Wybierz kategorie objęte promocją.'); return null; }
    if (this.scope() === 'PRODUCTS' && !this.picked().length) { this.error.set('Dodaj produkty do promocji.'); return null; }
    const productValues: Record<string, number> = {};
    if (this.scope() === 'PRODUCTS') {
      for (const p of this.picked()) {
        const own = this.own(p);
        if (own === undefined) continue;
        if (Number.isNaN(own)) { this.error.set(`Popraw rabat produktu „${p.name}”.`); return null; }
        productValues[p.id] = own;
      }
    }
    const w = this.window();
    if ('problem' in w && w.problem) { this.error.set(w.problem); return null; }
    return {
      name: this.name().trim(), type: this.type(), value: v, scope: this.scope(),
      productIds: this.scope() === 'PRODUCTS' ? this.picked().map((p) => p.id) : [],
      categoryIds: this.scope() === 'CATEGORIES' ? this.categoryIds() : [],
      startsAt: this.startNow ? null : `${this.startDate()}T${this.startTime()}`,
      endsAt: `${this.endDate()}T${this.endTime()}`,
      version: this.saved()?.version,
      productValues, occasion: this.occasionKey(),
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
      // A new promotion opens with the question whether to show its banner in the store
      else this.leave(['/sklep', this.ctx.tenantId(), 'promocje', p.id], { queryParams: { pokaz: '1' } });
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
      this.leave(['/sklep', this.ctx.tenantId(), 'promocje']);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.confirmDelete.set(false);
    } finally {
      this.busy.set(false);
    }
  }
}
