import { addDocumentQr } from '../../shared/document-qr';
import { ProductPhoto } from '../../shared/product-photo';
import { FulfilmentApi, physical } from './fulfilment';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContentApi, OrdersApi } from '@shopivo/api-client';
import { ContentRevision, ORDER_STATUS_LABELS, Order, OrderAddress, OrderStatus, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, ButtonComponent, DatePipe, DialogComponent, FieldComponent, LoadingComponent,
  MoneyPipe, ToastService, icons, MenuComponent, MenuItemComponent, AvatarComponent, rxResource } from '@shopivo/shared-ui';
import { EditHeaderComponent } from '@shopivo/shared-ui';
import { Observable, firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { ORDER_TONE, PAYMENT_TONE } from './order-tones';
import { RichPreviewComponent } from '../content/rich-preview';
import { OrderInvoiceComponent } from './order-invoice';
import { OrderDownloadsComponent } from './order-downloads';
import { OrderShipmentsComponent } from './order-shipments';
import { BrandLogoComponent } from './brand-logo';
import { OrderRefundsComponent } from './order-refunds';
import { OrderAddressComponent, OrderEditComponent } from './order-edit';

type Pending = { kind: 'ship' } | { kind: 'cancel' } | null;

@Component({
  selector: 'sv-order-detail-page',
  imports: [ProductPhoto, EditHeaderComponent, OrderRefundsComponent, FormsModule, RouterLink, LucideDynamicIcon, BadgeComponent, ButtonComponent, AlertComponent, FieldComponent,
    LoadingComponent, DialogComponent, DatePipe, MoneyPipe, RichPreviewComponent, OrderShipmentsComponent, OrderInvoiceComponent, OrderDownloadsComponent, BrandLogoComponent,
    MenuComponent, MenuItemComponent, AvatarComponent, OrderEditComponent, OrderAddressComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (order.isLoading() && !order.value()) {
      <sv-loading class="mt-2" variant="detail" label="Wczytywanie zamówienia…" />
    } @else if (order.error()) {
      <sv-alert tone="error" class="mt-6">Nie znaleziono zamówienia.</sv-alert>
    } @else if (order.value(); as o) {
      <sv-edit-header [back]="['/sklep', ctx.tenantId(), 'zamowienia']" parent="Zamówienia" icon="orders" [title]="'Zamówienie #' + o.number">
        <sv-badge edit-badge [tone]="orderTone[o.status]">{{ statusLabels[o.status] }}</sv-badge>
        <sv-badge edit-badge [tone]="paymentTone[o.paymentStatus]">{{ paymentLabels[o.paymentStatus] }}</sv-badge>
        <div edit-actions class="flex flex-wrap items-center gap-2">
          <button sv-button class="order-print" variant="secondary" (click)="print()"><svg [lucideIcon]="icons.printer" />Drukuj</button>
          @if (canWrite && (o.status !== 'COMPLETED' || o.paymentStatus === 'UNPAID')) {
            <sv-menu label="Więcej akcji" triggerClass="h-9 gap-1.5 rounded-full border border-field-line bg-card px-4 text-[13.5px] font-medium text-ink shadow-[0_1px_0_rgba(15,18,16,0.05)] hover:border-field-hover hover:bg-hover">
              <span menu-trigger class="flex items-center gap-1.5">Więcej<svg [lucideIcon]="icons.chevronDown" [size]="15" /></span>
              @if (o.paymentStatus === 'UNPAID' && o.status !== 'CANCELED') {
                <button sv-menu-item type="button" (click)="run(api.markPaid(t(), o.id, o.version), 'Oznaczono jako opłacone.')"><svg [lucideIcon]="icons.payments" />Oznacz jako opłacone</button>
              }
              @if (o.status === 'CANCELED' && (o.paymentStatus === 'PAID' || (o.paymentMethod === 'ONLINE' && o.paymentStatus === 'UNPAID' && latePayment(o)))) {
                <button sv-menu-item type="button" (click)="run(api.markRefunded(t(), o.id, o.version), 'Oznaczono zwrot pieniędzy.')"><svg [lucideIcon]="icons.undo" />Oznacz zwrot pieniędzy</button>
              }
              @if (canPack()) {
                <button sv-menu-item type="button" (click)="pending.set({kind:'ship'})">Oznacz jako wysłane ręcznie</button>
              }
              @if (o.status === 'NEW' || o.status === 'PROCESSING') {
                <button sv-menu-item type="button" class="!text-danger-ink" (click)="pending.set({ kind: 'cancel' })"><svg [lucideIcon]="icons.close" />Anuluj zamówienie</button>
              }
            </sv-menu>
          }
          @if (canWrite) {
            @switch (o.status) {
              @case ('NEW') {<button sv-button class="order-next" [loading]="busy()" (click)="run(api.changeStatus(t(), o.id, 'PROCESSING', o.version), 'Przyjęto do realizacji.')"><svg [lucideIcon]="icons.check" />Przyjmij do realizacji</button>}
              @case ('PROCESSING') {
                @if (canPack()) {
                  <a sv-button class="order-next" [routerLink]="['/sklep',t(),'zamowienia',o.id,'pakowanie']"><svg [lucideIcon]="icons.box"/>Rozpocznij pakowanie</a>
                } @else {<button sv-button class="order-next" (click)="pending.set({ kind: 'ship' })"><svg [lucideIcon]="icons.shipping" />Oznacz jako wysłane</button>}}
              @case ('SHIPPED') {<button sv-button class="order-next" [loading]="busy()" (click)="run(api.changeStatus(t(), o.id, 'COMPLETED', o.version), 'Zamówienie zrealizowane.')"><svg [lucideIcon]="icons.check" />Oznacz jako zrealizowane</button>}
            }
          }
        </div>
      </sv-edit-header>
      <p class="mt-1.5 flex flex-wrap items-center gap-x-2 text-[13px] text-ink-muted">
        <span>{{ o.createdAt | svDate: 'datetime': (ctx.store()?.timezone ?? 'Europe/Warsaw') }}</span><span aria-hidden="true">·</span>
        <span>{{ o.source === 'PANEL' ? 'Dodane w panelu' : 'Sklep internetowy' }}</span><span aria-hidden="true">·</span>
        <span class="font-medium text-ink">{{ o.totalMinor | svMoney: o.currency }}</span>
      </p>

      @if (o.status === 'CANCELED') {
        <sv-alert tone="warning" class="mt-5">Zamówienie anulowane {{ o.canceledAt | svDate: 'datetime': (ctx.store()?.timezone ?? 'Europe/Warsaw') }}@if (o.cancelReason) {: {{ o.cancelReason }}}</sv-alert>
      }
      @if (plan.value()?.delayed) {
        <sv-alert class="mt-4 block" tone="warning">Status przesyłki nie zmienia się. Skontaktuj się z przewoźnikiem.</sv-alert>
      }
      @if (plan.value()?.reminder==='FAILED') {
        <sv-alert class="mt-4 block" tone="warning">Nie udało się potwierdzić wysłania przypomnienia. Sprawdź pocztę przed ponownym kontaktem.</sv-alert>
      }

      <div class="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div class="min-w-0 space-y-5">
          <!-- Fulfilment: what goes into the parcel, how it travels -->
          <section class="sv-card overflow-hidden" aria-labelledby="ful-h">
            <header class="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
              <span class="grid size-9 place-items-center rounded-full" [class]="fulfil(o).tone"><svg [lucideIcon]="icons[fulfil(o).icon]" [size]="17" /></span>
              <div class="min-w-0 flex-1">
                <h2 id="ful-h" class="text-[15px] font-semibold text-ink">{{ fulfil(o).title }} <span class="font-normal text-ink-muted">· {{ itemCount(o) }} szt.</span></h2>
                <p class="text-[12.5px] text-ink-muted">{{ o.shippingMethodName || 'Bez dostawy' }}@if (o.trackingNumber) { · nr {{ o.trackingNumber }}}</p>
              </div>
              @if (carrierBrand(o); as brand) {<sv-brand-logo [brand]="brand" class="h-9 w-20" />}
              @if (canWrite && editState.value(); as es) {
                @if (es.itemsEditable) {
                  <button sv-button size="sm" variant="secondary" (click)="editing.set(true)"><svg [lucideIcon]="icons.pencil" />Edytuj</button>
                } @else if ((o.status === 'NEW' || o.status === 'PROCESSING') && es.itemsReason) {
                  <span [title]="es.itemsReason"><button sv-button size="sm" variant="secondary" [disabled]="true" aria-describedby="edit-why"><svg [lucideIcon]="icons.pencil" />Edytuj</button></span>
                  <span id="edit-why" class="sr-only">{{ es.itemsReason }}</span>
                }
              }
            </header>
            <ul class="divide-y divide-line">
              @for (i of o.items; track i.id) {
                <li class="flex items-center gap-4 px-5 py-3.5">
                  <sv-product-photo [size]="56" [src]="i.imageUrl" />
                  <div class="min-w-0 flex-1">
                    @if (i.productId) {<a class="font-medium text-ink hover:text-primary-strong" [routerLink]="['/sklep', t(), 'produkty', i.productId]">{{ i.name }}</a>}
                    @else {<span class="font-medium text-ink">{{ i.name }}</span>}
                    <p class="mt-0.5 text-[12.5px] text-ink-muted">@if (i.variantTitle) {{{ i.variantTitle }}}@if (i.variantTitle && i.sku) { · }@if (i.sku) {SKU {{ i.sku }}}</p>
                    @if (i.parts?.length) {
                      <!-- a bundle: what to put in the parcel for this line (all sets together) -->
                      <ul class="mt-1.5 space-y-0.5 border-l-2 border-line pl-2.5 text-[12.5px] text-ink-soft" [attr.aria-label]="'Skład zestawu: ' + i.name" data-order-parts>
                        @for (part of i.parts; track $index) {
                          <li><span class="font-semibold tabular-nums text-ink">{{ part.quantity * i.quantity }} ×</span> {{ part.name }}@if (part.variantTitle) {<span class="text-ink-muted"> · {{ part.variantTitle }}</span>}@if (part.sku) {<span class="text-ink-muted"> · SKU {{ part.sku }}</span>}</li>
                        }
                      </ul>
                    }
                  </div>
                  <span class="item-units hidden whitespace-nowrap text-[13px] tabular-nums text-ink-soft sm:block">{{ i.unitPriceMinor | svMoney: o.currency }} ×
                    <span [class]="i.quantity > 1 ? 'rounded-[6px] bg-warning-soft px-1.5 py-0.5 font-semibold text-warning-ink' : 'text-ink'">{{ i.quantity }}</span></span>
                  <span class="w-24 text-right text-[13.5px] font-medium tabular-nums text-ink">{{ i.lineTotalMinor | svMoney: o.currency }}</span>
                </li>
              }
            </ul>
            @if (o.status !== 'CANCELED' && (o.shippingAddress || o.pickupPoint) && !o.shippingCarrier && !o.trackingNumber) {
              <footer class="flex flex-wrap items-center gap-3 border-t border-line bg-canvas px-5 py-3.5 text-[12.5px] text-ink-soft">
                <svg [lucideIcon]="icons.info" [size]="15" class="shrink-0 text-ink-muted" />
                <span class="min-w-0 flex-1">Ten sposób dostawy nie jest połączony z kurierem — etykietę zrobisz u przewoźnika, numer wpiszesz przy wysyłce.</span>
                <a class="font-medium text-primary-strong hover:underline" [routerLink]="['/sklep', t(), 'integracje']" [queryParams]="{ kategoria: 'wysylka' }">Połącz kuriera</a>
              </footer>
            }
          </section>

          @if (o.shippingCarrier) {
            <sv-order-shipments class="block" [order]="o" [plan]="plan.value()" (changed)="order.reload();plan.reload()" />
          }

          <!-- Payment -->
          <section class="sv-card overflow-hidden" aria-labelledby="pay-h">
            <header class="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
              <span class="grid size-9 place-items-center rounded-full" [class]="o.paymentStatus === 'PAID' ? 'bg-success-soft text-success-ink' : 'bg-warning-soft text-warning-ink'">
                <svg [lucideIcon]="icons.payments" [size]="17" /></span>
              <div class="min-w-0 flex-1">
                <h2 id="pay-h" class="text-[15px] font-semibold text-ink">{{ o.paymentStatus === 'PAID' ? 'Opłacone' : o.paymentStatus === 'REFUNDED' ? 'Zwrócone' : o.status === 'CANCELED' ? 'Zamówienie anulowane' : 'Oczekuje na płatność' }}</h2>
                <p class="text-[12.5px] text-ink-muted">{{ methodLabels[o.paymentMethod] }}@if (o.paidAt) { · {{ o.paidAt | svDate: 'datetime': (ctx.store()?.timezone ?? 'Europe/Warsaw') }}}</p>
              </div>
              @if (canWrite && o.paymentStatus === 'UNPAID' && o.status !== 'CANCELED') {
                <button sv-button size="sm" variant="secondary" [loading]="busy()" (click)="run(api.markPaid(t(), o.id, o.version), 'Oznaczono jako opłacone.')">Oznacz jako opłacone</button>
              }
            </header>
            <dl class="space-y-2 px-5 py-4 text-[13px]">
              <div class="flex justify-between gap-4"><dt class="text-ink-soft">Produkty <span class="text-ink-muted">· {{ itemCount(o) }} szt.</span></dt><dd class="tabular-nums">{{ o.subtotalMinor | svMoney: o.currency }}</dd></div>
              @if (o.discountMinor > 0) {
                <div class="flex justify-between gap-4 text-success-ink"><dt>Rabat{{ o.discountCode ? ' · kod ' + o.discountCode : '' }}</dt><dd class="tabular-nums">−{{ o.discountMinor | svMoney: o.currency }}</dd></div>
              }
              @if (o.shippingMethodName) {
                <div class="flex justify-between gap-4"><dt class="text-ink-soft">Dostawa <span class="text-ink-muted">· {{ o.shippingMethodName }}</span></dt><dd class="tabular-nums">{{ o.shippingMinor ? (o.shippingMinor | svMoney: o.currency) : 'bezpłatna' }}</dd></div>
              }
              @if (o.paymentFeeMinor) {
                <div class="flex justify-between gap-4"><dt class="text-ink-soft">Opłata za pobranie</dt><dd class="tabular-nums">{{ o.paymentFeeMinor | svMoney: o.currency }}</dd></div>
              }
              @if (o.giftFeeMinor) {
                <div class="flex justify-between gap-4"><dt class="text-ink-soft">Liścik do prezentu</dt><dd class="tabular-nums">{{ o.giftFeeMinor | svMoney: o.currency }}</dd></div>
              }
              @if (o.giftWrapFeeMinor) {
                <div class="flex justify-between gap-4"><dt class="text-ink-soft">Pakowanie na prezent</dt><dd class="tabular-nums">{{ o.giftWrapFeeMinor | svMoney: o.currency }}</dd></div>
              }
              <div class="flex justify-between gap-4 border-t border-line pt-3 text-[15px] font-semibold text-ink"><dt>Razem</dt><dd class="tabular-nums">{{ o.totalMinor | svMoney: o.currency }}</dd></div>
              <div class="flex justify-between gap-4 text-[12px] text-ink-muted"><dt>w tym VAT</dt><dd class="tabular-nums">{{ o.taxMinor | svMoney: o.currency }}</dd></div>
              @if (o.giftCardMinor) {
                <div class="flex justify-between gap-4 border-t border-line pt-3" data-order-gift-card><dt class="text-ink-soft">Karta podarunkowa</dt><dd class="tabular-nums">−{{ o.giftCardMinor | svMoney: o.currency }}</dd></div>
                @if (o.totalMinor - o.giftCardMinor > 0) {
                  <div class="flex justify-between gap-4 font-medium text-ink"><dt>Do zapłaty · {{ methodLabels[o.paymentMethod] }}</dt><dd class="tabular-nums">{{ o.totalMinor - o.giftCardMinor | svMoney: o.currency }}</dd></div>
                }
              }
              @if (o.paymentStatus === 'PAID' && editState.value()?.paidMinor != null) {
                <div class="flex justify-between gap-4 border-t border-line pt-3"><dt class="text-ink-soft">Wpłacono</dt>
                  <dd class="font-medium tabular-nums">{{ editState.value()!.paidMinor! | svMoney: o.currency }}</dd></div>
              } @else if (o.paymentStatus === 'PAID' || o.paymentStatus === 'REFUNDED') {
                <div class="flex justify-between gap-4 border-t border-line pt-3"><dt class="text-ink-soft">Pierwotna wpłata</dt>
                  <dd class="font-medium tabular-nums">{{ o.totalMinor | svMoney: o.currency }}</dd></div>
              }
            </dl>
            @if (o.paymentStatus === 'PAID' && editState.value()?.balanceMinor; as balance) {
              <div class="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3.5 text-[13px]">
                <p class="min-w-0 flex-1">
                  <span class="font-medium" [class]="balance > 0 ? 'text-warning-ink' : 'text-info-ink'">{{ balance > 0 ? 'Do dopłaty przez klienta' : 'Do zwrotu klientowi' }}:
                    <span class="tabular-nums">{{ abs(balance) | svMoney: o.currency }}</span></span>
                  <span class="block text-[12px] text-ink-muted">{{ balance > 0
                    ? 'Zamówienie zmieniono po opłaceniu. Gdy klient dopłaci, oznacz różnicę jako rozliczoną.'
                    : o.paymentMethod === 'ONLINE' ? 'Zwróć kwotę przyciskiem „Zwróć pieniądze” poniżej, a potem oznacz różnicę jako rozliczoną.'
                    : 'Zwróć kwotę klientowi, np. przelewem, a potem oznacz różnicę jako rozliczoną.' }}</span>
                </p>
                @if (canWrite) {
                  <button sv-button size="sm" variant="secondary" [loading]="busy()" (click)="run(api.settleBalance(t(), o.id, o.version), 'Różnica rozliczona.')">Oznacz jako rozliczone</button>
                }
              </div>
            }
            @if (o.paymentMethod === 'ONLINE' && (o.paymentStatus !== 'UNPAID' || o.status === 'CANCELED')) {
              <sv-order-refunds [orderId]="o.id" [canceled]="o.status === 'CANCELED'" [settled]="o.paymentStatus === 'REFUNDED'" (refunded)="order.reload()" />
            }
          </section>

          <!-- Timeline -->
          <section class="sv-card" aria-labelledby="tl-h">
            <h2 id="tl-h" class="px-5 pt-5 text-[15px] font-semibold text-ink">Historia</h2>
            @if (canWrite) {
              <form class="mx-5 mt-4 rounded-[12px] border border-line-strong bg-card focus-within:border-ink" (ngSubmit)="addNote()">
                <label class="sr-only" for="o-note">Notatka</label>
                <textarea id="o-note" name="note" rows="2" maxlength="1000" class="block w-full resize-none rounded-t-[12px] bg-transparent px-3.5 py-3 text-[13.5px] outline-none placeholder:text-ink-muted"
                  placeholder="Dodaj notatkę — widzi ją tylko Twój zespół" [(ngModel)]="note"></textarea>
                <div class="flex items-center justify-between gap-3 border-t border-line px-3 py-2">
                  <span class="text-[12px] text-ink-muted">Klient nie widzi notatek.</span>
                  <button sv-button size="sm" type="submit" [disabled]="!note.trim()">Dodaj</button>
                </div>
              </form>
            }
            <ol class="relative mx-5 mb-5 mt-5 space-y-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line">
              @for (e of timeline(o); track $index) {
                <li class="relative flex gap-3.5 text-[13px]">
                  <span class="relative z-[1] mt-1.5 size-[11px] shrink-0 rounded-full ring-4 ring-card" [class]="e.type === 'NOTE' ? 'bg-violet' : e.type === 'STATUS' ? 'bg-primary' : e.type === 'AUTOMATION' ? 'bg-warning' : 'bg-field-hover'"></span>
                  <div class="min-w-0 flex-1">
                    <p class="text-ink" [class]="e.type === 'NOTE' ? 'rounded-[10px] bg-canvas px-3 py-2' : ''">{{ e.message }}</p>
                    <p class="mt-0.5 text-[12px] text-ink-muted">{{ e.createdAt | svDate: 'datetime': (ctx.store()?.timezone ?? 'Europe/Warsaw') }}@if (e.actorName) { · {{ e.actorName }}}@if (e.type === 'NOTE') { · wewnętrzne}</p>
                  </div>
                </li>
              }
            </ol>
          </section>
        </div>

        <div class="min-w-0 space-y-5">
          @if (plan.value(); as p) {
            <section class="sv-card p-5 text-sm">
              <div class="flex items-center justify-between gap-2">
                <h2 class="flex items-center gap-2 font-semibold"><svg [lucideIcon]="icons.box" [size]="18"/>Realizacja</h2>
                @if(p.tag){<span class="max-w-40 truncate rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary-strong">{{p.tag}}</span>}
              </div>
              <p class="mt-3 text-ink-soft">{{ guidance(o) }}</p>
              @for(line of p.lines;track line.id){
                @if(line.delivery){<p class="mt-2 text-xs text-ink-soft">PDF · {{line.delivery==='SENT'?'wysłano':line.delivery==='FAILED'?'błąd wysyłki':line.delivery==='SENDING'?'wysyłanie':'oczekuje na wysyłkę'}}</p>}
              }
              @if(canWrite && failedFiles() && o.paymentStatus==='PAID' && o.status!=='CANCELED'){
                <button class="sv-link mt-2" [disabled]="busy()" (click)="retryFiles(o)">Ponów wysyłkę PDF</button>
              }
              @if (p.packedAt) { <p class="mt-2 text-xs text-ink-muted">Spakowano {{p.packedAt | svDate:'datetime':(ctx.store()?.timezone ?? 'Europe/Warsaw')}} · Paczki: {{p.parcels}}</p> }
              @if (canWrite) {
                @if (editingTag()) {
                  <form class="mt-3 flex gap-2" (ngSubmit)="saveTag(o)">
                    <input class="sv-input min-w-0" name="tag" aria-label="Tag zamówienia" placeholder="np. Priorytet" maxlength="32" [(ngModel)]="tag"/>
                    <button sv-button size="sm" [loading]="busy()">{{tag.trim()?'Zapisz':'Usuń'}}</button>
                  </form>
                } @else {
                  <button class="sv-link mt-3 text-xs" (click)="tag=p.tag||'';editingTag.set(true)">{{p.tag?'Edytuj tag':'+ Dodaj tag'}}</button>
                }
              }
            </section>
          }
          @if (o.customerNote) {
            <section class="rounded-[var(--radius-card)] border border-warning/40 bg-warning-soft px-5 py-4" aria-label="Uwagi klienta">
              <p class="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.05em] text-warning-ink"><svg [lucideIcon]="icons.info" [size]="14" />Uwagi klienta</p>
              <p class="mt-1.5 text-[13.5px] leading-5 text-ink">{{ o.customerNote }}</p>
            </section>
          }

          @if (o.giftWrap || o.giftMessage) {
            <section class="rounded-[var(--radius-card)] border border-line bg-surface px-5 py-4" aria-label="Prezent">
              <p class="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.05em] text-ink-muted"><svg [lucideIcon]="icons.gift" [size]="14" />To prezent</p>
              @if (o.giftWrap) {
                <p class="mt-1.5 text-[13.5px] font-semibold text-ink">Zapakuj na prezent</p>
                <p class="text-[12px] text-ink-muted">Klient wybrał pakowanie na prezent. Nie wkładaj do paczki dokumentu z cenami.</p>
              }
              @if (o.giftMessage) {
                <p class="mt-2 text-[12px] font-medium text-ink-soft">Liścik</p>
                <p class="mt-0.5 whitespace-pre-wrap break-words text-[13.5px] leading-5 text-ink">{{ o.giftMessage }}</p>
                <p class="mt-2 text-[12px] text-ink-muted">Drukuje się razem z listą pakowania (Drukuj) — do wycięcia.</p>
              }
            </section>
          }

          <section class="sv-card p-5" aria-labelledby="cus-h">
            <h2 id="cus-h" class="text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-muted">Klient</h2>
            <div class="mt-3 flex items-center gap-3">
              <sv-avatar [name]="o.firstName + ' ' + o.lastName" />
              <div class="min-w-0">
                @if (o.customerId) {<a class="font-medium text-ink hover:text-primary-strong" [routerLink]="['/sklep', t(), 'klienci', o.customerId]">{{ o.firstName }} {{ o.lastName }}</a>}
                @else {<p class="font-medium text-ink">{{ o.firstName }} {{ o.lastName }}</p>}
                @if (customer.value(); as c) {<p class="text-[12.5px] text-ink-muted">{{ c.ordersCount === 1 ? 'Pierwsze zamówienie' : c.ordersCount + ' zamówień · ' + (c.totalSpentMinor | svMoney: o.currency) }}</p>}
              </div>
            </div>
            <ul class="mt-4 space-y-1.5 text-[13px]">
              <li class="group flex items-center gap-2.5"><svg [lucideIcon]="icons.mail" [size]="15" class="shrink-0 text-ink-muted" />
                <a class="min-w-0 flex-1 truncate text-ink hover:text-primary-strong" [href]="'mailto:' + o.email">{{ o.email }}</a>
                <button type="button" class="grid size-7 place-items-center rounded-[8px] text-ink-muted opacity-0 hover:bg-hover hover:text-ink focus-visible:opacity-100 group-hover:opacity-100" aria-label="Kopiuj e-mail" (click)="copy(o.email, 'E-mail')"><svg [lucideIcon]="icons.copy" [size]="14" /></button></li>
              @if (o.phone) {
                <li class="group flex items-center gap-2.5"><svg [lucideIcon]="icons.smartphone" [size]="15" class="shrink-0 text-ink-muted" />
                  <a class="min-w-0 flex-1 truncate text-ink hover:text-primary-strong" [href]="'tel:' + o.phone">{{ o.phone }}</a>
                  <button type="button" class="grid size-7 place-items-center rounded-[8px] text-ink-muted opacity-0 hover:bg-hover hover:text-ink focus-visible:opacity-100 group-hover:opacity-100" aria-label="Kopiuj telefon" (click)="copy(o.phone, 'Telefon')"><svg [lucideIcon]="icons.copy" [size]="14" /></button></li>
              }
            </ul>
          </section>

          @if (o.shippingAddress || o.pickupPoint) {
            <section class="sv-card p-5" aria-labelledby="addr-h">
              <div class="flex items-center justify-between gap-3">
                <h2 id="addr-h" class="text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-muted">{{ o.pickupPoint ? 'Odbiór w punkcie' : 'Adres dostawy' }}</h2>
                <span class="flex items-center gap-1">
                  @if (canWrite && o.shippingAddress && editState.value()?.addressEditable) {
                    <button type="button" class="inline-flex items-center gap-1 rounded-[8px] px-2 py-1 text-[12px] text-ink-muted hover:bg-hover hover:text-ink" (click)="editingAddress.set(true)"><svg [lucideIcon]="icons.pencil" [size]="13" />Zmień</button>
                  }
                  <button type="button" class="inline-flex items-center gap-1 rounded-[8px] px-2 py-1 text-[12px] text-ink-muted hover:bg-hover hover:text-ink" (click)="copy(addressText(o), 'Adres')"><svg [lucideIcon]="icons.copy" [size]="13" />Kopiuj</button>
                </span>
              </div>
              @if (o.pickupPoint; as p) {
                <p class="mt-3 text-[13.5px] font-medium text-ink">{{ p.code }}</p>
                <p class="text-[13px] text-ink-soft">{{ p.address }}</p>
              }
              @if (o.shippingAddress; as a) {
                <address class="mt-3 whitespace-pre-line text-[13.5px] not-italic leading-6 text-ink">{{ lines(a) }}</address>
                <a class="mt-2 inline-flex items-center gap-1 text-[12.5px] font-medium text-primary-strong hover:underline" target="_blank" rel="noopener"
                  [href]="'https://www.google.com/maps/search/?api=1&query=' + mapQuery(a)">Pokaż na mapie<svg [lucideIcon]="icons.external" [size]="12" /></a>
              }
            </section>
          }

          @if (o.billing; as b) {
            <section class="sv-card p-5" aria-labelledby="bill-h">
              <h2 id="bill-h" class="text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-muted">Dane do faktury</h2>
              <p class="mt-3 text-[13.5px] font-medium text-ink">{{ b.companyName }}</p>
              <p class="text-[13px] text-ink-soft">NIP {{ b.taxId }}</p>
              @if (b.address) {<address class="mt-1 whitespace-pre-line text-[13px] not-italic text-ink-soft">{{ lines(b.address) }}</address>}
              @else {<p class="text-[12px] text-ink-muted">Adres jak do dostawy</p>}
            </section>
          }

          <sv-order-downloads class="block" [orderId]="o.id" [paid]="o.paymentStatus === 'PAID'" [canceled]="o.status === 'CANCELED'" />

          <sv-order-invoice class="block" [orderId]="o.id" [canceled]="o.status === 'CANCELED'" [paidAt]="o.paidAt" />

          @if (o.termsAcceptedAt) {
            <p class="px-1 text-[12px] text-ink-muted">Regulamin zaakceptowany {{ o.termsAcceptedAt | svDate: 'datetime': (ctx.store()?.timezone ?? 'Europe/Warsaw') }}
              @if (o.termsRevisionId) {· <button type="button" class="sv-link" (click)="showTerms(o.termsRevisionId)">pokaż tę wersję</button>}</p>
          }
        </div>
      </div>

      <sv-dialog [heading]="pending()?.kind === 'ship' ? 'Wysyłka zamówienia #' + o.number : 'Anulować zamówienie #' + o.number + '?'"
        [open]="!!pending()" (closed)="pending.set(null)">
        @if (pending()?.kind === 'ship') {
          @if (o.paymentStatus === 'UNPAID' && o.paymentMethod !== 'COD') {
            <sv-alert tone="warning">Brak potwierdzenia wpłaty. Sprawdź rozliczenie przed wysyłką.</sv-alert>
          }
          <p>Rozliczymy stan magazynowy. Jeśli kurier już potwierdził doręczenie, zamówienie zostanie zakończone bez ponownego powiadomienia.</p>
          <sv-field label="Numer przesyłki" for="tracking" [optional]="true" class="mt-4 block">
            <input id="tracking" class="sv-input" maxlength="80" [(ngModel)]="tracking" />
          </sv-field>
        } @else {
          <p>Zarezerwowane produkty wrócą do sprzedaży, a klient dostanie e-mail.@if (o.paymentStatus === 'PAID') { @if (o.paymentMethod === 'ONLINE') { Pieniądze możesz zwrócić przyciskiem „Zwróć pieniądze” w sekcji płatności.} @else { Zwrot pieniędzy wykonaj samodzielnie i oznacz go w zamówieniu.}}</p>
          <sv-field label="Powód" for="reason" [optional]="true" class="mt-4 block">
            <input id="reason" class="sv-input" maxlength="300" [(ngModel)]="reason" />
          </sv-field>
        }
        <ng-container dialog-actions>
          <button sv-button variant="secondary" type="button" (click)="pending.set(null)">Zamknij</button>
          @if (pending()?.kind === 'ship') {
            <button sv-button type="button" [loading]="busy()" (click)="ship(o)">Potwierdź wysyłkę</button>
          } @else {
            <button sv-button variant="danger" type="button" [loading]="busy()" (click)="cancel(o)">Anuluj zamówienie</button>
          }
        </ng-container>
      </sv-dialog>

      @if (canWrite) {
        <sv-order-edit [order]="o" [open]="editing()" (closed)="editing.set(false)" (saved)="edited($event)" />
        <sv-order-address [order]="o" [open]="editingAddress()" (closed)="editingAddress.set(false)" (saved)="edited($event)" />
      }

      <sv-dialog heading="Regulamin zaakceptowany przez klienta" [open]="!!terms()" (closed)="terms.set(null)">
        @if (terms(); as r) {
          <p class="text-[12px] text-ink-muted">{{ r.title }} · wersja opublikowana {{ r.publishedAt | svDate: 'datetime': (ctx.store()?.timezone ?? 'Europe/Warsaw') }}</p>
          <div class="mt-3 max-h-[60vh] overflow-y-auto rounded-[8px] border border-line p-4"><sv-rich-preview [source]="r.body" /></div>
        }
        <ng-container dialog-actions><button sv-button variant="secondary" type="button" (click)="terms.set(null)">Zamknij</button></ng-container>
      </sv-dialog>
    }

    @if (order.value(); as o) {
      <!-- Packing slip: only on paper (Drukuj) -->
      <section class="print-slip hidden" aria-hidden="true">
        <header style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:10px">
          <div><div style="font-size:20px;font-weight:700">Zamówienie #{{ o.number }}</div><div style="font-size:12px;color:#555">{{ o.createdAt | svDate: 'datetime': (ctx.store()?.timezone ?? 'Europe/Warsaw') }} · {{ ctx.store()?.name }}</div></div>
          <div style="text-align:right;font-size:12px"><div style="font-weight:600">{{ o.shippingMethodName }}</div>
            <div>{{ methodLabels[o.paymentMethod] }} · {{ paymentLabels[o.paymentStatus] }}</div>@if (o.trackingNumber) {<div>Nr przesyłki: {{ o.trackingNumber }}</div>}</div>
        </header>
        @if (o.giftWrap) {
          <div style="margin-top:12px;border:2px solid #111;border-radius:6px;padding:8px 12px;font-size:15px;font-weight:700">🎁 ZAPAKUJ NA PREZENT <span style="font-size:12px;font-weight:400">— bez dokumentów z cenami w paczce</span></div>
        }
        <div style="display:flex;gap:32px;margin:14px 0;font-size:13px">
          <div><div style="font-size:11px;text-transform:uppercase;color:var(--color-ink-muted);letter-spacing:.05em">Odbiorca</div>
            @if (o.pickupPoint; as pp) {<div style="font-weight:600">Paczkomat {{ pp.code }}</div><div>{{ pp.address }}</div>}
            @if (o.shippingAddress; as a) {<div style="white-space:pre-line">{{ lines(a) }}</div>}
            <div>{{ o.phone }}</div><div>{{ o.email }}</div></div>
          @if (o.customerNote) {<div style="max-width:300px"><div style="font-size:11px;text-transform:uppercase;color:var(--color-ink-muted);letter-spacing:.05em">Uwagi klienta</div><div>{{ o.customerNote }}</div></div>}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead><tr style="text-align:left;border-bottom:1px solid #999"><th style="padding:6px 4px;width:28px">✓</th><th style="padding:6px 4px">Produkt</th><th style="padding:6px 4px">SKU</th><th style="padding:6px 4px;text-align:right">Ilość</th></tr></thead>
          <tbody>
            @for (i of o.items; track i.id) {
              <tr style="border-bottom:1px solid #ddd"><td style="padding:8px 4px"><span style="display:inline-block;width:14px;height:14px;border:1.5px solid #333"></span></td>
                <td style="padding:8px 4px">@if (i.imageUrl) {<img [src]="i.imageUrl" alt="" width="44" height="44" style="object-fit:contain;vertical-align:middle;margin-right:10px"/>}{{ i.name }}@if (i.variantTitle) {<span style="color:#555"> · {{ i.variantTitle }}</span>}</td>
                <td style="padding:8px 4px;color:#555">{{ i.sku || '—' }}</td><td style="padding:8px 4px;text-align:right;font-weight:700;font-size:15px">{{ i.quantity }}</td></tr>
              <!-- a bundle: tick each part (total for all sets of the line) -->
              @for (part of i.parts ?? []; track $index) {
                <tr style="border-bottom:1px solid #eee"><td style="padding:5px 4px 5px 18px"><span style="display:inline-block;width:12px;height:12px;border:1.5px solid #333"></span></td>
                  <td style="padding:5px 4px 5px 18px;color:#333">↳ {{ part.name }}@if (part.variantTitle) {<span style="color:#555"> · {{ part.variantTitle }}</span>}</td>
                  <td style="padding:5px 4px;color:#555">{{ part.sku || '—' }}</td><td style="padding:5px 4px;text-align:right;font-weight:600">{{ part.quantity * i.quantity }}</td></tr>
              }
            }
          </tbody>
        </table>
        @if (!o.giftWrap && !o.giftMessage) {
          <div style="margin-top:10px;text-align:right;font-size:13px">Razem: <b>{{ o.totalMinor | svMoney: o.currency }}</b></div>
        }
        @if (o.giftMessage) {
          <!-- the gift card to cut out and put in the parcel: no prices, no order data -->
          <div style="margin-top:36px;border-top:1px dashed #999;padding-top:6px;font-size:10px;color:#777">✂ Liścik do prezentu — wytnij i włóż do paczki</div>
          <div style="margin-top:12px;width:340px;min-height:120px;border:1px solid #bbb;border-radius:8px;padding:22px 24px;font-size:15px;line-height:1.55;white-space:pre-wrap;word-break:break-word">{{ o.giftMessage }}</div>
        }
      </section>
    }
  `,
})
export class OrderDetailPage {
  protected readonly ctx = inject(StoreContext);
  protected readonly api = inject(OrdersApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly statusLabels = ORDER_STATUS_LABELS;
  protected readonly paymentLabels = PAYMENT_STATUS_LABELS;
  protected readonly methodLabels = PAYMENT_METHOD_LABELS;
  protected readonly orderTone = ORDER_TONE;
  protected readonly paymentTone = PAYMENT_TONE;
  protected readonly canWrite = this.ctx.can('ORDERS_WRITE');
  private readonly content = inject(ContentApi);
  protected readonly terms = signal<ContentRevision | null>(null);

  protected async showTerms(revisionId: string): Promise<void> {
    try {
      this.terms.set(await firstValueFrom(this.content.revision(this.t(), revisionId)));
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }

  readonly orderId = input.required<string>();
  protected readonly t = computed(() => this.ctx.tenantId());
  protected readonly order = rxResource({
    params: () => ({ t: this.ctx.tenantId(), id: this.orderId() }),
    stream: ({ params }) => this.api.order(params.t, params.id),
  });
  /** What can be changed now (products, address) and the payment difference; follows the order's version. */
  protected readonly editState = rxResource({
    params: () => { const o = this.order.value(); return o ? { t: this.t(), id: o.id, v: o.version } : undefined; },
    stream: ({ params }) => this.api.editState(params.t, params.id),
  });
  protected readonly editing = signal(false);
  protected readonly editingAddress = signal(false);
  protected readonly busy = signal(false);
  protected readonly pending = signal<Pending>(null);
  protected note = '';
  protected tracking = '';
  protected reason = '';

  private readonly fulfilment=inject(FulfilmentApi);
  protected readonly plan=rxResource({
    params:()=>({t:this.t(),id:this.orderId()}),
    stream:({params})=>this.fulfilment.plan(params.t,params.id)
  });
  protected readonly canPack=computed(()=>{
    const p=this.plan.value(),o=this.order.value();
    return !!(o && p && o.status==='PROCESSING' && !p.packedAt && physical(o,p).length &&
      (o.paymentStatus==='PAID'||(o.paymentMethod==='COD' && o.paymentStatus==='UNPAID')));
  });
  protected guidance(o:Order) {
    if(o.status==='CANCELED'||o.status==='COMPLETED') return this.statusLabels[o.status];
    if(o.status==='SHIPPED') return 'Przesyłka w drodze do klienta.';
    if(o.paymentStatus==='REFUNDED') return 'Zwrócono płatność. Sprawdź status zamówienia.';
    if(o.paymentStatus==='UNPAID' && o.paymentMethod!=='COD') return 'Poczekaj na potwierdzenie wpłaty przed wysyłką.';
    if(o.status==='NEW') return 'Możesz przyjąć zamówienie do realizacji.';
    if(this.canPack()) return 'Sprawdź warianty i liczbę sztuk w trybie pakowania.';
    return this.plan.value()?.packedAt?'Potwierdź wysyłkę po przekazaniu paczek.':'Zamówienie w realizacji.';
  }
  protected failedFiles=computed(()=>this.plan.value()?.lines.some(l=>l.delivery==='FAILED'));
  protected async retryFiles(o:Order) {
    if(!confirm('Ponownie wysłać pliki po błędzie? Upewnij się, że klient ich nie otrzymał.'))return;
    this.busy.set(true);
    try{await firstValueFrom(this.fulfilment.retry(this.t(),o.id));this.plan.reload();this.order.reload();}
    catch(e){this.toast.error(ApiError.from(e).message);}finally{this.busy.set(false);}
  }
  protected tag='';
  protected editingTag=signal(false);
  protected async saveTag(o:Order) {
    this.busy.set(true);
    try {this.plan.set(await firstValueFrom(this.fulfilment.tag(this.t(),o.id,this.tag)));this.editingTag.set(false);this.order.reload();}
    catch(e){this.toast.error(ApiError.from(e).message);}
    finally{this.busy.set(false);}
  }

  protected readonly customer = rxResource({
    params: () => { const o = this.order.value(); return o?.customerId ? { t: this.t(), id: o.customerId } : undefined; },
    stream: ({ params }) => this.api.customer(params.t, params.id),
  });

  protected itemCount(o: Order): number {
    return o.items.reduce((n, i) => n + i.quantity, 0);
  }

  /** The parcel's state, in the fulfilment card's header. */
  protected fulfil(o: Order): { title: string; tone: string; icon: 'box' | 'shipping' | 'check' | 'close' } {
    switch (o.status) {
      case 'SHIPPED': return { title: 'Wysłane', tone: 'bg-info-soft text-info-ink', icon: 'shipping' };
      case 'COMPLETED': return { title: 'Doręczone', tone: 'bg-success-soft text-success-ink', icon: 'check' };
      case 'CANCELED': return { title: 'Anulowane', tone: 'bg-canvas text-ink-muted', icon: 'close' };
      default: return { title: 'Do wysłania', tone: 'bg-warning-soft text-warning-ink', icon: 'box' };
    }
  }

  /** Logo of the carrier behind the delivery method ("apaczka:21" → apaczka). */
  protected carrierBrand(o: Order): string | null {
    return o.shippingCarrier ? o.shippingCarrier.split(':')[0] : o.pickupPoint?.carrier ?? null;
  }

  /** Newest first, like an activity feed. */
  protected timeline(o: Order) {
    return [...o.events].reverse();
  }

  protected addressText(o: Order): string {
    const parts = [o.pickupPoint ? `${o.pickupPoint.code}, ${o.pickupPoint.address}` : '', o.shippingAddress ? this.lines(o.shippingAddress) : ''];
    return parts.filter(Boolean).join('\n');
  }

  protected mapQuery(a: OrderAddress): string {
    return encodeURIComponent([a.line1, a.line2, a.postalCode, a.city].filter(Boolean).join(', '));
  }

  protected async copy(text: string, what: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toast.success(`${what} skopiowany.`);
    } catch {
      this.toast.error('Nie udało się skopiować — zaznacz tekst ręcznie.');
    }
  }

  protected print(): void {
    const slip = document.querySelector('.print-slip');
    const win = window.open('', '_blank', 'width=820,height=900');
    if (!slip || !win) return;
    win.document.write(`<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>Zamówienie #${this.order.value()?.number ?? ''}</title>
      <style>body{font-family:Inter,system-ui,sans-serif;color:var(--color-ink);margin:24px}@page{margin:14mm}</style></head><body>${slip.innerHTML}</body></html>`);
    win.document.close();
    win.focus();
    void Promise.allSettled([
      addDocumentQr(win.document, 'ORDER', this.order.value()!.id),
      ...Array.from(win.document.images, image => image.decode()),
    ]).then(() => {
      if (!win.closed) win.print();
    });
  }

  protected lines(a: OrderAddress): string {
    return [a.name, a.company, a.line1, a.line2, `${a.postalCode} ${a.city}`, a.countryCode !== 'PL' ? a.countryCode : null, a.phone]
      .filter(Boolean).join('\n');
  }

  protected abs(n: number): number {
    return Math.abs(n);
  }

  protected edited(o: Order): void {
    this.editing.set(false);
    this.editingAddress.set(false);
    this.order.set(o);
  }

  protected latePayment(o: Order): boolean {
    return o.events.some((event) => event.type === 'PAYMENT' && event.message.startsWith('Wpłata online po anulowaniu'));
  }

  protected async run(action: Observable<Order>, success: string): Promise<void> {
    this.busy.set(true);
    try {
      this.order.set(await firstValueFrom(action));
      this.toast.success(success);
      this.pending.set(null);
    } catch (e) {
      const err = ApiError.from(e);
      this.toast.error(err.message);
      if (err.code === 'VERSION_CONFLICT') this.order.reload();
    } finally {
      this.busy.set(false);
    }
  }

  protected ship(o: Order): Promise<void> {
    return this.run(this.api.changeStatus(this.t(), o.id, 'SHIPPED' as OrderStatus, o.version, { trackingNumber: this.tracking.trim() || null }),
      'Zaktualizowano status zamówienia.');
  }

  protected cancel(o: Order): Promise<void> {
    return this.run(this.api.changeStatus(this.t(), o.id, 'CANCELED' as OrderStatus, o.version, { reason: this.reason.trim() || null }),
      'Zamówienie anulowane.');
  }

  protected async addNote(): Promise<void> {
    const o = this.order.value();
    if (!o || !this.note.trim()) return;
    await this.run(this.api.addNote(this.t(), o.id, this.note.trim()), 'Dodano notatkę.');
    this.note = '';
  }
}
