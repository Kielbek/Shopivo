import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContentApi } from '@shopivo/api-client';
import { ContentKind, ContentStatus, Redirect } from '@shopivo/shared-models';
import {
  AlertComponent, BadgeComponent, DatePipe, ButtonComponent, CardComponent, EmptyStateComponent, FieldComponent, LoadingComponent,
  PageHeaderComponent, TabOption, TabsComponent, ToastService, icons,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { NavigationEditorComponent } from './navigation-editor';
import { LegalDocumentsComponent } from './legal-documents';
import { StarterPagesComponent } from './starter-pages';
import { SectionTabsComponent } from '../store/section-tabs';

type Tab = 'strony' | 'blog' | 'menu' | 'przekierowania';

/** Pages (with the legal documents checklist), blog posts and redirects. */
@Component({
  selector: 'sv-content-page',
  imports: [SectionTabsComponent, FormsModule, RouterLink, DatePipe, NgTemplateOutlet, LucideDynamicIcon, PageHeaderComponent, CardComponent, BadgeComponent, ButtonComponent,
    AlertComponent, LoadingComponent, EmptyStateComponent, TabsComponent, FieldComponent, NavigationEditorComponent, LegalDocumentsComponent, StarterPagesComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Strony i blog" description="Dokumenty prawne, strony informacyjne, blog i menu sklepu.">
      @if (canWrite && (tab() === 'strony' || tab() === 'blog')) {
        <a sv-button [routerLink]="['/sklep', ctx.tenantId(), 'tresci', 'nowa']" [queryParams]="{ rodzaj: tab() === 'blog' ? 'POST' : 'PAGE' }">
          <svg [lucideIcon]="icons.plus" />{{ tab() === 'blog' ? 'Nowy wpis' : 'Nowa strona' }}
        </a>
      }
    </sv-page-header>

    <sv-section-tabs section="tresci" />

    @if (tab() === 'strony') {
      <div role="tabpanel" id="panel-strony" aria-labelledby="tab-strony">
        <sv-legal-documents />
        <sv-card class="mt-5" [flush]="true" heading="Pozostałe strony" subheading="O nas, kontakt, FAQ i inne strony informacyjne. Kliknij stronę, aby ją edytować.">
          @if (canWrite) {<sv-starter-pages />}
          <ng-container *ngTemplateOutlet="list" />
        </sv-card>
      </div>
    } @else if (tab() === 'blog') {
      <div role="tabpanel" id="panel-blog" aria-labelledby="tab-blog">
        <sv-card class="mt-6" [flush]="true"><ng-container *ngTemplateOutlet="list" /></sv-card>
      </div>
    } @else if (tab() === 'menu') {
      <div role="tabpanel" id="panel-menu" aria-labelledby="tab-menu"><sv-navigation-editor /></div>
    } @else {
      <div role="tabpanel" id="panel-przekierowania" aria-labelledby="tab-przekierowania">
        <sv-card class="mt-6" heading="Przekierowania 301" subheading="Gdy klient lub wyszukiwarka wejdzie na nieistniejący adres, zostanie przeniesiony pod nowy. Zmiana adresu produktu, kategorii, strony lub wpisu dodaje przekierowanie automatycznie.">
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
            <p class="mt-5 text-[13px] text-ink-muted">Brak przekierowań.</p>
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
        <div class="relative sm:w-72">
          <svg [lucideIcon]="icons.search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <label class="sr-only" for="c-q">Szukaj</label>
          <input id="c-q" type="search" class="sv-input pl-9" [placeholder]="tab() === 'blog' ? 'Szukaj wpisów…' : 'Szukaj stron…'" [ngModel]="query()" (ngModelChange)="query.set($event)" />
        </div>
        <sv-tabs label="Status" [tabs]="statusTabs()" [active]="status()" (activeChange)="status.set($any($event))" />
      </div>
      @if (entries.isLoading() && !entries.value()) {
        <sv-loading />
      } @else if (entries.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać listy.</sv-alert></div>
      } @else if (!shown().length) {
        <sv-empty-state [icon]="'pages'" [illustration]="query() ? 'search' : status() === 'PUBLISHED' ? 'page-published' : status() === 'DRAFT' ? 'page-draft' : 'pages'"
          [title]="query() ? 'Brak wyników' : status() === 'PUBLISHED' ? (tab() === 'blog' ? 'Brak opublikowanych wpisów' : 'Brak opublikowanych stron') : status() === 'DRAFT' ? 'Brak szkiców' : tab() === 'blog' ? 'Brak wpisów' : 'Brak stron'"
          [description]="query() ? 'Zmień wyszukiwaną frazę.' : status() === 'PUBLISHED' ? 'Opublikowane widzą klienci w sklepie — opublikuj szkic, gdy będzie gotowy.' : status() === 'DRAFT' ? 'Szkic zapisujesz, gdy treść nie jest jeszcze gotowa — klienci go nie widzą.' : tab() === 'blog' ? 'Wpisy na blogu pomagają klientom i wyszukiwarkom — opisz nowości, porady, kulisy pracy.' : 'Dodaj np. stronę „O nas” lub „Kontakt” — albo wybierz gotowy wzór powyżej.'">
          @if (canWrite && !query() && status() === 'all' && tab() === 'blog') {
            <a sv-button [routerLink]="['/sklep', ctx.tenantId(), 'tresci', 'nowa']" [queryParams]="{ rodzaj: 'POST' }"><svg [lucideIcon]="icons.plus" />Napisz pierwszy wpis</a>
          }
        </sv-empty-state>
      } @else {
        <ul>
          @for (e of shown(); track e.id) {
            <li class="relative flex items-center gap-4 border-b border-line px-5 py-4 last:border-b-0 hover:bg-hover">
              <span class="hidden size-10 shrink-0 place-items-center rounded-[10px] bg-canvas text-ink-soft sm:grid" aria-hidden="true">
                <svg [lucideIcon]="tab() === 'blog' ? icons.pen : icons.pages" [size]="17" /></span>
              <div class="min-w-0 flex-1">
                <a [routerLink]="['/sklep', ctx.tenantId(), 'tresci', e.id]" class="font-medium text-ink after:absolute after:inset-0 hover:underline">{{ e.title }}</a>
                @if (tab() === 'blog' && e.excerpt) {<p class="mt-0.5 line-clamp-1 text-[12.5px] text-ink-soft">{{ e.excerpt }}</p>}
                <p class="mt-0.5 truncate text-[12px] text-ink-muted">{{ e.path }} ·
                  {{ e.status === 'PUBLISHED' && e.publishedAt ? 'opublikowano ' + (e.publishedAt | svDate) : 'zmieniono ' + (e.updatedAt | svDate) }}</p>
              </div>
              @if (e.showInFooter && !e.systemKey) {<sv-badge class="hidden sm:inline-flex">W stopce</sv-badge>}
              <sv-badge [tone]="e.status === 'PUBLISHED' ? 'success' : 'neutral'">{{ statusLabel(e.status) }}</sv-badge>
              <svg [lucideIcon]="icons.chevronRight" [size]="16" class="shrink-0 text-ink-muted" aria-hidden="true" />
            </li>
          }
        </ul>
      }
    </ng-template>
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
  protected readonly canSeo = this.ctx.can('SEO_WRITE');

  /** The sub-page (route data); old links with ?zakladka= still open the right one. */
  protected readonly tab = signal<Tab>((this.route.snapshot.data['tab'] as Tab) || (this.route.snapshot.queryParamMap.get('zakladka') as Tab) || 'strony');
  protected readonly query = signal('');
  protected from = '';
  protected to = '';
  protected readonly addingRedirect = signal(false);
  protected readonly redirectError = signal<string | null>(null);

  private readonly kind = computed<ContentKind | null>(() => (this.tab() === 'blog' ? 'POST' : this.tab() === 'strony' ? 'PAGE' : null));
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
