import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContentApi } from '@shopivo/api-client';
import { ContentKind, ContentStatus, Redirect } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, DatePipe, ButtonComponent, CardComponent, EmptyStateComponent, FieldComponent, LoadingComponent, DialogComponent, MenuComponent, MenuItemComponent,
  PageHeaderComponent, TabOption, TabsComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { NavigationEditorComponent } from './navigation-editor';
import { BlogListComponent } from './blog-list';
import { LegalDocumentsComponent } from './legal-documents';
import { PageTemplatesComponent } from './starter-pages';
import { StoreModulesComponent } from './store-modules';
import { FaqManagerComponent } from './faq-manager';
import { SeoGoogleComponent } from './seo-google';
import { ContactEditorComponent } from './contact-editor';
import { SectionTabsComponent } from '../store/section-tabs';

type Tab = 'strony' | 'blog' | 'kontakt' | 'faq' | 'seo' | 'menu' | 'przekierowania';

/** Pages (with the legal documents checklist), blog posts and redirects. */
@Component({
  selector: 'sv-content-page',
  imports: [DialogComponent, MenuComponent, MenuItemComponent, SectionTabsComponent, FormsModule, RouterLink, DatePipe, NgTemplateOutlet, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent,
    AlertComponent, LoadingComponent, EmptyStateComponent, TabsComponent, FieldComponent, NavigationEditorComponent, LegalDocumentsComponent, PageTemplatesComponent, StoreModulesComponent, BlogListComponent, FaqManagerComponent, SeoGoogleComponent, ContactEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Strony i blog" description="Treści sklepu: dokumenty prawne, strony informacyjne, blog, FAQ, menu i widoczność w wyszukiwarkach.">
      @if (canWrite && (tab() === 'strony' || tab() === 'blog')) {
        @if (tab() === 'blog') {
          <a sv-button [routerLink]="['/sklep', ctx.tenantId(), 'blog', 'nowy']"><svg [lucideIcon]="icons.plus" />Nowy wpis</a>
        } @else {
          <a sv-button [routerLink]="['/sklep', ctx.tenantId(), 'tresci', 'nowa']" [queryParams]="{ rodzaj: 'PAGE' }"><svg [lucideIcon]="icons.plus" />Nowa strona</a>
        }
      }
    </sv-page-header>

    <sv-section-tabs section="tresci" />

    @if (tab() === 'strony') {
      <div role="tabpanel" id="panel-strony" aria-labelledby="tab-strony">
        <sv-legal-documents />
        <section class="mt-8" aria-labelledby="pages-heading">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="pages-heading" class="text-[15px] font-semibold text-ink">Strony informacyjne</h2>
              <p class="mt-0.5 text-[13px] text-ink-soft">Na przykład O nas, Jak złożyć zamówienie czy Tabela rozmiarów. Linki możesz pokazać w stopce i w menu sklepu.</p>
            </div>
            @if (canWrite) {<sv-page-templates />}
          </div>
          <sv-card class="mt-3" [flush]="true">
            <ng-container *ngTemplateOutlet="list" />
          </sv-card>
        </section>
        <sv-store-modules />
      </div>
    } @else if (tab() === 'blog') {
      <div role="tabpanel" id="panel-blog" aria-labelledby="tab-blog"><sv-blog-list /></div>
    } @else if (tab() === 'kontakt') {
      <div role="tabpanel" id="panel-kontakt" aria-labelledby="tab-kontakt"><sv-contact-editor /></div>
    } @else if (tab() === 'faq') {
      <div role="tabpanel" id="panel-faq" aria-labelledby="tab-faq"><sv-faq-manager /></div>
    } @else if (tab() === 'seo') {
      <div role="tabpanel" id="panel-seo" aria-labelledby="tab-seo"><sv-seo-google /></div>
    } @else if (tab() === 'menu') {
      <div role="tabpanel" id="panel-menu" aria-labelledby="tab-menu"><sv-navigation-editor /></div>
    } @else {
      <div role="tabpanel" id="panel-przekierowania" aria-labelledby="tab-przekierowania">
        <sv-card class="mt-6" heading="Przekierowania 301" subheading="Kierują klientów i wyszukiwarki ze starych adresów pod nowe. Gdy zmienisz adres produktu, kategorii, strony lub wpisu, przekierowanie dodamy automatycznie.">
          @if (canSeo) {
            <form class="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" (ngSubmit)="addRedirect()">
              <sv-field label="Stary adres" for="r-from"><input id="r-from" name="from" class="sv-input" placeholder="/stary-sklep/kubki" maxlength="300" [(ngModel)]="from" /></sv-field>
              <sv-field label="Nowy adres" for="r-to"><input id="r-to" name="to" class="sv-input" placeholder="/kategoria/kubki" maxlength="300" [(ngModel)]="to" /></sv-field>
              <button sv-button type="submit" [loading]="addingRedirect()">Dodaj</button>
            </form>
            @if (redirectError(); as e) {<sv-alert tone="error" class="mt-3">{{ e }}</sv-alert>}
          }
          @if (redirects.isLoading() && !redirects.value()) {
            <sv-loading />
          } @else if (redirects.error()) {
            <sv-alert tone="error" class="mt-4">Nie udało się wczytać przekierowań.</sv-alert>
          } @else if (!redirects.value()?.length) {
            <sv-empty-state class="mt-2" icon="redirect" illustration="redirects" title="Brak przekierowań" description="Gdy zmienisz adres strony lub produktu, dodaj przekierowanie, żeby stare linki dalej działały." />
          } @else {
            <ul class="mt-5 divide-y divide-line">
              @for (r of redirects.value(); track r.id) {
                <li class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-[13px]">
                  <code class="min-w-0 break-all text-ink">{{ r.fromPath }}</code>
                  <svg [lucideIcon]="icons.arrowRight" [size]="14" class="shrink-0 text-ink-soft" />
                  <code class="min-w-0 flex-1 break-all text-ink">{{ r.toPath }}</code>
                  @if (r.automatic) {<sv-badge>Automatyczne</sv-badge>}
                  @if (canSeo) {<button sv-button variant="ghost" size="icon" [attr.aria-label]="'Usuń przekierowanie z ' + r.fromPath" (click)="removeRedirect(r)"><svg [lucideIcon]="icons.trash" /></button>}
                </li>
              }
            </ul>
          }
        </sv-card>
      </div>
    }

    <ng-template #list>
      <div class="flex flex-col gap-3 border-b border-line px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="relative sm:w-64">
          <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <label class="sr-only" for="c-q">Szukaj</label>
          <input id="c-q" type="search" class="sv-input pl-9" [placeholder]="tab() === 'blog' ? 'Szukaj wpisów…' : 'Szukaj stron…'" [ngModel]="query()" (ngModelChange)="query.set($event)" />
        </div>
        <sv-tabs label="Status" [panels]="false" [tabs]="statusTabs()" [active]="status()" (activeChange)="status.set($any($event))" />
      </div>
      @if (entries.isLoading() && !entries.value()) {
        <sv-loading />
      } @else if (entries.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać listy.</sv-alert></div>
      } @else if (!shown().length) {
        <sv-empty-state [icon]="'pages'" [illustration]="query() ? 'search' : status() === 'PUBLISHED' ? 'page-published' : status() === 'DRAFT' ? 'page-draft' : 'pages'"
          [title]="query() ? 'Brak wyników' : status() === 'PUBLISHED' ? (tab() === 'blog' ? 'Brak opublikowanych wpisów' : 'Brak opublikowanych stron') : status() === 'DRAFT' ? 'Brak szkiców' : tab() === 'blog' ? 'Brak wpisów' : 'Brak stron'"
          [description]="query() ? 'Zmień wyszukiwaną frazę.' : status() === 'PUBLISHED' ? 'Klienci widzą tylko opublikowane treści. Opublikuj szkic, gdy będzie gotowy.' : status() === 'DRAFT' ? 'Szkice są widoczne tylko w panelu — klienci ich nie widzą.' : tab() === 'blog' ? 'Poradniki, nowości i kulisy marki pomagają klientom w wyborze i poprawiają widoczność sklepu w wyszukiwarkach.' : 'Dodaj własną stronę („Nowa strona”) albo zacznij od jednego z gotowych wzorów („Dodaj ze wzoru”).'">
          @if (canWrite && !query() && status() === 'all' && tab() === 'blog') {
            <a sv-button [routerLink]="['/sklep', ctx.tenantId(), 'tresci', 'nowa']" [queryParams]="{ rodzaj: 'POST' }"><svg [lucideIcon]="icons.plus" />Napisz pierwszy wpis</a>
          }
        </sv-empty-state>
      } @else {
        <div class="hidden grid-cols-[minmax(0,1fr)_150px_140px_16px] gap-4 border-b border-line bg-[#fafafa] px-5 py-2 text-[12px] font-medium text-ink-muted md:grid">
          <span>{{ tab() === 'blog' ? 'Wpis' : 'Strona' }}</span><span>Ostatnia zmiana</span><span>Status</span><span></span>
        </div>
        <ul>
          @for (e of shown(); track e.id) {
            <li class="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-line px-5 py-3 last:border-b-0 hover:bg-hover md:grid-cols-[minmax(0,1fr)_150px_140px_32px]">
              <div class="min-w-0">
                <a [routerLink]="['/sklep', ctx.tenantId(), 'tresci', e.id]" class="text-[13.5px] font-medium text-ink after:absolute after:inset-0">{{ e.title }}</a>
                <p class="mt-0.5 truncate text-[12.5px] text-ink-muted">
                  @if (tab() === 'blog' && e.excerpt) {{{ e.excerpt }}} @else {{{ e.path }}@if (e.showInFooter && !e.systemKey) { · w stopce}@if (e.slug === 'kontakt') { · tekst pod danymi na stronie /kontakt}@if (e.slug === 'faq') { · gdy FAQ jest włączone, link prowadzi do /faq}}
                </p>
              </div>
              <span class="hidden text-[12.5px] text-ink-soft tabular-nums md:block">{{ (e.status === 'PUBLISHED' && e.publishedAt ? e.publishedAt : e.updatedAt) | svDate }}</span>
              <span class="flex items-center gap-2 whitespace-nowrap text-[12.5px] text-ink-soft">
                <span class="size-[7px] shrink-0 rounded-full" [style.background]="e.status === 'PUBLISHED' ? '#16a34a' : '#a3a3a3'"></span>{{ statusLabel(e.status) }}
              </span>
              <div class="relative z-10 hidden md:block" (click)="$event.stopPropagation()">
                <sv-menu floating [label]="'Akcje: ' + e.title" triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-card hover:text-ink">
                  <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
                  <a sv-menu-item [routerLink]="['/sklep', ctx.tenantId(), 'tresci', e.id]"><svg [lucideIcon]="icons.pencil" />{{ canWrite ? 'Edytuj' : 'Otwórz' }}</a>
                  @if (canWrite && !e.systemKey) {<button sv-menu-item type="button" class="!text-danger-ink" (click)="deleting.set(e)"><svg [lucideIcon]="icons.trash" />Usuń</button>}
                </sv-menu>
              </div>
            </li>
          }
        </ul>
      }
    </ng-template>

    <sv-dialog heading="Usunąć stronę?" [open]="!!deleting()" (closed)="deleting.set(null)">
      „{{ deleting()?.title }}” zniknie ze sklepu i z panelu. Tego nie da się cofnąć.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="deleting.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="removing()" (click)="removeEntry()">Usuń</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class ContentPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('CONTENT_WRITE');
  protected readonly deleting = signal<{ id: string; title: string } | null>(null);
  protected readonly removing = signal(false);

  protected async removeEntry(): Promise<void> {
    const e = this.deleting();
    if (!e) return;
    this.removing.set(true);
    try {
      await firstValueFrom(this.api.delete(this.ctx.tenantId(), e.id));
      this.toast.success('Usunięto.');
      this.deleting.set(null);
      this.entries.reload();
    } catch (err) {
      this.toast.error(ApiError.from(err).message);
    } finally {
      this.removing.set(false);
    }
  }


  protected readonly canSeo = this.ctx.can('SEO_WRITE');

  /** The sub-page (route data); old links with ?zakladka= still open the right one. */
  protected readonly tab = signal<Tab>((this.route.snapshot.data['tab'] as Tab) || (this.route.snapshot.queryParamMap.get('zakladka') as Tab) || 'strony');
  protected readonly query = signal('');
  protected from = '';
  protected to = '';
  protected readonly addingRedirect = signal(false);
  protected readonly redirectError = signal<string | null>(null);

  private readonly kind = computed<ContentKind | null>(() => (this.tab() === 'strony' ? 'PAGE' : null));
  protected readonly entries = rxResource({
    params: () => (this.kind() ? { t: this.ctx.tenantId(), kind: this.kind()!, q: this.query().trim() } : undefined),
    stream: ({ params }) => this.api.list(params.t, params.kind, params.q, 0),
  });
  /** On the pages tab legal documents have their own section above. */
  protected readonly items = computed(() => (this.entries.value()?.items ?? []).filter((e) => this.tab() !== 'strony' || !e.systemKey));
  protected readonly redirects = rxResource({
    params: () => (this.tab() === 'przekierowania' ? this.ctx.tenantId() : undefined),
    stream: ({ params }) => this.api.redirects(params),
  });

  /** Status filter of the list (the API lists every status; filtered here). */
  protected readonly status = signal<'all' | 'PUBLISHED' | 'DRAFT'>('all');
  protected readonly shown = computed(() => this.items().filter((e) => this.status() === 'all' || e.status === this.status()));
  protected readonly statusTabs = computed<TabOption[]>(() => {
    const list = this.items();
    const pub = list.filter((e) => e.status === 'PUBLISHED').length;
    return [{ id: 'all', label: `Wszystkie (${list.length})` }, { id: 'PUBLISHED', label: `Opublikowane (${pub})` },
      { id: 'DRAFT', label: `Szkice (${list.length - pub})` }];
  });

  protected statusLabel(s: ContentStatus): string {
    if (s === 'DRAFT') return 'Szkic';
    return this.tab() === 'blog' ? 'Opublikowany' : 'Opublikowana';
  }


  protected async addRedirect(): Promise<void> {
    this.redirectError.set(null);
    this.addingRedirect.set(true);
    try {
      await firstValueFrom(this.api.addRedirect(this.ctx.tenantId(), this.from, this.to));
      this.from = '';
      this.to = '';
      this.toast.success('Dodano przekierowanie.');
      this.redirects.reload();
    } catch (e) {
      this.redirectError.set(ApiError.from(e).message);
    } finally {
      this.addingRedirect.set(false);
    }
  }

  protected async removeRedirect(r: Redirect): Promise<void> {
    try {
      await firstValueFrom(this.api.deleteRedirect(this.ctx.tenantId(), r.id));
      this.toast.success('Usunięto przekierowanie.');
      this.redirects.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }

}
