import { Routes } from '@angular/router';
import { guestGuard, mfaPendingGuard, platformStaffGuard } from '@shopivo/api-client';

export const routes: Routes = [
  { path: 'logowanie', title: 'Logowanie · Sklepo Admin', canActivate: [guestGuard], loadComponent: () => import('./pages/login.page').then((m) => m.AdminLoginPage) },
  { path: 'logowanie/weryfikacja', title: 'Weryfikacja · Sklepo Admin', canActivate: [mfaPendingGuard], loadComponent: () => import('./pages/login.page').then((m) => m.AdminMfaPage) },
  { path: 'brak-dostepu', title: 'Brak dostępu · Sklepo Admin', loadComponent: () => import('./pages/login.page').then((m) => m.NoAccessPage) },
  {
    path: '',
    canActivate: [platformStaffGuard],
    loadComponent: () => import('./pages/admin-shell').then((m) => m.AdminShell),
    children: [
      { path: '', title: 'Przegląd · Sklepo Admin', loadComponent: () => import('./pages/overview.page').then((m) => m.OverviewPage) },
      { path: 'sklepy', title: 'Sklepy · Sklepo Admin', loadComponent: () => import('./pages/tenants.page').then((m) => m.TenantsPage) },
      { path: 'uzytkownicy', title: 'Użytkownicy · Sklepo Admin', loadComponent: () => import('./pages/users.page').then((m) => m.UsersPage) },
      { path: 'subskrypcje', title: 'Subskrypcje · Sklepo Admin', loadComponent: () => import('./pages/subscriptions.page').then((m) => m.SubscriptionsPage) },
      { path: 'plany', title: 'Plany i limity · Sklepo Admin', loadComponent: () => import('./pages/plans.page').then((m) => m.PlansPage) },
      { path: 'kupony', title: 'Kupony · Sklepo Admin', loadComponent: () => import('./pages/coupons.page').then((m) => m.CouponsPage) },
      { path: 'zuzycie', title: 'Zużycie i rentowność · Sklepo Admin', loadComponent: () => import('./pages/usage.page').then((m) => m.UsagePage) },
      { path: 'operatorzy-platnosci', title: 'Operatorzy płatności · Sklepo Admin', loadComponent: () => import('./pages/payment-providers.page').then((m) => m.PaymentProvidersPage) },
      { path: 'logowanie-google', title: 'Logowanie przez Google · Sklepo Admin', loadComponent: () => import('./pages/google-login.page').then((m) => m.GoogleLoginPage) },
      { path: 'stripe', title: 'Stripe · Sklepo Admin', loadComponent: () => import('./pages/stripe.page').then((m) => m.StripePage) },
      { path: 'blog', title: 'Blog · Sklepo Admin', loadComponent: () => import('./pages/blog.page').then((m) => m.BlogPage) },
      { path: 'blog/:id', title: 'Artykuł · Sklepo Admin', loadComponent: () => import('./pages/blog.page').then((m) => m.ArticlePage) },
      { path: 'wiadomosci', title: 'Wiadomości · Sklepo Admin', loadComponent: () => import('./pages/messages.page').then((m) => m.MessagesPage) },
      { path: 'tryb-serwisowy', title: 'Tryb serwisowy · Sklepo Admin', loadComponent: () => import('./pages/maintenance.page').then((m) => m.MaintenancePage) },
      { path: 'dziennik', title: 'Dziennik · Sklepo Admin', loadComponent: () => import('./pages/audit.page').then((m) => m.AdminAuditPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
