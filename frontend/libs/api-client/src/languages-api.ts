import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** A language the store added; a hidden one is seen only in the preview from the panel. */
export interface StoreLanguage { code: string; name: string; published: boolean; }

/** The store's main language (always "pl"), the languages it added (extra: their codes) and the ones it may add. */
export interface LanguageSettings { main: string; languages: StoreLanguage[]; extra: string[]; supported: string[]; }

/** How much of the catalogue is translated (a product counts once it has a translated name). */
export interface TranslationProgress { language: string; products: number; productsTranslated: number; categories: number; categoriesTranslated: number; phrases: number; }

export interface TranslationProductRow { id: string; name: string; status: string; translatedName: string | null; translatedDescription: boolean; }

export interface TranslationProductPage { items: TranslationProductRow[]; page: number; totalPages: number; total: number; }

/** A text of the store as the merchant wants it in a language ("Nowości" → "New in"). */
export interface StorePhrase { source: string; target: string; }

export interface ProductTranslation { name: string | null; description: string | null; seoTitle: string | null; seoDescription: string | null; }

export interface CategoryTranslation { id: string; polishName: string; depth: number; name: string | null; description: string | null; }

/** Ustawienia → Języki, translations of products and categories, the store's own phrases. */
@Injectable({ providedIn: 'root' })
export class LanguagesApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}`;
  }

  settings(t: string): Observable<LanguageSettings> {
    return this.http.get<LanguageSettings>(`${this.base(t)}/languages`);
  }

  add(t: string, language: string): Observable<LanguageSettings> {
    return this.http.post<LanguageSettings>(`${this.base(t)}/languages`, { language });
  }

  publish(t: string, language: string, published: boolean): Observable<LanguageSettings> {
    return this.http.put<LanguageSettings>(`${this.base(t)}/languages/${encodeURIComponent(language)}/published`, { published });
  }

  remove(t: string, language: string): Observable<LanguageSettings> {
    return this.http.delete<LanguageSettings>(`${this.base(t)}/languages/${encodeURIComponent(language)}`);
  }

  progress(t: string, language: string): Observable<TranslationProgress> {
    return this.http.get<TranslationProgress>(`${this.base(t)}/languages/${encodeURIComponent(language)}/progress`);
  }

  products(t: string, language: string, q: string, missing: boolean, page: number): Observable<TranslationProductPage> {
    const params: Record<string, string> = { page: String(page) };
    if (q.trim()) params['q'] = q.trim();
    if (missing) params['missing'] = 'true';
    return this.http.get<TranslationProductPage>(`${this.base(t)}/languages/${encodeURIComponent(language)}/products`, { params });
  }

  phrases(t: string, language: string): Observable<StorePhrase[]> {
    return this.http.get<{ phrases: StorePhrase[] }>(`${this.base(t)}/languages/${encodeURIComponent(language)}/phrases`).pipe(map((r) => r.phrases));
  }

  savePhrases(t: string, language: string, phrases: StorePhrase[]): Observable<StorePhrase[]> {
    return this.http.put<{ phrases: StorePhrase[] }>(`${this.base(t)}/languages/${encodeURIComponent(language)}/phrases`, { phrases }).pipe(map((r) => r.phrases));
  }

  categories(t: string, language: string): Observable<CategoryTranslation[]> {
    return this.http.get<CategoryTranslation[]>(`${this.base(t)}/languages/${encodeURIComponent(language)}/categories`);
  }

  saveCategories(t: string, language: string, categories: { id: string; name: string | null; description: string | null }[]): Observable<CategoryTranslation[]> {
    return this.http.put<CategoryTranslation[]>(`${this.base(t)}/languages/${encodeURIComponent(language)}/categories`, { categories });
  }

  product(t: string, productId: string): Observable<Record<string, ProductTranslation>> {
    return this.http.get<Record<string, ProductTranslation>>(`${this.base(t)}/products/${encodeURIComponent(productId)}/translations`);
  }

  saveProduct(t: string, productId: string, body: Record<string, ProductTranslation>): Observable<Record<string, ProductTranslation>> {
    return this.http.put<Record<string, ProductTranslation>>(`${this.base(t)}/products/${encodeURIComponent(productId)}/translations`, body);
  }
}
