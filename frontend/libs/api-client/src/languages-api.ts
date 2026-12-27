import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** A language the store added; a hidden one is seen only in the preview from the panel. */
export interface StoreLanguage { code: string; name: string; published: boolean; }

/** The store's main language (always "pl"), the languages it added (extra: their codes) and the ones it may add. */
export interface LanguageSettings { main: string; languages: StoreLanguage[]; extra: string[]; supported: string[]; }

/** How much of the catalogue is translated (a product counts once it has a translated name). */
export interface TranslationProgress { language: string; products: number; productsTranslated: number; categories: number; categoriesTranslated: number; phrases: number; }

export interface TranslationProductRow { thumbnailUrl?: string | null; id: string; name: string; status: string; translatedName: string | null; translatedDescription: boolean; }

export interface TranslationProductPage { items: TranslationProductRow[]; page: number; totalPages: number; total: number; }

/** A text of the store as the merchant wants it in a language ("Nowości" → "New in"). */
export interface StorePhrase { source: string; target: string; }

export interface ProductTranslation { name: string | null; description: string | null; seoTitle: string | null; seoDescription: string | null; }

export interface CategoryTranslation { id: string; polishName: string; depth: number; name: string | null; description: string | null; }

/** A page's or post's texts in a language; a title is what switches the store over to the translation. */
export interface ContentTranslation { title: string | null; excerpt: string | null; body: string | null; seoTitle: string | null; seoDescription: string | null; }

/** A page (legal documents first) or post on a language's list; translatedTitle null = not translated yet. */
export interface ContentTranslationRow {
  id: string; kind: 'PAGE' | 'POST'; systemKey: string | null; title: string; status: string; translatedTitle: string | null; translatedBody: boolean;
}

export interface ContentTranslationProgress { language: string; pages: number; pagesTranslated: number; posts: number; postsTranslated: number; faq: number; faqTranslated: number; }

export interface FaqTranslation {
  id: string; topic: string; question: string; answer: string; translatedTopic: string | null; translatedQuestion: string | null; translatedAnswer: string | null;
}

export interface BlogCategoryTranslation { id: string; polishName: string; name: string | null; }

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

  savePhrases(t: string, language: string, phrases: StorePhrase[], original?: StorePhrase[]): Observable<StorePhrase[]> {
    return this.http.put<{ phrases: StorePhrase[] }>(`${this.base(t)}/languages/${encodeURIComponent(language)}/phrases`, { phrases, original }).pipe(map((r) => r.phrases));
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

  content(t: string, entryId: string): Observable<Record<string, ContentTranslation>> {
    return this.http.get<Record<string, ContentTranslation>>(`${this.base(t)}/content/${encodeURIComponent(entryId)}/translations`);
  }

  saveContent(t: string, entryId: string, body: Record<string, ContentTranslation>): Observable<Record<string, ContentTranslation>> {
    return this.http.put<Record<string, ContentTranslation>>(`${this.base(t)}/content/${encodeURIComponent(entryId)}/translations`, body);
  }

  contentRows(t: string, language: string): Observable<ContentTranslationRow[]> {
    return this.http.get<ContentTranslationRow[]>(`${this.base(t)}/languages/${encodeURIComponent(language)}/content`);
  }

  contentProgress(t: string, language: string): Observable<ContentTranslationProgress> {
    return this.http.get<ContentTranslationProgress>(`${this.base(t)}/languages/${encodeURIComponent(language)}/content-progress`);
  }

  faq(t: string, language: string): Observable<FaqTranslation[]> {
    return this.http.get<FaqTranslation[]>(`${this.base(t)}/languages/${encodeURIComponent(language)}/faq`);
  }

  saveFaq(t: string, language: string, items: { id: string; topic: string | null; question: string | null; answer: string | null }[]): Observable<FaqTranslation[]> {
    return this.http.put<FaqTranslation[]>(`${this.base(t)}/languages/${encodeURIComponent(language)}/faq`, { items });
  }

  blogCategories(t: string, language: string): Observable<BlogCategoryTranslation[]> {
    return this.http.get<BlogCategoryTranslation[]>(`${this.base(t)}/languages/${encodeURIComponent(language)}/blog-categories`);
  }

  saveBlogCategories(t: string, language: string, categories: { id: string; name: string | null }[]): Observable<BlogCategoryTranslation[]> {
    return this.http.put<BlogCategoryTranslation[]>(`${this.base(t)}/languages/${encodeURIComponent(language)}/blog-categories`, { categories });
  }

  /** The store's short texts (menu, contact and FAQ headings) shown in the store but not translated into this language. */
  phraseSuggestions(t: string, language: string): Observable<string[]> {
    return this.http.get<{ texts: string[] }>(`${this.base(t)}/languages/${encodeURIComponent(language)}/phrase-suggestions`).pipe(map((r) => r.texts));
  }
}
