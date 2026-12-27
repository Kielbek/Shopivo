import { expect, test, type Page } from '@playwright/test';

// Exercise the real panel without creating a shop or submitting payments.
async function mockShop(page: Page, restock = true) {
  const permissions = ['STORE_READ', 'ORDERS_READ', 'ORDERS_WRITE'];
  if (restock) permissions.push('PRODUCTS_WRITE');
  const shop = { tenantId: 'demo', name: 'Sklep testowy', role: 'OWNER', tenantStatus: 'ACTIVE',
    status: 'PUBLISHED', primaryHostname: 'dluga-nazwa-sklepu-testowego.example.test', permissions, defaultCurrency: 'PLN', timezone: 'Europe/Warsaw' };
  const createdAt = '2026-01-19T10:00:00Z';
  const customerName = 'Aleksandra Kowalska-Wiśniewska';
  const orders = [1084, 1083].map(number => ({ id: String(number), number, customerName, createdAt,
    email: 'aleksandra.kowalska-wisniewska@example.test', itemCount: 1, currency: 'PLN',
    totalMinor: 19800, paymentMethod: 'ONLINE', paymentStatus: 'PAID', status: 'NEW' }));
  const cases = [41, 40].map(number => ({ id: String(number), number, customerName, createdAt,
    customerEmail: orders[0].email, orderId: '1084', orderNumber: 1084, currency: 'PLN', valueMinor: 19800,
    kind: number === 41 ? 'WITHDRAWAL' : 'COMPLAINT', status: number === 41 ? 'ACCEPTED' : 'REQUESTED',
    items: [{ orderItemId: 'line', name: 'Koszula lniana', quantity: 1, unitPriceMinor: 19800 }], version: 1 }));
  const data: Record<string, unknown> = {
    '/auth/csrf': { token: 'test' }, '/auth/me': { id: 'user', firstName: 'Anna', lastName: 'Test', email: 'anna@example.test' },
    '/stores': [shop], '/store': shop, '/stores/config': { platformDomain: 'example.test', storefrontUrlTemplate: 'https://{host}' },
    '/subscription': { status: 'ACTIVE', access: 'FULL', plan: { code: 'PRO' }, entitlements: [], usage: [], unpaidCharges: [] },
    '/activity': [], '/invitations/mine': [], '/returns/open-count': { count: 2 },
    '/orders/stats': { newOrders: 2, processing: 0, unpaid: 0, orders30d: 2, revenue30dMinor: 123456789, currency: 'PLN' },
    '/orders/1084/packing': { lines: [], parcels: 1 }, '/orders/1084': { ...orders[0], events: [], source: 'STOREFRONT', discountMinor: 0, taxMinor: 0, paymentFeeMinor: 0, subtotalMinor: 18500, shippingMinor: 1300, items: [{ id: 'item', name: 'Koszula lniana', quantity: 1, unitPriceMinor: 19800, lineTotalMinor: 19800 }] },
    '/orders': { items: orders, totalItems: 2, totalPages: 1 }, '/returns': { items: cases, totalItems: 2, totalPages: 1 },
  };
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api\/v1(\/tenants\/demo)?/, '');
    if (route.request().method() !== 'GET' || !(path in data)) return route.fulfill({ status: 404 });
    return route.fulfill({ json: data[path] });
  });
}

