import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  BlogCategory, ContentCounts, ContentEntry, ContentInput, ContentStatus, ProductImage, ContentKind, ContentRevision, ContentSummary, LegalKey, LegalSettings, LegalStatus, LegalTemplate, NavigationItem, NavigationMenu, Page, Redirect,
} from '@shopivo/shared-models';
import { Observable } from 'rxjs';

export interface FaqSettings { enabled: boolean; title: string | null; intro: string | null; }
export interface FaqItem { id: string; topic: string; question: string; answer: string; visible: boolean; position: number; updatedAt: string; }
export interface FaqItemInput { topic: string; question: string; answer: string; visible?: boolean; }
export interface FaqSuggestion { topic: string; question: string; answer: string; }
export type ContactChannelType = 'EMAIL' | 'PHONE';
export interface ContactChannel { type: ContactChannelType; label: string | null; value: string; note: string | null; }
/** One day of the week: 1 = Monday … 7 = Sunday; hours as HH:MM. */
export interface ContactDay { day: number; open: boolean; from: string | null; to: string | null; }
export interface ContactSettings {
  formEnabled: boolean; title: string | null; intro: string | null; channels: ContactChannel[]; hours: ContactDay[];
  hoursNote: string | null; responseTime: string | null; showAddress: boolean;
  /** False until the merchant saves the page for the first time (then the e-mail and phone come from the store's settings). */
  saved?: boolean;
}
export interface SeoSettings { googleVerification: string | null; googleHtmlFile: string | null; bingVerification: string | null; }

/** Pages, blog posts and redirects of a store (merchant panel). */
@Injectable({ providedIn: 'root' })
export class ContentApi {
  private readonly http = inject(HttpClient);

  private base(t: string): string {
    return `/api/v1/tenants/${encodeURIComponent(t)}`;
  }

  list(t: string, kind: ContentKind, q: string, page: number, filter: { status?: ContentStatus | null; categoryId?: string | null; size?: number } = {}):
    Observable<Page<ContentSummary>> {
    let params = new HttpParams().set('kind', kind).set('page', page).set('size', filter.size ?? 50);
    if (q) params = params.set('q', q);
    if (filter.status) params = params.set('status', filter.status);
    if (filter.categoryId) params = params.set('categoryId', filter.categoryId);
    return this.http.get<Page<ContentSummary>>(`${this.base(t)}/content`, { params });
  }

  counts(t: string, kind: ContentKind): Observable<ContentCounts> {
    return this.http.get<ContentCounts>(`${this.base(t)}/content/counts`, { params: { kind } });
  }

  uploadImage(t: string, id: string, file: File, alt?: string): Observable<ProductImage> {
    const form = new FormData();
    form.append('file', file);
    if (alt) form.append('alt', alt);
    return this.http.post<ProductImage>(`${this.base(t)}/content/${encodeURIComponent(id)}/images`, form);
  }

  describeImage(t: string, id: string, imageId: string, alt: string): Observable<ProductImage> {
    return this.http.put<ProductImage>(`${this.base(t)}/content/${encodeURIComponent(id)}/images/${encodeURIComponent(imageId)}`, { alt });
  }

