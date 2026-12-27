import { HttpEventType } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, DownloadsApi, ProductFile } from '@shopivo/api-client';
import { ButtonComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { Subscription, firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

const MAX_FILES = 10;
const MAX_BYTES = 500 * 1024 * 1024;

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const fmt = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: bytes < 1024 ** 3 ? 1 : 2 });
  return bytes < 1024 ** 3 ? `${fmt.format(bytes / 1024 / 1024)} MB` : `${fmt.format(bytes / 1024 ** 3)} GB`;
}

/**
 * Files of a digital product: what the buyer gets by e-mail after paying (a link per file, 30 days, 5 downloads).
 * Uploaded one by one with progress; available once the product is saved.
 */
@Component({
  selector: 'sv-product-files',
  imports: [LucideDynamicIcon, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sv-card p-5" aria-labelledby="files-heading">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="files-heading" class="text-[14.5px] font-semibold text-ink">Pliki do pobrania</h2>
          <p class="mt-0.5 text-[13px] text-ink-soft">Po opłaceniu zamówienia klient dostaje e-mail z linkiem do każdego pliku.
            Link działa 30 dni i pozwala pobrać plik 5 razy.</p>
        </div>
        @if (productId() && canWrite()) {
          <button sv-button variant="secondary" size="sm" type="button" [disabled]="!!uploading() || (list.value()?.length ?? 0) >= max"
            (click)="picker.click()"><svg [lucideIcon]="icons.upload" [size]="15" />Dodaj plik</button>
          <input #picker type="file" class="hidden" aria-label="Wybierz plik do pobrania" (change)="picked($event)" />
        }
      </div>

      @if (!productId()) {
        <p class="mt-4 rounded-[8px] bg-canvas px-3 py-2.5 text-[13px] text-ink-soft">Pliki dodasz po zapisaniu produktu.</p>
      } @else {
        @if (uploading(); as u) {
          <div class="mt-4" role="status">
            <div class="flex items-center justify-between gap-3 text-[13px]">
              <span class="min-w-0 truncate text-ink">{{ u.name }}</span>
              <span class="shrink-0 tabular-nums text-ink-muted">{{ u.percent }}%</span>
            </div>
            <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas">
              <div class="h-full rounded-full bg-primary transition-[width]" [style.width.%]="u.percent"></div>
            </div>
            <button type="button" class="mt-1.5 text-[12.5px] font-medium text-ink-soft hover:text-ink" (click)="cancel()">Anuluj</button>
          </div>
        }
        @if (list.value(); as files) {
          @if (files.length) {
            <ul class="mt-4 divide-y divide-line rounded-[10px] border border-line">
              @for (f of files; track f.id) {
                <li class="flex items-center gap-3 px-3.5 py-2.5">
                  <span class="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-canvas text-ink-muted"><svg [lucideIcon]="icons.pages" [size]="16" /></span>
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-[13.5px] font-medium text-ink">{{ f.name }}</p>
                    <p class="text-[12px] text-ink-muted">{{ size(f.sizeBytes) }}</p>
                  </div>
                  @if (canWrite()) {
                    <button sv-button variant="ghost" size="icon" class="!size-8" type="button" [attr.aria-label]="'Usuń plik ' + f.name" (click)="remove(f)">
                      <svg [lucideIcon]="icons.trash" [size]="16" /></button>
                  }
                </li>
              }
            </ul>
          } @else if (!uploading()) {
            <p class="mt-4 rounded-[8px] bg-warning-soft px-3 py-2.5 text-[13px] text-warning-ink">Dodaj plik, zanim zaczniesz sprzedawać ten produkt. Bez pliku klient nie dostanie nic do pobrania.</p>
          }
        }
        <p class="mt-3 text-[12px] text-ink-muted">Do {{ max }} plików, każdy do 500 MB. Pliki wliczają się do miejsca na pliki w Twoim planie.</p>
      }
    </section>
  `,
})
export class ProductFilesComponent {
  readonly productId = input<string | null>(null);
  readonly canWrite = input(false);
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(DownloadsApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly max = MAX_FILES;
  protected readonly uploading = signal<{ name: string; percent: number } | null>(null);
  private upload?: Subscription;

  protected readonly list = rxResource({
    params: () => (this.productId() ? { t: this.ctx.tenantId(), id: this.productId()! } : undefined),
    stream: ({ params }) => this.api.files(params!.t, params!.id),
  });

  protected size = fileSize;

  protected picked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.productId()) return;
    if (file.size === 0) return void this.toast.error('Ten plik jest pusty.');
    if (file.size > MAX_BYTES) return void this.toast.error('Plik może mieć najwyżej 500 MB.');
    this.uploading.set({ name: file.name, percent: 0 });
    this.upload = this.api.upload(this.ctx.tenantId(), this.productId()!, file).subscribe({
      next: (e) => {
        if (e.type === HttpEventType.UploadProgress) {
          this.uploading.set({ name: file.name, percent: e.total ? Math.min(99, Math.round((e.loaded / e.total) * 100)) : 0 });
        } else if (e.type === HttpEventType.Response && e.body) {
          this.list.update((l) => [...(l ?? []), e.body!]);
          this.uploading.set(null);
          this.toast.success(`Dodano plik ${file.name}.`);
        }
      },
      error: (err) => {
        this.uploading.set(null);
        this.toast.error(ApiError.from(err).message);
      },
    });
  }

  protected cancel(): void {
    this.upload?.unsubscribe();
    this.uploading.set(null);
  }

  protected async remove(f: ProductFile): Promise<void> {
    try {
      await firstValueFrom(this.api.remove(this.ctx.tenantId(), this.productId()!, f.id));
      this.list.update((l) => (l ?? []).filter((x) => x.id !== f.id));
      this.toast.success(`Usunięto plik ${f.name}.`);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    }
  }
}
