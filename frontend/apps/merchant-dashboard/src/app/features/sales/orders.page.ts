import { CameraScan } from '../../shared/camera-scan';
import { ProductPhoto } from '../../shared/product-photo';
import { ShippingApi } from '@shopivo/api-client';
import type { IllustrationName } from '@shopivo/shared-ui';
import { SectionTabsComponent } from '../store/section-tabs';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, OrdersApi } from '@shopivo/api-client';
import { firstValueFrom } from 'rxjs';
import { ListKeysDirective, ListKeysHintComponent } from '../../shared/list-keys';
import {
  ORDER_STATUS_LABELS, Order, OrderPaymentStatus, OrderRow, OrderStatus, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS,
} from '@shopivo/shared-models';
import { DialogComponent, PagerComponent,
  AlertComponent, ButtonComponent, DatePipe, EmptyStateComponent, LoadingComponent, MenuComponent, MenuItemComponent, MoneyPipe,
  PageHeaderComponent, SelectComponent, SelectOption, TabOption, TabsComponent, ToastService, formatMoney, icons, plural, rxResource } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';
import { OrdersShippingBulkComponent } from './orders-shipping-bulk';
import { SavedViewsComponent } from '../../shared/saved-views';


type BatchAction = 'PROCESSING' | 'PAID' | 'SHIPPED' | 'COMPLETED';
const ORDERS_EMPTY: Record<string, { title: string; text: string; ill: IllustrationName }> = {
  '': { title: 'Brak zamówień', text: 'Zamówienia ze sklepu pojawią się tutaj. Możesz też dodać zamówienie telefoniczne ręcznie.', ill: 'orders' },
  NEW: { title: 'Brak nowych zamówień', text: 'Nowe zamówienia ze sklepu pojawią się tu od razu po złożeniu.', ill: 'orders-new' },
  PROCESSING: { title: 'Nic w realizacji', text: 'Tu trafiają zamówienia, które przyjmiesz do przygotowania i spakowania.', ill: 'orders-processing' },
  SHIPPED: { title: 'Brak wysłanych zamówień', text: 'Wysłane zamówienia są tu, dopóki nie dotrą do klienta — z numerem przesyłki.', ill: 'orders-shipped' },
  COMPLETED: { title: 'Brak zrealizowanych zamówień', text: 'Doręczone i zamknięte zamówienia zostają tu jako historia sprzedaży.', ill: 'orders-completed' },
  CANCELED: { title: 'Brak anulowanych zamówień', text: 'Anulowane zamówienia — zarezerwowane produkty wracają wtedy do sprzedaży.', ill: 'orders-canceled' },
};

