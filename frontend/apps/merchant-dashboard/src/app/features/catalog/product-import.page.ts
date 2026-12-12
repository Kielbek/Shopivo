import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CatalogApi, ProductImportReport } from '@shopivo/api-client';
import { AlertComponent, BadgeComponent, ButtonComponent, PageHeaderComponent, ToastService, icons } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Product import from CSV in three steps: choose a file, read the check (what will be created and updated, which rows
 * have errors), import. The columns are the ones of the product export, so an edited export can be imported back.
 */
@Component({
  selector: 'sv-product-import-page',
  imports: [NgTemplateOutlet, RouterLink, LucideDynamicIcon, PageHeaderComponent, AlertComponent, BadgeComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Import produktów" description="Dodaj lub zaktualizuj wiele produktów naraz z pliku CSV.">
      <a sv-button variant="ghost" [routerLink]="['/sklep', ctx.tenantId(), 'produkty']"><svg [lucideIcon]="icons.arrowLeft" />Produkty</a>
    </sv-page-header>

    @if (!canWrite) {
      <sv-alert class="mt-6">Twoja rola nie pozwala dodawać ani zmieniać produktów.</sv-alert>
    } @else if (result(); as r) {
      <section class="sv-card mt-6 p-6" aria-live="polite">
        <div class="flex items-start gap-3">
          <span class="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-success-soft text-success-ink" aria-hidden="true">
            <svg [lucideIcon]="icons.success" [size]="18" /></span>
          <div>
            <h2 class="text-[16px] font-semibold text-ink">Import zakończony</h2>
            <p class="mt-1 text-[13.5px] text-ink-soft">Dodano {{ r.created }} {{ plural(r.created) }}, zaktualizowano {{ r.updated }}.
              @if (r.errors.length) {{{ r.errors.length }} {{ r.errors.length === 1 ? 'wiersz pominięto' : 'wierszy pominięto' }} — szczegóły poniżej.}</p>
            @if (r.created) {<p class="mt-1 text-[13px] text-ink-muted">Nowe produkty bez podanego statusu są szkicami — opublikujesz je z listy produktów.</p>}
          </div>
        </div>
        <div class="mt-5 flex flex-wrap gap-2">
          <a sv-button [routerLink]="['/sklep', ctx.tenantId(), 'produkty']">Przejdź do produktów</a>
          <button sv-button variant="secondary" type="button" (click)="reset()">Importuj kolejny plik</button>
        </div>
      </section>
      <ng-container [ngTemplateOutlet]="errorsList" [ngTemplateOutletContext]="{ $implicit: r }" />
    } @else {
      <section class="sv-card mt-6 p-5" aria-labelledby="imp-file">
        <h2 id="imp-file" class="text-[14px] font-semibold text-ink">1. Wybierz plik CSV</h2>
        <p class="mt-1 max-w-3xl text-[13px] leading-relaxed text-ink-soft">Jeden wiersz to jeden wariant. Wiersze z tą samą nazwą (albo
          <code class="text-[12px]">id_produktu</code>) tworzą jeden produkt, a jego warianty opisuje kolumna <code class="text-[12px]">opcje</code>,
          np. <code class="text-[12px]">Rozmiar=M | Kolor=Biały</code>. Wiersz z istniejącym <code class="text-[12px]">id_produktu</code> lub SKU
          aktualizuje produkt — najprościej wyeksportować produkty, zmienić ceny i stany w arkuszu i wgrać plik z powrotem.</p>
        <div class="mt-4 flex flex-wrap items-center gap-2">
          <input #picker type="file" accept=".csv,text/csv" class="sr-only" tabindex="-1" aria-hidden="true" (change)="choose($event)" />
          <button sv-button variant="secondary" type="button" [disabled]="!!busy()" (click)="picker.click()">
            <svg [lucideIcon]="icons.upload" />{{ file() ? 'Zmień plik' : 'Wybierz plik CSV' }}</button>
          <button sv-button variant="ghost" type="button" [loading]="downloading()" (click)="template()"><svg [lucideIcon]="icons.download" />Pobierz szablon</button>
          @if (file(); as f) {<span class="text-[13px] text-ink-soft">{{ f.name }} · {{ size(f.size) }}</span>}
        </div>
        <details class="mt-4 text-[13px] text-ink-soft">
          <summary class="cursor-pointer font-medium text-ink">Kolumny pliku</summary>
          <dl class="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-[auto_1fr]">
            @for (c of columns; track c[0]) {<dt class="font-mono text-[12px] text-ink">{{ c[0] }}</dt><dd>{{ c[1] }}</dd>}
          </dl>
          <p class="mt-2">Rozdzielaj kolumny średnikiem (jak Excel w polskiej wersji) albo przecinkiem; plik w UTF-8 lub Windows-1250.
            Do 5 MB i {{ maxRows }} wierszy.</p>
        </details>
        @if (error(); as e) {<sv-alert tone="error" class="mt-4">{{ e }}</sv-alert>}
      </section>

      @if (busy() === 'preview') {
        <p class="mt-5 text-[13px] text-ink-muted" role="status">Sprawdzamy plik…</p>
      }
      @if (preview(); as p) {
        <section class="sv-card mt-5 p-5" aria-labelledby="imp-check">
          <h2 id="imp-check" class="text-[14px] font-semibold text-ink">2. Sprawdź, co się stanie</h2>
          <div class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div class="rounded-[10px] border border-line p-3"><p class="text-[12px] text-ink-muted">Wiersze</p><p class="text-[20px] font-semibold tabular-nums text-ink">{{ p.rows }}</p></div>
            <div class="rounded-[10px] border border-line p-3"><p class="text-[12px] text-ink-muted">Nowe produkty</p><p class="text-[20px] font-semibold tabular-nums text-ink">{{ p.toCreate }}</p></div>
            <div class="rounded-[10px] border border-line p-3"><p class="text-[12px] text-ink-muted">Aktualizacje</p><p class="text-[20px] font-semibold tabular-nums text-ink">{{ p.toUpdate }}</p></div>
            <div class="rounded-[10px] border border-line p-3"><p class="text-[12px] text-ink-muted">Błędy</p>
              <p class="text-[20px] font-semibold tabular-nums" [class.text-danger-ink]="p.errors.length" [class.text-ink]="!p.errors.length">{{ p.errors.length }}</p></div>
          </div>
          @if (p.newCategories.length) {
            <p class="mt-3 text-[13px] text-ink-soft">Zostaną utworzone kategorie: {{ p.newCategories.join(', ') }}.</p>
          }
          @if (p.ignoredColumns.length) {
            <p class="mt-1 text-[13px] text-ink-muted">Pominiemy nieznane kolumny: {{ p.ignoredColumns.join(', ') }}.</p>
          }
          @if (p.products.length) {
            <div class="mt-4 max-h-[320px] overflow-auto rounded-[10px] border border-line">
              <table class="w-full text-left text-[13px]">
                <thead class="sticky top-0 border-b border-line bg-card text-[12px] text-ink-muted">
                  <tr><th scope="col" class="px-3 py-2 font-medium">Produkt</th><th scope="col" class="px-3 py-2 font-medium">Działanie</th>
                    <th scope="col" class="px-3 py-2 text-right font-medium">Warianty</th><th scope="col" class="px-3 py-2 text-right font-medium">Wiersze</th></tr>
                </thead>
                <tbody>
                  @for (it of p.products; track $index) {
                    <tr class="border-b border-line last:border-0">
                      <td class="px-3 py-2 text-ink">{{ it.name }}</td>
                      <td class="px-3 py-2"><sv-badge [tone]="it.action === 'CREATE' ? 'success' : 'info'">{{ it.action === 'CREATE' ? 'Nowy' : 'Aktualizacja' }}</sv-badge></td>
                      <td class="px-3 py-2 text-right tabular-nums text-ink-soft">{{ it.variants }}</td>
                      <td class="px-3 py-2 text-right tabular-nums text-ink-muted">{{ rowsLabel(it.rows) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            @if (p.products.length < p.toCreate + p.toUpdate) {
              <p class="mt-1 text-[12px] text-ink-muted">Pokazujemy pierwsze {{ p.products.length }} z {{ p.toCreate + p.toUpdate }}.</p>
            }
          }
          <ng-container [ngTemplateOutlet]="errorsList" [ngTemplateOutletContext]="{ $implicit: p }" />
          <div class="mt-5 flex flex-wrap items-center gap-3">
            <button sv-button type="button" [loading]="busy() === 'import'" [disabled]="!importable()" (click)="run()">
              Importuj {{ p.toCreate + p.toUpdate }} {{ plural(p.toCreate + p.toUpdate) }}</button>
            @if (p.errors.length && importable()) {
              <span class="text-[12.5px] text-ink-muted">Wiersze z błędami zostaną pominięte. Możesz też poprawić plik i wybrać go ponownie.</span>
            }
          </div>
        </section>
      }
    }

    <ng-template #errorsList let-r>
      @if (r.errors.length) {
        <div class="mt-4 rounded-[10px] border border-danger/30 bg-danger-soft/40 p-4">
          <p class="text-[13px] font-medium text-ink">Wiersze do poprawy</p>
          <ul class="mt-2 max-h-[240px] space-y-1 overflow-auto text-[13px] text-ink-soft">
            @for (e of r.errors; track $index) {<li><span class="font-medium tabular-nums text-ink">Wiersz {{ e.row }}:</span> {{ e.message }}</li>}
          </ul>
        </div>
      }
    </ng-template>
  `,
})
export class ProductImportPage {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');
  protected readonly maxRows = 5000;

  protected readonly file = signal<File | null>(null);
  protected readonly preview = signal<ProductImportReport | null>(null);
  protected readonly result = signal<ProductImportReport | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<'preview' | 'import' | null>(null);
  protected readonly downloading = signal(false);
  protected readonly importable = computed(() => {
    const p = this.preview();
    return !!p && p.toCreate + p.toUpdate > 0 && !this.busy();
  });

  protected readonly columns: [string, string][] = [
    ['nazwa', 'nazwa produktu (wymagana dla nowych)'],
    ['cena_brutto', 'cena z VAT, np. 49,99 (wymagana dla nowych)'],
    ['sku', 'kod wariantu — po nim rozpoznajemy istniejące warianty'],
    ['opcje', 'warianty: Rozmiar=M | Kolor=Biały'],
    ['stan', 'ilość w magazynie (ustawia stan; pusty = bez zmian)'],
    ['cena_przed_obnizka', 'cena przekreślona'],
    ['kategorie', 'nazwy kategorii po przecinku; brakujące utworzymy'],
    ['status', 'ACTIVE (aktywny), DRAFT (szkic) lub ARCHIVED; domyślnie szkic'],
    ['vat_proc', '23, 8, 5 albo 0 (domyślnie 23)'],
    ['typ', 'PHYSICAL (fizyczny) albo DIGITAL (cyfrowy)'],
    ['ean', 'kod kreskowy'],
    ['waga_g', 'waga w gramach'],
    ['adres', 'końcówka adresu strony produktu'],
    ['opis', 'opis produktu'],
    ['id_produktu', 'z eksportu — aktualizuje ten produkt'],
  ];

  protected plural(n: number): string {
    if (n === 1) return 'produkt';
    const d = n % 10;
    const t = n % 100;
    return d >= 2 && d <= 4 && (t < 12 || t > 14) ? 'produkty' : 'produktów';
  }

  protected rowsLabel(rows: number[]): string {
    return rows.length <= 3 ? rows.join(', ') : `${rows[0]}–${rows[rows.length - 1]}`;
  }

  protected size(bytes: number): string {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  }

  protected async choose(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const f = input.files?.[0] ?? null;
    input.value = '';
    if (!f) return;
    this.preview.set(null);
    this.error.set(null);
    if (f.size > MAX_BYTES) {
      this.file.set(null);
      this.error.set('Plik może mieć najwyżej 5 MB.');
      return;
    }
    this.file.set(f);
    this.busy.set('preview');
    try {
      this.preview.set(await firstValueFrom(this.api.previewImport(this.ctx.tenantId(), f)));
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }

  protected async run(): Promise<void> {
    const f = this.file();
    if (!f || !this.importable()) return;
    this.busy.set('import');
    try {
      const r = await firstValueFrom(this.api.importProducts(this.ctx.tenantId(), f));
      this.result.set(r);
      this.toast.success(`Zaimportowano: ${r.created + r.updated} ${this.plural(r.created + r.updated)}.`);
    } catch (e) {
      this.error.set(ApiError.from(e).message);
      this.preview.set(null);
    } finally {
      this.busy.set(null);
    }
  }

  protected reset(): void {
    this.file.set(null);
    this.preview.set(null);
    this.result.set(null);
    this.error.set(null);
  }

  protected async template(): Promise<void> {
    this.downloading.set(true);
    try {
      const blob = await firstValueFrom(this.api.importTemplate(this.ctx.tenantId()));
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'szablon-importu-produktow.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.downloading.set(false);
    }
  }
}
