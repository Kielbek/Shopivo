import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CatalogApi, ProductImportReport } from '@shopivo/api-client';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { StoreContext } from '../store/store-context';
import { ProductImportPage } from './product-import.page';

const preview: ProductImportReport = {
  rows: 4, toCreate: 1, toUpdate: 1, newCategories: ['Kuchnia'], ignoredColumns: ['kolor'], applied: false, created: 0, updated: 0,
  products: [{ name: 'Kubek', action: 'CREATE', variants: 1, rows: [2] }, { name: 'Koszulka', action: 'UPDATE', variants: 2, rows: [3, 4] }],
  errors: [{ row: 5, message: 'Nieprawidłowa kwota w kolumnie „cena_brutto”: abc.' }],
};

describe('ProductImportPage', () => {
  it('checks the chosen file, shows the plan and errors, then imports', async () => {
    const api = {
      previewImport: vi.fn(() => of(preview)),
      importProducts: vi.fn(() => of({ ...preview, applied: true, created: 1, updated: 1 })),
    };
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: CatalogApi, useValue: api },
        { provide: StoreContext, useValue: { tenantId: () => 't1', can: () => true } }],
    });
    const fixture = TestBed.createComponent(ProductImportPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector<HTMLInputElement>('input[type=file]')!;
    const file = new File(['nazwa;cena_brutto\n'], 'produkty.csv', { type: 'text/csv' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const text = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(api.previewImport).toHaveBeenCalledWith('t1', file);
    expect(text()).toContain('Zostaną utworzone kategorie: Kuchnia.');
    expect(text()).toContain('Wiersz 5: Nieprawidłowa kwota');
    expect(text()).toContain('Koszulka');
    const button = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Importuj 2 produkty'))!;
    button.click();
    await fixture.whenStable();
    expect(api.importProducts).toHaveBeenCalledWith('t1', file);
    expect(text()).toContain('Import zakończony');
    expect(text()).toContain('Dodano 1 produkt, zaktualizowano 1.');
  });
});
