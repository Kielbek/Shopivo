/**
 * DTOs exchanged with the Shopivo API (`/api/v1`). Kept in sync with the backend records;
 * planned: generation from the OpenAPI document in CI.
 */

export type PlatformRole = 'PLATFORM_ADMIN' | 'PLATFORM_SUPPORT';
export type UserStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'DELETED';
export type StoreRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'PRODUCT_MANAGER' | 'ORDER_MANAGER' | 'CUSTOMER_SUPPORT';
export type InvitableRole = Exclude<StoreRole, 'OWNER'>;
export type StorePermission =
  | 'STORE_READ' | 'STORE_SETTINGS_WRITE' | 'STORE_DELETE' | 'TEAM_READ' | 'TEAM_MANAGE' | 'BILLING_MANAGE'
  | 'PRODUCTS_READ' | 'PRODUCTS_WRITE' | 'ORDERS_READ' | 'ORDERS_WRITE' | 'CUSTOMERS_READ' | 'CUSTOMERS_WRITE'
  | 'THEMES_WRITE' | 'CONTENT_WRITE' | 'SEO_WRITE' | 'MARKETING_WRITE' | 'INTEGRATIONS_MANAGE' | 'DOMAINS_MANAGE'
  | 'ANALYTICS_READ' | 'AUDIT_READ';
export type TenantStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type StoreStatus = 'DRAFT' | 'PUBLISHED' | 'SUSPENDED';
export type MembershipStatus = 'ACTIVE' | 'DISABLED';

export interface Me {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  locale: string;
  platformRole: PlatformRole | null;
  mfaEnabled: boolean;
  mfaPending: boolean;
  /** When the profile photo last changed (epoch ms); null when the user has none. */
  avatarVersion?: number | null;
  /** Where the photo came from: the user's own upload or their Google account. */
  avatarSource?: 'UPLOAD' | 'GOOGLE' | null;
  /** Panel light/dark choice saved on the account; null until the user picks one. */
  panelTheme?: PanelTheme | null;
}

export type PanelTheme = 'LIGHT' | 'DARK' | 'SYSTEM';

