import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Brand, CatalogStats, Category, InventoryRow, StockAlertsOverview, MovementReason, Page, Product, ProductRow, ProductStatus, ProductType, StockMovement,
} from '@shopivo/shared-models';
import { Observable } from 'rxjs';

export interface VariantInput {
  id?: string | null; optionValues: Record<string, string>; sku: string | null; ean: string | null; priceMinor: number;
  compareAtMinor: number | null; costMinor: number | null; weightGrams: number | null; lengthMm: number | null;
  widthMm: number | null; heightMm: number | null; trackInventory: boolean; allowBackorder: boolean; initialStock: number | null;
}

export interface ProductInput {
  name: string; slug: string | null; description: string | null; status: ProductStatus; type: ProductType; brandId: string | null;
  vatRateBps: number; categoryIds: string[]; seoTitle: string | null; seoDescription: string | null;
  options: { name: string; values: string[]; type?: 'text' | 'color'; imageIds?: Record<string, string>; measurements?: Record<string, string>; colors?: Record<string, string> }[]; variants: VariantInput[]; version: number;
  /** Drop: Polish local "YYYY-MM-DDTHH:mm" (null = none) and whether the product shows before it. */
  release?: { at: string | null; preview: boolean };
}

export interface CategoryInput {
  name: string; slug: string | null; description: string | null; parentId: string | null; position: number | null;
  visible: boolean; seoTitle: string | null; seoDescription: string | null; version: number;
}

export interface ProductQuery {
  q?: string; status?: ProductStatus | null; categoryId?: string | null; lowStock?: boolean; sort?: string; page: number; size?: number;
}

/** One part of a bundle: a variant of another product and how many go into one set. */
export interface BundleComponent {
  variantId: string; productId: string; productName: string; variantTitle: string; sku: string | null; quantity: number;
  priceMinor: number; /** Free stock of the part; null when its stock is not tracked. */ available: number | null; status: ProductStatus;
}
/** A product sold as a set: its parts, what they cost bought one by one, and how many sets the stock allows (null: no tracked part). */
export interface BundleView { components: BundleComponent[]; componentsPriceMinor: number; available: number | null; }

/** What a product CSV import would do (preview) or did. */
export interface ProductImportReport {
  rows: number;
  toCreate: number;
  toUpdate: number;
  newCategories: string[];
  products: { name: string; action: 'CREATE' | 'UPDATE'; variants: number; rows: number[] }[];
  errors: { row: number; message: string }[];
  ignoredColumns: string[];
  applied: boolean;
  created: number;
  updated: number;
}

/** Catalogue of one store. The backend checks membership and permissions on every call. */
/** Facts the merchant gives the AI assistant; only these may appear in the description. */
export interface DescriptionBrief {
  name: string; category: string | null; brand: string | null; facts: string[]; notes: string | null;
  tone: 'PROFESSIONAL' | 'FRIENDLY' | 'PREMIUM'; length: 'SHORT' | 'MEDIUM' | 'LONG';
}


/** Merchant's say in recommendations for one product. */
export interface ProductRecommendationSettings {
  productId: string;
  excluded: boolean;
  related: { id: string; name: string; status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED' }[];
}

/** `limit` -1 = no limit, 0 = not in the plan. One draft uses one credit; credits reset on the 1st of the month. */
export interface AiCredits { limit: number; used: number; remaining: number; resetsAt: string; }
export interface AiStatus { descriptions: boolean; credits?: AiCredits; }

@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly http = inject(HttpClient);

  private base(tenantId: string): string {
    return `/api/v1/tenants/${encodeURIComponent(tenantId)}`;
  }

  products(tenantId: string, query: ProductQuery): Observable<Page<ProductRow>> {
    let params = new HttpParams().set('page', query.page).set('size', query.size ?? 25);
    if (query.q?.trim()) params = params.set('q', query.q.trim());
    if (query.status) params = params.set('status', query.status);
    if (query.categoryId) params = params.set('categoryId', query.categoryId);
    if (query.lowStock) params = params.set('lowStock', true);
    if (query.sort) params = params.set('sort', query.sort);
    return this.http.get<Page<ProductRow>>(`${this.base(tenantId)}/products`, { params });
  }

  stats(tenantId: string): Observable<CatalogStats> {
    return this.http.get<CatalogStats>(`${this.base(tenantId)}/products/stats`);
  }

  productRecommendations(tenantId: string, id: string): Observable<ProductRecommendationSettings> {
    return this.http.get<ProductRecommendationSettings>(`${this.base(tenantId)}/products/${id}/recommendations`);
  }

  saveProductRecommendations(tenantId: string, id: string, excluded: boolean, relatedIds: string[]): Observable<ProductRecommendationSettings> {
    return this.http.put<ProductRecommendationSettings>(`${this.base(tenantId)}/products/${id}/recommendations`, { excluded, relatedIds });
  }

