import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, StorefrontAdminApi, StoresApi } from '@shopivo/api-client';
import { ThemePreset } from '@shopivo/shared-models';
import { AlertComponent, BadgeComponent, ButtonComponent, EditHeaderComponent, LoadingComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { industryOf, storeIndustries } from '../catalog/industries';
import { StoreContext } from '../store/store-context';
import { storesLabel } from './theme-choice';
import { STYLE_LABELS, isPreview, metaOf } from './theme-meta';
import { ThemeSwitchDialogComponent } from './theme-switch-dialog';

type Device = 'desktop' | 'phone';

/**
 * One template: a live demo with the template's example products (rendered by the real storefront in template-preview
 * mode — no store's data, buying switched off), how many stores use it, what it suits and what it contains, and
 * "Use this template". The merchant's own editor never shows example products — only theirs.
 */
@Component({
  selector: 'sv-theme-details-page',
  imports: [RouterLink, LucideDynamicIcon, AlertComponent, BadgeComponent, ButtonComponent, EditHeaderComponent, LoadingComponent, ThemeSwitchDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data.isLoading() && !data.hasValue()) {
      <sv-loading class="mt-6" variant="cards" [rows]="2" />
    } @else if (!preset()) {
      <sv-edit-header back=".." parent="Szablony" icon="appearance" title="Szablon" />
      <sv-alert tone="error" class="mt-6">Nie znaleziono szablonu.</sv-alert>
    } @else {
      @let p = preset()!;
      @let meta = metaFor(p.code);
      <sv-edit-header back=".." parent="Szablony" icon="appearance" [title]="p.name">
        @if (isCurrent()) {<sv-badge edit-badge tone="info">Twój szablon</sv-badge>}
        @if (!isCurrent() && recommended()) {<sv-badge edit-badge tone="success">Dla Twojej branży</sv-badge>}
        <div edit-actions class="flex flex-wrap gap-2">
          @if (isCurrent() && ownStoreHref(); as own) {<a sv-button variant="secondary" [href]="own" target="_blank" rel="noopener"><svg [lucideIcon]="icons.external" />Mój sklep</a>}
          @if (demoHref(); as href) {<a sv-button variant="secondary" [href]="href" target="_blank" rel="noopener"><svg [lucideIcon]="icons.eye" />Przykładowy sklep w nowej karcie</a>}
          @if (canWrite && !isCurrent()) {
            <button sv-button [loading]="choosing() && !confirm()" (click)="pick(p)">Wybierz szablon</button>
          } @else if (canWrite && isCurrent()) {
            <a sv-button [routerLink]="['/sklep', ctx.tenantId(), 'edytor-wygladu']"><svg [lucideIcon]="icons.pencil" />Dostosuj</a>
          }
        </div>
      </sv-edit-header>
      <p class="mt-2 max-w-3xl text-[14px] text-ink-soft">{{ p.description }}</p>
      <p class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-muted">
        <span>{{ styleLabels[meta.style] }}</span><span aria-hidden="true">·</span><span>Bezpłatny</span><span aria-hidden="true">·</span>
        <span>{{ usage() ? 'Korzysta z niego ' + stores(usage()) : 'Nowy szablon' }}</span>
      </p>

      <!-- live demo -->
      <section class="mt-6 overflow-hidden rounded-[var(--radius-card)] border border-line bg-canvas" aria-label="Podgląd szablonu">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-card px-4 py-2.5">
          <p class="text-[13px] text-ink-soft">Przykładowy sklep z produktami szablonu (osobny adres demo, nie Twój sklep) — klikaj, przeglądaj kategorie i produkty.</p>
          <div class="flex rounded-[10px] bg-canvas p-1" role="group" aria-label="Urządzenie">
            <button type="button" class="flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[13px]" [class]="device() === 'desktop' ? 'bg-card font-medium text-ink shadow-sm' : 'text-ink-soft'"
              [attr.aria-pressed]="device() === 'desktop'" (click)="device.set('desktop')"><svg [lucideIcon]="icons.monitor" [size]="15" />Komputer</button>
            <button type="button" class="flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[13px]" [class]="device() === 'phone' ? 'bg-card font-medium text-ink shadow-sm' : 'text-ink-soft'"
              [attr.aria-pressed]="device() === 'phone'" (click)="device.set('phone')"><svg [lucideIcon]="icons.smartphone" [size]="15" />Telefon</button>
          </div>
        </div>
        <div #stage class="flex justify-center overflow-hidden p-4" [style.height.px]="stageHeight()">
          @if (demoUrl(); as src) {
            <div class="shrink-0 origin-top overflow-hidden bg-white shadow-[0_10px_40px_rgba(15,18,16,0.16)]"
              [class]="device() === 'phone' ? 'rounded-[28px] ring-[10px] ring-night' : 'rounded-[10px]'"
              [style.width.px]="frameWidth()" [style.height.px]="frameHeight()" [style.transform]="'scale(' + scale() + ')'">
              <iframe [src]="src" [title]="'Podgląd szablonu ' + p.name" class="block size-full border-0 bg-white" sandbox="allow-scripts allow-same-origin allow-forms"></iframe>
            </div>
          } @else {
            <span class="sv-shimmer block size-full rounded-[10px]"></span>
          }
        </div>
      </section>

      <div class="mt-6 grid gap-6 lg:grid-cols-3">
        <section class="sv-card p-5" aria-labelledby="t-fit">
          <h2 id="t-fit" class="text-[15px] font-semibold text-ink">Dla kogo</h2>
          <dl class="mt-3 space-y-3 text-[13px]">
            <div><dt class="text-ink-muted">Najlepiej sprawdzi się w</dt><dd class="mt-0.5 text-ink">{{ industryNames(meta.industries) || 'Każdej branży' }}</dd></div>
            <div><dt class="text-ink-muted">Styl</dt><dd class="mt-0.5 text-ink">{{ styleLabels[meta.style] }}</dd></div>
            <div><dt class="text-ink-muted">Kolory</dt>
              <dd class="mt-1 flex gap-1.5">@for (c of swatches(p); track $index) {<span class="size-6 rounded-full border border-black/10" [style.background]="c" [title]="c"></span>}</dd></div>
          </dl>
        </section>
        <section class="sv-card p-5" aria-labelledby="t-has">
          <h2 id="t-has" class="text-[15px] font-semibold text-ink">Co zawiera</h2>
          <ul class="mt-3 space-y-1.5 text-[13px] text-ink">
            @for (f of meta.features; track f) {<li class="flex gap-2"><svg [lucideIcon]="icons.check" [size]="15" class="mt-0.5 shrink-0 text-success-ink" />{{ f }}</li>}
          </ul>
        </section>
        <section class="sv-card p-5" aria-labelledby="t-imgs">
          <h2 id="t-imgs" class="text-[15px] font-semibold text-ink">Zdjęcia szablonu</h2>
          <p class="mt-1 text-[13px] text-ink-soft">Gotowe od razu w edytorze — każde możesz podmienić na swoje.</p>
          <ul class="mt-3 grid grid-cols-4 gap-1.5">
            @for (img of images(); track img.ref) {<li><img [src]="img.urls['w400']" [alt]="img.label" [title]="img.label" class="aspect-square w-full rounded-[6px] object-cover" loading="lazy" /></li>}
          </ul>
        </section>
      </div>
      <p class="mt-4 rounded-[10px] bg-canvas px-4 py-3 text-[13px] text-ink-soft">
        Przykładowe produkty są tylko w tym podglądzie. W edytorze i w Twoim sklepie zobaczysz wyłącznie swoje produkty
        (przykładowe możesz dodać do sklepu jednym przyciskiem w edytorze, jeśli chcesz od nich zacząć).
      </p>
    }

    <sv-theme-switch-dialog [from]="currentName() ?? ''" [to]="confirm()?.name ?? null" [loading]="choosing()"
      (confirmed)="choose(confirm()!)" (cancelled)="confirm.set(null)" />
  `,
})
export class ThemeDetailsPage {
  protected readonly ctx = inject(StoreContext);
  readonly code = input<string>();
  private readonly api = inject(StorefrontAdminApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly icons = icons;
  protected readonly styleLabels = STYLE_LABELS;
  protected readonly canWrite = this.ctx.can('THEMES_WRITE');

  protected readonly data = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.theme(params) });
  /** Sklepo's demo address (demo.<platform domain>): the template's example catalogue never runs on the store's own address. */
  private readonly storesApi = inject(StoresApi);
  private readonly config = rxResource({ stream: () => this.storesApi.config() });
  /** The merchant's own store (draft preview link) — shown next to the demo of the template it uses, never mixed with it. */
  private readonly link = rxResource({ params: () => (this.isCurrent() ? this.ctx.tenantId() : undefined), stream: ({ params }) => this.api.previewLink(params) });
  protected readonly ownStoreHref = computed(() => (this.link.hasValue() ? this.link.value()?.url ?? null : null));
  protected readonly preset = computed<ThemePreset | null>(() => (this.data.hasValue() ? this.data.value().presets.find((p) => p.code === this.code()) ?? null : null));
  protected readonly usage = computed(() => (this.data.hasValue() ? this.data.value().usage?.[this.code() ?? ''] ?? 0 : 0));
  protected readonly images = computed(() => (this.data.hasValue() ? this.data.value().templateImages.filter((i) => i.template === (this.code() ?? '').toLowerCase() && !isPreview(i.ref)) : []));
  protected readonly isCurrent = computed(() => this.data.hasValue() && this.data.value().state.version >= 0 && this.data.value().state.draft.code === this.code());
  protected readonly recommended = computed(() => storeIndustries(this.ctx.store()).some((i) => metaOf(this.code() ?? '').industries.includes(i)));
  protected readonly choosing = signal(false);
  protected readonly device = signal<Device>(typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches ? 'phone' : 'desktop');

  protected readonly demoHref = computed(() => {
    const c = this.config.hasValue() ? this.config.value() : null;
    if (!c?.platformDomain || !c.storefrontUrlTemplate.includes('{host}') || !this.code()) return null;
    return `${c.storefrontUrlTemplate.replace('{host}', `demo.${c.platformDomain}`).replace(/\/+$/, '')}/?szablon=${encodeURIComponent(this.code()!)}`;
  });
  protected readonly demoUrl = computed(() => {
    const h = this.demoHref();
    return h && /^https?:\/\//.test(h) ? this.sanitizer.bypassSecurityTrustResourceUrl(h) : null;
  });

  // Device frame, scaled to the available width like the theme editor
  private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
  private readonly stageWidth = signal(1000);
  protected readonly frameWidth = computed(() => (this.device() === 'phone' ? 390 : 1280));
  protected readonly frameHeight = computed(() => (this.device() === 'phone' ? 780 : 800));
  protected readonly scale = computed(() => Math.max(0, Math.min(1, (this.stageWidth() - 32) / this.frameWidth())));
  protected readonly stageHeight = computed(() => Math.round(this.frameHeight() * this.scale()) + 32);

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const ro = new ResizeObserver(() => {
        const el = this.stage()?.nativeElement;
        if (el) this.stageWidth.set(el.clientWidth);
      });
      const watch = () => {
        const el = this.stage()?.nativeElement;
        if (destroy.destroyed) return;
        if (el) ro.observe(el); else setTimeout(watch, 200);
      };
      watch();
      destroy.onDestroy(() => ro.disconnect());
    });
  }

  protected metaFor(code: string) {
    return metaOf(code);
  }

  protected stores(n: number): string {
    return storesLabel(n);
  }

  protected swatches(p: ThemePreset): string[] {
    return p.colors;
  }

  protected industryNames(ids: string[]): string {
    return ids.map((i) => industryOf(i as never)?.label).filter(Boolean).join(', ');
  }

  /** Name of the store's template when it has one (switching from it asks first). */
  protected readonly currentName = computed(() => {
    const d = this.data.hasValue() ? this.data.value() : null;
    return d && d.state.version >= 0 ? d.presets.find((x) => x.code === d.state.draft.code)?.name ?? null : null;
  });
  protected readonly confirm = signal<ThemePreset | null>(null);

  protected pick(p: ThemePreset): void {
    if (this.currentName()) this.confirm.set(p);
    else void this.choose(p);
  }

  protected async choose(p: ThemePreset): Promise<void> {
    const d = this.data.value();
    if (!d) return;
    this.choosing.set(true);
    try {
      await firstValueFrom(this.api.saveTheme(this.ctx.tenantId(), p.code, d.state.version));
      this.toast.success(`Wybrano szablon „${p.name}”. Dopasuj go w edytorze i opublikuj, gdy będzie gotowy.`);
      await this.router.navigate(['/sklep', this.ctx.tenantId(), 'edytor-wygladu']);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.choosing.set(false);
    }
  }
}