export interface UserView {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: UserStatus;
  platformRole: PlatformRole | null;
  emailVerified: boolean;
  locale: string;
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface LoginResponse {
  mfaRequired: boolean;
}

export interface SessionInfo {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  current: boolean;
}

/** How the account can sign in: with a password and/or a linked Google account. */
export interface SignInMethods {
  password: boolean;
  providers: { provider: string; email: string; connectedAt: string }[];
}

export interface TotpSetup {
  secret: string;
  otpauthUri: string;
}

export interface MfaStatus {
  enabled: boolean;
  remainingRecoveryCodes: number;
}

export interface MyStore {
  tenantId: string;
  name: string;
  slug: string;
  status: StoreStatus;
  tenantStatus: TenantStatus;
  primaryHostname: string | null;
  role: StoreRole;
  permissions: StorePermission[];
  /** The store icon (data URI of its SVG or an image URL), null when the store has none. */
  icon: string | null;
}

/** A pending team invitation addressed to the logged-in user (panel notifications). */
export interface IncomingInvitation {
  id: string;
  tenantId: string;
  storeName: string;
  role: StoreRole;
  roleLabel: string;
  invitedByName: string | null;
  createdAt: string;
  expiresAt: string;
}

/** Store industry (branża) — steers suggestions in the panel only. */
export type StoreIndustry =
  | 'FASHION' | 'FOOTWEAR' | 'ELECTRONICS' | 'COMPUTERS' | 'FURNITURE' | 'HOME' | 'GARDEN' | 'COSMETICS' | 'PERFUMES' | 'JEWELLER'
  | 'SPORTS' | 'AUTOMOTIVE' | 'PETS' | 'TOYS' | 'KIDS' | 'GROCERY' | 'HOUSEHOLD' | 'BUILDING' | 'TOOLS' | 'STATIONERY' | 'BOOKS'
  | 'MUSIC' | 'GAMES' | 'HOBBY' | 'HANDMADE' | 'GIFTS' | 'JEWELRY' | 'ACCESSORIES' | 'MEDICAL' | 'ECO' | 'DIGITAL' | 'FOOD'
  | 'OFFICE' | 'OUTDOOR' | 'GENERAL';

export interface Store {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
  status: StoreStatus;
  defaultLocale: string;
  defaultCurrency: string;
  timezone: string;
  contactEmail: string | null;
  primaryHostname: string | null;
  /** Primary industry (first of `industries`). */
  industry: StoreIndustry | null;
  /** All industries the store sells in, primary first (up to 5). */
  industries: StoreIndustry[];
  createdAt: string;
  version: number;
}

/** Who sells: a private person (no registered business), a business registered in Poland, or one registered abroad. */
export type SellerType = 'PRIVATE' | 'BUSINESS_PL' | 'BUSINESS_FOREIGN';

/** Result of the last check of the store's tax number in a public register (MF "Biała lista" or EU VIES). */
export interface TaxCheck {
  source: 'MF' | 'VIES';
  found: boolean;
  name: string | null;
  address: string | null;
  status: string | null;
  checkedAt: string;
}

export interface TaxCheckResult {
  check: TaxCheck;
  countryCode: string;
  taxNumber: string;
  /** Address split from the register (Polish register only), ready to fill in the form. */
  addressLine1: string | null;
  postalCode: string | null;
  city: string | null;
}

export interface StoreSettings {
  /** Sent on save; a client that leaves it out keeps the stored type. */
  sellerType?: SellerType;
  legalCompanyName: string | null;
  taxId: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  postalCode: string | null;
  city: string | null;
  countryCode: string;
  phone: string | null;
  orderEmail: string | null;
  pricesIncludeTax: boolean;
  /** Present on read when the saved number was checked in a register (never for a private seller). */
  taxCheck?: TaxCheck | null;
  version: number;
}

export interface SlugAvailability {
  slug: string;
  available: boolean;
  reason: 'INVALID' | 'RESERVED' | 'TAKEN' | null;
}

export interface TeamMember {
  membershipId: string;
  userId: string;
  email: string;
  fullName: string;
  role: StoreRole;
  status: MembershipStatus;
  joinedAt: string;
  /** Profile photo version (epoch ms), null without one. */
  avatarVersion?: number | null;
}

export interface Invitation {
  id: string;
  email: string;
  role: StoreRole;
  expiresAt: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  tenantId: string | null;
  actorUserId: string | null;
  actorType: 'USER' | 'SYSTEM' | 'PLATFORM_ADMIN' | 'ANONYMOUS';
  action: string;
  targetType: string | null;
  targetId: string | null;
  ipAddress: string | null;
  metadata: string;
  createdAt: string;
  /** Store audit log only: who did it (not given for platform staff) and their photo version. */
  actorName?: string | null;
  actorAvatarVersion?: number | null;
}

export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface TenantView {
  id: string;
  name: string;
  status: TenantStatus;
  suspendedReason: string | null;
  createdBy: string;
  createdAt: string;
}

export interface AdminTenantRow {
  tenant: TenantView;
  store: Store | null;
  owner: UserView | null;
}

export interface AdminTenantMember {
  userId: string; email: string; firstName: string | null; lastName: string | null; role: StoreRole; status: 'ACTIVE' | 'DISABLED'; since: string;
}
export interface AdminTenantDomain { hostname: string; type: 'PLATFORM_SUBDOMAIN' | 'CUSTOM'; status: string; primary: boolean; }
export type AdminInvoiceStatus = 'ISSUED' | 'PENDING' | 'FAILED' | 'MISSING';

export interface AdminInvoiceRow {
  chargeId: string;
  tenantId: string;
  storeName: string;
  chargeNumber: string;
  totalMinor: number;
  currency: string;
  paidAt: string | null;
  status: AdminInvoiceStatus;
  number: string | null;
  viewUrl: string | null;
  pdfUrl: string | null;
  error: string | null;
  attempts: number;
}

export interface AdminInvoiceList {
  enabled: boolean;
  counts: Record<AdminInvoiceStatus, number>;
  page: Page<AdminInvoiceRow>;
}

export type SystemLevel = 'OK' | 'WARN' | 'DOWN';

export interface SystemService {
  key: string;
  label: string;
  level: SystemLevel;
  latencyMs: number | null;
  detail: string | null;
}

export interface SystemQueue {
  key: string;
  label: string;
  level: SystemLevel;
  pending: number;
  failed24h: number;
  oldestPending: string | null;
}

export interface SystemStatusReport {
  checkedAt: string;
  uptimeSeconds: number;
  overall: SystemLevel;
  services: SystemService[];
  queues: SystemQueue[];
}

export interface AdminUserStore {
  tenantId: string;
  storeName: string;
  tenantStatus: TenantStatus;
  role: string;
  status: string;
  since: string;
}

export interface AdminUserDetails {
  user: UserView;
  stores: AdminUserStore[];
}

export interface AdminTenantDetails {
  row: AdminTenantRow;
  storeUrl: string | null;
  facts: {
    counts: { products: number; activeProducts: number; orders: number; orders30d: number; revenue30dMinor: number; currency: string; customers: number; lastOrderAt: string | null };
    team: AdminTenantMember[];
    domains: AdminTenantDomain[];
  };
}

export interface AdminGrowth {
  days: string[];
  users: number[];
  stores: number[];
}

export interface AdminOverview {
  users: number;
  usersInPeriod: number;
  stores: number;
  activeStores: number;
  suspendedStores: number;
  storesInPeriod: number;
}

/** RFC 9457 problem details returned by the API. */
export interface ProblemDetail {
  type?: string;
  title?: string;
  status: number;
  detail?: string;
  code?: string;
  errors?: { field: string; code: string; message: string }[];
  retryAfterSeconds?: number;
  [key: string]: unknown;
}

export const STORE_ROLE_LABELS: Record<StoreRole, string> = {
  OWNER: 'Właściciel',
  ADMIN: 'Administrator',
  MANAGER: 'Menedżer',
  PRODUCT_MANAGER: 'Menedżer produktów',
  ORDER_MANAGER: 'Obsługa zamówień',
  CUSTOMER_SUPPORT: 'Obsługa klienta',
};

export const STORE_ROLE_DESCRIPTIONS: Record<StoreRole, string> = {
  OWNER: 'Pełny dostęp, w tym subskrypcja i usunięcie sklepu.',
  ADMIN: 'Pełny dostęp do sklepu i zespołu, bez płatności za subskrypcję.',
  MANAGER: 'Produkty, zamówienia, klienci, wygląd i treści sklepu.',
  PRODUCT_MANAGER: 'Katalog produktów, treści i SEO.',
  ORDER_MANAGER: 'Realizacja zamówień i podgląd klientów.',
  CUSTOMER_SUPPORT: 'Podgląd zamówień i obsługa danych klientów.',
};

// ---------------------------------------------------------------- billing / subscriptions (Phase 2)
// Amounts are minor units (grosze). Plan prices are NET; charges carry VAT and the gross total.

export type BillingInterval = 'MONTH' | 'YEAR';
export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'EXPIRED';
export type EntitlementKind = 'LIMIT' | 'FAIR_USE' | 'FEATURE' | 'NUMBER';
export type ChargeStatus = 'OPEN' | 'PAID' | 'FAILED' | 'VOID';
export type ChargeKind = 'INITIAL' | 'RENEWAL' | 'UPGRADE';

export interface PlanPrice { id: string; interval: BillingInterval; currency: string; amountMinor: number; monthlyAmountMinor: number; }
export interface Plan {
  id: string; code: string; name: string; description: string | null; sortOrder: number; active: boolean;
  publicPlan: boolean; trialDays: number; prices: PlanPrice[]; entitlements: Record<string, string>; version: number;
}
export interface EntitlementDefinition { key: string; label: string; kind: EntitlementKind; }
export interface PlansResponse { plans: Plan[]; entitlements: EntitlementDefinition[]; vatRateBps: number; currency: string; }
export interface PlanSummary { id: string; code: string; name: string; }
export interface EntitlementValue { key: string; label: string; kind: EntitlementKind; value: string; overridden: boolean; }
export interface UsageValue { metric: string; label: string; value: number; limit: number; fairUse: boolean; }
export interface CouponSummary { code: string; description: string | null; percentOff: number | null; amountOffMinor: number | null; duration: string; durationMonths: number | null; }
export interface Charge {
  id: string; number: string; kind: ChargeKind; status: ChargeStatus; plan: PlanSummary | null; interval: BillingInterval;
  periodStart: string; periodEnd: string; listAmountMinor: number; discountMinor: number; amountMinor: number;
  taxRateBps: number; taxMinor: number; totalMinor: number; currency: string; description: string | null;
  provider: string | null; dueAt: string; issuedAt: string; paidAt: string | null;
  /** Platform VAT invoice for a paid charge (absent when invoicing is off or not yet attempted). */
  invoiceStatus?: 'PENDING' | 'ISSUED' | 'FAILED' | null; invoiceNumber?: string | null; invoiceUrl?: string | null;
}
export interface Subscription {
  id: string; status: SubscriptionStatus; access: 'FULL' | 'READ_ONLY'; plan: PlanSummary | null; price: PlanPrice | null;
  /** After the subscription ended: until when customers of past orders can still use the store (account, returns). */
  afterSalesUntil?: string | null;
  interval: BillingInterval | null; trialEndsAt: string | null; currentPeriodStart: string | null; currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean; graceUntil: string | null; pendingPlan: PlanSummary | null; pendingInterval: BillingInterval | null;
  coupon: CouponSummary | null; unpaidCharges: Charge[]; entitlements: EntitlementValue[]; usage: UsageValue[];
  paymentsAvailable: boolean; vatRateBps: number;
}
export interface SubscriptionHistoryEntry { type: string; fromStatus: string | null; toStatus: string | null; planCode: string | null; detail: string | null; createdAt: string; }
export interface PaymentStart { charge: Charge; paymentUrl: string | null; }
export interface ChangeResult { scheduled: boolean; payment: PaymentStart | null; }

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  TRIALING: 'Okres próbny', ACTIVE: 'Aktywna', PAST_DUE: 'Zaległa płatność', CANCELED: 'Zakończona', EXPIRED: 'Wygasła',
};
export const CHARGE_STATUS_LABELS: Record<ChargeStatus, string> = { OPEN: 'Do zapłaty', PAID: 'Opłacona', FAILED: 'Nieudana', VOID: 'Anulowana' };
export const CHARGE_KIND_LABELS: Record<ChargeKind, string> = { INITIAL: 'Zakup planu', RENEWAL: 'Odnowienie', UPGRADE: 'Zmiana planu' };