test('nowy produkt: dane, walidacja i przejście do kategorii na telefonie', async ({ page }) => {
  await mockShop(page);
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/sklep/demo/produkty/nowy');
  const draft = page.locator('header').getByRole('button', { name: 'Zapisz jako szkic' });
  const price = page.locator('#v0-price');
  const stock = page.locator('#v0-stock');
  await expect(stock).toBeInViewport();
  await draft.click();
  await expect(page.locator('#p-name')).toBeFocused();
  await page.locator('#p-name').fill('Koszula lniana');
  await draft.click();
  await expect(price).toBeFocused();
  await price.fill('249,90');
  await stock.fill('-1');
  await draft.click();
  await expect(stock).toBeFocused();
  await stock.fill('24');
  await page.getByRole('button', { name: 'Przejdź do sekcji' }).click();
  await page.getByRole('menuitem', { name: 'Kategorie' }).or(page.getByRole('button', { name: 'Kategorie', exact: true })).first().click();
  await expect(page.locator('#categories-panel')).toBeInViewport();
  await expect(draft).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 1360, height: 900 });
  const preview = page.locator('sv-product-edit-page .preview');
  await expect(preview).toContainText('Koszula lniana');
  await expect(preview).toContainText('249,90');
  await page.getByRole('button', { name: 'Opublikuj', exact: true }).click();
  await expect(page.getByText('Opublikuj mimo to')).toBeVisible();
});

test('produkt: wybrane kombinacje i automatyczne pola SEO z własnym tytułem', async ({ page }) => {
  await mockShop(page);
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto('/sklep/demo/produkty/nowy');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const name = page.locator('#p-name');
  await name.fill('Koszula z lnu');
  await page.locator('#v0-price').fill('199,90');
  await page.locator('#v0-stock').fill('8');
  await button('Wybierz opcję: Rozmiary odzieży (XS–XXL)').click();
  await button('S').click();
  await button('M').click();
  await button('Dodaj opcję').click();
  await page.getByLabel('Cena M', { exact: true }).fill('229,90');
  await button('Dodaj kolejną opcję').click();
  await button('Wybierz opcję: Kolory').click();
  await button('Biały').click();
  await button('Granatowy').click();
  await expect(page.locator('.choice [role=status]')).toContainText('4');
  await button('Dodaj opcję').click();
  await expect(page.locator('#options-panel tbody tr')).toHaveCount(4);
  await expect(page.getByLabel('Cena M / Granatowy', { exact: true })).toHaveValue('229,90');
  await button('Dostosuj tytuł, opis i adres').click();
  const title = page.locator('#p-seo-title');
  await expect(title).toHaveValue('Koszula z lnu');
  await expect(page.locator('#p-seo-desc')).toHaveValue(/Koszula z lnu/);
  await title.fill('Mój tytuł');
  await name.fill('Błękitna koszula');
  await expect(title).toHaveValue('Mój tytuł');
  await expect(page.locator('#p-slug')).toHaveValue('blekitna-koszula');
  await button('Przywróć automatyczny tytuł').click();
  await expect(title).toHaveValue('Błękitna koszula');
});

test('zwroty: numer nie zachodzi na kwotę, a rozliczenie poza panelem wymaga potwierdzenia', async ({ page }) => {
  await mockShop(page);
  await page.goto('/sklep/demo/zwroty');
  const open = page.getByRole('button', { name: 'Zwrot nr 41' });
  await expect(open).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 385, 390, 393, 430, 768]) {
    await page.setViewportSize({ width, height: 844 });
    for (const button of [open, page.getByRole('button', { name: 'Reklamacja nr 40' })]) {
      const row = page.getByRole('listitem').filter({ has: button });
      const amount = await row.getByText('198,00 zł', { exact: true }).boundingBox();
      const right = await button.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect().right;
      });
      expect(right).toBeLessThan(amount!.x);
      expect(amount!.x + amount!.width).toBeLessThanOrEqual(width);
    }
  }
  await page.setViewportSize({ width: 320, height: 640 });
  await open.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Rozliczono poza panelem' }).check();
  await dialog.getByRole('radio', { name: /Przywróć wszystkie/ }).check();
  const done = dialog.getByRole('button', { name: 'Zakończ zgłoszenie' });
  await expect(done).toBeDisabled();
  await expect(dialog.getByText('Wpisz numer potwierdzenia rozliczenia.')).toBeVisible();
  await dialog.getByLabel('Numer potwierdzenia rozliczenia').fill('TEST-01');
  await expect(done).toBeEnabled();
  await expect(dialog.getByText(/Zapas wzrośnie o 1 szt/)).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();
  // Changing the settlement method must not forward the earlier external reference.
  await dialog.getByRole('radio', { name: /Zwrot potwierdzony przez operatora/ }).check();
  await page.route('**/returns/41/complete', route => route.fulfill({ json: { status: 'COMPLETED' } }));
  const submitted = page.waitForRequest('**/returns/41/complete');
  await done.click();
  expect((await submitted).postDataJSON()).toMatchObject({ resolution: 'OPERATOR', disposition: 'RESTOCK', reference: null });
});

