import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ApiError, StorefrontAdminApi, type StoreFavicon } from '@shopivo/api-client';
import { ButtonComponent, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from './store-context';

/**
 * Ustawienia → Ogólne → Ikona sklepu: the small picture on the browser tab, in bookmarks and on a phone's home screen.
 * Saved right away (an upload is not a form edit); the storefront shows it in every template.
 */
@Component({
  selector: 'sv-favicon-setting',
  imports: [ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sv-card p-5">
      <div class="flex flex-wrap items-center gap-5">
        <!-- how it looks: a browser tab with the icon and the store's name -->
        <div class="w-[260px] max-w-full shrink-0 rounded-t-[10px] border border-b-0 border-line bg-surface px-3 pt-2" aria-hidden="true">
          <div class="flex items-center gap-2 rounded-t-[8px] bg-card px-3 py-2 shadow-[0_0_0_1px_var(--color-line)]">
            @if (icon(); as f) {
              <img [src]="f.urls['w400']" alt="" class="size-4 shrink-0 rounded-[3px] object-cover" />
            } @else {
              <span class="grid size-4 shrink-0 place-items-center rounded-full border border-line-strong">
                <span class="size-1.5 rounded-full bg-line-strong"></span></span>
            }
            <span class="min-w-0 flex-1 truncate text-[12px] text-ink">{{ ctx.store()?.name || 'Twój sklep' }}</span>
            <span class="text-[12px] text-ink-muted">×</span>
          </div>
        </div>

        <div class="min-w-0 flex-1">
          <p class="text-[13.5px] text-ink">{{ icon() ? 'Ikona ustawiona' : 'Brak ikony — przeglądarka pokazuje swoją domyślną' }}</p>
          <p class="mt-0.5 text-[12.5px] text-ink-muted">Kwadratowy obraz PNG lub JPEG, najlepiej 512 × 512 px. Przezroczyste tło w PNG zostaje zachowane.</p>
          @if (notSquare()) {
            <p class="mt-1 text-[12.5px] text-[#9a5b00]">Ten obraz nie jest kwadratowy — przeglądarka go zwęzi lub przytnie.</p>
          }
          @if (canEdit) {
            <div class="relative mt-3 flex flex-wrap gap-2">
              <input #file type="file" accept="image/png,image/jpeg" class="sr-only" (change)="upload(file)" />
              <button sv-button variant="secondary" size="sm" type="button" [loading]="busy()" (click)="file.click()">
                {{ icon() ? 'Zmień ikonę' : 'Wgraj ikonę' }}</button>
              @if (icon()) {
                <button sv-button variant="ghost" size="sm" type="button" [disabled]="busy()" (click)="remove()">Usuń</button>
              }
            </div>
          }
        </div>
      </div>
    </div>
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
    return !!f && Math.abs(f.width - f.height) > Math.max(f.width, f.height) * 0.05;
  });
  protected readonly busy = signal(false);

  protected async upload(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.busy.set(true);
    try {
      const t = this.ctx.tenantId();
      const image = await firstValueFrom(this.api.uploadThemeImage(t, file));
      this.changed.set((await firstValueFrom(this.api.saveFavicon(t, image.id))).favicon);
      this.toast.success('Ikona sklepu zapisana');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    this.busy.set(true);
    try {
      this.changed.set((await firstValueFrom(this.api.saveFavicon(this.ctx.tenantId(), null))).favicon);
      this.toast.success('Ikona sklepu usunięta');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