// admin
export interface PaymentProviderField { key: string; label: string; secret: boolean; hint: string | null; configured: boolean; value: string | null; }
export interface PaymentProvider {
  id: string; name: string; description: string; docsUrl: string | null; enabled: boolean; sandbox: boolean; active: boolean;
  lastTestAt: string | null; lastTestOk: boolean | null; fields: PaymentProviderField[];
}
export interface AdminSubscriptionRow {
  tenantId: string; storeName: string; tenantStatus: string; status: SubscriptionStatus; planCode: string; planName: string;
  interval: BillingInterval | null; monthlyNetMinor: number; trialEndsAt: string | null; currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean; graceUntil: string | null; unpaidTotalMinor: number;
}
export interface EntitlementOverride { key: string; label: string; value: string; reason: string; expiresAt: string | null; createdAt: string; }
export interface AdminSubscriptionDetail {
  summary: AdminSubscriptionRow; subscription: Subscription; charges: Charge[]; history: SubscriptionHistoryEntry[]; overrides: EntitlementOverride[];
}
export interface BillingStats {
  mrrMinor: number; arrMinor: number; byStatus: Record<string, number>; activeByPlan: Record<string, number>;
  trialsEndingIn7Days: number; collectedLast30DaysNetMinor: number; unpaidTotalMinor: number; currency: string;
}
export interface Coupon {
  id: string; code: string; description: string | null; percentOff: number | null; amountOffMinor: number | null; currency: string | null;
  duration: 'ONCE' | 'REPEATING' | 'FOREVER'; durationMonths: number | null; maxRedemptions: number | null; redeemedCount: number;
  validUntil: string | null; active: boolean;
}
export interface UsageRow {
  tenantId: string; storeName: string; planCode: string; status: SubscriptionStatus; revenueMonthlyNetMinor: number;
  usage: Record<string, number>; limits: Record<string, number>; estimatedCostMinor: number; aiCostMinor: number; marginMinor: number; fairUseExceeded: string[];
}
export interface CostModel {
  baseMonthlyMinor: number; perMillionStorefrontRequestsMinor: number; perOrderMinor: number; perGbStorageMinor: number;
  aiPerMillionInputTokensMinor: number; aiPerMillionOutputTokensMinor: number;
}
export interface UsageReport { period: string; rows: UsageRow[]; costModel: CostModel; currency: string; }