test('zwroty: bez uprawnienia magazynowego nie można przywrócić zapasu', async ({ page }) => {
  await mockShop(page, false);
  await page.goto('/sklep/demo/zwroty');
  await page.getByRole('button', { name: 'Zwrot nr 41' }).click();
  await expect(page.getByRole('radio', { name: /Przyjmij bez zmiany/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Przywróć wszystkie/ })).toHaveCount(0);
});

test('zamówienia: kwota, wybór na stronie i potwierdzenie wysyłki mieszczą się na ekranie', async ({ page }) => {
  await mockShop(page);
  await page.goto('/sklep/demo/zamowienia');
  const checks = page.getByRole('checkbox', { name: /Zaznacz zamówienie/ });
  await expect(checks).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [1440, 1280, 768, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const value = page.getByText('1 234 567,89 zł', { exact: true }).filter({ visible: true }).first();
    await expect(value).toBeVisible();
    expect(await value.evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    await expect(checks.first()).toBeVisible();
    const table = page.locator('sv-orders-page table');
    expect(await table.evaluate(el => el.parentElement!.scrollWidth <= el.parentElement!.clientWidth)).toBeTruthy();
  }
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.getByRole('link', { name: '#1084' }).first()).toBeInViewport();
  const summary = page.getByRole('button', { name: /Wartość zamówień/ });
  await summary.click();
  await expect(page.getByText('Czekają na realizację')).toBeVisible();
  await summary.click();
  await expect(page.getByText('Czekają na realizację')).toBeHidden();
  const all = page.getByRole('checkbox', { name: 'Zaznacz wszystkie na stronie' });
  await all.check();
  await expect(checks.last()).toBeChecked();
  await checks.first().uncheck();
  await expect(checks.last()).toBeChecked();
  await checks.first().check();
  await page.getByRole('button', { name: 'Oznacz jako wysłane', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Oznacz jako wysłane (2)' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Wróć' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(checks.first()).toBeChecked();
});

test('panel: wyszukiwanie i podmenu działają bez górnej nawigacji', async ({ page }) => {
  await mockShop(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/sklep/demo/zamowienia');
  const menu = page.getByRole('button', { name: 'Otwórz menu' });
  await expect(menu).toBeVisible();
  await page.keyboard.press('Control+k');
  const search = page.getByRole('combobox', { name: 'Szukaj w panelu' });
  await expect(search).toBeFocused();
  await search.fill('zwroty');
  await expect(page.getByRole('option', { name: /Zwroty i reklamacje/ })).toBeVisible();
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await search.press('Escape');
  await expect(menu).toBeFocused();
  await menu.click();
  await expect(page.getByRole('dialog').getByRole('link', { name: /^Zamówienia/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('link', { name: 'Ustawienia', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/zamowienia$/);
  await page.getByRole('link', { name: /Zwroty i reklamacje/ }).click();
  await expect(page.getByRole('button', { name: 'Zwrot nr 41' })).toBeVisible();
});

test('zamówienia: filtr kasuje wybór, a reset przywraca listę', async ({ page }) => {
  await mockShop(page);
  await page.goto('/sklep/demo/zamowienia');
  const first = page.getByRole('checkbox', { name: /Zaznacz zamówienie/ }).first();
  await first.check();
  await expect(page.getByRole('checkbox', { name: 'Zaznacz wszystkie na stronie' })).toHaveJSProperty('indeterminate', true);
  const search = page.getByLabel('Szukaj zamówień');
  await search.fill('1084');
  await expect(page.getByRole('region', { name: 'Akcje na zaznaczonych' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Wyczyść wszystkie filtry' }).click();
  await expect(search).toHaveValue('');
  await expect(first).not.toBeChecked();
});

test('podgląd zamówienia zachowuje zaznaczenie na telefonie', async ({ page }) => {
  await mockShop(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/sklep/demo/zamowienia');
  const first = page.getByRole('checkbox', { name: /Zaznacz zamówienie/ }).first();
  await first.check();
  await page.getByRole('button', { name: 'Podgląd zamówienia #1084' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/Koszula lniana/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Wróć do listy' }).click();
  await expect(first).toBeChecked();
  await expect(page).toHaveURL(/\/zamowienia$/);
});

test('zamówienia: skrót do nowych i zwijane filtry na telefonie', async ({ page }) => {
  await mockShop(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/sklep/demo/zamowienia');
  await page.getByRole('button', { name: /Wartość zamówień/ }).click();
  await page.getByRole('button', { name: 'Pokaż zamówienia · Nowe' }).click();
  const filters = page.getByRole('button', { name: 'Filtry (1)' });
  await expect(filters).toHaveAttribute('aria-expanded', 'false');
  await filters.click();
  await expect(page.locator('#order-filters')).toBeVisible();
  await page.getByRole('button', { name: 'Wyczyść wszystkie filtry' }).click();
  await expect(page.getByRole('button', { name: 'Filtry', exact: true })).toBeVisible();
});

test('ustawienia: menu sklepów i konta mieszczą się w panelu bocznym', async ({ page }) => {
  await mockShop(page);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/sklep/demo/ustawienia');
  const sidebar = page.getByRole('complementary', { name: 'Ustawienia' });
  for (const name of ['Wybierz sklep', 'Menu użytkownika']) {
    const trigger = sidebar.getByRole('button', { name });
    await trigger.click();
    const menu = sidebar.getByRole('menu', { name, exact: true });
    await expect(menu).toBeVisible();
    if (name === 'Wybierz sklep') {
      const label = menu.getByText('Otwórz sklep');
      await expect(label).toBeVisible();
      await expect(menu.getByRole('menuitem', { name: 'Sklep testowy' })).toHaveAttribute('aria-current', 'true');
      const address = menu.getByText('dluga-nazwa-sklepu-testowego.example.test');
      await expect(address).toBeVisible();
      const bounds = (await label.boundingBox())!;
      expect((await address.boundingBox())!.y).toBeGreaterThanOrEqual(bounds.y + bounds.height);
      expect(await label.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    } else {
      await expect(menu.getByText('anna@example.test')).toBeVisible();
    }
    expect(await menu.evaluate(panel => {
      const button = panel.parentElement!.querySelector('button')!.getBoundingClientRect();
      const bounds = panel.getBoundingClientRect();
      return Math.abs(bounds.left - button.left) < 1 && Math.abs(bounds.right - button.right) < 1
        && panel.scrollWidth <= panel.clientWidth;
    })).toBe(true);
    expect(await sidebar.evaluate(el => Array.from(el.children).every(child => child.scrollWidth <= child.clientWidth))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  }
});

test('powiadomienia: podgląd zachowuje licznik, pełna lista zapamiętuje odczyt', async ({ page }) => {
  await mockShop(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const activity = ['ORDER', 'MESSAGE'].map((kind, i) => ({
    id: 'event-' + i, kind, ref: '1084', at: new Date().toISOString(), number: null,
    title: i ? 'Pytanie o dostawę' : 'Nowe zamówienie', detail: 'Anna', amountMinor: null, currency: null,
  }));
  await page.route('**/activity*', route => route.fulfill({ json: activity }));
  await page.goto('/sklep/demo/zamowienia');
  const bell = page.getByRole('link', { name: 'Powiadomienia (2)', exact: true });
  const preview = page.getByRole('region', { name: 'Ostatnie powiadomienia' });
  await bell.hover();
  await preview.getByText('Nowe zamówienie').hover();
  await expect(bell).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(preview).toBeHidden();
  await bell.click();
  await expect(page).toHaveURL(/\/sklep\/demo\/powiadomienia$/);
  await page.getByRole('button', { name: 'Nieprzeczytane (2)' }).click();
  await page.getByLabel('Rodzaj powiadomienia').selectOption('MESSAGE');
  await expect(page.getByText('Nowe zamówienie', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Oznacz jako przeczytane – Pytanie o dostawę' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Nieprzeczytane (1)' })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 844 });
  await page.getByRole('button', { name: 'Oznacz wszystkie jako przeczytane' }).click();
  await expect(page.getByRole('button', { name: 'Nieprzeczytane (0)' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('panel mobilny: skróty respektują uprawnienia i nie zasłaniają treści', async ({ page }) => {
  await mockShop(page, false);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/sklep/demo/zamowienia');
  const dock = page.getByRole('navigation', { name: 'Skróty panelu' });
  await expect(dock.getByRole('link', { name: 'Zamówienia' })).toHaveAttribute('aria-current', 'location');
  await expect(dock.getByRole('link', { name: /Produkty|Klienci/ })).toHaveCount(0);
  await expect(dock.getByRole('button')).toHaveText('Więcej');
  await expect(dock).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  expect(await dock.evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(740);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(dock).toBeHidden();
});

test('zamówienie: płatność, pozycje i następna akcja na wąskim ekranie', async ({ page }) => {
  await mockShop(page);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/sklep/demo/zamowienia/1084');
  const next = page.getByRole('button', { name: 'Przyjmij do realizacji', exact: true });
  await expect(next).toBeInViewport();
  await expect(page.locator('.item-units')).toBeVisible();
  const dock = page.getByRole('navigation', { name: 'Skróty panelu' });
  await expect(dock.getByRole('link', { name: 'Zamówienia' })).toHaveAttribute('aria-current', 'location');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const box = await next.boundingBox();
  const nav = await dock.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(nav!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('nowe zamówienie: dodanie produktu, ilość i usuwanie bez przewijania w bok', async ({ page }) => {
  await mockShop(page);
  const product = { id: 'p1', name: 'Koszula lniana', minPriceMinor: 9900, maxPriceMinor: 9900,
    currency: 'PLN', variantCount: 1, variants: [{ id: 'v1', priceMinor: 9900, available: 4, trackInventory: true }] };
  await page.route('**/api/v1/tenants/demo/products**', route =>
    route.fulfill({ json: route.request().url().endsWith('/p1') ? product : { items: [product], totalItems: 1 } }));
  await page.setViewportSize({ width: 320, height: 690 });
  await page.goto('/sklep/demo/zamowienia/nowe');
  await page.getByLabel('Szukaj produktu', { exact: true }).fill('koszula');
  await page.getByRole('button', { name: /Koszula lniana/ }).first().click();
  const lines = page.locator('.order-lines');
  await lines.getByRole('button', { name: /Zwiększ ilość/ }).click();
  await expect(lines.getByRole('spinbutton')).toHaveValue('2');
  await expect(lines).toContainText('198,00');
  expect(await lines.evaluate(el => el.parentElement!.scrollWidth <= el.parentElement!.clientWidth)).toBe(true);
  await lines.getByRole('button', { name: /Zmniejsz ilość/ }).click();
  await expect(lines.getByRole('spinbutton')).toHaveValue('1');
  await lines.getByRole('button', { name: /Usuń Koszula/ }).click();
  await expect(lines).toHaveCount(0);
});
