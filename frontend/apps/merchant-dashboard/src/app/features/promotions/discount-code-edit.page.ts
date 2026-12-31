import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  ApiError, CatalogApi, DiscountCode, DiscountCodeInput, DiscountCodesApi, DiscountKind, DiscountMethod, DiscountScope, DiscountValueType,
} from '@shopivo/api-client';
import { AlertComponent, BadgeComponent, ButtonComponent, DialogComponent, HasUnsavedChanges, LoadingComponent, ToastService, UnsavedBarComponent, icons, moneyInput, parseMoney, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { CategoryTreeSelectComponent } from '../catalog/category-tree';
import { fromWarsaw, toWarsaw } from '../catalog/product-release';
import { StoreContext } from '../store/store-context';
import { CODE_PATTERN, CODE_STATUS, KINDS, details, discountLabel, generateCode, normalizeCode } from './discount-helpers';
import { PickedProduct, ProductPickerComponent } from './product-picker';
import { PlanLock } from '../store/plan-lock';
import { DiscountPrintDialog } from './discount-print';
import { DiscountUniqueDialog } from './discount-unique';
import { StoresApi } from '@shopivo/api-client';
import { catchError, of } from 'rxjs';

const KIND_VALUES: DiscountKind[] = ['PRODUCTS', 'ORDER', 'BUY_X_GET_Y', 'FREE_SHIPPING'];
type Minimum = 'NONE' | 'AMOUNT' | 'QUANTITY';
type GetValue = 'PERCENT' | 'AMOUNT' | 'FREE';

/**
 * One discount, laid out as a quiet form: section titles above plain cards, the options that matter for the chosen
 * kind, and a summary on the side that reads like the customer will see it. A bar at the top appears as soon as
 * something changed ("Niezapisany rabat — Odrzuć / Zapisz").
 */
@Component({
  selector: 'sv-discount-code-edit-page',
  imports: [PlanLock, FormsModule, RouterLink, LucideDynamicIcon, BadgeComponent, ButtonComponent, AlertComponent, LoadingComponent, DialogComponent,
    CategoryTreeSelectComponent, ProductPickerComponent, UnsavedBarComponent, DiscountPrintDialog, DiscountUniqueDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .sec { margin-top: 28px; }
    .sec > h2 { margin: 0 0 8px; font-size: 14px; font-weight: 600; color: var(--color-ink); }
    .crd { border-radius: var(--radius-card); background: var(--color-card); box-shadow: var(--shadow-card); padding: 16px; font-size: 13px; color: var(--color-ink); }
    .lbl { display: block; margin-bottom: 6px; font-size: 13px; font-weight: 500; color: var(--color-ink); }
    .hlp { margin-top: 6px; font-size: 12px; color: var(--color-ink-muted); }
    .opt { display: flex; align-items: center; gap: 10px; padding: 5px 0; cursor: pointer; }
    .sub { margin: 4px 0 6px 26px; }
    .seg { display: inline-flex; padding: 2px; border-radius: 8px; background: var(--color-canvas); }
    .seg label { padding: 5px 12px; border-radius: 6px; font-size: 13px; font-weight: 500; color: var(--color-ink-soft); cursor: pointer; }
    .seg label.on { background: var(--color-card); color: var(--color-ink); box-shadow: 0 1px 2px #0000001f; }
    .in { height: 34px; font-size: 13px; }
    input[type='radio'] { width: 15px; height: 15px; accent-color: var(--color-ink); }
    .divider { margin: 16px -16px; border-top: 1px solid var(--color-line); }
    .side h3 { margin: 0 0 6px; font-size: 13px; font-weight: 600; color: var(--color-ink); }
    .side { border-radius: var(--radius-card); background: var(--color-card); box-shadow: var(--shadow-card); padding: 4px 16px; }
    .side section { padding: 14px 0; border-bottom: 1px solid var(--color-line); }
    .side section:last-child { border-bottom: 0; }
  `,
  template: `
    @if (loading()) {
      <sv-loading class="mt-2" variant="detail" [rows]="5" label="Wczytywanie rabatu…" />
    } @else if (loadError(); as e) {
      <sv-alert tone="error" class="mt-6">{{ e }}</sv-alert>
    } @else {
      <sv-plan-lock class="mt-2 block" feature="marketing.tools" />
      <sv-unsaved-bar [dirty]="canWrite && dirty()" [saving]="saving()" [label]="isNew() ? 'Niezapisany rabat' : 'Niezapisane zmiany'" (save)="save()" (discard)="discard()" />

      <nav class="flex items-center gap-2 text-[13px] text-ink-muted" aria-label="Okruszki">
        <a [routerLink]="['/sklep', ctx.tenantId(), 'promocje', 'kody']" class="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-line bg-card text-ink transition-colors hover:bg-hover" aria-label="Wróć do rabatów">
          <svg [lucideIcon]="icons.chevronLeft" [size]="15" /></a>
        <svg [lucideIcon]="icons[kindInfo().icon]" [size]="14" />
        <a [routerLink]="['/sklep', ctx.tenantId(), 'promocje', 'kody']" class="hover:text-ink">Rabaty</a>
        <span aria-hidden="true">/</span><span class="text-ink">{{ isNew() ? 'Utwórz rabat' : (saved()?.code ?? saved()?.title) }}</span>
      </nav>

      <form (ngSubmit)="save()" novalidate class="mx-auto mt-5 grid max-w-[1080px] gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <fieldset class="min-w-0" [disabled]="!canWrite">
          <div class="flex flex-wrap items-center gap-3">
            <h1 class="text-[22px] font-semibold tracking-[-0.01em] text-ink">{{ isNew() ? 'Utwórz rabat' : (saved()?.code ?? saved()?.title) }}</h1>
            @if (saved(); as s) {<sv-badge [tone]="statusInfo[s.status].tone">{{ statusInfo[s.status].label }}</sv-badge>}
          </div>
          @if (error(); as e) {<sv-alert tone="error" class="mt-4">{{ e }}</sv-alert>}

          <div class="sec">
            <h2>{{ kindInfo().title }}</h2>
            <div class="crd">
              <span class="lbl" id="dc-method">Metoda</span>
              <div class="seg" role="radiogroup" aria-labelledby="dc-method">
                @for (m of methods; track m.id) {
                  <label [class.on]="method() === m.id"><input type="radio" class="sr-only" name="method" [value]="m.id" [ngModel]="method()" (ngModelChange)="method.set($event)" />{{ m.label }}</label>
                }
              </div>
              @if (method() === 'CODE') {
                <div class="mt-4 flex items-baseline justify-between"><label class="lbl" for="dc-code">Kod rabatowy</label>
                  <button type="button" class="text-[13px] text-primary-strong hover:underline" (click)="code.set(generate())">Generuj losowy kod</button></div>
                <input id="dc-code" name="code" class="sv-input in font-mono uppercase" maxlength="40" autocomplete="off" spellcheck="false"
                  [ngModel]="code()" (ngModelChange)="code.set($event)" (blur)="code.set(normalize(code()))" />
                <p class="hlp" [class.!text-danger-ink]="!!codeError()">{{ codeError() ?? 'Klienci muszą wprowadzić ten kod przy kasie.' }}</p>
              } @else {
                <label class="lbl mt-4" for="dc-title">Tytuł</label>
                <input id="dc-title" name="title" class="sv-input in" maxlength="80" [ngModel]="title()" (ngModelChange)="title.set($event)" placeholder="np. Darmowa dostawa od 200 zł" />
                <p class="hlp">Klienci zobaczą ten tytuł w koszyku i przy kasie. Rabat nalicza się sam, gdy koszyk spełnia warunki.</p>
              }
            </div>
          </div>

          @if (kind() === 'PRODUCTS' || kind() === 'ORDER') {
            <div class="sec">
              <h2>Wartość rabatu</h2>
              <div class="crd">
                <div class="flex flex-wrap gap-2">
                  <select name="value-type" class="sv-input in w-44" aria-label="Rodzaj wartości" [ngModel]="valueType()" (ngModelChange)="setValueType($event)">
                    <option value="PERCENT">Procent</option><option value="AMOUNT">Stała kwota</option>
                  </select>
                  <div class="relative w-36">
                    <input name="value" class="sv-input in pr-9 tabular-nums" inputmode="decimal" data-decimals="2" aria-label="Wartość rabatu" [ngModel]="valueText()" (ngModelChange)="valueText.set($event)" />
                    <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-muted">{{ valueType() === 'PERCENT' ? '%' : 'zł' }}</span>
                  </div>
                </div>
                @if (valueError(); as e) {<p class="hlp !text-danger-ink">{{ e }}</p>}
                @if (kind() === 'PRODUCTS') {
                  <div class="divider"></div>
                  <span class="lbl">Dotyczy</span>
                  @for (s of scopes; track s.id) {
                    <label class="opt"><input type="radio" name="scope" [value]="s.id" [ngModel]="scope()" (ngModelChange)="scope.set($event)" />{{ s.label }}</label>
                  }
                  @if (scope() === 'CATEGORIES') {<div class="-mx-4 mt-2"><sv-category-tree-select [categories]="categories.value() ?? []" [value]="categoryIds()" (valueChange)="categoryIds.set($event)" /></div>}
                  @if (scope() === 'PRODUCTS') {<div class="mt-2"><sv-product-picker [(value)]="products" label="Wyszukaj produkty" /></div>}
                  @if (valueType() === 'AMOUNT') {<p class="hlp">Kwota odejmowana od ceny każdej sztuki (nie poniżej zera).</p>}
                } @else if (valueType() === 'AMOUNT') {
                  <p class="hlp">Odejmowana raz od wartości produktów w zamówieniu.</p>
                }
              </div>
            </div>
          }

          @if (kind() === 'BUY_X_GET_Y') {
            <div class="sec">
              <h2>Wartość rabatu</h2>
              <div class="crd">
                <span class="lbl">Klient kupuje</span>
                <label class="opt"><input type="radio" name="buy-mode" value="QUANTITY" [ngModel]="buyMode()" (ngModelChange)="buyMode.set($event)" />Minimalna liczba pozycji</label>
                <label class="opt"><input type="radio" name="buy-mode" value="AMOUNT" [ngModel]="buyMode()" (ngModelChange)="buyMode.set($event)" />Minimalna kwota zakupu</label>
                <div class="mt-3 grid gap-3 sm:grid-cols-[140px_minmax(0,1fr)]">
                  <div><label class="lbl" for="dc-buy">{{ buyMode() === 'QUANTITY' ? 'Ilość' : 'Kwota' }}</label>
                    @if (buyMode() === 'QUANTITY') {
                      <input id="dc-buy" name="buy" type="number" min="1" max="50" class="sv-input in tabular-nums" [ngModel]="buy()" (ngModelChange)="buy.set(num($event))" />
                    } @else {
                      <div class="relative"><input id="dc-buy" name="buy-amount" class="sv-input in pr-9 tabular-nums" inputmode="decimal" [ngModel]="buyAmountText()" (ngModelChange)="buyAmountText.set($event)" />
                        <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-muted">zł</span></div>
                    }
                  </div>
                  <div><label class="lbl" for="dc-buy-scope">Dowolne pozycje z</label>
                    <select id="dc-buy-scope" name="buy-scope" class="sv-input in" [ngModel]="scope()" (ngModelChange)="scope.set($event)">
                      @for (s of scopes; track s.id) {<option [value]="s.id">{{ s.label }}</option>}
                    </select></div>
                </div>
                @if (scope() === 'CATEGORIES') {<div class="-mx-4 mt-2"><sv-category-tree-select [categories]="categories.value() ?? []" [value]="categoryIds()" (valueChange)="categoryIds.set($event)" /></div>}
                @if (scope() === 'PRODUCTS') {<div class="mt-3"><sv-product-picker [(value)]="products" label="Wyszukaj produkty, które klient kupuje" /></div>}

                <div class="divider"></div>
                <span class="lbl">Klient otrzymuje</span>
                <p class="hlp !mt-0 mb-3">Klienci muszą dodać do koszyka określoną poniżej liczbę pozycji.</p>
                <div class="grid gap-3 sm:grid-cols-[140px_minmax(0,1fr)]">
                  <div><label class="lbl" for="dc-get">Ilość</label>
                    <input id="dc-get" name="get" type="number" min="1" max="50" class="sv-input in tabular-nums" [ngModel]="get()" (ngModelChange)="get.set(num($event))" /></div>
                  <div><label class="lbl" for="dc-get-scope">Dowolne pozycje z</label>
                    <select id="dc-get-scope" name="get-scope" class="sv-input in" [ngModel]="getScope()" (ngModelChange)="getScope.set($event)">
                      @for (s of scopes; track s.id) {<option [value]="s.id">{{ s.label }}</option>}
                    </select></div>
                </div>
                @if (getScope() === 'CATEGORIES') {<div class="-mx-4 mt-2"><sv-category-tree-select [categories]="categories.value() ?? []" [value]="getCategoryIds()" (valueChange)="getCategoryIds.set($event)" /></div>}
                @if (getScope() === 'PRODUCTS') {<div class="mt-3"><sv-product-picker [(value)]="getProducts" label="Wyszukaj produkty, które klient otrzymuje" /></div>}

                <span class="lbl mt-4">Z rabatem</span>
                <label class="opt"><input type="radio" name="get-value" value="PERCENT" [ngModel]="getValue()" (ngModelChange)="setGetValue($event)" />Procent</label>
                @if (getValue() === 'PERCENT') {
                  <div class="sub relative w-32"><input name="get-percent" class="sv-input in pr-8 tabular-nums" inputmode="numeric" aria-label="Procent rabatu" [ngModel]="valueText()" (ngModelChange)="valueText.set($event)" />
                    <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-muted">%</span></div>
                }
                <label class="opt"><input type="radio" name="get-value" value="AMOUNT" [ngModel]="getValue()" (ngModelChange)="setGetValue($event)" />Kwota zniżki od sztuki</label>
                @if (getValue() === 'AMOUNT') {
                  <div class="sub relative w-32"><input name="get-amount" class="sv-input in pr-8 tabular-nums" inputmode="decimal" aria-label="Kwota zniżki od sztuki" [ngModel]="valueText()" (ngModelChange)="valueText.set($event)" />
                    <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-muted">zł</span></div>
                }
                <label class="opt"><input type="radio" name="get-value" value="FREE" [ngModel]="getValue()" (ngModelChange)="setGetValue($event)" />Za darmo</label>
                @if (valueError(); as e) {<p class="hlp !text-danger-ink">{{ e }}</p>}
                <div class="divider"></div>
                <label class="opt"><input type="checkbox" class="sv-checkbox" name="max-on" [ngModel]="maxPerOrder() !== null" (ngModelChange)="maxPerOrder.set($event ? 1 : null)" />Ustaw maksymalną liczbę użyć na zamówienie</label>
                @if (maxPerOrder() !== null) {
                  <input name="max-per-order" type="number" min="1" max="100" class="sub sv-input in w-28 tabular-nums" aria-label="Maksymalna liczba użyć na zamówienie" [ngModel]="maxPerOrder()" (ngModelChange)="maxPerOrder.set(num($event))" />
                }
              </div>
            </div>
          }

          @if (kind() === 'FREE_SHIPPING') {
            <div class="sec">
              <h2>Stawki wysyłki</h2>
              <div class="crd">
                <label class="opt"><input type="checkbox" class="sv-checkbox" name="ship-max-on" [ngModel]="shipMaxOn()" (ngModelChange)="shipMaxOn.set($event)" />Wyklucz stawki wysyłki powyżej określonej kwoty</label>
                @if (shipMaxOn()) {
                  <div class="sub relative w-36"><input name="ship-max" class="sv-input in pr-9 tabular-nums" inputmode="decimal" aria-label="Maksymalna stawka wysyłki" [ngModel]="shipMaxText()" (ngModelChange)="shipMaxText.set($event)" />
                    <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-muted">zł</span></div>
                  <p class="hlp sub">Np. 20 zł — darmowy będzie paczkomat i kurier, ale nie dostawa ekspresowa za 39 zł.</p>
                }
              </div>
            </div>
          }

          @if (kind() !== 'BUY_X_GET_Y') {
            <div class="sec">
              <h2>Minimalne wymagania dotyczące zakupu</h2>
              <div class="crd">
                <label class="opt"><input type="radio" name="minimum" value="NONE" [ngModel]="minimum()" (ngModelChange)="minimum.set($event)" />Brak minimalnych wymagań</label>
                <label class="opt"><input type="radio" name="minimum" value="AMOUNT" [ngModel]="minimum()" (ngModelChange)="minimum.set($event)" />Minimalna kwota zakupu (zł)</label>
                @if (minimum() === 'AMOUNT') {
                  <div class="sub relative w-36"><input name="min-amount" class="sv-input in pr-9 tabular-nums" inputmode="decimal" aria-label="Minimalna kwota zakupu" [ngModel]="minText()" (ngModelChange)="minText.set($event)" />
                    <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-muted">zł</span></div>
                  <p class="hlp sub">Liczy się wartość produktów, bez dostawy.</p>
                }
                <label class="opt"><input type="radio" name="minimum" value="QUANTITY" [ngModel]="minimum()" (ngModelChange)="minimum.set($event)" />Minimalna liczba pozycji</label>
                @if (minimum() === 'QUANTITY') {
                  <input name="min-qty" type="number" min="1" class="sub sv-input in w-28 tabular-nums" aria-label="Minimalna liczba pozycji" [ngModel]="minQuantity()" (ngModelChange)="minQuantity.set(num($event))" />
                }
              </div>
            </div>
          }

          <div class="sec">
            <h2>Maksymalna liczba wykorzystań rabatu</h2>
            <div class="crd">
              <label class="opt"><input type="checkbox" class="sv-checkbox" name="limit-on" [ngModel]="limit() !== null" (ngModelChange)="limit.set($event ? 100 : null)" />Ogranicz łączną liczbę wykorzystań tego rabatu</label>
              @if (limit() !== null) {
                <input name="limit" type="number" min="1" class="sub sv-input in w-28 tabular-nums" aria-label="Łączna liczba wykorzystań" [ngModel]="limit()" (ngModelChange)="limit.set(num($event))" />
              }
              <label class="opt"><input type="checkbox" class="sv-checkbox" name="once" [ngModel]="once()" (ngModelChange)="once.set($event)" />Ogranicz do jednego wykorzystania na klienta</label>
            </div>
          </div>

          <div class="sec">
            <h2>Kombinacje</h2>
            <div class="crd">
              <p>Ten rabat nie łączy się z innymi kodami ani rabatami automatycznymi — w koszyku działa jeden: wpisany kod albo najkorzystniejszy rabat automatyczny.</p>
              @if (kind() !== 'FREE_SHIPPING') {
                <label class="opt mt-2"><input type="checkbox" class="sv-checkbox" name="combine-sale" [ngModel]="!excludeSale()" (ngModelChange)="excludeSale.set(!$event)" />Łącz z promocjami czasowymi (obejmuj produkty już przecenione)</label>
              }
            </div>
          </div>

          <div class="sec">
            <h2>Harmonogram</h2>
            <div class="crd">
              <div class="flex flex-wrap items-center gap-2">
                <div class="flex items-center gap-2"><span class="text-[12px] text-ink-muted">Od</span>
                  <input name="start-date" type="date" class="sv-input in w-40" aria-label="Data rozpoczęcia" [ngModel]="startDate()" (ngModelChange)="startDate.set($event)" />
                  <input name="start-time" type="time" step="60" class="sv-input in w-28" aria-label="Godzina rozpoczęcia" [ngModel]="startTime()" (ngModelChange)="startTime.set($event)" /></div>
                @if (endOn()) {
                  <div class="flex items-center gap-2"><span class="text-[12px] text-ink-muted">do</span>
                    <input name="end-date" type="date" class="sv-input in w-40" aria-label="Data zakończenia" [ngModel]="endDate()" (ngModelChange)="endDate.set($event)" />
                    <input name="end-time" type="time" step="60" class="sv-input in w-28" aria-label="Godzina zakończenia" [ngModel]="endTime()" (ngModelChange)="endTime.set($event)" />
                    <button type="button" class="rounded-[6px] p-1 text-ink-muted hover:bg-hover hover:text-ink" aria-label="Usuń datę zakończenia" (click)="endOn.set(false)"><svg [lucideIcon]="icons.close" [size]="14" /></button></div>
                } @else {
                  <button type="button" class="inline-flex items-center gap-1 rounded-[8px] bg-canvas px-2.5 py-1.5 text-[12.5px] font-medium text-ink hover:bg-hover" (click)="startEnd()">
                    <svg [lucideIcon]="icons.plus" [size]="13" />Ustaw datę zakończenia</button>
                }
              </div>
              <p class="hlp">Czas polski.</p>
            </div>
          </div>

          @if (!isNew() && canWrite) {
            <div class="mt-8 flex justify-between border-t border-line pt-5">
              <button sv-button type="button" variant="secondary" class="!text-danger-ink" (click)="confirmDelete.set(true)">Usuń rabat</button>
              <button sv-button type="submit" [loading]="saving()">Zapisz</button>
            </div>
          } @else if (canWrite) {
            <div class="mt-8 flex justify-end border-t border-line pt-5"><button sv-button type="submit" [loading]="saving()">Zapisz rabat</button></div>
          }
        </fieldset>

        <aside class="side mt-[52px] min-w-0 text-[13px] lg:sticky lg:top-6 lg:self-start" aria-label="Podsumowanie rabatu">
          <section>
            <p class="font-semibold text-ink">{{ method() === 'CODE' ? (normalize(code()) || 'Brak kodu rabatowego') : (title().trim() || 'Brak tytułu') }}</p>
            <p class="text-ink-muted">{{ method() === 'CODE' ? 'Kod' : 'Rabat automatyczny' }}</p>
          </section>
          <section>
            <h3>Typ</h3>
            <p class="text-ink">{{ kindInfo().title }}</p>
            <p class="mt-1 flex items-center gap-1.5 text-ink-soft"><svg [lucideIcon]="icons[kindInfo().icon]" [size]="14" />{{ kindInfo().target }}</p>
          </section>
          <section>
            <h3>Szczegóły</h3>
            <p class="mb-1.5 font-medium text-ink">{{ preview() }}</p>
            <ul class="list-disc space-y-1 pl-4 text-ink-soft">
              @for (d of summary(); track d) {<li>{{ d }}</li>}
            </ul>
          </section>
          @if (saved(); as s) {
            @if (s.method === 'CODE' && s.code) {
              <section>
                <h3>Udostępnij</h3>
                <p class="mb-2.5 text-[12px] text-ink-muted">Wydrukuj kartę z kodem do paczki albo wyślij link, który sam wpisze kod przy kasie.</p>
                <div class="flex flex-col gap-2">
                  <button sv-button size="sm" variant="secondary" type="button" [block]="true" (click)="printing.set(true)"><svg [lucideIcon]="icons.printer" />Karta do druku</button>
                  @if (storeUrl(); as url) {
                    <button sv-button size="sm" variant="ghost" type="button" [block]="true" (click)="copyLink(url, s.code)"><svg [lucideIcon]="icons.link" />Kopiuj link z kodem</button>
                  }
                </div>
              </section>
              <section>
                <h3>Kody jednorazowe</h3>
                @if (s.uniqueTotal) {
                  <p class="text-ink-soft">{{ s.uniqueTotal }} kodów · {{ s.uniqueUsed }} wykorzystanych</p>
                  <p class="mb-2.5 mt-0.5 text-[12px] text-ink-muted">{{ s.uniqueOnly ? 'Działają tylko kody jednorazowe — ' + s.code + ' jest wyłączony.' : 'Działa też kod ' + s.code + '.' }}</p>
                } @else {
                  <p class="mb-2.5 text-[12px] text-ink-muted">Partia różnych kodów, każdy na jedno zamówienie — np. osobny kod na każdej karcie w paczce.</p>
                }
                <button sv-button size="sm" variant="secondary" type="button" [block]="true" (click)="uniqueOpen.set(true)">{{ s.uniqueTotal ? 'Zarządzaj kodami' : 'Utwórz kody jednorazowe' }}</button>
              </section>
            }
            <section>
              <h3>Wykorzystanie</h3>
              <p class="text-ink-soft">{{ s.usedCount }}{{ s.usageLimit ? ' z ' + s.usageLimit : '' }} {{ s.usedCount === 1 ? 'zamówienie' : 'zamówień' }} (bez anulowanych)</p>
            </section>
          }
          <section>
            <label class="flex cursor-pointer items-center justify-between gap-3">
              <span><span class="block font-semibold text-ink">Aktywny</span><span class="block text-[12px] text-ink-muted">Wyłączony rabat nie działa w sklepie.</span></span>
              <input type="checkbox" role="switch" class="sv-switch" name="active" [disabled]="!canWrite" [ngModel]="active()" (ngModelChange)="active.set($event)" />
            </label>
          </section>
        </aside>
      </form>
    }

    <sv-discount-print [discount]="saved()" [open]="printing()" (closed)="printing.set(false)" />
    <sv-discount-unique [discount]="saved()" [open]="uniqueOpen()" (closed)="uniqueOpen.set(false)" (changed)="refreshSaved()"
      (print)="uniqueOpen.set(false); printing.set(true)" />

    <sv-dialog heading="Usunąć rabat?" [open]="confirmDelete()" (closed)="confirmDelete.set(false)">
      Rabat przestanie działać. Złożone zamówienia zachowają swój rabat i jego nazwę.
      <ng-container dialog-actions>
        <button sv-button size="sm" variant="secondary" type="button" (click)="confirmDelete.set(false)">Anuluj</button>
        <button sv-button size="sm" variant="danger" type="button" [loading]="busy()" (click)="remove()">Usuń</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class DiscountCodeEditPage implements OnInit, HasUnsavedChanges {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(DiscountCodesApi);
  private readonly catalog = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly statusInfo = CODE_STATUS;
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');
  /** Route parameter (absent for a new discount). */
  readonly codeId = input<string>();
  /** `?typ=` from "Wybierz typ rabatu". */
  readonly typ = input<string>();

  protected readonly methods: { id: DiscountMethod; label: string }[] = [{ id: 'CODE', label: 'Kod rabatowy' }, { id: 'AUTOMATIC', label: 'Rabat automatyczny' }];
  protected readonly scopes: { id: DiscountScope; label: string }[] = [
    { id: 'ALL', label: 'Wszystkie produkty' }, { id: 'CATEGORIES', label: 'Określone kategorie' }, { id: 'PRODUCTS', label: 'Określone produkty' },
  ];

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly busy = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly printing = signal(false);
  protected readonly uniqueOpen = signal(false);

  /** Counts and "only single-use codes" after a change in the dialog (the form keeps the merchant's edits). */
  protected async refreshSaved(): Promise<void> {
    const s = this.saved();
    if (!s) return;
    try {
      const fresh = await firstValueFrom(this.api.get(this.ctx.tenantId(), s.id));
      this.saved.set(fresh);
    } catch { /* counts stay until the next load */ }
  }
  private readonly stores = inject(StoresApi);
  private readonly storeConfig = rxResource({ stream: () => this.stores.config().pipe(catchError(() => of(null))) });
  protected readonly storeUrl = computed(() => {
    const host = this.ctx.store()?.primaryHostname;
    return host ? (this.storeConfig.value()?.storefrontUrlTemplate ?? 'https://{host}').replace('{host}', host).replace(/\/+$/, '') : null;
  });

  protected async copyLink(url: string, code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(`${url}/?kod=${encodeURIComponent(code)}`);
      this.toast.success('Skopiowano link — kod wpisze się przy kasie.');
    } catch {
      this.toast.error('Nie udało się skopiować linku.');
    }
  }
  protected readonly saved = signal<DiscountCode | null>(null);

  protected readonly kind = signal<DiscountKind>('ORDER');
  protected readonly method = signal<DiscountMethod>('CODE');
  protected readonly code = signal('');
  protected readonly title = signal('');
  protected readonly valueType = signal<DiscountValueType>('PERCENT');
  protected readonly valueText = signal('10');
  protected readonly scope = signal<DiscountScope>('ALL');
  protected readonly categoryIds = signal<string[]>([]);
  protected readonly products = signal<PickedProduct[]>([]);
  protected readonly buyMode = signal<'QUANTITY' | 'AMOUNT'>('QUANTITY');
  protected readonly buy = signal<number | null>(2);
  protected readonly buyAmountText = signal('');
  protected readonly get = signal<number | null>(1);
  protected readonly getScope = signal<DiscountScope>('ALL');
  protected readonly getCategoryIds = signal<string[]>([]);
  protected readonly getProducts = signal<PickedProduct[]>([]);
  protected readonly getValue = signal<GetValue>('FREE');
  protected readonly maxPerOrder = signal<number | null>(null);
  protected readonly shipMaxOn = signal(false);
  protected readonly shipMaxText = signal('');
  protected readonly minimum = signal<Minimum>('NONE');
  protected readonly minText = signal('');
  protected readonly minQuantity = signal<number | null>(2);
  protected readonly limit = signal<number | null>(null);
  protected readonly once = signal(false);
  protected readonly excludeSale = signal(false);
  protected readonly startDate = signal('');
  protected readonly startTime = signal('');
  protected readonly endOn = signal(false);
  protected readonly endDate = signal('');
  protected readonly endTime = signal('23:59');
  protected readonly active = signal(true);
  private readonly initial = signal('');

  protected readonly categories = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.catalog.categories(params) });

  protected readonly isNew = computed(() => !this.codeId());
  protected readonly kindInfo = computed(() => KINDS.find((k) => k.kind === this.kind())!);
  protected readonly codeError = computed(() => {
    const c = this.normalize(this.code());
    return c && !CODE_PATTERN.test(c) ? '3–40 znaków: litery A–Z, cyfry, myślnik lub podkreślenie.' : null;
  });
  /** Value type as the server stores it (buy X get Y "za darmo" = 100%). */
  private readonly effectiveType = computed<DiscountValueType | null>(() => {
    if (this.kind() === 'FREE_SHIPPING') return null;
    if (this.kind() === 'BUY_X_GET_Y') return this.getValue() === 'AMOUNT' ? 'AMOUNT' : 'PERCENT';
    return this.valueType();
  });
  protected readonly value = computed<number>(() => {
    if (this.kind() === 'FREE_SHIPPING') return 0;
    if (this.kind() === 'BUY_X_GET_Y' && this.getValue() === 'FREE') return 100;
    const t = this.valueText().trim();
    if (this.effectiveType() === 'PERCENT') return /^\d{1,3}$/.test(t) ? Number(t) : NaN;
    const m = parseMoney(t);
    return m === undefined || m === null ? NaN : m;
  });
  protected readonly valueError = computed(() => {
    if (this.kind() === 'FREE_SHIPPING' || !this.valueText().trim()) return null;
    const v = this.value();
    if (this.effectiveType() === 'PERCENT') return Number.isNaN(v) || v < 1 || v > 100 ? 'Od 1 do 100%.' : null;
    return Number.isNaN(v) || v < 1 ? 'Podaj kwotę, np. 20,00.' : null;
  });
  protected readonly preview = computed(() => {
    const v = this.value();
    if (this.kind() !== 'FREE_SHIPPING' && (Number.isNaN(v) || this.valueError())) return this.kindInfo().title;
    return discountLabel(this.kind(), this.effectiveType(), v, this.buy(), this.buyMode() === 'AMOUNT' ? (parseMoney(this.buyAmountText()) ?? 0) : null, this.get());
  });
  protected readonly summary = computed(() => details({
    method: this.method(), kind: this.kind(), scope: this.scope(), productCount: this.products().length,
    categoryNames: this.categoryIds().map((id) => this.categories.value()?.find((c) => c.id === id)?.name ?? ''),
    minSubtotalMinor: this.minimum() === 'AMOUNT' ? (parseMoney(this.minText()) ?? null) : null,
    minQuantity: this.minimum() === 'QUANTITY' ? this.minQuantity() : null, excludeSale: this.excludeSale(), usageLimit: this.limit(),
    oncePerCustomer: this.once(), maxPerOrder: this.maxPerOrder(), freeShippingMaxMinor: this.shipMaxOn() ? (parseMoney(this.shipMaxText()) ?? null) : null,
    startsAt: this.startDate() ? fromWarsaw(this.startDate(), this.startTime() || '00:00') : null,
    endsAt: this.endOn() && this.endDate() ? fromWarsaw(this.endDate(), this.endTime() || '23:59') : null,
  }));
  /** Everything the form holds, to tell whether anything changed. */
  private readonly snapshot = computed(() => JSON.stringify([this.kind(), this.method(), this.code(), this.title(), this.valueType(), this.valueText(),
    this.scope(), this.categoryIds(), this.products().map((p) => p.id), this.buyMode(), this.buy(), this.buyAmountText(), this.get(), this.getScope(),
    this.getCategoryIds(), this.getProducts().map((p) => p.id), this.getValue(), this.maxPerOrder(), this.shipMaxOn(), this.shipMaxText(),
    this.minimum(), this.minText(), this.minQuantity(), this.limit(), this.once(), this.excludeSale(), this.startDate(), this.startTime(),
    this.endOn(), this.endDate(), this.endTime(), this.active()]));
  protected readonly dirty = computed(() => this.snapshot() !== this.initial());
  /** Set right before leaving on purpose (saved, deleted, discarded). */
  private leaving = false;

  hasUnsavedChanges(): boolean {
    return this.canWrite && !this.leaving && this.dirty();
  }

  ngOnInit(): void {
    const id = this.codeId();
    if (id) {
      void this.load(id);
      return;
    }
    const kind = KIND_VALUES.find((k) => k === this.typ()) ?? 'ORDER';
    this.kind.set(kind);
    const now = toWarsaw(new Date());
    this.startDate.set(now.date);
    this.startTime.set(now.time);
    this.initial.set(this.snapshot());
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
    this.method.set(c.method);
    this.code.set(c.code ?? '');
    this.title.set(c.title ?? '');
    this.valueType.set(c.valueType ?? 'PERCENT');
    this.valueText.set(c.valueType === 'AMOUNT' ? moneyInput(c.value) : String(c.value || ''));
    this.scope.set(c.scope);
    this.categoryIds.set(c.categories.map((x) => x.id));
    this.products.set(c.products.map((x) => ({ id: x.id, name: x.name })));
    this.buyMode.set(c.buyAmountMinor != null ? 'AMOUNT' : 'QUANTITY');
    this.buy.set(c.buyQuantity ?? 2);
    this.buyAmountText.set(c.buyAmountMinor != null ? moneyInput(c.buyAmountMinor) : '');
    this.get.set(c.getQuantity ?? 1);
    this.getScope.set(c.getScope);
    this.getCategoryIds.set(c.getCategories.map((x) => x.id));
    this.getProducts.set(c.getProducts.map((x) => ({ id: x.id, name: x.name })));
    this.getValue.set(c.kind === 'BUY_X_GET_Y' ? (c.valueType === 'AMOUNT' ? 'AMOUNT' : c.value === 100 ? 'FREE' : 'PERCENT') : 'FREE');
    this.maxPerOrder.set(c.maxPerOrder);
    this.shipMaxOn.set(c.freeShippingMaxMinor != null);
    this.shipMaxText.set(c.freeShippingMaxMinor != null ? moneyInput(c.freeShippingMaxMinor) : '');
    this.minimum.set(c.minSubtotalMinor != null ? 'AMOUNT' : c.minQuantity != null ? 'QUANTITY' : 'NONE');
    this.minText.set(c.minSubtotalMinor != null ? moneyInput(c.minSubtotalMinor) : '');
    this.minQuantity.set(c.minQuantity ?? 2);
    this.limit.set(c.usageLimit);
    this.once.set(c.oncePerCustomer);
    this.excludeSale.set(c.excludeSale);
    const s = c.startsAt ? toWarsaw(c.startsAt) : null;
    this.startDate.set(s?.date ?? '');
    this.startTime.set(s?.time ?? '');
    const e = c.endsAt ? toWarsaw(c.endsAt) : null;
    this.endOn.set(!!e);
    this.endDate.set(e?.date ?? '');
    this.endTime.set(e?.time ?? '23:59');
    this.active.set(c.active);
    this.initial.set(this.snapshot());
  }

  protected normalize(v: string): string {
    return normalizeCode(v);
  }

  protected generate(): string {
    return generateCode(this.kind() === 'FREE_SHIPPING' ? 'DOSTAWA' : 'RABAT');
  }

  protected num(v: unknown): number | null {
    const n = Number(v);
    return v === '' || v === null || Number.isNaN(n) ? null : Math.round(n);
  }

  protected setValueType(t: DiscountValueType): void {
    this.valueType.set(t);
    this.valueText.set(t === 'PERCENT' ? '10' : '');
  }

  protected setGetValue(v: GetValue): void {
    this.getValue.set(v);
    this.valueText.set(v === 'PERCENT' ? '50' : v === 'AMOUNT' ? '' : '100');
  }

  protected startEnd(): void {
    this.endOn.set(true);
    if (!this.endDate()) this.endDate.set(toWarsaw(new Date(Date.now() + 7 * 86_400_000)).date);
  }

  protected discard(): void {
    const s = this.saved();
    if (s) this.fill(s);
    else this.leave(['/sklep', this.ctx.tenantId(), 'promocje', 'kody']);
  }

  private leave(path: unknown[]): void {
    this.leaving = true;
    void this.router.navigate(path).then((ok) => { if (!ok) this.leaving = false; });
  }

  private input(): DiscountCodeInput | null {
    const method = this.method();
    const code = this.normalize(this.code());
    if (method === 'CODE' && !CODE_PATTERN.test(code)) { this.error.set('Podaj kod: 3–40 znaków — litery A–Z, cyfry, myślnik lub podkreślenie.'); return null; }
    if (method === 'AUTOMATIC' && !this.title().trim()) { this.error.set('Podaj tytuł rabatu automatycznego — klienci zobaczą go w koszyku.'); return null; }
    const kind = this.kind();
    const v = this.value();
    if (kind !== 'FREE_SHIPPING' && (Number.isNaN(v) || this.valueError())) { this.error.set('Podaj poprawną wartość rabatu.'); return null; }
    const targeted = kind === 'PRODUCTS' || kind === 'BUY_X_GET_Y';
    if (targeted && this.scope() === 'CATEGORIES' && !this.categoryIds().length) { this.error.set('Wybierz kategorie.'); return null; }
    if (targeted && this.scope() === 'PRODUCTS' && !this.products().length) { this.error.set('Wybierz produkty.'); return null; }
    if (kind === 'BUY_X_GET_Y' && this.getScope() === 'CATEGORIES' && !this.getCategoryIds().length) { this.error.set('Wybierz kategorie, z których klient otrzymuje produkty.'); return null; }
    if (kind === 'BUY_X_GET_Y' && this.getScope() === 'PRODUCTS' && !this.getProducts().length) { this.error.set('Wybierz produkty, które klient otrzymuje.'); return null; }
    const buyAmount = kind === 'BUY_X_GET_Y' && this.buyMode() === 'AMOUNT' ? parseMoney(this.buyAmountText()) : null;
    if (kind === 'BUY_X_GET_Y' && this.buyMode() === 'AMOUNT' && !buyAmount) { this.error.set('Podaj minimalną kwotę zakupu.'); return null; }
    const minAmount = kind !== 'BUY_X_GET_Y' && this.minimum() === 'AMOUNT' ? parseMoney(this.minText()) : null;
    if (kind !== 'BUY_X_GET_Y' && this.minimum() === 'AMOUNT' && !minAmount) { this.error.set('Podaj minimalną kwotę zakupu.'); return null; }
    const shipMax = kind === 'FREE_SHIPPING' && this.shipMaxOn() ? parseMoney(this.shipMaxText()) : null;
    if (kind === 'FREE_SHIPPING' && this.shipMaxOn() && !shipMax) { this.error.set('Podaj maksymalną stawkę wysyłki.'); return null; }
    if (this.endOn() && (!this.endDate() || !fromWarsaw(this.endDate(), this.endTime() || '23:59'))) { this.error.set('Uzupełnij datę zakończenia.'); return null; }
    return {
      method, code: method === 'CODE' ? code : null, title: this.title().trim() || null, kind, valueType: this.effectiveType(), value: kind === 'FREE_SHIPPING' ? 0 : v,
      scope: targeted ? this.scope() : 'ALL',
      productIds: targeted && this.scope() === 'PRODUCTS' ? this.products().map((p) => p.id) : [],
      categoryIds: targeted && this.scope() === 'CATEGORIES' ? this.categoryIds() : [],
      buyQuantity: kind === 'BUY_X_GET_Y' && this.buyMode() === 'QUANTITY' ? this.buy() : null, buyAmountMinor: buyAmount ?? null,
      getQuantity: kind === 'BUY_X_GET_Y' ? this.get() : null, getScope: kind === 'BUY_X_GET_Y' ? this.getScope() : 'ALL',
      getProductIds: kind === 'BUY_X_GET_Y' && this.getScope() === 'PRODUCTS' ? this.getProducts().map((p) => p.id) : [],
      getCategoryIds: kind === 'BUY_X_GET_Y' && this.getScope() === 'CATEGORIES' ? this.getCategoryIds() : [],
      maxPerOrder: kind === 'BUY_X_GET_Y' ? this.maxPerOrder() : null,
      excludeSale: kind !== 'FREE_SHIPPING' && this.excludeSale(), minSubtotalMinor: minAmount ?? null,
      minQuantity: kind !== 'BUY_X_GET_Y' && this.minimum() === 'QUANTITY' ? this.minQuantity() : null, freeShippingMaxMinor: shipMax ?? null,
      startsAt: this.startDate() ? `${this.startDate()}T${this.startTime() || '00:00'}` : null,
      endsAt: this.endOn() && this.endDate() ? `${this.endDate()}T${this.endTime() || '23:59'}` : null,
      usageLimit: this.limit(), oncePerCustomer: this.once(), active: this.active(), version: this.saved()?.version,
    };
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    const input = this.input();
    if (!input) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    this.saving.set(true);
    try {
      const id = this.codeId();
      const c = await firstValueFrom(id ? this.api.update(this.ctx.tenantId(), id, input) : this.api.create(this.ctx.tenantId(), input));
      this.toast.success(id ? 'Zapisano rabat.' : c.method === 'CODE' ? `Kod ${c.code} gotowy — klienci wpiszą go przy kasie.` : `Rabat „${c.title}” działa w koszyku.`);
      if (id) this.fill(c);
      else this.leave(['/sklep', this.ctx.tenantId(), 'promocje', 'kody', c.id]);
    } catch (e) {
      this.error.set(ApiError.from(e).message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
      this.toast.success('Rabat usunięty.');
      this.leave(['/sklep', this.ctx.tenantId(), 'promocje', 'kody']);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.confirmDelete.set(false);
    } finally {
      this.busy.set(false);
    }
  }
}