export const SUBSCRIPTION_EVENT_LABELS: Record<string, string> = {
  TRIAL_STARTED: 'Rozpoczęto okres próbny', CHECKOUT_STARTED: 'Rozpoczęto zakup planu', PAYMENT_RECEIVED: 'Płatność zaksięgowana',
  PAYMENT_FAILED: 'Płatność nieudana', PAYMENT_AMOUNT_MISMATCH: 'Odrzucono płatność o niezgodnej kwocie', PAYMENT_ON_VOID_CHARGE: 'Wpłata za anulowaną płatność — sprawdź, czy nie zapłacono podwójnie',
  UPGRADE_STARTED: 'Rozpoczęto zmianę planu', DOWNGRADE_SCHEDULED: 'Zaplanowano zmianę planu', CHANGE_CANCELED: 'Anulowano zaplanowaną zmianę',
  CANCEL_SCHEDULED: 'Zaplanowano zakończenie subskrypcji', CANCEL_REVOKED: 'Wznowiono subskrypcję', CANCELED: 'Subskrypcja zakończona',
  TRIAL_EXPIRED: 'Okres próbny zakończony', RENEWAL_ISSUED: 'Wystawiono płatność za odnowienie', RENEWED: 'Subskrypcja odnowiona',
  PAST_DUE: 'Brak płatności — okres karencji', EXPIRED: 'Subskrypcja wygasła', TRIAL_EXTENDED: 'Przedłużono okres próbny',
  NOTICE_SENT: 'Wysłano przypomnienie', FAIR_USE_EXCEEDED: 'Przekroczono limit uczciwego użytkowania',
};

/** Human value of a plan entitlement ("-1" = unlimited). */
export function formatEntitlement(kind: EntitlementKind, value: string | undefined | null, key?: string): string {
  if (value === undefined || value === null) return '—';
  if (kind === 'FEATURE') return value === 'true' ? 'Tak' : 'Nie';
  const n = Number(value);
  if (n === -1) return 'Bez limitu';
  if (key === 'storage.max_mb' && n >= 1024) return `${new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 }).format(n / 1024)} GB`;
  if (key === 'fees.transaction_bps') return n === 0 ? 'Brak' : `${new Intl.NumberFormat('pl-PL').format(n / 100)}%`;
  return new Intl.NumberFormat('pl-PL').format(n);
}

// ---------------------------------------------------------------- catalogue (Phase 3)
export type ProductStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
export type ProductType = 'PHYSICAL' | 'DIGITAL';
export type MovementReason = 'INITIAL' | 'RECEIPT' | 'ADJUSTMENT' | 'DAMAGE' | 'RETURN' | 'SALE' | 'ORDER_CANCELED' | 'CORRECTION';

export interface Category {
  id: string; parentId: string | null; name: string; slug: string; description: string | null; position: number; depth: number;
  visible: boolean; seoTitle: string | null; seoDescription: string | null; productCount: number; version: number; image: Record<string, string> | null;
}
export interface Brand { id: string; name: string; slug: string; productCount: number; }
/** `type`: text = buttons with the value in the shop, color = colour swatches; `colors`: value → #rrggbb or "multi". */
export interface ProductOption { name: string; values: string[]; type?: 'text' | 'color'; imageIds?: Record<string, string>; measurements?: Record<string, string>; colors?: Record<string, string>; }
export interface ProductVariant {
  id: string; optionValues: Record<string, string>; title: string; sku: string | null; ean: string | null; priceMinor: number;
  compareAtMinor: number | null; costMinor: number | null; currency: string; lowestPrice30dMinor: number | null;
  weightGrams: number | null; lengthMm: number | null; widthMm: number | null; heightMm: number | null;
  trackInventory: boolean; allowBackorder: boolean; onHand: number | null; reserved: number | null; available: number | null;
}
export interface Product {
  id: string; name: string; slug: string; description: string | null; status: ProductStatus; type: ProductType;
  brand: Brand | null; vatRateBps: number; categories: { id: string; name: string }[]; seoTitle: string | null;
  seoDescription: string | null; options: ProductOption[]; variants: ProductVariant[]; images: ProductImage[]; publishedAt: string | null;
  createdAt: string; updatedAt: string; version: number;
  /** Drop: on sale from `at`; before it shown with a countdown (`preview`) or hidden. */
  release: { at: string; preview: boolean } | null;
}
export interface ProductRow {
  id: string; name: string; slug: string; status: ProductStatus; type: ProductType; variantCount: number; sku: string | null;
  minPriceMinor: number; maxPriceMinor: number; currency: string; stock: number | null; lowStock: boolean; categories: string[];
  thumbnailUrl: string | null; updatedAt: string;
  /** Upcoming release (drop); null when on sale already or without one. */
  releaseAt?: string | null;
}
/** „Powiadom mnie, gdy wróci”: one sold-out variant customers wait for. */
export interface StockAlertWaiting {
  productId: string; productName: string; variantId: string; variantTitle: string; sku: string | null;
  waiting: number; since: string;
  /** Already on sale again: the e-mails go out within minutes. */
  onSale: boolean;
}
export interface StockAlertsOverview {
  /** Open requests and the variants they are for. */
  open: number; variants: number;
  /** E-mails sent in the last 30 days, and orders of the same variant from those addresses within 14 days. */
  sent30d: number; orders30d: number;
  items: StockAlertWaiting[];
}