  bundle(tenantId: string, productId: string): Observable<BundleView> {
    return this.http.get<BundleView>(`${this.base(tenantId)}/products/${encodeURIComponent(productId)}/bundle`);
  }

  /** Replaces the parts; an empty list makes the product a normal one again. */
  saveBundle(tenantId: string, productId: string, components: { variantId: string; quantity: number }[]): Observable<BundleView> {
    return this.http.put<BundleView>(`${this.base(tenantId)}/products/${encodeURIComponent(productId)}/bundle`, { components });
  }

  /** Whether a digital product is sold as a gift card (each piece paid for becomes a card of the variant's price). */
  giftCard(tenantId: string, productId: string): Observable<{ giftCard: boolean }> {
    return this.http.get<{ giftCard: boolean }>(`${this.base(tenantId)}/products/${encodeURIComponent(productId)}/gift-card`);
  }

  setGiftCard(tenantId: string, productId: string, giftCard: boolean): Observable<{ giftCard: boolean }> {
    return this.http.put<{ giftCard: boolean }>(`${this.base(tenantId)}/products/${encodeURIComponent(productId)}/gift-card`, { giftCard });
  }

  product(tenantId: string, id: string): Observable<Product> {
    return this.http.get<Product>(`${this.base(tenantId)}/products/${encodeURIComponent(id)}`);
  }

  createProduct(tenantId: string, input: ProductInput): Observable<Product> {
    return this.http.post<Product>(`${this.base(tenantId)}/products`, input);
  }

  updateProduct(tenantId: string, id: string, input: ProductInput): Observable<Product> {
    return this.http.put<Product>(`${this.base(tenantId)}/products/${encodeURIComponent(id)}`, input);
  }

  duplicateProduct(tenantId: string, id: string): Observable<Product> {
    return this.http.post<Product>(`${this.base(tenantId)}/products/${encodeURIComponent(id)}/duplicate`, null);
  }

