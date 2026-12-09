import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, StorefrontAdminApi } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, DatePipe, IconName, LoadingComponent, ToastService, icons } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { templatePreview } from './theme-meta';

function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return 1;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two colours. */
export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/**
 * Appearance overview: the chosen template, its status and the way in — the full-screen editor (sections, header,
 * footer, colours) or the template gallery. A store without a template starts in the gallery.
 */
@Component({
  selector: 'sv-appearance-page',
  imports: [RouterLink, LucideDynamicIcon, AlertComponent, ButtonComponent, DatePipe, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .ap-card { border: 1px solid var(--color-line); border-radius: 12px; background: #fff; }
    .ap-stage { background: #f4f5f7; border-bottom: 1px solid var(--color-line); border-radius: 12px 12px 0 0; padding: 28px 28px 0; overflow: hidden; height: 340px; }
    .ap-desk { position: relative; max-width: 600px; margin: 0 auto; border-radius: 8px 8px 0 0; overflow: hidden; background: #fff;
      box-shadow: 0 0 0 1px rgba(15, 18, 16, .08), 0 12px 32px -12px rgba(15, 18, 16, .22); }
    .ap-bar { display: flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px; background: #fafafa; border-bottom: 1px solid #ececec; }
    .ap-bar i { width: 7px; height: 7px; border-radius: 50%; background: #d9dbdf; }
    .ap-bar span { margin-left: 10px; flex: 1; max-width: 260px; height: 14px; border-radius: 4px; background: #efeff1; font-size: 9.5px; line-height: 14px; font-weight: 500; color: #8a8f98; padding: 0 8px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .ap-phone { position: absolute; right: 18px; top: 120px; width: 17%; min-width: 92px; border-radius: 14px; overflow: hidden; border: 4px solid #111;
      box-shadow: 0 12px 28px -10px rgba(15, 18, 16, .35); background: #fff; }
    .ap-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
    .ap-row { display: flex; align-items: center; gap: 12px; padding: 13px 20px; border-top: 1px solid var(--color-line); color: inherit; transition: background-color .12s; }
    .ap-row:first-of-type { border-top: 0; }
    .ap-row:hover { background: #f8f9fa; }
    .ap-ico { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; border: 1px solid var(--color-line); color: #5b616b; flex: none; }
  `,
  template: `
    @if (data.isLoading() && !data.hasValue()) {
      <sv-loading variant="detail" />
    } @else if (data.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się wczytać wyglądu sklepu.</sv-alert>
    } @else if (data.hasValue() && data.value().state.version >= 0) {
      @let d = data.value();
      @let ts = tpl.value()?.state;
      @let draft = ts?.unpublishedChanges ?? d.state.unpublishedChanges;
      @let at = ts?.publishedAt ?? d.state.publishedAt;
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 class="text-[24px] font-semibold tracking-[-0.02em] text-ink">Wygląd sklepu</h1>
          <p class="mt-1 text-[13px] text-ink-soft">Szablon i jego ustawienia. Zmiany zapisujesz jako szkic i publikujesz, gdy są gotowe.</p>
        </div>
        <a sv-button variant="secondary" routerLink="szablony"><svg [lucideIcon]="icons.grid" />Zmień szablon</a>
      </div>

      <section class="ap-card mt-6" aria-labelledby="ap-current">
        <a class="ap-stage block" [routerLink]="canWrite ? ['/sklep', ctx.tenantId(), 'edytor-wygladu'] : null" aria-label="Otwórz edytor wyglądu">
          <div class="ap-desk">
            <div class="ap-bar" aria-hidden="true"><i></i><i></i><i></i><span>{{ host() }}</span></div>
            @if (previewOf(d.state.draft.code); as src) {<img [src]="src" alt="" class="block aspect-[16/9] w-full object-cover object-top" />}
            @else {<span class="block aspect-[16/9] bg-card"></span>}
            @if (previewOf(d.state.draft.code, true); as src) {
              <div class="ap-phone" aria-hidden="true"><img [src]="src" alt="" class="block aspect-[9/17] w-full object-cover object-top" /></div>
            }
          </div>
        </a>
        <div class="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center">
          <div class="min-w-0 flex-1">
            <p class="text-[12px] text-ink-muted">Bieżący szablon</p>
            <h2 id="ap-current" class="mt-0.5 text-[17px] font-semibold tracking-[-0.01em] text-ink">{{ preset()?.name }}</h2>
            <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-soft">
              <span class="ap-dot" [style.background]="draft ? '#d97706' : '#16a34a'"></span>
              @if (draft) {<span>Nieopublikowane zmiany</span>} @else {<span>Opublikowany</span>}
              <span class="text-ink-muted">·</span>
              @if (at) {<span class="text-ink-muted">ostatnia publikacja {{ at | svDate }}</span>} @else {<span class="text-ink-muted">jeszcze nie opublikowany</span>}
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            @if (canWrite && draft) {<button sv-button variant="secondary" [loading]="publishing()" (click)="publish()">Opublikuj zmiany</button>}
            @if (canWrite) {<a sv-button [routerLink]="['/sklep', ctx.tenantId(), 'edytor-wygladu']"><svg [lucideIcon]="icons.pencil" />Dostosuj</a>}
          </div>
        </div>
      </section>

      <section class="mt-8" aria-labelledby="ap-settings">
        <h2 id="ap-settings" class="text-[15px] font-semibold text-ink">Ustawienia szablonu</h2>
        <p class="mt-0.5 text-[13px] text-ink-soft">Każdy element zmienisz w edytorze — z podglądem na komputerze i telefonie.</p>
        <div class="ap-card mt-3">
          @for (row of summary(); track row.label) {
            <a class="ap-row" [routerLink]="canWrite ? ['/sklep', ctx.tenantId(), 'edytor-wygladu'] : null">
              <span class="ap-ico"><svg [lucideIcon]="icons[row.icon]" [size]="15" /></span>
              <span class="min-w-0 flex-1">
                <span class="block text-[13.5px] font-medium text-ink">{{ row.label }}</span>
                <span class="block truncate text-[12.5px] text-ink-muted">{{ row.hint }}</span>
              </span>
              <span class="whitespace-nowrap text-[12.5px] text-ink-soft tabular-nums">{{ row.value }}</span>
              @if (canWrite) {<svg [lucideIcon]="icons.chevronRight" [size]="16" class="text-ink-muted" aria-hidden="true" />}
            </a>
          }
        </div>
      </section>

      @if (preset()?.description; as desc) {
        <section class="mt-8" aria-labelledby="ap-about">
          <h2 id="ap-about" class="text-[15px] font-semibold text-ink">O szablonie</h2>
          <div class="ap-card mt-3 grid gap-x-8 gap-y-3 px-5 py-4 text-[13px] sm:grid-cols-[160px_1fr]">
            <span class="text-ink-muted">Opis</span><span class="text-ink-soft">{{ desc }}</span>
            <span class="text-ink-muted">Licencja</span><span class="text-ink-soft">Bezpłatny, w cenie każdego planu</span>
            <span class="text-ink-muted">Urządzenia</span><span class="text-ink-soft">Komputer, tablet i telefon</span>
          </div>
        </section>
      }
    }
  `,
})
export class AppearancePage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(StorefrontAdminApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('THEMES_WRITE');
  protected readonly data = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.theme(params) });
  /** The template document (sections, colours, publication) behind the overview. */
  protected readonly tpl = rxResource({ params: () => this.ctx.tenantId() || undefined, stream: ({ params }) => this.api.template(params) });
  protected readonly publishing = signal(false);

  protected readonly preset = computed(() => {
    if (!this.data.hasValue()) return null;
    const d = this.data.value();
    return d.presets.find((p) => p.code === d.state.draft.code) ?? null;
  });

  protected previewOf(code: string, phone = false): string | null {
    return templatePreview(this.data.hasValue() ? this.data.value().templateImages : [], code, phone);
  }

  /** What the merchant set up in the editor (their document, or the template's defaults where nothing is saved). */
  protected readonly host = computed(() => this.ctx.store()?.primaryHostname ?? '');

  /** What the merchant set up in the editor (their document, or the template's defaults where nothing is saved). */
  protected readonly summary = computed<{ icon: IconName; label: string; hint: string; value: string }[]>(() => {
    if (!this.tpl.hasValue()) return [];
    const t = this.tpl.value();
    const doc = t.state.draft ?? {};
    const shown = (d: { sections: Record<string, { disabled?: boolean }>; order: string[] } | undefined) =>
      d ? d.order.filter((id) => !d.sections[id]?.disabled).length : 0;
    const home = doc.pages?.['index'] ?? t.defaults['index'];
    const header = doc.groups?.header ?? t.defaults['header'];
    const footer = doc.groups?.footer ?? t.defaults['footer'];
    const own = Object.values(doc.colors ?? {}).filter((c) => !!c).length;
    const pages = Object.keys(doc.pages ?? {}).filter((k) => k !== 'index').length;
    const count = (n: number) => `${n} ${n === 1 ? 'sekcja' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'sekcje' : 'sekcji'}`;
    return [
      { icon: 'dashboard', label: 'Strona główna', hint: 'Sekcje strony startowej, ich treść i kolejność', value: count(shown(home)) },
      { icon: 'menu', label: 'Nagłówek', hint: 'Logo, menu i ikony konta oraz koszyka', value: count(shown(header)) },
      { icon: 'list', label: 'Stopka', hint: 'Kolumny linków i informacje o sklepie', value: count(shown(footer)) },
      { icon: 'appearance', label: 'Kolory', hint: 'Paleta szablonu — tła, tekst i przyciski', value: own ? `${own} zmienione` : 'domyślne' },
      { icon: 'pages', label: 'Pozostałe strony', hint: 'Produkt, kategoria, koszyk i inne podstrony', value: pages ? `${pages} zmienione` : 'domyślne' },
    ];
  });

  constructor() {
    effect(() => {
      if (this.data.hasValue() && this.data.value().state.version < 0) {
        void this.router.navigate(['/sklep', this.ctx.tenantId(), 'wyglad', 'szablony'], { replaceUrl: true });
      }
    });
  }

  protected async publish(): Promise<void> {
    this.publishing.set(true);
    try {
      // The template document goes live together with the template choice
      await firstValueFrom(this.api.publishTemplate(this.ctx.tenantId()));
      this.tpl.reload();
      this.data.reload();
      this.toast.success('Opublikowano — klienci widzą nowy wygląd.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.publishing.set(false);
    }
  }
}