export interface InventoryRow {
  variantId: string; productId: string; productName: string; variantTitle: string; sku: string | null; productStatus: ProductStatus;
  onHand: number; reserved: number; available: number; lowStockThreshold: number; low: boolean; updatedAt: string;
  /** The product's main photo (small), or null. */
  thumbnailUrl: string | null;
}
export interface StockMovement {
  id: string; delta: number; onHandAfter: number; reason: MovementReason; note: string | null; reference: string | null;
  actorName: string | null; createdAt: string;
}
export interface CatalogStats { products: number; activeProducts: number; draftProducts: number; lowStockVariants: number; outOfStockVariants: number; }

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = { DRAFT: 'Szkic', ACTIVE: 'Aktywny', ARCHIVED: 'Zarchiwizowany' };
export const MOVEMENT_REASON_LABELS: Record<MovementReason, string> = {
  INITIAL: 'Stan początkowy', RECEIPT: 'Przyjęcie dostawy', ADJUSTMENT: 'Korekta', DAMAGE: 'Uszkodzenie / strata',
  RETURN: 'Zwrot', SALE: 'Sprzedaż', ORDER_CANCELED: 'Anulowanie zamówienia', CORRECTION: 'Inwentaryzacja',
};
export const VAT_RATES: { bps: number; label: string }[] = [
  { bps: 2300, label: '23%' }, { bps: 800, label: '8%' }, { bps: 500, label: '5%' }, { bps: 0, label: '0%' },
];

// ---------------------------------------------------------------- orders & customers (Phase 3)
export type OrderStatus = 'NEW' | 'PROCESSING' | 'SHIPPED' | 'COMPLETED' | 'CANCELED';
export type OrderPaymentStatus = 'UNPAID' | 'PAID' | 'REFUNDED';
/** GIFT_CARD: the whole order paid with a gift card. */
export type OrderPaymentMethod = 'BANK_TRANSFER' | 'COD' | 'MANUAL' | 'ONLINE' | 'GIFT_CARD';
export type ShippingType = 'COURIER' | 'PARCEL_LOCKER' | 'POST' | 'PICKUP' | 'DIGITAL';

export interface OrderAddress { name: string; company: string | null; line1: string; line2: string | null; postalCode: string; city: string; countryCode: string; phone: string | null; }
export interface OrderBilling { invoice: boolean; companyName: string; taxId: string; address: OrderAddress | null; }
export interface OrderItem { id: string; productId: string | null; variantId: string | null; name: string; variantTitle: string | null; sku: string | null; quantity: number; unitPriceMinor: number; vatRateBps: number; lineTotalMinor: number; imageUrl?: string | null;
  /** A bundle: what one set contains (multiply by quantity to pack); empty for normal products. */
  parts?: { name: string; variantTitle: string | null; sku: string | null; quantity: number }[]; }
export interface OrderEvent { type: string; message: string; internal: boolean; actorName: string | null; createdAt: string; }
export interface Order {
  id: string; number: number; source: 'STOREFRONT' | 'PANEL'; status: OrderStatus; paymentStatus: OrderPaymentStatus;
  paymentMethod: OrderPaymentMethod; customerId: string | null; email: string; phone: string | null; firstName: string; lastName: string;
  shippingAddress: OrderAddress | null; billing: OrderBilling | null; shippingMethodName: string | null; shippingMinor: number;
  paymentFeeMinor: number; subtotalMinor: number; discountMinor: number; totalMinor: number; taxMinor: number; currency: string;
  /** Discount code the customer used (its discount is discountMinor). */
  discountCode?: string | null;
  customerNote: string | null; trackingNumber: string | null; items: OrderItem[]; events: OrderEvent[]; paidAt: string | null;
  shippedAt: string | null; completedAt: string | null; canceledAt: string | null; cancelReason: string | null; termsAcceptedAt: string | null; termsRevisionId: string | null; createdAt: string; version: number;
  pickupPoint: { carrier: string; code: string; name: string; address: string } | null; shippingCarrier: string | null;
  /** Liścik do prezentu written by the customer in the checkout (printed with the packing slip). */
  giftMessage?: string | null;
  /** What the customer paid for the gift note (0 when free or none). */
  giftFeeMinor?: number;
  /** The customer asked for gift wrapping, and what it cost (0 when free). */
  giftWrap?: boolean;
  giftWrapFeeMinor?: number;
  /** What a gift card paid (the rest, totalMinor − giftCardMinor, is paid by paymentMethod). */
  giftCardId?: string | null;
  giftCardMinor?: number;
}
export interface OrderRow {
  id: string; number: number; status: OrderStatus; paymentStatus: OrderPaymentStatus; paymentMethod: OrderPaymentMethod;
  customerName: string; email: string; itemCount: number; totalMinor: number; currency: string; createdAt: string;
}
export interface OrderStats { refundDue?: number; newOrders: number; processing: number; unpaid: number; ordersToday: number; revenueTodayMinor: number; revenue30dMinor: number; orders30d: number; currency: string; }
export interface DailySales { day: string; orders: number; revenueMinor: number; }
/** Orders and revenue of one group of a report (a payment method, an order source). */
export interface ReportSplit { key: string; orders: number; revenueMinor: number; }
/** Figures of a period (GET /reports/summary). New customers placed their first order ever in the period. */
export interface ReportSummary {
  revenueMinor: number; orders: number; units: number; discountsMinor: number; shippingMinor: number; canceled: number;
  customers: number; newCustomers: number; returningCustomers: number; byPayment: ReportSplit[]; bySource: ReportSplit[]; returns: number;
  cartsConverted: number; cartsAbandoned: number;
  paymentTotals?: {
    paidMinor: number; unpaidMinor: number; refundedMinor: number;
    paidOrders: number; unpaidOrders: number; refundedOrders: number;
  };
}
/** A best-selling product of a period (overview); productId is null for a product deleted since. */
export interface TopProduct { productId: string | null; name: string; quantity: number; revenueMinor: number; thumbnailUrl: string | null; }
export interface ShippingMethod { id: string; name: string; description: string | null; type: ShippingType; priceMinor: number; freeFromMinor: number | null; active: boolean; position: number; version: number; carrier: string | null; requiresPickupPoint: boolean;
  /** Where it delivers (ISO codes, Poland first). */
  countries: string[]; }
