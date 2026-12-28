import { Routes } from '@angular/router';
import { guestGuard, mfaPendingGuard, platformStaffGuard } from '@shopivo/api-client';

export const routes: Routes = [
  { path: 'logowanie', title: 'Logowanie · Sklepoo Admin', canActivate: [guestGuard], loadComponent: () => import('./pages/login.page').then((m) => m.AdminLoginPage) },
  { path: 'logowanie/weryfikacja', title: 'Weryfikacja · Sklepoo Admin', canActivate: [mfaPendingGuard], loadComponent: () => import('./pages/login.page').then((m) => m.AdminMfaPage) },
  { path: 'brak-dostepu', title: 'Brak dostępu · Sklepoo Admin', loadComponent: () => import('./pages/login.page').then((m) => m.NoAccessPage) },
  {
    path: '',
    canActivate: [platformStaffGuard],
    loadComponent: () => import('./pages/admin-shell').then((m) => m.AdminShell),
    children: [
      { path: '', title: 'Przegląd · Sklepoo Admin', loadComponent: () => import('./pages/overview.page').then((m) => m.OverviewPage) },
      { path: 'sklepy', title: 'Sklepy · Sklepoo Admin', loadComponent: () => import('./pages/tenants.page').then((m) => m.TenantsPage) },
      { path: 'sklepy/:id', title: 'Sklep · Sklepoo Admin', loadComponent: () => import('./pages/tenant-detail.page').then((m) => m.TenantDetailPage) },
      { path: 'uzytkownicy/:id', title: 'Użytkownik · Sklepoo Admin', loadComponent: () => import('./pages/user-detail.page').then((m) => m.UserDetailPage) },
      { path: 'uzytkownicy', title: 'Użytkownicy · Sklepoo Admin', loadComponent: () => import('./pages/users.page').then((m) => m.UsersPage) },
      { path: 'zespol', title: 'Zespół platformy · Sklepoo Admin', loadComponent: () => import('./pages/staff.page').then((m) => m.StaffPage) },
      { path: 'faktury', title: 'Faktury · Sklepoo Admin', loadComponent: () => import('./pages/invoices.page').then((m) => m.InvoicesPage) },
      { path: 'subskrypcje', title: 'Subskrypcje · Sklepoo Admin', loadComponent: () => import('./pages/subscriptions.page').then((m) => m.SubscriptionsPage) },
      { path: 'plany', title: 'Plany i limity · Sklepoo Admin', loadComponent: () => import('./pages/plans.page').then((m) => m.PlansPage) },
      { path: 'kupony', title: 'Kupony · Sklepoo Admin', loadComponent: () => import('./pages/coupons.page').then((m) => m.CouponsPage) },
      { path: 'zuzycie', title: 'Zużycie i rentowność · Sklepoo Admin', loadComponent: () => import('./pages/usage.page').then((m) => m.UsagePage) },
      { path: 'operatorzy-platnosci', title: 'Operatorzy płatności · Sklepoo Admin', loadComponent: () => import('./pages/payment-providers.page').then((m) => m.PaymentProvidersPage) },
      { path: 'logowanie-google', title: 'Logowanie przez Google · Sklepoo Admin', loadComponent: () => import('./pages/google-login.page').then((m) => m.GoogleLoginPage) },
      { path: 'stripe', title: 'Stripe · Sklepoo Admin', loadComponent: () => import('./pages/stripe.page').then((m) => m.StripePage) },
      { path: 'blog', title: 'Blog · Sklepoo Admin', loadComponent: () => import('./pages/blog.page').then((m) => m.BlogPage) },
      { path: 'blog/:id', title: 'Artykuł · Sklepoo Admin', loadComponent: () => import('./pages/blog.page').then((m) => m.ArticlePage) },
      { path: 'wiadomosci', title: 'Wiadomości · Sklepoo Admin', loadComponent: () => import('./pages/messages.page').then((m) => m.MessagesPage) },
      { path: 'tryb-serwisowy', title: 'Tryb serwisowy · Sklepoo Admin', loadComponent: () => import('./pages/maintenance.page').then((m) => m.MaintenancePage) },
      { path: 'zgloszenia', title: 'Zgłoszenia · Sklepoo Admin', loadComponent: () => import('./pages/support.page').then((m) => m.SupportPage) },
      { path: 'zgloszenia/:id', title: 'Zgłoszenie · Sklepoo Admin', loadComponent: () => import('./pages/support-ticket.page').then((m) => m.SupportTicketPage) },
      { path: 'motywy', title: 'Motywy · Sklepoo Admin', loadComponent: () => import('./pages/templates.page').then((m) => m.TemplatesPage) },
      { path: 'stan-systemu', title: 'Stan systemu · Sklepoo Admin', loadComponent: () => import('./pages/system-status.page').then((m) => m.SystemStatusPage) },
      { path: 'dziennik', title: 'Dziennik · Sklepoo Admin', loadComponent: () => import('./pages/audit.page').then((m) => m.AdminAuditPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
