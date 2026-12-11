import { Routes } from '@angular/router';
import { authGuard, guestOnly, mfaPendingGuard } from '@shopivo/api-client';
import { homeGuard } from './features/home/home-guard';
import { startRedirect } from './features/onboarding/start';
import { unsavedChangesGuard } from './shared/unsaved-guard';

/** Sign-in and sign-up for anonymous visitors only. A signed-in merchant who clicks "Zaloguj się" on the website goes
 *  to their panel (/start picks the store); sending them to "/" would show the website again, as if the link did nothing. */
const guestToPanel = guestOnly('/start');

export const routes: Routes = [
  // "/" is Sklepo's home page for visitors; a signed-in merchant goes on to /start, which decides where the user
  // starts (onboarding, single store or store picker).
  { path: '', pathMatch: 'full', canActivate: [homeGuard], loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
  { path: 'cennik', data: { page: 'cennik' }, loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
  { path: 'kontakt', data: { page: 'kontakt' }, loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
  { path: 'szablony', data: { page: 'szablony' }, loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
  { path: 'faq', data: { page: 'faq' }, loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
  { path: 'blog', data: { page: 'blog' }, loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
  { path: 'blog/:slug', data: { page: 'artykul' }, loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
  { path: 'regulamin', data: { page: 'regulamin' }, loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
  { path: 'polityka-prywatnosci', data: { page: 'polityka-prywatnosci' }, loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
  { path: 'cookies', data: { page: 'cookies' }, loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
  { path: 'umowa-powierzenia', data: { page: 'umowa-powierzenia' }, loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
  { path: 'start', canActivate: [authGuard, startRedirect], children: [] },
  {
    path: '',
    loadComponent: () => import('./features/auth/auth-layout').then((m) => m.AuthLayout),
    children: [
      { path: 'logowanie', title: 'Logowanie', canActivate: [guestToPanel], loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage) },
      { path: 'logowanie/weryfikacja', title: 'Weryfikacja dwuetapowa', canActivate: [mfaPendingGuard], loadComponent: () => import('./features/auth/mfa.page').then((m) => m.MfaPage) },
      { path: 'rejestracja', title: 'Załóż konto', canActivate: [guestToPanel], loadComponent: () => import('./features/auth/register.page').then((m) => m.RegisterPage) },
      { path: 'weryfikacja-email', title: 'Potwierdzenie adresu e-mail', loadComponent: () => import('./features/auth/token-pages').then((m) => m.VerifyEmailPage) },
      { path: 'przypomnij-haslo', title: 'Przypomnienie hasła', loadComponent: () => import('./features/auth/token-pages').then((m) => m.ForgotPasswordPage) },
      { path: 'nowe-haslo', title: 'Nowe hasło', loadComponent: () => import('./features/auth/token-pages').then((m) => m.ResetPasswordPage) },
    ],
  },
  { path: 'zaproszenie', title: 'Zaproszenie do zespołu', canActivate: [authGuard], loadComponent: () => import('./features/auth/token-pages').then((m) => m.AcceptInvitationPage) },
  { path: 'nowy-sklep', title: 'Nowy sklep', canActivate: [authGuard], loadComponent: () => import('./features/onboarding/create-store.page').then((m) => m.CreateStorePage) },
  { path: 'sklepy', title: 'Moje sklepy', canActivate: [authGuard], loadComponent: () => import('./features/onboarding/store-picker.page').then((m) => m.StorePickerPage) },
  { path: 'konto', canDeactivate: [unsavedChangesGuard], title: 'Ustawienia konta', canActivate: [authGuard], loadComponent: () => import('./features/account/account.page').then((m) => m.AccountPage) },
  {
    path: 'sklep/:tenantId/edytor-wygladu', title: 'Edytor wyglądu', canActivate: [authGuard],
    loadComponent: () => import('./features/template-editor/template-editor.page').then((m) => m.TemplateEditorPage),
  },
  {
    path: 'sklep/:tenantId',
    canActivate: [authGuard],
    loadComponent: () => import('./features/store/store-shell').then((m) => m.StoreShell),
    children: [
      { path: '', title: 'Przegląd', loadComponent: () => import('./features/store/overview.page').then((m) => m.OverviewPage) },
      { path: 'ustawienia', canDeactivate: [unsavedChangesGuard], title: 'Ustawienia sklepu', loadComponent: () => import('./features/store/settings.page').then((m) => m.SettingsPage) },
      { path: 'ustawienia/firma', canDeactivate: [unsavedChangesGuard], title: 'Dane firmy', data: { sekcja: 'company' }, loadComponent: () => import('./features/store/settings.page').then((m) => m.SettingsPage) },
      { path: 'domeny', title: 'Domeny', loadComponent: () => import('./features/store/domains.page').then((m) => m.DomainsPage) },
      { path: 'zespol', title: 'Zespół', loadComponent: () => import('./features/store/team.page').then((m) => m.TeamPage) },
      { path: 'zamowienia', title: 'Zamówienia', loadComponent: () => import('./features/sales/orders.page').then((m) => m.OrdersPage) },
      { path: 'zamowienia/nowe', canDeactivate: [unsavedChangesGuard], title: 'Nowe zamówienie', loadComponent: () => import('./features/sales/order-new.page').then((m) => m.OrderNewPage) },
      { path: 'zamowienia/:orderId', title: 'Zamówienie', loadComponent: () => import('./features/sales/order-detail.page').then((m) => m.OrderDetailPage) },
      { path: 'zwroty', title: 'Zwroty i reklamacje', loadComponent: () => import('./features/sales/returns.page').then((m) => m.ReturnsPage) },
      { path: 'klienci', title: 'Klienci', loadComponent: () => import('./features/sales/customers.page').then((m) => m.CustomersPage) },
      { path: 'klienci/nowy', canDeactivate: [unsavedChangesGuard], title: 'Nowy klient', loadComponent: () => import('./features/sales/customer-edit.page').then((m) => m.CustomerEditPage) },
      { path: 'klienci/:customerId', canDeactivate: [unsavedChangesGuard], title: 'Klient', loadComponent: () => import('./features/sales/customer-edit.page').then((m) => m.CustomerEditPage) },
      { path: 'wysylka', canDeactivate: [unsavedChangesGuard], title: 'Wysyłka', loadComponent: () => import('./features/sales/shipping.page').then((m) => m.ShippingPage) },
      { path: 'integracje', title: 'Integracje', loadComponent: () => import('./features/sales/integrations.page').then((m) => m.IntegrationsPage) },
      { path: 'integracje/:slug', title: 'Integracje', loadComponent: () => import('./features/sales/integration-detail.page').then((m) => m.IntegrationDetailPage) },
      { path: 'platnosci', canDeactivate: [unsavedChangesGuard], title: 'Płatności', loadComponent: () => import('./features/sales/payments.page').then((m) => m.PaymentsPage) },
      { path: 'produkty', title: 'Produkty', loadComponent: () => import('./features/catalog/products.page').then((m) => m.ProductsPage) },
      { path: 'produkty/import', title: 'Import produktów', loadComponent: () => import('./features/catalog/product-import.page').then((m) => m.ProductImportPage) },
      { path: 'produkty/nowy', canDeactivate: [unsavedChangesGuard], title: 'Nowy produkt', loadComponent: () => import('./features/catalog/product-edit.page').then((m) => m.ProductEditPage) },
      { path: 'produkty/:productId', canDeactivate: [unsavedChangesGuard], title: 'Produkt', loadComponent: () => import('./features/catalog/product-edit.page').then((m) => m.ProductEditPage) },
      { path: 'kategorie', title: 'Kategorie i marki', loadComponent: () => import('./features/catalog/categories.page').then((m) => m.CategoriesPage) },
      { path: 'promocje', title: 'Promocje', loadComponent: () => import('./features/promotions/promotions.page').then((m) => m.PromotionsPage) },
      { path: 'promocje/kody', title: 'Kody rabatowe', loadComponent: () => import('./features/promotions/discount-codes.page').then((m) => m.DiscountCodesPage) },
      { path: 'promocje/kody/nowy', canDeactivate: [unsavedChangesGuard], title: 'Nowy kod rabatowy', loadComponent: () => import('./features/promotions/discount-code-edit.page').then((m) => m.DiscountCodeEditPage) },
      { path: 'promocje/kody/:codeId', canDeactivate: [unsavedChangesGuard], title: 'Kod rabatowy', loadComponent: () => import('./features/promotions/discount-code-edit.page').then((m) => m.DiscountCodeEditPage) },
      { path: 'promocje/nowa', canDeactivate: [unsavedChangesGuard], title: 'Nowa promocja', loadComponent: () => import('./features/promotions/promotion-edit.page').then((m) => m.PromotionEditPage) },
      { path: 'promocje/:promotionId', canDeactivate: [unsavedChangesGuard], title: 'Promocja', loadComponent: () => import('./features/promotions/promotion-edit.page').then((m) => m.PromotionEditPage) },
      { path: 'magazyn', title: 'Magazyn', loadComponent: () => import('./features/catalog/inventory.page').then((m) => m.InventoryPage) },
      { path: 'newsletter', title: 'Newsletter', loadComponent: () => import('./features/sales/newsletter.page').then((m) => m.NewsletterPage) },
      { path: 'newsletter/kampanie', title: 'Kampanie e-mail', loadComponent: () => import('./features/sales/campaigns.page').then((m) => m.CampaignsPage) },
      { path: 'newsletter/kampanie/nowa', canDeactivate: [unsavedChangesGuard], title: 'Nowa kampania', loadComponent: () => import('./features/sales/campaign-edit.page').then((m) => m.CampaignEditPage) },
      { path: 'newsletter/kampanie/:campaignId', canDeactivate: [unsavedChangesGuard], title: 'Kampania', loadComponent: () => import('./features/sales/campaign-edit.page').then((m) => m.CampaignEditPage) },
      { path: 'porzucone-koszyki', title: 'Porzucone koszyki', loadComponent: () => import('./features/sales/cart-recovery.page').then((m) => m.CartRecoveryPage) },
      { path: 'opinie', title: 'Opinie', loadComponent: () => import('./features/reviews/reviews.page').then((m) => m.ReviewsPage) },
      { path: 'tresci', title: 'Strony', data: { tab: 'strony' }, loadComponent: () => import('./features/content/content.page').then((m) => m.ContentPage) },
      { path: 'blog', title: 'Blog', data: { tab: 'blog' }, loadComponent: () => import('./features/content/content.page').then((m) => m.ContentPage) },
      { path: 'menu-sklepu', title: 'Menu sklepu', data: { tab: 'menu' }, loadComponent: () => import('./features/content/content.page').then((m) => m.ContentPage) },
      { path: 'przekierowania', title: 'Przekierowania', data: { tab: 'przekierowania' }, loadComponent: () => import('./features/content/content.page').then((m) => m.ContentPage) },
      { path: 'tresci/nowa', canDeactivate: [unsavedChangesGuard], title: 'Nowa strona', loadComponent: () => import('./features/content/content-edit.page').then((m) => m.ContentEditPage) },
      { path: 'tresci/:id', canDeactivate: [unsavedChangesGuard], title: 'Edycja strony', loadComponent: () => import('./features/content/content-edit.page').then((m) => m.ContentEditPage) },
      { path: 'wyglad', title: 'Wygląd sklepu', loadComponent: () => import('./features/storefront/appearance.page').then((m) => m.AppearancePage) },
      { path: 'wyglad/szablony', title: 'Szablony sklepu', loadComponent: () => import('./features/storefront/theme-gallery.page').then((m) => m.ThemeGalleryPage) },
      { path: 'wyglad/szablony/:code', title: 'Szablon sklepu', loadComponent: () => import('./features/storefront/theme-details.page').then((m) => m.ThemeDetailsPage) },
      { path: 'subskrypcja', title: 'Subskrypcja', loadComponent: () => import('./features/store/subscription.page').then((m) => m.SubscriptionPage) },
      { path: 'dziennik', title: 'Dziennik zdarzeń', loadComponent: () => import('./features/store/audit.page').then((m) => m.AuditPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
