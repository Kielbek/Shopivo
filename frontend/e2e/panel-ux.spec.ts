import { existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const origin = 'https://shopivo-panel.test';
const tenant = '00000000-0000-4000-8000-000000000001';
const product = { id: '00000000-0000-4000-8000-000000000002', name: 'Kubek ceramiczny', status: 'ACTIVE', type: 'PHYSICAL',
  sku: 'KUB-01', variantCount: 1, stock: 12, lowStock: false, minPriceMinor: 5990, maxPriceMinor: 5990, currency: 'PLN',
  categories: ['Ceramika'], updatedAt: '2026-12-01T10:00:00Z' };
const store = { tenantId: tenant, name: 'Pracownia Ceramiczna', status: 'PUBLISHED', primaryHostname: 'pracownia.example.test',
  defaultLocale: 'pl-PL', defaultCurrency: 'PLN', timezone: 'Europe/Warsaw' };
const me = { id: 'u1', email: 'anna@example.test', firstName: 'Anna', lastName: 'Kowalska', mfaPending: false };
const pageOf = (items: unknown[]) => ({ items, page: 0, size: 25, totalItems: items.length, totalPages: 1 });

/** Exercise the real optimized Angular bundles, with only platform API responses replaced by fixtures. */
async function setup(page: Page, app: 'merchant-dashboard' | 'platform-admin') {
  const root = join(process.cwd(), 'dist', app, 'browser');
  expect(existsSync(join(root, 'index.html')), 'Run npm run build before panel UX tests').toBe(true);
  await page.route(origin + '/**', async (route) => {
    const url = new URL(route.request().url()), path = url.pathname;
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { ...me, platformRole: app === 'platform-admin' ? 'PLATFORM_ADMIN' : null } });
    if (path === '/api/v1/admin/tenants') return route.fulfill({ json: pageOf([
      { tenant: { id: tenant, name: store.name, status: 'ACTIVE', createdAt: product.updatedAt }, store, owner: me },
      { tenant: { id: 't2', name: 'Studio Północ', status: 'SUSPENDED', createdAt: product.updatedAt, suspendedReason: 'Test' }, owner: me },
    ]) });
    if (path === '/api/v1/admin/users') return route.fulfill({ json: pageOf([]) });
    if (path === '/api/v1/stores') return route.fulfill({ json: [{ ...store, tenantStatus: 'ACTIVE', role: 'OWNER',
      permissions: ['STORE_READ', 'PRODUCTS_READ', 'PRODUCTS_WRITE'] }] });
    if (path === '/api/v1/stores/config') return route.fulfill({ json: { storefrontUrlTemplate: 'https://{host}', platformDomain: 'example.test' } });
    if (path === '/api/v1/invitations/mine') return route.fulfill({ json: [] });
    if (path === '/api/v1/tenants/' + tenant + '/store') return route.fulfill({ json: store });
    if (path.endsWith('/products/stats')) return route.fulfill({ json: { products: 1, activeProducts: 1, lowStockVariants: 0, outOfStockVariants: 0 } });
    if (path.endsWith('/products')) {
      const q = url.searchParams.get('q')?.toLowerCase() ?? '';
      return route.fulfill({ json: pageOf(product.name.toLowerCase().includes(q) ? [product] : []) });
    }
    if (path.endsWith('/categories') || path.endsWith('/activity')) return route.fulfill({ json: [] });
    if (path.startsWith('/api/')) return route.fulfill({ status: 404, json: { code: 'NOT_FOUND', status: 404, detail: 'Fixture not required' } });
    const asset = join(root, path);
    if (existsSync(asset) && statSync(asset).isFile()) {
      const types: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
      return route.fulfill({ path: asset, contentType: types[extname(asset)] });
    }
    return route.fulfill({ path: join(root, 'index.html'), contentType: 'text/html' });
  });
}

/** Full-page screenshots must be captured at the top, after drawer and menu animations settle. */
async function capture(page: Page, path: string) {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
    const panel = document.querySelector('main')?.parentElement;
    if (panel) panel.scrollTop = 0;
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.screenshot({ path, fullPage: true, animations: 'disabled' });
}

test('admin: persistent account menu, keyboard search and phone navigation', async ({ page }, info) => {
  await setup(page, 'platform-admin');
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(origin + '/sklepy');
  await expect(page.getByText('Pracownia Ceramiczna', { exact: true })).toBeVisible();
  const account = page.getByRole('button', { name: 'Menu użytkownika' });
  await expect(account).toBeVisible();
  await account.click();
  await expect(page.getByText('Administrator platformy', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await capture(page, info.outputPath('panel-admin-desktop.png'));

  await page.keyboard.press('Control+k');
  const search = page.locator('#sv-nav-search');
  await expect(search).toBeFocused();
  await search.fill('uzytkownicy');
  await expect(page.getByRole('option', { name: /Użytkownicy/ })).toBeVisible();
  await search.press('Enter');
  await expect(page).toHaveURL(origin + '/uzytkownicy');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + '/sklepy');
  await expect(page.getByText('Pracownia Ceramiczna', { exact: true })).toBeVisible();
  const drawer = page.getByRole('button', { name: 'Otwórz menu' });
  await drawer.click();
  await expect(page.getByRole('dialog', { name: 'Administracja platformy' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zamknij menu' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeFocused();
  await expect(search).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await capture(page, info.outputPath('panel-admin-mobile.png'));
  expect(errors).toEqual([]);
});

test('merchant: global store/account controls and safe phone selection and filters', async ({ page }, info) => {
  await setup(page, 'merchant-dashboard');
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(origin + '/sklep/' + tenant + '/produkty');
  await expect(page.getByText(product.name, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Wybierz sklep' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Menu użytkownika' })).toBeVisible();
  await capture(page, info.outputPath('panel-merchant-desktop.png'));
  await page.setViewportSize({ width: 390, height: 844 });
  const checkbox = page.getByRole('checkbox', { name: 'Zaznacz ' + product.name });
  await expect(checkbox).toBeVisible();
  await checkbox.check();
  await expect(page.getByText('Na tej stronie zaznaczono: 1', { exact: true })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Szukaj produktów' }).fill('nieistniejący');
  await expect(page.getByText('Brak wyników', { exact: true })).toBeVisible();
  await expect(page.getByText('Na tej stronie zaznaczono: 1', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Wyczyść filtry' }).first().click();
  await expect(page.getByText(product.name, { exact: true })).toBeVisible();
  await expect(checkbox).not.toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await capture(page, info.outputPath('panel-merchant-mobile.png'));
  expect(errors).toEqual([]);
});