export interface StorePaymentSettings { bankTransferEnabled: boolean; bankAccountHolder: string | null; bankAccountNumber: string | null; bankName: string | null; codEnabled: boolean; codFeeMinor: number; unpaidCancelDays: number; version: number; }
export interface CustomerAddress {
  company: string | null; line1: string | null; line2: string | null; postalCode: string | null; city: string | null; countryCode: string | null;
}
/** Where a marketing consent came from (RODO accountability). */
export type ConsentSource = 'CHECKOUT' | 'PANEL' | 'IMPORT';
export const CONSENT_SOURCE_LABELS: Record<ConsentSource, string> = { CHECKOUT: 'przy zamówieniu', PANEL: 'dodana w panelu', IMPORT: 'z importu' };
export interface Customer {
  id: string; email: string; firstName: string | null; lastName: string | null; phone: string | null; acceptsMarketing: boolean;
  marketingConsentAt: string | null; marketingConsentSource: ConsentSource | null; note: string | null; address: CustomerAddress; tags: string[];
  ordersCount: number; totalSpentMinor: number; lastOrderAt: string | null; createdAt: string; version: number;
  /** Set when the customer has a confirmed account in the store. */
  accountCreatedAt: string | null;
}
/** What the merchant enters when adding or editing a customer. */
export interface CustomerInput {
  email: string; firstName: string | null; lastName: string | null; phone: string | null; acceptsMarketing: boolean; note: string | null;
  address: CustomerAddress | null; tags: string[];
}
export interface CustomerImportResult { created: number; updated: number; skipped: number; errors: string[]; }

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = { NEW: 'Nowe', PROCESSING: 'W realizacji', SHIPPED: 'Wysłane', COMPLETED: 'Zrealizowane', CANCELED: 'Anulowane' };
export const PAYMENT_STATUS_LABELS: Record<OrderPaymentStatus, string> = { UNPAID: 'Nieopłacone', PAID: 'Opłacone', REFUNDED: 'Zwrócone' };
export const PAYMENT_METHOD_LABELS: Record<OrderPaymentMethod, string> = { BANK_TRANSFER: 'Przelew tradycyjny', COD: 'Za pobraniem', MANUAL: 'Inna (ręcznie)', ONLINE: 'Płatność online', GIFT_CARD: 'Karta podarunkowa' };
export const SHIPPING_TYPE_LABELS: Record<ShippingType, string> = { COURIER: 'Kurier', PARCEL_LOCKER: 'Paczkomat / automat', POST: 'Poczta', PICKUP: 'Odbiór osobisty', DIGITAL: 'Dostawa elektroniczna' };

// ---------------------------------------------------------------- storefront & themes (Phase 4)
/** A store template (template package): `colors` are its main colours for the gallery swatches. */
export interface ThemePreset { code: string; name: string; description: string; colors: string[]; }
/** The template a store uses (draft and published); its look is the template document (TemplateStoreDoc). */
export interface ThemeConfig { code: string; }
export interface ThemeState { draft: ThemeConfig; published: ThemeConfig | null; publishedAt: string | null; unpublishedChanges: boolean; version: number; }
/** An image that ships with a template, referenced as `tpl:<template>/<name>` until the merchant picks their own. */
export interface TemplateImage { ref: string; template: string; label: string; urls: Record<string, string>; }
/** Example product of a template (preview only, or added to the store on request). */
export interface TemplateSampleProduct { name: string; category: string; priceMinor: number; compareAtMinor: number | null; imageUrl: string | null; }
export interface ThemeResponse {
  presets: ThemePreset[]; state: ThemeState; templateImages: TemplateImage[];
  sampleProducts: Record<string, TemplateSampleProduct[]>;
  /** How many stores use each template (aggregate count only). */
  usage: Record<string, number>;
}
export interface PublishReadiness { ready: boolean; missing: string[]; }
export interface ProductImage { id: string; alt: string | null; width: number; height: number; position: number; urls: Record<string, string>; }

// ------------------------------------------------------------------------------------------------ content (pages, blog, redirects)
export type ContentKind = 'PAGE' | 'POST';
/** SCHEDULED: a blog post that goes live by itself at `scheduledAt`. */
export type ContentStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED';
export type LegalKey = 'TERMS' | 'PRIVACY' | 'RETURNS' | 'SHIPPING';
export interface ContentSummary {
  id: string; kind: ContentKind; systemKey: LegalKey | null; slug: string; path: string; title: string; status: ContentStatus;
  showInFooter: boolean; publishedAt: string | null; updatedAt: string; excerpt: string | null;
  /** Small variant of the post's cover. */
  coverUrl: string | null; categoryName: string | null; authorName: string | null; scheduledAt: string | null;
}
export interface ContentEntry extends ContentSummary {
  excerpt: string | null; body: string; seoTitle: string | null; seoDescription: string | null; publishedRevision: number; version: number;
  coverImageId: string | null; categoryId: string | null; tags: string[]; relatedProductIds: string[];
  /** The post's photos (cover and photos in the text). */
  images: ProductImage[];
}
export interface ContentInput {
  kind: ContentKind; title: string; slug: string | null; excerpt: string | null; body: string; status: ContentStatus; showInFooter: boolean;
  seoTitle: string | null; seoDescription: string | null; version: number;
  coverImageId?: string | null; categoryId?: string | null; authorName?: string | null; tags?: string[]; relatedProductIds?: string[];
  scheduledAt?: string | null;
}
export interface ContentCounts { all: number; draft: number; scheduled: number; published: number; }
export interface BlogCategory { id: string; name: string; slug: string; position: number; posts: number; }
export interface LegalStatus { key: LegalKey; title: string; requiredForPublish: boolean; entry: ContentSummary | null; missing: string[]; }
/** Facts used by the legal document templates besides the company data (version -1 = not saved yet). */
export interface LegalSettings {
  shippingTime: string | null; effectiveDate: string | null; returnsAddress: string | null; analyticsTools: string | null; marketingTools: string | null;
  version: number;
}
export interface LegalTemplate { key: LegalKey; body: string; missing: string[]; }
export interface Redirect { id: string; fromPath: string; toPath: string; automatic: boolean; createdAt: string; }
export interface ContentRevision { title: string; body: string; publishedAt: string; }
export * from './rich-text';
export * from './swatches';

