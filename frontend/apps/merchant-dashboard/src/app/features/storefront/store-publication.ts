import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, StorefrontAdminApi, StoresApi } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, DialogComponent, IllustrationComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import type { ThemeResponse } from '@shopivo/shared-models';
import { templatePreview } from './theme-meta';
import { StoreContext } from '../store/store-context';

/** Store status card: publish (with a checklist of what is missing), preview, open or take the store offline. */
@Component({
  selector: 'sv-store-publication',
  imports: [NgTemplateOutlet, RouterLink, LucideDynamicIcon, ButtonComponent, AlertComponent, DialogComponent, IllustrationComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display: block; container-type: inline-size; }
    .shop { display: flex; align-items: center; gap: 18px; margin-top: 20px; padding: 16px 20px; border-radius: var(--radius-card); background: var(--color-card); box-shadow: var(--shadow-card); }
    .browser { width: 124px; flex: none; overflow: hidden; border: 1px solid var(--color-line); border-radius: 10px; background: var(--color-canvas); box-shadow: 0 2px 4px #13254b0c; }
    a.browser:hover, a.browser:focus-visible { border-color: #7096d7; box-shadow: 0 0 0 2px #e6effe; }
    .browser-bar { height: 14px; display: flex; align-items: center; gap: 3px; padding: 0 6px; background: var(--color-card); border-bottom: 1px solid var(--color-line); }
    .browser-bar i { width: 3px; height: 3px; border-radius: 50%; background: #b6becb; }
    .browser-bar::after { content: ''; width: 55%; margin-left: 6%; height: 5px; background: var(--color-chip); border-radius: 6px; }
    .window { display: grid; place-items: center; aspect-ratio: 1.85; }
    .window > * { grid-area: 1 / 1; }
    .window img { display: block; width: 100%; aspect-ratio: 1.85; object-fit: cover; object-position: top; background: white; }
    .window sv-illustration { width: 86%; height: auto; aspect-ratio: 1.6; }
    .status { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 20px; font-size: 11.5px; font-weight: 500; background: var(--color-warning-soft); color: #885006; }
    .status::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: #d78a04; }
    .status.live { background: var(--color-success-soft); color: var(--color-success-ink); }
    .status.live::before { background: #20834b; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .edit { display: inline-flex; align-items: center; gap: 5px; color: var(--color-primary); font-size: 13px; font-weight: 550; min-height: 26px; }
    .edit:hover { text-decoration: underline; text-underline-offset: 3px; }
    @container (max-width: 720px) {
      .shop { flex-wrap: wrap; gap: 12px; padding: 16px; }
      .browser { width: 94px; }
      .actions { width: 100%; }
      .actions > * { flex: auto; min-height: 38px; }
    }
    @container (max-width: 380px) {
      .browser { width: 76px; }
      .shop { padding: 14px; }
    }
  `],
  template: `
    @if (ctx.store(); as store) {
      <section class="shop" aria-labelledby="pub-title">
        <ng-template #storeImage>
          <div class="browser-bar"><i></i><i></i><i></i></div>
          <div class="window">
            @if (thumbnail(); as src) {
              <img [src]="src" alt="" (error)="failedImage.set(src)" />
            } @else {
              <sv-illustration name="store" />
            }
          </div>
        </ng-template>
        @if (canEditTheme) {
          <a class="browser" [routerLink]="editLink()" [attr.aria-label]="editLabel()" [title]="editLabel()" tabindex="-1">
            <ng-container [ngTemplateOutlet]="storeImage" />
          </a>
        } @else {
          <div class="browser" aria-hidden="true"><ng-container [ngTemplateOutlet]="storeImage" /></div>
        }
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 id="pub-title" class="truncate text-[17px] font-semibold tracking-[-0.02em] text-ink" [title]="store.name">{{ store.name }}</h2>
            <span class="status" [class.live]="published()">{{ published() ? 'Opublikowany' : 'Nieopublikowany' }}</span>
          </div>
          @if (store.primaryHostname) {
            <p class="flex items-center gap-1 text-[13px] text-ink-soft">
              <span class="truncate" [title]="storeUrl()">{{ displayUrl() }}</span>
              <button type="button" class="inline-flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-hover hover:text-ink"
                aria-label="Kopiuj adres sklepu" title="Kopiuj adres" (click)="copyUrl()">
                <svg [lucideIcon]="icons.copy" [size]="14" />
              </button>
            </p>
          }
          @if (canEditTheme) {
            <a class="edit" [routerLink]="editLink()">
              <svg [lucideIcon]="needsTheme() ? icons.appearance : icons.pencil" [size]="14" />{{ editLabel() }}
            </a>
          }
        </div>
        @if (published() || canEditTheme || canWrite) {
          <div class="actions">
            @if (published()) {
              <a sv-button variant="secondary" [href]="storeUrl()" target="_blank" rel="noopener">Otwórz sklep<svg [lucideIcon]="icons.external" /></a>
              @if (canWrite) {<button sv-button variant="ghost" (click)="confirmOffline.set(true)">Wyłącz sklep</button>}
            } @else {
              @if (canEditTheme) {<button sv-button variant="secondary" [loading]="previewing()" (click)="preview()"><svg [lucideIcon]="icons.eye" />Podgląd</button>}
              @if (canWrite) {<button sv-button variant="primary" (click)="openPublish()">Opublikuj sklep</button>}
            }
          </div>
        }
      </section>
      <sv-dialog heading="Publikacja sklepu" [open]="publishOpen()" (closed)="publishOpen.set(false)">
        @if (readiness.isLoading()) {
          <p>Sprawdzamy gotowość sklepu…</p>
        } @else if (readiness.value(); as r) {
          @if (r.ready) {
            <p>Wszystko gotowe. Po publikacji sklep będzie widoczny pod adresem <strong class="font-medium text-ink">{{ storeUrl() }}</strong>,
              klienci będą mogli składać zamówienia, a wyszukiwarki indeksować strony.</p>
          } @else {
            <p>Zanim otworzysz sklep, uzupełnij:</p>
            <ul class="mt-3 space-y-2">
              @for (m of r.missing; track m) {
                <li class="flex items-start gap-2 text-[13px] text-ink"><svg [lucideIcon]="icons.alert" [size]="16" class="mt-0.5 shrink-0 text-warning-ink" />{{ m }}</li>
              }
            </ul>
            <p class="mt-4 text-[13px] text-ink-muted">
              <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'ustawienia', 'firma']">Dane firmy</a> ·
              <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'produkty']">Produkty</a> ·
              <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'wysylka']">Wysyłka</a> ·
              <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'platnosci']">Płatności</a> ·
              <a class="sv-link" [routerLink]="['/sklep', ctx.tenantId(), 'tresci']">Strony i blog</a>
            </p>
          }
        }
        @if (error(); as e) {<sv-alert tone="error" class="mt-4">{{ e }}</sv-alert>}
        <ng-container dialog-actions>
          <button sv-button variant="secondary" type="button" (click)="publishOpen.set(false)">Zamknij</button>
          @if (readiness.value()?.ready) {<button sv-button variant="primary" type="button" [loading]="busy()" (click)="publish()">Opublikuj</button>}
        </ng-container>
      </sv-dialog>

      <sv-dialog heading="Wyłączyć sklep?" [open]="confirmOffline()" (closed)="confirmOffline.set(false)">
        Klienci zobaczą informację, że sklep jest w przygotowaniu, i nie będą mogli składać zamówień. Złożone zamówienia
        nadal obsłużysz w panelu.
        <ng-container dialog-actions>
          <button sv-button variant="secondary" type="button" (click)="confirmOffline.set(false)">Anuluj</button>
          <button sv-button variant="danger" type="button" [loading]="busy()" (click)="unpublish()">Wyłącz sklep</button>
        </ng-container>
      </sv-dialog>
    }
  `,
})
export class StorePublicationComponent {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(StorefrontAdminApi);
  private readonly storesApi = inject(StoresApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  readonly theme = input<ThemeResponse | null>();
  protected readonly needsTheme = computed(() => (this.theme()?.state.version ?? 0) < 0);
  protected readonly editLabel = computed(() => this.needsTheme() ? 'Wybierz szablon' : 'Edytuj wygląd');
  protected readonly editLink = computed(() => this.needsTheme()
    ? ['/sklep', this.ctx.tenantId(), 'wyglad', 'szablony']
    : ['/sklep', this.ctx.tenantId(), 'edytor-wygladu']);
  protected readonly failedImage = signal<string | null>(null);
  protected readonly thumbnail = computed(() => {
    const data = this.theme();
    if (!data || this.needsTheme()) return null;
    const src = templatePreview(data.templateImages, data.state.draft.code);
    return src === this.failedImage() ? null : src;
  });
  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly canEditTheme = this.ctx.can('THEMES_WRITE');

  protected readonly publishOpen = signal(false);
  protected readonly confirmOffline = signal(false);
  protected readonly busy = signal(false);
  protected readonly previewing = signal(false);
  protected readonly error = signal<string | null>(null);

  private readonly config = rxResource({ stream: () => this.storesApi.config() });
  protected readonly readiness = rxResource({
    params: () => (this.publishOpen() ? this.ctx.tenantId() : undefined),
    stream: ({ params }) => this.api.readiness(params),
  });
  protected readonly published = computed(() => this.ctx.store()?.status === 'PUBLISHED');
  /** The address as people read it: no protocol, no trailing slash. */
  protected readonly displayUrl = computed(() => this.storeUrl().replace(/^https?:\/\//, '').replace(/\/$/, ''));

  protected copyUrl(): void {
    void navigator.clipboard?.writeText(this.storeUrl()).then(() => this.toast.success('Skopiowano adres sklepu.'));
  }

  protected readonly storeUrl = computed(() => {
    const host = this.ctx.store()?.primaryHostname ?? '';
    return (this.config.value()?.storefrontUrlTemplate ?? 'https://{host}').replace('{host}', host);
  });

  protected openPublish(): void {
    this.error.set(null);
    this.publishOpen.set(true);
  }

  protected async publish(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.ctx.updateStore(await firstValueFrom(this.api.publish(this.ctx.tenantId())));
      this.publishOpen.set(false);
      this.toast.success('Sklep jest otwarty dla klientów.');
    } catch (e) {
      this.error.set(ApiError.from(e).message);
      this.readiness.reload();
    } finally {
      this.busy.set(false);
    }
  }

  protected async unpublish(): Promise<void> {
    this.busy.set(true);
    try {
      this.ctx.updateStore(await firstValueFrom(this.api.unpublish(this.ctx.tenantId())));
      this.confirmOffline.set(false);
      this.toast.success('Sklep został wyłączony.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async preview(): Promise<void> {
    const tab = window.open('', '_blank');
    this.previewing.set(true);
    try {
      const link = await firstValueFrom(this.api.previewLink(this.ctx.tenantId()));
      if (tab) {
        tab.opener = null;
        tab.location.href = link.url;
      } else {
        window.location.assign(link.url);
      }
    } catch (e) {
      tab?.close();
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.previewing.set(false);
    }
  }
}
