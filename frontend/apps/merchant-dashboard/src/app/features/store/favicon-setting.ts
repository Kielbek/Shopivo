import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError, StorefrontAdminApi, type StoreFavicon } from '@shopivo/api-client';
import { BadgeComponent, ButtonComponent, DialogComponent, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { IconMakerDialogComponent } from './icon-maker-dialog';
import { svgDataUri } from './icon-maker';
import { StoreContext } from './store-context';

/** Size of the PNG made from an SVG icon (iPhone home screen, browsers without SVG icons). */
const PNG_SIZE = 512;

/**
 * Ustawienia → Ogólne → Ikona sklepu: the small picture on the browser tab, in bookmarks, on a phone's home screen and
 * next to the store's name in the panel (store list, store switcher). PNG/JPEG, an .svg file or pasted SVG code; an SVG
 * is cleaned on the server and the panel adds a PNG made from it. Saved right away (it is not a form edit).
 */
@Component({
  selector: 'sv-favicon-setting',
  imports: [FormsModule, ButtonComponent, DialogComponent, BadgeComponent, IconMakerDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sv-card p-5">
      <div class="flex flex-wrap items-center gap-5">
        <!-- how it looks: a browser tab with the icon and the store's name -->
        <div class="w-[260px] max-w-full shrink-0 rounded-t-[10px] border border-b-0 border-line bg-surface px-3 pt-2" aria-hidden="true">
          <div class="flex items-center gap-2 rounded-t-[8px] bg-card px-3 py-2 shadow-[0_0_0_1px_var(--color-line)]">
            @if (icon(); as f) {
              <img [src]="f.src" alt="" class="size-4 shrink-0 rounded-[3px] object-contain" />
            } @else {
              <span class="grid size-4 shrink-0 place-items-center rounded-full border border-line-strong">
                <span class="size-1.5 rounded-full bg-line-strong"></span></span>
            }
            <span class="min-w-0 flex-1 truncate text-[12px] text-ink">{{ ctx.store()?.name || 'Twój sklep' }}</span>
            <span class="text-[12px] text-ink-muted">×</span>
          </div>
        </div>

        <div class="min-w-[min(100%,240px)] flex-1">
          <p class="flex items-center gap-2 text-[13.5px] text-ink">{{ icon() ? 'Ikona ustawiona' : 'Brak ikony — przeglądarka pokazuje swoją domyślną' }}
            @if (icon()?.svg) {<sv-badge tone="info">SVG</sv-badge>}</p>
          <p class="mt-0.5 text-[12.5px] text-ink-muted">Utwórz ikonę z liter lub symbolu albo dodaj własną: SVG (plik lub wklejony kod) — ostre w każdym rozmiarze. Może być też kwadratowy PNG lub JPEG, najlepiej 512 × 512 px.
            Ikona pokazuje się w karcie przeglądarki, w zakładkach, na ekranie telefonu i przy nazwie sklepu w panelu.</p>
          @if (notSquare()) {
            <p class="mt-1 text-[12.5px] text-warning-ink">Ten obraz nie jest kwadratowy — przeglądarka go zwęzi lub przytnie.</p>
          }
          @if (canEdit) {
            <div class="relative mt-3 flex flex-wrap gap-2">
              <button sv-button size="sm" type="button" [disabled]="busy()" (click)="makerOpen.set(true)">Utwórz ikonę</button>
              <input #file type="file" accept="image/svg+xml,.svg,image/png,image/jpeg" class="sr-only" (change)="upload(file)" />
              <button sv-button variant="secondary" size="sm" type="button" [loading]="busy()" (click)="file.click()">
                {{ icon() ? 'Zmień ikonę' : 'Wgraj ikonę' }}</button>
              <button sv-button variant="secondary" size="sm" type="button" [disabled]="busy()" (click)="openCode()">
                {{ icon()?.svg ? 'Edytuj kod SVG' : 'Wklej kod SVG' }}</button>
              @if (icon()) {
                <button sv-button variant="ghost" size="sm" type="button" [disabled]="busy()" (click)="remove()">Usuń</button>
              }
            </div>
          }
        </div>
      </div>
    </div>

    <sv-icon-maker-dialog [open]="makerOpen()" [busy]="busy()" (closed)="makerOpen.set(false)" (save)="saveMade($event)" />

    <sv-dialog heading="Ikona z kodu SVG" [open]="codeOpen()" [width]="560" (closed)="codeOpen.set(false)">
      <form id="svg-form" class="space-y-4 pb-1" (ngSubmit)="saveCode()">
        <div>
          <label for="svg-code" class="sv-label">Kod SVG</label>
          <textarea id="svg-code" name="svg" class="sv-input min-h-44 py-2.5 font-mono text-[12px] leading-5" spellcheck="false"
            placeholder='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">…</svg>'
            [ngModel]="code()" (ngModelChange)="code.set($event); codeError.set(null)"></textarea>
          @if (codeError(); as e) {
            <p class="sv-error-text mt-1.5" role="alert">{{ e }}</p>
          } @else {
            <p class="sv-hint-text mt-1.5">Wklej cały kod, od &lt;svg&gt; do &lt;/svg&gt; — np. skopiowany z Figmy („Copy as SVG”) lub z pliku .svg.
              Skrypty i odnośniki do innych stron usuwamy.</p>
          }
        </div>
        @if (preview(); as p) {
          <div class="flex items-end gap-5 rounded-[14px] bg-canvas px-4 py-3" aria-label="Podgląd">
            @for (s of [16, 32, 64]; track s) {
              <figure class="grid justify-items-center gap-1">
                <img [src]="p" alt="" [style.width.px]="s" [style.height.px]="s" class="object-contain" />
                <figcaption class="text-[11px] text-ink-muted">{{ s }} px</figcaption>
              </figure>
            }
            <p class="ml-auto self-center text-[12px] text-ink-muted">Podgląd przed zapisem</p>
          </div>
        }
      </form>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="codeOpen.set(false)">Anuluj</button>
        <button sv-button type="submit" form="svg-form" [loading]="busy()" [disabled]="!code().trim()">Zapisz ikonę</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class FaviconSettingComponent {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(StorefrontAdminApi);
  private readonly toast = inject(ToastService);
  protected readonly canEdit = this.ctx.can('THEMES_WRITE');

  private readonly loaded = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.favicon(params) });
  private readonly changed = signal<StoreFavicon | null | undefined>(undefined);
  protected readonly icon = computed(() => (this.changed() !== undefined ? this.changed() : this.loaded.value()?.favicon) ?? null);
  protected readonly notSquare = computed(() => {
    const f = this.icon();
    return !!f && !f.svg && Math.abs(f.width - f.height) > Math.max(f.width, f.height) * 0.05;
  });
  protected readonly busy = signal(false);

  protected readonly makerOpen = signal(false);
  protected readonly codeOpen = signal(false);
  protected readonly code = signal('');
  protected readonly codeError = signal<string | null>(null);
  /** Local preview of the pasted code (shown as an image, so nothing in it runs); the server cleans it on save. */
  protected readonly preview = computed(() => {
    const c = this.code().trim();
    return /^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(c) && c.endsWith('>') ? svgDataUri(c) : null;
  });

  protected openCode(): void {
    this.code.set(this.icon()?.svg ?? '');
    this.codeError.set(null);
    this.codeOpen.set(true);
  }

  protected async saveCode(): Promise<void> {
    if (this.busy()) return;
    try {
      await this.saveSvg(this.code());
      this.codeOpen.set(false);
    } catch (e) {
      this.codeError.set(ApiError.from(e).message);
    }
  }

  protected async saveMade(svg: string): Promise<void> {
    if (this.busy()) return;
    try {
      await this.saveSvg(svg);
      this.makerOpen.set(false);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }

  protected async upload(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.busy()) return;
    try {
      if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
        await this.saveSvg(await file.text());
      } else {
        this.busy.set(true);
        const t = this.ctx.tenantId();
        const image = await firstValueFrom(this.api.uploadThemeImage(t, file));
        this.done((await firstValueFrom(this.api.saveFavicon(t, image.id))).favicon, 'Ikona sklepu zapisana');
      }
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    this.busy.set(true);
    try {
      this.done((await firstValueFrom(this.api.saveFavicon(this.ctx.tenantId(), null))).favicon, 'Ikona sklepu usunięta');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * Saves SVG code: the server validates and cleans it first; then a PNG made from the cleaned SVG is added as the
   * fallback. If the PNG cannot be made, the SVG-only icon stays (modern browsers show it). Throws the server's error.
   */
  private async saveSvg(code: string): Promise<void> {
    this.busy.set(true);
    try {
      const t = this.ctx.tenantId();
      const saved = (await firstValueFrom(this.api.saveFavicon(t, null, code))).favicon;
      let result = saved;
      if (saved?.svg) {
        try {
          const png = await rasterize(saved.svg, PNG_SIZE);
          const image = await firstValueFrom(this.api.uploadThemeImage(t, new File([png], 'ikona-sklepu.png', { type: 'image/png' })));
          result = (await firstValueFrom(this.api.saveFavicon(t, image.id, saved.svg))).favicon;
        } catch {
          // keep the SVG-only icon
        }
      }
      this.done(result, 'Ikona sklepu zapisana');
    } finally {
      this.busy.set(false);
    }
  }

  private done(icon: StoreFavicon | null, message: string): void {
    this.changed.set(icon);
    this.toast.success(message);
    void this.ctx.refreshStores();
  }
}

/** Draws the (already cleaned) SVG on a square canvas, centred and contained, and returns it as PNG. */
async function rasterize(svg: string, size: number): Promise<Blob> {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  // An explicit size so the browser draws it at full resolution (the viewBox keeps the proportions)
  root.setAttribute('width', String(size));
  root.setAttribute('height', String(size));
  const img = new Image();
  img.decoding = 'async';
  img.src = svgDataUri(new XMLSerializer().serializeToString(root));
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('canvas');
  g.drawImage(img, 0, 0, size, size);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
}