  deleteProduct(tenantId: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(tenantId)}/products/${encodeURIComponent(id)}`);
  }

  bulk(tenantId: string, ids: string[], action: 'ACTIVATE' | 'DRAFT' | 'ARCHIVE' | 'DELETE'): Observable<{ affected: number }> {
    return this.http.post<{ affected: number }>(`${this.base(tenantId)}/products/bulk`, { ids, action });
  }

  /** Prices of the selected products: {@code apply=false} returns only the preview. */
  bulkPrices(tenantId: string, ids: string[], change: BulkPriceChange, apply: boolean, variantIds?: string[]): Observable<BulkResult<BulkPriceRow>> {
    return this.http.post<BulkResult<BulkPriceRow>>(`${this.base(tenantId)}/products/bulk/prices`, { ids, variantIds: variantIds ?? null, change, apply });
  }

  /** Markdowns with an end on the product's variants. */
  markdown(tenantId: string, productId: string): Observable<MarkdownEnd[]> {
    return this.http.get<MarkdownEnd[]>(`${this.base(tenantId)}/products/${encodeURIComponent(productId)}/markdown`);
  }

  /** Ends the product's markdown now: the prices from before it come back. */
  endMarkdown(tenantId: string, productId: string): Observable<{ variants: number }> {
    return this.http.delete<{ variants: number }>(`${this.base(tenantId)}/products/${encodeURIComponent(productId)}/markdown`);
  }

  /** Stock of the selected products' tracked variants: {@code apply=false} returns only the preview. */
  bulkStock(tenantId: string, ids: string[], change: BulkStockChange, apply: boolean): Observable<BulkResult<BulkStockRow>> {
    return this.http.post<BulkResult<BulkStockRow>>(`${this.base(tenantId)}/products/bulk/stock`, { ids, change, apply });
  }

  importTemplate(tenantId: string): Observable<Blob> {
    return this.http.get(`${this.base(tenantId)}/products/import/template.csv`, { responseType: 'blob' });
  }

  /** Checks a CSV and describes what the import would do (nothing is saved). */
  previewImport(tenantId: string, file: File): Observable<ProductImportReport> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<ProductImportReport>(`${this.base(tenantId)}/products/import/preview`, form);
  }

  importProducts(tenantId: string, file: File): Observable<ProductImportReport> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<ProductImportReport>(`${this.base(tenantId)}/products/import`, form);
  }

  exportCsv(tenantId: string): Observable<Blob> {
    return this.http.get(`${this.base(tenantId)}/products/export.csv`, { responseType: 'blob' });
  }

  categories(tenantId: string): Observable<Category[]> {
    return this.http.get<Category[]>(`${this.base(tenantId)}/categories`);
  }

  createCategory(tenantId: string, input: CategoryInput): Observable<Category> {
    return this.http.post<Category>(`${this.base(tenantId)}/categories`, input);
  }

  /** Whether the platform has the AI description assistant on (false without an API key) and the store's monthly credits. */
  aiStatus(t: string): Observable<AiStatus> {
    return this.http.get<AiStatus>(`${this.base(t)}/ai/status`);
  }

  /** A Markdown draft of the description; nothing is saved until the product is. */
  descriptionDraft(t: string, brief: DescriptionBrief): Observable<{ description: string }> {
    return this.http.post<{ description: string }>(`${this.base(t)}/products/description-draft`, brief);
  }

  reorderCategories(tenantId: string, parentId: string | null, ids: string[]): Observable<Category[]> {
    return this.http.put<Category[]>(`${this.base(tenantId)}/categories/order`, { parentId, ids });
  }

  updateCategory(tenantId: string, id: string, input: CategoryInput): Observable<Category> {
    return this.http.put<Category>(`${this.base(tenantId)}/categories/${encodeURIComponent(id)}`, input);
  }

  setCategoryImage(t: string, id: string, file: File): Observable<Category> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<Category>(`${this.base(t)}/categories/${encodeURIComponent(id)}/image`, form);
  }

  removeCategoryImage(t: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(t)}/categories/${encodeURIComponent(id)}/image`);
  }

  deleteCategory(tenantId: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(tenantId)}/categories/${encodeURIComponent(id)}`);
  }

  brands(tenantId: string): Observable<Brand[]> {
    return this.http.get<Brand[]>(`${this.base(tenantId)}/brands`);
  }

  createBrand(tenantId: string, name: string): Observable<Brand> {
    return this.http.post<Brand>(`${this.base(tenantId)}/brands`, { name });
  }

  deleteBrand(tenantId: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(tenantId)}/brands/${encodeURIComponent(id)}`);
  }

  /** What customers wait for („Powiadom mnie, gdy wróci”), optionally for one product. */
  stockAlerts(tenantId: string, productId?: string): Observable<StockAlertsOverview> {
    const params = productId ? new HttpParams().set('productId', productId) : undefined;
    return this.http.get<StockAlertsOverview>(`${this.base(tenantId)}/stock-alerts`, { params });
  }

  inventory(tenantId: string, q: string, lowStock: boolean, page: number, size = 50): Observable<Page<InventoryRow>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (q.trim()) params = params.set('q', q.trim());
    if (lowStock) params = params.set('lowStock', true);
    return this.http.get<Page<InventoryRow>>(`${this.base(tenantId)}/inventory`, { params });
  }

  adjust(tenantId: string, variantId: string, mode: 'DELTA' | 'SET', quantity: number, reason: MovementReason, note: string | null,
      threshold?: number, expectedOnHand?: number)
    : Observable<{ onHand: number; reserved: number }> {
    return this.http.post<{ onHand: number; reserved: number }>(`${this.base(tenantId)}/inventory/${encodeURIComponent(variantId)}/adjust`,
      { mode, quantity, reason, note, threshold, expectedOnHand });
  }

  setThreshold(tenantId: string, variantId: string, threshold: number): Observable<void> {
    return this.http.put<void>(`${this.base(tenantId)}/inventory/${encodeURIComponent(variantId)}/threshold`, { threshold });
  }

  movements(tenantId: string, variantId: string): Observable<StockMovement[]> {
    return this.http.get<StockMovement[]>(`${this.base(tenantId)}/inventory/${encodeURIComponent(variantId)}/movements`);
  }
}

export interface BulkPriceChange {
  mode: 'PERCENT' | 'AMOUNT' | 'SET';
  percent: number | null;
  amountMinor: number | null;
  rounding: 'NONE' | 'END_99' | 'WHOLE';
  showPrevious: boolean;
  /** Optional end of a markdown, Polish local "YYYY-MM-DDTHH:mm": the old price comes back by itself. */
  endsAt?: string | null;
}

/** A variant on a markdown with an end. */
export interface MarkdownEnd {
  variantId: string;
  endsAt: string;
  restorePriceMinor: number;
}

export interface BulkStockChange {
  mode: 'ADD' | 'SET';
  quantity: number;
}

interface BulkRowBase {
  productId: string;
  productName: string;
  variantId: string;
  variantTitle: string;
  sku: string | null;
}

export interface BulkPriceRow extends BulkRowBase {
  priceMinor: number;
  compareAtMinor: number | null;
  newPriceMinor: number;
  newCompareAtMinor: number | null;
}

export interface BulkStockRow extends BulkRowBase {
  tracked: boolean;
  onHand: number | null;
  newOnHand: number | null;
}

export interface BulkResult<T> {
  rows: T[];
  changed: number;
  skipped: number;
  applied: boolean;
}