// ------------------------------------------------------------------------------------------------ reviews
export type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export interface Review {
  photos?: string[];
  id: string; productId: string; productName: string | null; orderId: string; orderNumber: number; authorName: string; rating: number;
  body: string | null; status: ReviewStatus; reply: string | null; repliedAt: string | null; moderatedAt: string | null; createdAt: string;
}

// ------------------------------------------------------------------------------------------------ navigation
export interface NavigationItem { label: string; path: string; }
export interface NavigationMenu { items: NavigationItem[]; custom: boolean; version: number; }

// ------------------------------------------------------------------------------------------------ online payments (store's operator)
export interface OperatorCredentialField { key: string; label: string; secret: boolean; hint: string | null; }
export interface OperatorDescriptor { id: string; name: string; description: string; credentials: OperatorCredentialField[]; docsUrl: string | null; /** Connected through a hosted onboarding (Stripe) — no keys typed in. */ connect?: boolean; /** The platform has what the operator needs. */ available?: boolean; }
export interface OnlinePaymentsState {
  providerId: string; providerName: string; sandbox: boolean; enabled: boolean; verifiedAt: string | null; filled: Record<string, boolean>; version: number;
}
export interface OnlinePaymentsOverview { operators: OperatorDescriptor[]; current: OnlinePaymentsState | null; }

// ------------------------------------------------------------------------------------------------ carriers and shipments
export interface CarrierDescriptor {
  id: string; name: string; description: string; credentials: OperatorCredentialField[]; services: ShippingType[]; docsUrl: string | null;
  /** One account, many couriers (Furgonetka, Apaczka): the store ticks the services it uses. */
  aggregator: boolean;
  /** Connected by signing in at the carrier (OAuth). */
  oauth: boolean;
  /** The platform has what the carrier needs (e.g. Shopivo's OAuth app). */
  available: boolean;
}
/** A courier service on an aggregator account; `courier` is a carrier code (inpost, dpd, dhl, gls, ups, poczta, orlen, fedex…). */
export interface CarrierService { id: string; name: string; courier: string | null; types: ShippingType[]; }
export interface CarrierAccount {
  carrierId: string; carrierName: string; sandbox: boolean; enabled: boolean; verifiedAt: string | null; filled: Record<string, boolean>; version: number;
  services: CarrierService[];
}
export interface CarrierServiceLinkedMethod { id: string; type: ShippingType; name: string; priceMinor: number; freeFromMinor: number | null; active: boolean; }
export interface CarrierServiceView { service: CarrierService; methods: CarrierServiceLinkedMethod[]; }
export interface CarrierServiceChoice { serviceId: string; type: ShippingType; name: string | null; priceMinor: number; }
/** Stripe Connect status of the store (platform readiness + the connected account as Stripe reports it). */
export interface StripeConnectStatus {
  platformConfigured: boolean; testMode: boolean; connected: boolean; chargesEnabled: boolean; payoutsEnabled: boolean; detailsSubmitted: boolean;
  requirementsDue: number; disabledReason: string | null;
}
export interface CarriersOverview { carriers: CarrierDescriptor[]; accounts: CarrierAccount[]; }
export type ShipmentStatus = 'PENDING' | 'READY' | 'IN_TRANSIT' | 'READY_FOR_PICKUP' | 'DELIVERED' | 'RETURNED' | 'FAILED' | 'CANCELED';
export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  PENDING: 'Tworzenie u przewoźnika', READY: 'Gotowa do nadania', IN_TRANSIT: 'W drodze', READY_FOR_PICKUP: 'Czeka na odbiór',
  DELIVERED: 'Doręczona', RETURNED: 'Zwrócona do nadawcy', FAILED: 'Błąd', CANCELED: 'Anulowana',
};
export interface Shipment {
  id: string; carrierId: string; service: string; trackingNumber: string | null; trackingUrl: string | null; status: ShipmentStatus;
  carrierStatus: string | null; labelAvailable: boolean; error: string | null; createdAt: string; deliveredAt: string | null; sandbox: boolean;
}
export interface ShipmentInput { template: string | null; weightGrams: number | null; lengthMm: number | null; widthMm: number | null; heightMm: number | null; sendingMethod: 'PARCEL_LOCKER' | 'COURIER_PICKUP'; }

/** The store's default parcel: prefills the shipment form, sizes bulk shipments and the automatic ones (autoCreate). */
export interface ShippingDefaults {
  autoCreate: boolean; lockerTemplate: 'small' | 'medium' | 'large'; weightGrams: number; lengthMm: number; widthMm: number; heightMm: number;
  sendingMethod: 'PARCEL_LOCKER' | 'COURIER_PICKUP';
}

export type BulkShipmentOutcome = 'CREATED' | 'SKIPPED' | 'FAILED';
/** `number` is null for an order that does not exist in this store. */
export interface BulkShipmentResult { orderId: string; number: number | null; outcome: BulkShipmentOutcome; message: string | null; shipmentId: string | null; }

export type NewsletterStatus = 'PENDING' | 'CONFIRMED' | 'UNSUBSCRIBED';

export interface NewsletterSubscriber {
  id: string; email: string; status: NewsletterStatus; source: string | null;
  createdAt: string; confirmedAt: string | null; unsubscribedAt: string | null;
}

export type ReturnKind = 'WITHDRAWAL' | 'COMPLAINT';
export type ReturnStatus = 'REQUESTED' | 'ACCEPTED' | 'REJECTED' | 'COMPLETED';