@Component({
  selector: 'sv-orders-page',
  imports: [CameraScan, ProductPhoto, SavedViewsComponent, OrdersShippingBulkComponent, DialogComponent, PagerComponent, MenuComponent, MenuItemComponent, SectionTabsComponent, FormsModule, RouterLink, LucideDynamicIcon, PageHeaderComponent, ButtonComponent,
    AlertComponent, LoadingComponent, EmptyStateComponent, TabsComponent, SelectComponent, DatePipe, MoneyPipe, ListKeysDirective, ListKeysHintComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Zamówienia" description="Zamówienia ze sklepu i dodane ręcznie — od płatności po wysyłkę.">
      @if (canWrite) {<a sv-button routerLink="nowe" aria-label="Dodaj zamówienie"><svg [lucideIcon]="icons.plus" /><span class="sm:hidden">Dodaj</span><span class="max-sm:hidden">Dodaj zamówienie</span></a>}
    </sv-page-header>
    <sv-section-tabs section="zamowienia" />
    <div class="order-queues my-4 flex flex-wrap items-center gap-2 text-[13px]">
      @for(group of queues.slice(3);track group.id){
        <button sv-button size="sm" [attr.aria-pressed]="queue()===group.id" [variant]="queue()===group.id?'primary':'secondary'" (click)="setQueue(queue()===group.id?'':group.id)">{{group.short}}</button>
      }
      @if (ctx.can('STORE_SETTINGS_WRITE')){
        <a class="sv-link ml-auto max-sm:hidden" [routerLink]="['/sklep',ctx.tenantId(),'ustawienia','automatyzacje']">Automatyzacje</a>
      }
    </div>

    @if (showStats()) {
      <div class="order-metrics">
        <button type="button" class="order-summary" [attr.aria-expanded]="statsExpanded()" aria-controls="order-stats" (click)="statsExpanded.set(!statsExpanded())">
          <span>Wartość zamówień · 30 dni</span>
          <strong>{{ revenue() ?? '—' }}</strong>
          <svg [lucideIcon]="icons.chevronDown" [size]="15" [class.rotate-180]="statsExpanded()" />
        </button>
        <div class="order-shortcuts" [class.expanded]="statsExpanded()">
          <button type="button" aria-label="Pokaż zamówienia · Nowe" (click)="showGroup('NEW')"><span>Czekają na realizację</span><strong>{{ stat('newOrders') ?? '—' }}</strong></button>
          <button type="button" aria-label="Pokaż zamówienia · W realizacji" (click)="showGroup('PROCESSING')"><span>Do wysłania</span><strong>{{ stat('processing') ?? '—' }}</strong></button>
          <button type="button" aria-label="Pokaż zamówienia · Nieopłacone" (click)="showGroup('PREPAYMENT')"><span>Czekają na przedpłatę</span><strong>{{ stat('unpaid') ?? '—' }}</strong></button>
        </div>
        <div id="order-stats" class="order-details" [hidden]="!statsExpanded()">
          {{ ordersCaption() }} w ciągu 30 dni · Pozostałe wartości pokazują bieżący stan zamówień.
        </div>
      </div>
    }

    @if (queue() === 'REFUND_DUE') {
      <p class="mt-2 text-[13px] text-ink-soft">Anulowane zamówienia z wpłatą. Otwórz zamówienie, sprawdź historię operatora i rozlicz pozostałą kwotę.</p>
    }
    @if (failures().length) {
      <section class="sv-card mt-4 p-4 text-[13px]" role="alert">
        <h2 class="font-semibold">Wymagają sprawdzenia ({{ failures().length }})</h2>
        <ul class="my-2 max-h-52 space-y-1 overflow-auto">
          @for (f of failures(); track f.row.id) {
            <li><a class="sv-link" [routerLink]="[f.row.id]">#{{ f.row.number }}</a> · {{ f.message }}</li>
          }
        </ul>
        <button type="button" class="sv-link" (click)="failures.set([])">Zamknij raport</button>
      </section>
    }
    <section class="orders-list" aria-label="Lista zamówień">
      <div class="list-toolbar">
        <sv-tabs class="list-status-tabs" label="Status zamówień" [panels]="false" [tabs]="tabs" [active]="tab()" (activeChange)="tab.set($event); resetList()" />
        <div class="list-tools">
          <label class="list-search">
            <svg [lucideIcon]="icons.search" [size]="17" />
            <input type="search" placeholder="Szukaj" title="Numer, nazwisko lub e-mail" aria-label="Szukaj zamówień"
              [ngModel]="query()" (ngModelChange)="query.set($event); resetList()" />
          </label>
          <sv-camera-scan kind="order" title="Skanuj zamówienie" (scanned)="scanOrder($event)" />
          <button type="button" sv-button variant="secondary" aria-controls="order-filters" [attr.aria-expanded]="filtersOpen()" (click)="filtersOpen.set(!filtersOpen())">
            Filtry @if (filterCount()) { ({{ filterCount() }}) }
            <svg [lucideIcon]="icons.chevronDown" [size]="15" [class.rotate-180]="filtersOpen()" />
          </button>
        </div>
      </div>
      <div id="order-filters" class="list-filters" [hidden]="!filtersOpen()">
        <div class="order-filter-heading sm:hidden">
          <strong>Filtry zamówień</strong>
          @if (ctx.can('STORE_SETTINGS_WRITE')) {
            <a class="sv-link" [routerLink]="['/sklep',ctx.tenantId(),'ustawienia','automatyzacje']">Automatyzacje</a>
          }
        </div>
        <div class="filter-fields">
          <div class="filter-field sm:hidden"><span>Status zamówienia</span>
            <sv-select [options]="statusOptions" [value]="tab()" (valueChange)="tab.set($event || ''); resetList()" ariaLabel="Status zamówienia" />
          </div>
          <div class="filter-field"><span>Status płatności</span>
            <sv-select [options]="paymentOptions" [value]="payment()" (valueChange)="payment.set($event || ''); resetList()" ariaLabel="Płatność" />
          </div>
          <div class="filter-field"><span>Metoda płatności</span>
            <sv-select [options]="methodOptions" [value]="method()" (valueChange)="method.set($event || ''); resetList()" ariaLabel="Metoda płatności" />
          </div>
          <div class="filter-field"><span>Kolejka lub przewoźnik</span>
            <sv-select [options]="queueOptions()" [value]="queue()" (valueChange)="queue.set($event || ''); resetList()" ariaLabel="Kolejka lub przewoźnik" />
          </div>
        </div>
      </div>
      <div class="filter-actions">
        @if (!filtersOpen()) {
          @if (payment()) {
            <button type="button" class="filter-tag" (click)="payment.set(''); resetList()"><span class="sr-only">Usuń filtr </span>
              <span class="truncate">{{ activePayment() }}</span><svg [lucideIcon]="icons.close" [size]="14" aria-hidden="true" />
            </button>
          }
          @if (method()) {
            <button type="button" class="filter-tag" (click)="method.set(''); resetList()"><span class="sr-only">Usuń filtr </span>
              <span class="truncate">{{ activeMethod() }}</span><svg [lucideIcon]="icons.close" [size]="14" aria-hidden="true" />
            </button>
          }
          @if (queue()) {
            <button type="button" class="filter-tag" (click)="queue.set(''); resetList()"><span class="sr-only">Usuń filtr </span>
              <span class="truncate">{{ activeQueue() }}</span><svg [lucideIcon]="icons.close" [size]="14" aria-hidden="true" />
            </button>
          }
          @if (tab()) {
            <button type="button" class="filter-tag mobile-status" (click)="tab.set(''); resetList()"><span class="sr-only">Usuń filtr </span>{{ activeStatus() }}<svg [lucideIcon]="icons.close" [size]="14" /></button>
          }
        }
        <sv-saved-views list="orders" [current]="viewFilters()" (apply)="applyView($event)" />
        @if (filtered() || queue()) {
          <button type="button" class="sv-link clear-list" (click)="setQueue('')">Wyczyść wszystkie filtry</button>
        }
      </div>
      @if (progress(); as batch) {
        <div class="mx-5 mt-3 rounded-control bg-primary-soft p-3 text-sm text-primary-strong" role="status">
          {{ actions[batch.action] }} · Sprawdzono {{ batch.checked }} z {{ batch.total }}. Pozostań na stronie do zakończenia.
          <progress class="mt-2 block h-1.5 w-full accent-primary" aria-label="Postęp aktualizacji zamówień" [value]="batch.checked" [max]="batch.total"></progress>
        </div>
      }
      @if (rows.isLoading() && !rows.value()) {
        <sv-loading variant="table" [rows]="6" />
      } @else if (rows.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać zamówień. <button type="button" class="sv-link ml-2" (click)="rows.reload()">Spróbuj ponownie</button></sv-alert></div>
      } @else if (!rows.value()?.items?.length) {
        <sv-empty-state icon="orders" [illustration]="empty().ill" [title]="empty().title" [description]="empty().text" />
      } @else {
        @if (selected().size > 0 && canWrite) {
          <div class="order-bulk mx-5 mt-4 flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] bg-primary-soft px-4 py-2.5 text-[13px]" role="region" aria-label="Akcje na zaznaczonych">
            <span class="font-medium text-primary-strong">Zaznaczono łącznie: {{ selected().size }}</span>
            <button type="button" class="text-[12.5px] text-ink-soft underline-offset-2 hover:underline" [disabled]="!!bulkBusy()" (click)="clearSelected()">Odznacz</button>
            <button type="button" sv-button size="sm" [disabled]="!!bulkBusy()" (click)="openBatch()">Kompletacja i dokumenty</button>
            <span class="flex-1"></span>
            <sv-orders-shipping-bulk [orderIds]="selectedIds()" [disabled]="!!bulkBusy()" (changed)="rows.reload()" />
            <span class="mx-1 hidden h-5 w-px bg-line sm:block" aria-hidden="true"></span>
            <button sv-button size="sm" variant="secondary" [disabled]="!!bulkBusy()" [loading]="bulkBusy() === 'PROCESSING'" (click)="bulk('PROCESSING')">Przyjmij do realizacji</button>
            <button sv-button size="sm" variant="secondary" [disabled]="!!bulkBusy()" [loading]="bulkBusy() === 'PAID'" (click)="bulk('PAID')">Oznacz jako opłacone</button>
            <button sv-button size="sm" variant="secondary" [disabled]="!!bulkBusy()" [loading]="bulkBusy() === 'SHIPPED'" (click)="bulk('SHIPPED')">Oznacz jako wysłane</button>
            <button sv-button size="sm" variant="secondary" [disabled]="!!bulkBusy()" [loading]="bulkBusy() === 'COMPLETED'" (click)="bulk('COMPLETED')">Oznacz jako zrealizowane</button>
          </div>
        }
        <div class="sv-table-scroll" svListKeys>
          <table class="sv-table sv-table--cards min-w-[860px]">
            <thead><tr>
              @if (canWrite) {<th scope="col" data-card="all"><label><input type="checkbox" class="sv-checkbox" [disabled]="!!bulkBusy()" aria-label="Zaznacz wszystkie na stronie"
                [checked]="allSelected()" [indeterminate]="someSelected()" (change)="toggleAll($any($event.target).checked)" /><span>Zaznacz wszystkie na stronie</span></label></th>}
              <th scope="col">Zamówienie</th><th scope="col">Data</th><th scope="col">Klient</th>
              <th scope="col" class="text-right">Razem</th><th scope="col">Płatność</th><th scope="col">Realizacja</th>
              <th scope="col">Produkty</th><th scope="col" class="w-12"><span class="sr-only">Akcje</span></th></tr></thead>
            <tbody>
              @for (o of rows.value()!.items; track o.id) {
                <tr class="cursor-pointer" data-row tabindex="0" [class.!bg-primary-soft]="selected().has(o.id)" (click)="open(o)" [attr.aria-label]="'Zamówienie #' + o.number">
                  @if (canWrite) {<td data-card="select" (click)="$event.stopPropagation()"><label><input type="checkbox" class="sv-checkbox" [disabled]="!!bulkBusy()" [attr.aria-label]="'Zaznacz zamówienie #' + o.number"
                    [checked]="selected().has(o.id)" (change)="toggle(o, $any($event.target).checked)" /></label></td>}
                  <td data-card="number" (mouseenter)="hover(o, $event)" (mouseleave)="unhover()">
                    <a class="font-medium text-ink hover:text-primary-strong" [routerLink]="[o.id]" (click)="$event.stopPropagation()" (focus)="hover(o, $event)" (blur)="unhover()">#{{ o.number }}</a>
                  </td>
                  <td class="order-date">{{ o.createdAt | svDate: 'datetime': zone() }}</td>
                  <td class="order-customer" [attr.title]="o.email">{{ o.customerName || o.email }}</td>
                  <td data-card="amount" class="whitespace-nowrap text-right tabular-nums">{{ o.totalMinor | svMoney: o.currency }}</td>
                  <td class="order-billing"><span class="order-payment" [attr.data-payment]="o.paymentStatus" [attr.title]="methodLabels[o.paymentMethod]" [class.unpaid]="o.paymentStatus === 'UNPAID' || queue() === 'REFUND_DUE'">{{ queue() === 'REFUND_DUE' ? 'Do rozliczenia' : paymentLabels[o.paymentStatus] }}</span></td>
                  <td class="order-progress"><span class="order-state" [attr.data-state]="o.status">{{ statusLabels[o.status] }}</span></td>
                  <td class="order-items">
                    <button type="button" title="Podgląd zamówienia" [attr.aria-label]="'Podgląd zamówienia #' + o.number"
                      (keydown)="$event.stopPropagation()" (click)="$event.stopPropagation(); showSummary(o)">
                      <svg [lucideIcon]="icons.eye" [size]="16" />{{ o.itemCount }} szt.
                    </button>
                  </td>
                  <td class="text-right" data-card="actions" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
                    <sv-menu floating [label]="'Akcje: zamówienie #' + o.number" triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-hover hover:text-ink">
                      <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
                      <a sv-menu-item [routerLink]="[o.id]"><svg [lucideIcon]="icons.eye" />Otwórz</a>
                      @if (canWrite) {
                        @if (o.status === 'NEW') {<button sv-menu-item type="button" (click)="rowAction(o, 'PROCESSING')"><svg [lucideIcon]="icons.box" />Przyjmij do realizacji</button>}
                        @if (o.paymentStatus === 'UNPAID' && o.status !== 'CANCELED') {<button sv-menu-item type="button" (click)="rowAction(o, 'PAID')"><svg [lucideIcon]="icons.check" />Oznacz jako opłacone</button>}
                        @if (o.status === 'NEW' || o.status === 'PROCESSING') {<button sv-menu-item type="button" (click)="rowAction(o, 'SHIPPED')"><svg [lucideIcon]="icons.shipping" />Oznacz jako wysłane</button>}
                        @if (o.status === 'SHIPPED') {<button sv-menu-item type="button" (click)="rowAction(o, 'COMPLETED')"><svg [lucideIcon]="icons.check" />Oznacz jako zrealizowane</button>}
                      }
                      <a sv-menu-item [href]="'mailto:' + o.email + '?subject=' + mailSubject(o)"><svg [lucideIcon]="icons.mail" />Napisz do klienta</a>
                      <button sv-menu-item type="button" (click)="copyNumber(o)"><svg [lucideIcon]="icons.copy" />Kopiuj numer</button>
                    </sv-menu>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (preview(); as pv) {
          <div class="fixed z-50 max-h-[min(280px,90vh)] overflow-auto w-[320px] max-w-[calc(100vw-1rem)] rounded-[14px] border border-line bg-card p-4 text-left shadow-[var(--shadow-pop)]" [style.top.px]="pv.top" [style.left.px]="pv.left" (mouseenter)="keep()" (mouseleave)="unhover()" role="tooltip">
            @if (previewOrder(); as d) {
              <p class="text-[12px] font-medium uppercase tracking-[0.05em] text-ink-muted">Zawartość</p>
              <ul class="mt-2 space-y-1.5">
                @for (it of d.items.slice(0, 5); track it.id) {
                  <li class="flex items-center gap-2 text-[12.5px]"><sv-product-photo [size]="34" [src]="it.imageUrl" /><span class="tabular-nums text-ink-muted">{{ it.quantity }}×</span>
                    <span class="min-w-0 flex-1 truncate text-ink">{{ it.name }}@if (it.variantTitle) {<span class="text-ink-muted"> · {{ it.variantTitle }}</span>}</span>
                    <span class="tabular-nums text-ink-soft">{{ it.lineTotalMinor | svMoney: d.currency }}</span></li>
                }
                @if (d.items.length > 5) {<li class="text-[12px] text-ink-muted">i {{ d.items.length - 5 }} więcej…</li>}
              </ul>
              <dl class="mt-3 space-y-1 border-t border-line pt-3 text-[12.5px]">
                @if (d.shippingMethodName) {<div class="flex justify-between gap-3"><dt class="text-ink-muted">Dostawa</dt><dd class="truncate text-ink">{{ d.shippingMethodName }}</dd></div>}
                @if (d.shippingAddress) {<div class="flex justify-between gap-3"><dt class="text-ink-muted">Do</dt><dd class="truncate text-ink">{{ d.shippingAddress.city }}</dd></div>}
                @if (d.customerNote) {<div class="flex justify-between gap-3"><dt class="text-ink-muted">Uwagi</dt><dd class="truncate text-ink">{{ d.customerNote }}</dd></div>}
              </dl>
            } @else {
              <p class="text-[12.5px] text-ink-muted">Wczytywanie…</p>
            }
          </div>
        }

        <sv-pager [(page)]="page" [totalPages]="rows.value()?.totalPages ?? 1">{{ ordersCount() }}<sv-list-keys-hint [select]="canWrite" /></sv-pager>
      }
    </section>
    @if (summaryRow(); as row) {
      <sv-dialog [open]="true" [heading]="'Zamówienie #' + row.number" (closed)="summaryRow.set(null)">
        @if (summary.error()) {
          <sv-alert tone="error">Nie udało się pobrać zamówienia.
            <button type="button" class="sv-link" (click)="summary.reload()">Spróbuj ponownie</button>
          </sv-alert>
        } @else if (summary.value(); as order) {
          <p class="break-words font-medium">{{ row.customerName }}</p>
          <p class="break-words text-sm text-ink-muted">{{ order.email }}</p>
          <p class="mt-2 text-sm text-ink-soft">{{ statusLabels[order.status] }} · {{ paymentLabels[order.paymentStatus] }} · {{ methodLabels[order.paymentMethod] }}</p>
          <ul class="my-4 divide-y divide-line border-y border-line">
            @for (item of order.items; track item.id) {
              <li class="flex items-center justify-between gap-3 py-3 text-sm">
                <sv-product-photo [src]="item.imageUrl" />
                <span class="min-w-0 flex-1 break-words">{{ item.quantity }} × {{ item.name }}
                  @if (item.variantTitle) {<span class="block text-ink-muted">{{ item.variantTitle }}</span>}
                </span>
                <span class="tabular-nums">{{ item.lineTotalMinor | svMoney: order.currency }}</span>
              </li>
            }
          </ul>
          <dl class="mb-3 space-y-1.5 text-sm text-ink-soft tabular-nums">
            <div class="flex flex-wrap justify-between gap-2"><dt>Produkty</dt><dd>{{ order.subtotalMinor | svMoney: order.currency }}</dd></div>
            @if (order.discountMinor) {
              <div class="flex flex-wrap justify-between gap-2 text-success-ink"><dt>Rabat</dt><dd>−{{ order.discountMinor | svMoney: order.currency }}</dd></div>
            }
            <div class="flex flex-wrap justify-between gap-2"><dt class="min-w-0 break-words">{{ order.shippingMethodName || 'Dostawa' }}</dt><dd>{{ order.shippingMinor | svMoney: order.currency }}</dd></div>
            @if (order.paymentFeeMinor) {
              <div class="flex flex-wrap justify-between gap-2"><dt>Opłata za pobranie</dt><dd>{{ order.paymentFeeMinor | svMoney: order.currency }}</dd></div>
            }
            @if (order.giftFeeMinor) {
              <div class="flex flex-wrap justify-between gap-2"><dt>Liścik do prezentu</dt><dd>{{ order.giftFeeMinor | svMoney: order.currency }}</dd></div>
            }
            @if (order.giftWrapFeeMinor) {
              <div class="flex flex-wrap justify-between gap-2"><dt>Pakowanie na prezent</dt><dd>{{ order.giftWrapFeeMinor | svMoney: order.currency }}</dd></div>
            }
          </dl>
          <p class="flex flex-wrap justify-between gap-2 border-t border-line pt-3 font-semibold">Razem <span class="tabular-nums">{{ order.totalMinor | svMoney: order.currency }}</span></p>
          @if (order.customerNote) {<p class="mt-3 whitespace-pre-wrap break-words rounded-control bg-canvas p-3">Uwagi klienta · {{ order.customerNote }}</p>}
        } @else {
          <p role="status">Wczytywanie zamówienia…</p>
        }
        <ng-container dialog-actions>
          <button type="button" sv-button variant="secondary" (click)="summaryRow.set(null)">Wróć do listy</button>
          <a sv-button [routerLink]="[row.id]">Otwórz zamówienie</a>
        </ng-container>
      </sv-dialog>
    }

    @if (pending(); as batch) {
      <sv-dialog [open]="true" [heading]="actions[batch.action]" (closed)="pending.set(null)">
        <p class="text-[14px]">Wybrane zamówienia ze wszystkich stron: <b>{{ batch.rows.length }}</b></p>
        @if (batch.action === 'SHIPPED') {
          <p class="mt-2 text-[13px]">Zostanie rozliczony stan magazynu. Klienci otrzymają powiadomienia o wysyłce.</p>
        }
        @if (batch.unpaid && (batch.action === 'SHIPPED' || batch.action === 'PROCESSING')) {
          <sv-alert class="mt-3 block" tone="warning">Bez potwierdzonej wpłaty: {{ batch.unpaid }}. Pobrania są liczone osobno. Po przyjęciu do realizacji automatyczne anulowanie nie działa.</sv-alert>
        }
        <ul class="my-3 max-h-60 divide-y divide-line overflow-auto text-[13px]">
          @for (row of batch.rows; track row.id) {
            <li class="flex flex-wrap justify-between gap-2 py-2">
              <strong>#{{ row.number }}</strong>
              <span>{{ methodLabels[row.paymentMethod] }} · {{ paymentLabels[row.paymentStatus] }}</span>
              <span>{{ row.totalMinor | svMoney: row.currency }}</span>
            </li>
          }
        </ul>
        <ng-container dialog-actions>
          <button type="button" sv-button variant="secondary" (click)="pending.set(null)">Wróć</button>
          <button type="button" sv-button (click)="confirmBatch(batch.rows, batch.action)">{{ actions[batch.action] }} ({{ batch.rows.length }})</button>
        </ng-container>
      </sv-dialog>
    }
  `,
})
export class OrdersPage {
  private readonly presetSearch = effect(() => {
    const q = this.szukaj();
    if (q) untracked(() => { this.query.set(q); this.resetList(); });
  });
  /** `?status=` / `?platnosc=` (links from the overview's to-do list) open the list already filtered. */
  private readonly presetFilters = effect(() => {
    const st = this.status(), pay = this.platnosc();
    untracked(() => {
      if (st && st in ORDER_STATUS_LABELS) this.tab.set(st);
      if (pay && pay in PAYMENT_STATUS_LABELS) this.payment.set(pay);
      if (st || pay) this.resetList();
    });
  });
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(OrdersApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly zone = computed(() => this.ctx.store()?.timezone ?? 'Europe/Warsaw');
  protected readonly statusLabels = ORDER_STATUS_LABELS;
  protected readonly paymentLabels = PAYMENT_STATUS_LABELS;
  protected readonly methodLabels = PAYMENT_METHOD_LABELS;
  protected readonly canWrite = this.ctx.can('ORDERS_WRITE');

  protected readonly tabs: TabOption[] = [{ id: '', label: 'Wszystkie' },
    ...(['NEW', 'PROCESSING', 'SHIPPED', 'COMPLETED', 'CANCELED'] as OrderStatus[]).map((s) => ({ id: s, label: ORDER_STATUS_LABELS[s] }))];
  protected readonly statusOptions: SelectOption[] = this.tabs.map(({ id, label }) => ({ value: id, label: id ? label : 'Wszystkie statusy' }));
  protected readonly paymentOptions: SelectOption[] = [{ value: '', label: 'Każda płatność' },
    ...(['UNPAID', 'PAID', 'REFUNDED'] as OrderPaymentStatus[]).map((s) => ({ value: s, label: PAYMENT_STATUS_LABELS[s] }))];

  protected readonly tab = signal('');
  /** `?szukaj=` (links from a customer or a message) fills the search box. */
  readonly szukaj = input<string>();
  readonly status = input<string>();
  readonly platnosc = input<string>();
  readonly kolejka = input<string>();
  protected openBatch() {
    void this.router.navigate(['/sklep', this.ctx.tenantId(), 'zamowienia', 'kompletacja'],
      { queryParams: { ids: [...this.selected().keys()].join(',') } });
  }
  private readonly shipping=inject(ShippingApi);
  protected readonly carriers=rxResource({params:()=>this.ctx.can('STORE_READ')?this.ctx.tenantId():undefined,stream:({params})=>this.shipping.carriers(params)});
  protected readonly queues = [
    { id: '', label: 'Wszystkie zamówienia', short: 'Wszystkie' },
    { id: 'PREPAYMENT', label: 'Czekają na przedpłatę', short: 'Przedpłata' },
    { id: 'REFUND_DUE', label: 'Anulowane do rozliczenia', short: 'Do rozliczenia' },
    {id:'PACK',label:'Do pakowania',short:'Do pakowania'},
    {id:'ATTENTION',label:'Wymagają uwagi',short:'Wymagają uwagi'},
    {id:'VIP',label:'VIP',short:'VIP'},
  ];
  protected readonly queue = signal('');
  private readonly queuePreset = effect(() => {
    const value = this.kolejka();
    if (value && this.queues.some((q) => q.id === value)) untracked(() => this.setQueue(value));
  });

  protected scanOrder(scan: import('../../shared/scan-code').ScanResult): void {
    if (scan.document) {
      void this.router.navigate(['/sklep', this.ctx.tenantId(), 'zamowienia', scan.value]);
      return;
    }
    this.setQueue('');
    this.query.set(scan.value);
  }

  protected setQueue(value: string): void {
    this.queue.set(value);
    this.tab.set('');
    this.payment.set('');
    this.method.set('');
    this.query.set('');
    this.resetList();
  }

  /** The list's filters as a saved view stores them. */
  protected readonly viewFilters = computed(() => ({
    status: this.tab(), payment: this.payment(), method: this.method(), queue: this.queue(), q: this.query(),
  }));

  protected applyView(f: Record<string, string>): void {
    this.queue.set(f['queue'] ?? '');
    this.tab.set(f['status'] ?? '');
    this.payment.set(f['payment'] ?? '');
    this.method.set(f['method'] ?? '');
    this.query.set(f['q'] ?? '');
    this.resetList();
  }

  protected resetList(): void {
    this.clearSelected();
    this.page.set(0);
  }
  protected readonly query = signal('');
  protected readonly payment = signal('');
  protected readonly method = signal('');
  protected readonly methodOptions: SelectOption[] = [{ value: '', label: 'Każda metoda płatności' },
    ...(['BANK_TRANSFER', 'COD', 'ONLINE', 'MANUAL'] as const).map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))];
  protected readonly page = signal(0);

  protected readonly queueOptions = computed<SelectOption[]>(() => {
    const stats = this.stats.value();
    return [
      ...this.queues.map(({ id, label }) => {
        const count = id === 'PREPAYMENT' ? stats?.unpaid : id === 'REFUND_DUE' ? stats?.refundDue : null;
        return { value: id, label: count == null ? label : label + ' · ' + count };
      }),
      ...(this.carriers.value()?.carriers ?? []).map(c => ({ value: 'CARRIER:' + c.id, label: 'Przewoźnik · ' + c.name })),
    ];
  });
  protected readonly filtersOpen = signal(false);
  protected readonly activeStatus = computed(() => this.tabs.find(item => item.id === this.tab())?.label);
  protected readonly activePayment = computed(() => this.paymentOptions.find(item => item.value === this.payment())?.label);
  protected readonly activeMethod = computed(() => this.methodOptions.find(item => item.value === this.method())?.label);
  protected readonly activeQueue = computed(() => this.queues.find(item => item.id === this.queue())?.label ?? this.carriers.value()?.carriers?.find(c=>"CARRIER:"+c.id===this.queue())?.name);
  protected readonly filterCount = computed(() => Number(!!this.tab()) + Number(!!this.payment()) + Number(!!this.method()) + Number(!!this.queue()));

  protected showGroup(group: 'NEW' | 'PROCESSING' | 'PREPAYMENT'): void {
    this.setQueue(group === 'PREPAYMENT' ? group : '');
    if (group !== 'PREPAYMENT') this.tab.set(group);
    this.statsExpanded.set(false);
  }

  protected readonly statsExpanded = signal(false);
  protected readonly stats = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.stats(params) });
  protected readonly rows = rxResource({
    params: () => ({ t: this.ctx.tenantId(), q: this.query(), queue: this.queue(), status: (this.tab() || null) as OrderStatus | null,
      paymentStatus: (this.payment() || null) as OrderPaymentStatus | null, paymentMethod: this.method() || null, page: this.page() }),
    stream: ({ params }) => this.api.orders(params.t, params),
  });

  protected readonly filtered = computed(() => !!this.tab() || !!this.query().trim() || !!this.payment() || !!this.method());
  /** Search or payment filter: "no results"; a status tab: what that tab is for. */
  protected readonly searched = computed(() => !!this.queue() || !!this.query().trim() || !!this.payment() || !!this.method());
  protected readonly empty = computed(() => this.searched() ? { title: 'Brak wyników', text: 'Zmień wyszukiwanie lub filtr płatności.', ill: 'search' as IllustrationName } : ORDERS_EMPTY[this.tab()] ?? ORDERS_EMPTY['']);
  protected readonly revenue = computed(() => (this.stats.value() ? formatMoney(this.stats.value()!.revenue30dMinor, this.stats.value()!.currency) : null));
  protected readonly ordersCaption = computed(() => (this.stats.value() ? plural(this.stats.value()!.orders30d, 'zamówienie', 'zamówienia', 'zamówień') : ''));

  protected ordersCount(): string {
    return plural(this.rows.value()?.totalItems ?? 0, 'zamówienie', 'zamówienia', 'zamówień');
  }

  /** A store with no orders yet shows no row of zeros — the list's own empty state says what comes next. */
  protected readonly showStats = computed(() => {
    const s = this.stats.value();
    return this.stats.isLoading() || !s || s.newOrders + s.processing + s.unpaid + s.orders30d > 0 || (this.rows.value()?.totalItems ?? 1) > 0;
  });

  protected stat(key: 'newOrders' | 'processing' | 'unpaid'): string | null {
    const s = this.stats.value();
    return s ? String(s[key]) : null;
  }

  /** Ticked orders (this page) and bulk actions on them — each order goes through the same rules as on its own page. */
  protected readonly selected = signal(new Map<string, OrderRow>());
  protected readonly selectedIds = computed(() => [...this.selected().keys()]);
  protected readonly actions: Record<BatchAction, string> = {
    PROCESSING: 'Przyjmij do realizacji', PAID: 'Oznacz jako opłacone', SHIPPED: 'Oznacz jako wysłane', COMPLETED: 'Oznacz jako zrealizowane',
  };
  protected readonly pending = signal<{ rows: OrderRow[]; action: BatchAction; unpaid: number } | null>(null);
  protected readonly failures = signal<{ row: OrderRow; message: string }[]>([]);
  protected readonly bulkBusy = signal<'PROCESSING' | 'PAID' | 'SHIPPED' | 'COMPLETED' | null>(null);
  protected readonly progress = signal<{ action: BatchAction; checked: number; total: number } | null>(null);
  protected readonly someSelected = computed(() =>
    !this.allSelected() && !!this.rows.value()?.items.some(row => this.selected().has(row.id)));
  protected readonly allSelected = computed(() => {
    const items = this.rows.value()?.items ?? [];
    return items.length > 0 && items.every((o) => this.selected().has(o.id));
  });

  protected toggle(row: OrderRow, on: boolean): void {
    const next = new Map(this.selected());
    if (on) next.set(row.id, row); else next.delete(row.id);
    this.selected.set(next);
  }

  protected toggleAll(on: boolean): void {
    const next = new Map(this.selected());
    for (const row of this.rows.value()?.items ?? []) {
      if (on) next.set(row.id, row); else next.delete(row.id);
    }
    this.selected.set(next);
  }

  protected clearSelected(): void { this.selected.set(new Map()); }

  private prepare(rows: OrderRow[], action: BatchAction): void {
    if (!rows.length || this.bulkBusy()) return;
    this.pending.set({ rows, action, unpaid: rows.filter((o) => o.paymentMethod !== 'COD' && o.paymentStatus === 'UNPAID').length });
  }

  protected confirmBatch(rows: OrderRow[], action: BatchAction): void {
    this.pending.set(null);
    void this.apply(rows, action);
  }

  protected rowAction(o: OrderRow, action: 'PROCESSING' | 'PAID' | 'SHIPPED' | 'COMPLETED'): void {
    this.prepare([o], action);
  }

  protected mailSubject(o: OrderRow): string {
    return encodeURIComponent(`Zamówienie #${o.number}`);
  }

  protected async copyNumber(o: OrderRow): Promise<void> {
    try {
      await navigator.clipboard.writeText(String(o.number));
      this.toast.success(`Skopiowano numer #${o.number}.`);
    } catch {
      this.toast.error('Nie udało się skopiować numeru.');
    }
  }

  protected async bulk(action: 'PROCESSING' | 'PAID' | 'SHIPPED' | 'COMPLETED'): Promise<void> {
    this.prepare([...this.selected().values()], action);
  }

  private async apply(rows: OrderRow[], action: 'PROCESSING' | 'PAID' | 'SHIPPED' | 'COMPLETED'): Promise<void> {
    const t = this.ctx.tenantId();
    if (this.bulkBusy() || !rows.length) return;
    this.bulkBusy.set(action);
    this.progress.set({ action, checked: 0, total: rows.length });
    const failed: { row: OrderRow; message: string }[] = [];
    let done = 0;
    for (const row of rows) {
      try {
        const o = await firstValueFrom(this.api.order(t, row.id));
        if (o.status !== row.status || o.paymentStatus !== row.paymentStatus || o.totalMinor !== row.totalMinor ||
            o.currency !== row.currency || o.paymentMethod !== row.paymentMethod) {
          failed.push({ row, message: 'Dane zmieniły się. Sprawdź bieżący stan zamówienia.' });
          continue;
        }
        if (action === 'PAID') await firstValueFrom(this.api.markPaid(t, o.id, o.version));
        else await firstValueFrom(this.api.changeStatus(t, o.id, action, o.version));
        done++;
      } catch (e) {
        failed.push({ row, message: ApiError.from(e).message });
      } finally {
        this.progress.set({ action, checked: done + failed.length, total: rows.length });
      }
    }
    this.progress.set(null);
    this.bulkBusy.set(null);
    this.details.set({});
    this.failures.set(failed);
    const remaining = new Map(this.selected());
    for (const row of rows) remaining.delete(row.id);
    this.selected.set(remaining);
    this.rows.reload();
    this.stats.reload();
    if (done) this.toast.success(`Zmieniono ${plural(done, 'zamówienie', 'zamówienia', 'zamówień')}.`);
    if (failed.length) this.toast.error(`Nie zmieniono ${failed.length} zamówień. Sprawdź raport nad listą.`);
  }

  protected readonly summaryRow = signal<OrderRow | null>(null);
  protected readonly summary = rxResource({
    params: () => this.summaryRow()?.id,
    stream: ({ params }) => this.api.order(this.ctx.tenantId(), params),
  });

  protected showSummary(row: OrderRow): void {
    this.keep();
    this.preview.set(null);
    this.summaryRow.set(row);
  }

  /** Hover preview of an order's contents (fetched once per order, after a short pause). */
  protected readonly preview = signal<{ id: string; top: number; left: number } | null>(null);
  private readonly details = signal<Record<string, Order>>({});
  protected readonly previewOrder = computed(() => (this.preview() ? this.details()[this.preview()!.id] ?? null : null));
  private hoverTimer: ReturnType<typeof setTimeout> | null = null;

  protected hover(o: OrderRow, e: Event): void {
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
    if (this.summaryRow() || !window.matchMedia('(hover: hover)').matches) return;
    const cell = (e.currentTarget as HTMLElement).closest('td') ?? (e.currentTarget as HTMLElement);
    const r = cell.getBoundingClientRect();
    // below the cell, or above it near the bottom of the window
    const top = r.bottom + 290 > window.innerHeight ? Math.max(8, r.top - 290) : r.bottom - 4;
    this.hoverTimer = setTimeout(() => {
      this.preview.set({ id: o.id, top, left: Math.max(8, Math.min(window.innerWidth - 328, r.left + 8)) });
      if (!this.details()[o.id]) {
        firstValueFrom(this.api.order(this.ctx.tenantId(), o.id))
          .then((d) => this.details.update((all) => ({ ...all, [o.id]: d })))
          .catch(() => this.preview.set(null));
      }
    }, 350);
  }

  protected unhover(): void {
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
    // a moment to move the pointer onto the preview itself
    this.hoverTimer = setTimeout(() => this.preview.set(null), 120);
  }

  protected keep(): void {
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
  }

  protected open(o: OrderRow): void {
    void this.router.navigate(['/sklep', this.ctx.tenantId(), 'zamowienia', o.id]);
  }
}
