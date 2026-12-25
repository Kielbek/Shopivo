import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** The store's main language (always "pl"), the extra ones it sells in and the ones it may add. */
export interface LanguageSettings { main: string; extra: string[]; supported: string[]; }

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

  update(t: string, languages: string[]): Observable<LanguageSettings> {
    return this.http.put<LanguageSettings>(`${this.base(t)}/languages`, { languages });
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