export interface ReturnRequest {
  photos?: string[];
  id: string; number: number; orderId: string; orderNumber: number; kind: ReturnKind; status: ReturnStatus; reason: string | null;
  closingNote?: string | null; resolution?: string | null; disposition?: string | null; settlementReference?: string | null;
  refundAccount: string | null; merchantNote: string | null; customerEmail: string; customerName: string; valueMinor: number; currency: string;
  items: { orderItemId: string; name: string; variantTitle: string | null; quantity: number; unitPriceMinor: number; lineValueMinor?: number }[];
  createdAt: string; decidedAt: string | null; completedAt: string | null; version: number;
}

// ---- Template packages (engine v2): editor of a store's pages ----------------------------------------------------------
export type TemplateSettingType = 'text' | 'textarea' | 'url' | 'image' | 'select' | 'number' | 'checkbox' | 'color' | 'datetime'
  | 'point' | 'product' | 'product_list' | 'category_list' | 'link_list' | 'promotion';
export interface TemplateSetting {
  id: string; type: TemplateSettingType; label: string; defaultValue: unknown; info: string | null; max: number | null; min: number | null;
  options: { value: string; label: string }[] | null;
}
export interface TemplateBlockSchema { type: string; name: string; settings: TemplateSetting[]; }
/** {@code shared}: a section every template offers (countdown, campaign banner), also in the header and footer. */
export interface TemplateSectionSchema { type: string; name: string; settings: TemplateSetting[]; blocks: TemplateBlockSchema[]; maxBlocks: number | null; shared?: boolean;
  /** Store data the section depends on: without it the section does not show in the store (the editor explains where to set it). */
  requires?: TemplateRequirement | null; }
export type TemplateRequirement = 'promotion' | 'release' | 'free_shipping';
/** Sections switched on from other panel screens: a promotion's banner, the free-shipping bar, a drop's countdown. */
export type QuickSectionKind = 'PROMOTION' | 'FREE_SHIPPING' | 'DROP';
/** `live`: customers see the change at once (false while the store's template choice is unpublished). */
export interface QuickSectionState { shown: boolean; live: boolean; }
/** "Show from–to" of a section, in Polish local time ("2026-11-27T00:00"). */
export interface TemplateSchedule { from?: string; to?: string; }
export interface TemplateSectionDoc {
  type: string; disabled?: boolean; schedule?: TemplateSchedule; settings: Record<string, unknown>;
  /** Colours of this section only (role id → #rrggbb). */
  colors?: Record<string, string>;
  blocks?: Record<string, { type: string; disabled?: boolean; settings: Record<string, unknown> }>; block_order?: string[];
}
export interface TemplatePageDoc { sections: Record<string, TemplateSectionDoc>; order: string[]; }
export interface TemplateStoreDoc {
  design?: { font?: 'system' | 'serif' | 'sans' | 'mono'; radius?: number };
  pages?: Record<string, TemplatePageDoc>; groups?: { header?: TemplatePageDoc; footer?: TemplatePageDoc };
  /** The store's palette: colours chosen for the template's roles (role id → #rrggbb); missing = the template's. */
  colors?: Record<string, string>;
}
/** A colour role of a template ("Tekst", "Kolor główny"…) with its default. */
export interface TemplateColorRole { id: string; label: string; defaultValue: string; vars: string[]; }
export interface TemplateState {
  code: string; draft: TemplateStoreDoc; published: TemplateStoreDoc | null; publishedAt: string | null; unpublishedChanges: boolean; version: number;
}
export interface TemplateResponse {
  code: string; name: string; templateVersion: string; sections: Record<string, TemplateSectionSchema>;
  /** Template defaults per page type and group ("header", "footer"). */
  defaults: Record<string, TemplatePageDoc>;
  state: TemplateState; versions: { id: string; createdAt: string }[];
  /** Colour roles of the template (empty for templates without them). */
  colors: TemplateColorRole[];
}
export * from './dispatch';

/** Expand the old combined homepage on read. Studio and storefront must agree on section IDs before the first save. */
export function splitHomeSections(doc: TemplatePageDoc, defaults: TemplatePageDoc): TemplatePageDoc {
  const parts = defaults.order.map(id => defaults.sections[id]?.type)
    .filter(type => ['home-hero', 'home-categories', 'home-products', 'home-journal'].includes(type));
  if (parts.length !== 4 || !doc.order.some(id => doc.sections[id]?.type === 'district-index')) return doc;
  const sections = { ...doc.sections };
  const order: string[] = [];
  let length = doc.order.length;
  for (const id of doc.order) {
    const original = sections[id];
    // Keep the legacy component if expanding it would exceed the server's section limit.
    if (original?.type !== 'district-index' || length + 3 > 40) {
      order.push(id);
      continue;
    }
    length += 3;
    const groups: Record<string, Record<string, unknown>> = {};
    for (const type of parts) groups[type] = {};
    for (const [key, value] of Object.entries(original.settings ?? {})) {
      const type = key === 'categories' ? 'home-categories'
        : ['journal', 'help'].includes(key) ? 'home-journal'
        : ['heading', 'products', 'first', 'best', 'sale', 'best_title', 'sale_title', 'products_label', 'best_label', 'sale_label', 'more'].includes(key)
          ? 'home-products' : 'home-hero';
      groups[type][key] = value;
    }
    for (const type of parts) {
      const base = id.slice(0, 24) + '-' + type.slice(5);
      let key = id;
      if (type !== 'home-hero') {
        key = base;
        for (let i = 2; Object.hasOwn(sections, key); i++) key = base + '-' + i;
      }
      sections[key] = { ...original, type, settings: groups[type] };
      order.push(key);
    }
  }
  return { sections, order };
}