  deleteImage(t: string, id: string, imageId: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/content/${encodeURIComponent(id)}/images/${encodeURIComponent(imageId)}`);
  }

  blogSettings(t: string): Observable<{ enabled: boolean }> {
    return this.http.get<{ enabled: boolean }>(`${this.base(t)}/blog-settings`);
  }

  saveBlogSettings(t: string, enabled: boolean): Observable<{ enabled: boolean }> {
    return this.http.put<{ enabled: boolean }>(`${this.base(t)}/blog-settings`, { enabled });
  }

  // ------------------------------------------------------------------------------------------------ FAQ

  faqSettings(t: string): Observable<FaqSettings> {
    return this.http.get<FaqSettings>(`${this.base(t)}/faq-settings`);
  }

  saveFaqSettings(t: string, s: FaqSettings): Observable<FaqSettings> {
    return this.http.put<FaqSettings>(`${this.base(t)}/faq-settings`, s);
  }

  faq(t: string): Observable<FaqItem[]> {
    return this.http.get<FaqItem[]>(`${this.base(t)}/faq`);
  }

  createFaq(t: string, input: FaqItemInput): Observable<FaqItem> {
    return this.http.post<FaqItem>(`${this.base(t)}/faq`, input);
  }

  updateFaq(t: string, id: string, input: FaqItemInput): Observable<FaqItem> {
    return this.http.put<FaqItem>(`${this.base(t)}/faq/${encodeURIComponent(id)}`, input);
  }

  deleteFaq(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/faq/${encodeURIComponent(id)}`);
  }

  reorderFaq(t: string, order: string[]): Observable<FaqItem[]> {
    return this.http.put<FaqItem[]>(`${this.base(t)}/faq/order`, { order });
  }

  faqSuggestions(t: string): Observable<FaqSuggestion[]> {
    return this.http.get<FaqSuggestion[]>(`${this.base(t)}/faq/suggestions`);
  }

  /** Adds the ready questions at these positions of {@link faqSuggestions}; ones already in the FAQ are skipped. */
  addFaqSuggestions(t: string, indexes: number[]): Observable<FaqItem[]> {
    return this.http.post<FaqItem[]>(`${this.base(t)}/faq/suggestions`, { indexes });
  }

  // ------------------------------------------------------------------------------------------------ SEO

  contactSettings(t: string): Observable<ContactSettings> {
    return this.http.get<ContactSettings>(`${this.base(t)}/contact-settings`);
  }

  saveContactSettings(t: string, s: ContactSettings): Observable<ContactSettings> {
    return this.http.put<ContactSettings>(`${this.base(t)}/contact-settings`, s);
  }

  seoSettings(t: string): Observable<SeoSettings> {
    return this.http.get<SeoSettings>(`${this.base(t)}/seo-settings`);
  }

  saveSeoSettings(t: string, s: SeoSettings): Observable<SeoSettings> {
    return this.http.put<SeoSettings>(`${this.base(t)}/seo-settings`, s);
  }

  blogCategories(t: string): Observable<BlogCategory[]> {
    return this.http.get<BlogCategory[]>(`${this.base(t)}/blog-categories`);
  }

  createBlogCategory(t: string, name: string): Observable<BlogCategory> {
    return this.http.post<BlogCategory>(`${this.base(t)}/blog-categories`, { name });
  }

  renameBlogCategory(t: string, id: string, name: string): Observable<BlogCategory> {
    return this.http.put<BlogCategory>(`${this.base(t)}/blog-categories/${encodeURIComponent(id)}`, { name });
  }

  reorderBlogCategories(t: string, order: string[]): Observable<BlogCategory[]> {
    return this.http.put<BlogCategory[]>(`${this.base(t)}/blog-categories`, { order });
  }

  deleteBlogCategory(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/blog-categories/${encodeURIComponent(id)}`);
  }

  legal(t: string): Observable<LegalStatus[]> {
    return this.http.get<LegalStatus[]>(`${this.base(t)}/content/legal`);
  }

  legalSettings(t: string): Observable<LegalSettings> {
    return this.http.get<LegalSettings>(`${this.base(t)}/content/legal/settings`);
  }

  saveLegalSettings(t: string, input: LegalSettings): Observable<LegalSettings> {
    return this.http.put<LegalSettings>(`${this.base(t)}/content/legal/settings`, input);
  }

  legalTemplate(t: string, key: LegalKey): Observable<LegalTemplate> {
    return this.http.get<LegalTemplate>(`${this.base(t)}/content/legal/${key}/template`);
  }

  createLegal(t: string, key: LegalKey): Observable<ContentEntry> {
    return this.http.post<ContentEntry>(`${this.base(t)}/content/legal/${key}`, null);
  }

  get(t: string, id: string): Observable<ContentEntry> {
    return this.http.get<ContentEntry>(`${this.base(t)}/content/${encodeURIComponent(id)}`);
  }

  create(t: string, input: ContentInput): Observable<ContentEntry> {
    return this.http.post<ContentEntry>(`${this.base(t)}/content`, input);
  }

  update(t: string, id: string, input: ContentInput): Observable<ContentEntry> {
    return this.http.put<ContentEntry>(`${this.base(t)}/content/${encodeURIComponent(id)}`, input);
  }

  delete(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/content/${encodeURIComponent(id)}`);
  }

  revision(t: string, revisionId: string): Observable<ContentRevision> {
    return this.http.get<ContentRevision>(`${this.base(t)}/content/revisions/${encodeURIComponent(revisionId)}`);
  }

  navigation(t: string): Observable<NavigationMenu> {
    return this.http.get<NavigationMenu>(`${this.base(t)}/navigation`);
  }

  saveNavigation(t: string, items: NavigationItem[], version: number): Observable<NavigationMenu> {
    return this.http.put<NavigationMenu>(`${this.base(t)}/navigation`, { items, version });
  }

  redirects(t: string): Observable<Redirect[]> {
    return this.http.get<Redirect[]>(`${this.base(t)}/redirects`);
  }

  addRedirect(t: string, fromPath: string, toPath: string): Observable<Redirect> {
    return this.http.post<Redirect>(`${this.base(t)}/redirects`, { fromPath, toPath });
  }

  deleteRedirect(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/redirects/${encodeURIComponent(id)}`);
  }
}
