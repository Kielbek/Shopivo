import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { emailTo, linkFromEmail, uniqueEmail } from './support/mailpit';
import { PanelApi, PASSWORD, publishedStore } from './support/store-api';

async function publishAutoMoto(page: Page) {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Filtr paliwa', priceMinor: 5990 });
  const base = `/tenants/${store.tenant}/theme`;
  const theme = await api.send<{ state: { version: number } }>('GET', base);
  await api.send('PUT', base, { code: 'AUTOMOTO', version: theme.state.version });
  await api.send('POST', base + '/publish', {});

  return { tenant: store.tenant, origin: `http://${store.host}:${process.env['E2E_STOREFRONT_PORT'] ?? '4000'}` };
}

test('AutoMoto potwierdza konto i zmienia hasło po otwarciu linku w tej samej karcie', async ({ page, browser }) => {
  const { origin } = await publishAutoMoto(page);
  const email = uniqueEmail('kierowca');
  const shop = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  const form = (name: string) => shop.locator(`[data-shop-form="${name}"]`);
  const submit = (name: string) => form(name).locator('[type=submit]').click();
  const openLink = async (path: string, subject: string) => {
    const link = new URL(await linkFromEmail(email, subject, path));
    expect(link.hostname).toBe(new URL(origin).hostname);
    expect(link.pathname).toBe(path);
    expect(link.hash.startsWith('#t=')).toBeTruthy();
    await shop.goto(origin + path);
    await expect(shop.locator('[data-shop-link-missing]')).toBeVisible();
    await shop.goto(origin + path + link.hash);
    await expect(shop.locator('[data-shop-needs-link-token] form')).toBeVisible();
    await expect(shop).toHaveURL(origin + path);
  };
  try {
    await shop.goto(origin + '/konto/rejestracja');
    await form('register').locator('[name=firstName]').fill('Ola');
    await form('register').locator('[name=lastName]').fill('Testowa');
    await form('register').locator('[name=email]').fill(email);
    await form('register').locator('[name=password]').fill(PASSWORD);
    await form('register').locator('[name=termsAccepted]').check();
    await submit('register');
    await expect(shop.locator('[data-shop-done]')).toBeVisible();
    await openLink('/konto/potwierdz', 'Potwierdź konto');
    await form('verify').locator('[name=password]').fill(PASSWORD);
    await submit('verify');
    await expect(shop).toHaveURL(origin + '/konto');

    await shop.context().clearCookies();
    await shop.goto(origin + '/konto/reset');
    await form('reset-request').locator('[name=email]').fill(email);
    await submit('reset-request');
    await expect(shop.locator('[data-shop-done]')).toBeVisible();
    await openLink('/konto/nowe-haslo', 'Nowe hasło');
    const changed = PASSWORD + '-nowe';
    await form('reset').locator('[name=password]').fill(changed);
    await submit('reset');
    await expect(shop.locator('[data-shop-done]')).toBeVisible();
    await shop.goto(origin + '/konto/logowanie');
    await form('login').locator('[name=email]').fill(email);
    await form('login').locator('[name=password]').fill(changed);
    await submit('login');
    await expect(shop).toHaveURL(origin + '/konto');
  } finally {
    await shop.close();
  }
});

test('AutoMoto potwierdza zapis i wypis z newslettera w otwartej karcie', async ({ page }) => {
  const { origin } = await publishAutoMoto(page);
  const email = uniqueEmail('newsletter');
  await page.goto(origin);
  const form = page.locator('[data-shop-newsletter]');
  await form.locator('[name=email]').fill(email);
  await form.locator('[name=consent]').check();
  await form.locator('[type=submit]').click();
  for (const [subject, path, state] of [
    ['Potwierdź zapis', '/newsletter', 'confirmed'],
    ['Zapisano na newsletter', '/newsletter?wypisz=1', 'unsubscribed'],
  ]) {
    const link = new URL(await linkFromEmail(email, subject, '/newsletter'));
    expect(link.hostname).toBe(new URL(origin).hostname);
    expect(link.pathname + link.search).toBe(path);
    await page.goto(origin + path);
    await expect(page.locator('[data-shop-newsletter-link] [data-state=invalid]')).toBeVisible();
    await page.goto(origin + path + link.hash);
    await expect(page.locator(`[data-shop-newsletter-link] [data-state=${state}]`)).toBeVisible();
    await expect(page).toHaveURL(origin + path);
  }
});

test('AutoMoto: skan karty z telefonu nalicza punkty przy kasie na konto klienta', async ({ page, browser }) => {
  const { origin, tenant } = await publishAutoMoto(page);
  const email = uniqueEmail('karta');
  const shop = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  try {
    await shop.goto(origin + '/konto/rejestracja');
    const registration = shop.locator('[data-shop-form=register]');
    await registration.locator('[name=firstName]').fill('Ola');
    await registration.locator('[name=lastName]').fill('Testowa');
    await registration.locator('[name=email]').fill(email);
    await registration.locator('[name=password]').fill(PASSWORD);
    await registration.locator('[name=termsAccepted]').check();
    await registration.locator('[type=submit]').click();
    const link = new URL(await linkFromEmail(email, 'Potwierdź konto', '/konto/potwierdz'));
    await shop.goto(origin + link.pathname + link.hash);
    await shop.locator('[data-shop-form=verify] [name=password]').fill(PASSWORD);
    await shop.locator('[data-shop-form=verify] [type=submit]').click();
    await expect(shop).toHaveURL(origin + '/konto');
    await expect(shop.locator('[data-account-open=qr]')).toHaveCount(0);

    await page.goto('/sklep/' + tenant + '/promocje/punkty');
    await page.getByLabel('Punkty dostępne po').fill('0');
    await page.locator('[data-loyalty-enabled]').check();
    await page.locator('[name=inStore]').check();
    await page.getByRole('button', { name: 'Zapisz', exact: true }).click();
    await expect(page.getByText('Program lojalnościowy jest włączony.')).toBeVisible();

    await shop.goto(origin + '/konto?zakladka=punkty');
    const balance = shop.locator('[data-shop-loyalty-balance]');
    await expect(balance).toHaveText('0 pkt');
    await shop.locator('[data-account-open=qr]').click();
    const qr = shop.locator('#account-qr svg[role=img]');
    const image = await qr.screenshot({ animations: 'disabled' });

    // Only the camera is synthetic. Feed actual storefront pixels to the panel's video decoder.
    await page.evaluate(async src => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext('2d')!;
      navigator.mediaDevices.getUserMedia = async () => {
        const stream = canvas.captureStream(12);
        const timer = setInterval(() => {
          if (!stream.active) return clearInterval(timer);
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, 640, 480);
          ctx.drawImage(img, 192, 112, 256, 256);
        }, 80);
        return stream;
      };
    }, 'data:image/png;base64,' + image.toString('base64'));
    await page.getByRole('button', { name: 'Skanuj kartę klienta' }).click();
    const member = page.locator('sv-dialog').filter({ hasText: email });
    await expect(member.locator('[data-loyalty-balance]')).toHaveText('0 pkt');
    await member.locator('[name=amount]').fill('75,00');
    await member.locator('[name=receipt]').fill('K1/001');
    await member.getByRole('button', { name: 'Potwierdź naliczenie' }).click();
    await expect(member.locator('[data-loyalty-balance]')).toHaveText('75 pkt');
    await shop.reload();
    await expect(balance).toHaveText('75 pkt');
    await expect(shop.locator('.shop-loyalty__history')).toContainText('Zakup stacjonarny');
  } finally {
    await shop.close();
  }
});

async function completedPurchase(page: Page, shop: Page, scenario: 'manual' | 'review' | 'guest' | 'multiple' | 'withdrawal' | 'gallery' = 'manual') {
  const clothing = scenario === 'gallery';
  const { tenant, origin } = await publishAutoMoto(page);
  const api = new PanelApi(page.request);
  const base = `/tenants/${tenant}`;
  const email = uniqueEmail('zakup');
  if (scenario === 'guest' || scenario === 'multiple') await shop.goto(origin);
  else {
    const form = (name: string) => shop.locator(`[data-shop-form="${name}"]`);
    await shop.goto(origin + '/konto/rejestracja');
    await form('register').locator('[name=firstName]').fill('Ola');
    await form('register').locator('[name=lastName]').fill('Testowa');
    await form('register').locator('[name=email]').fill(email);
    await form('register').locator('[name=password]').fill(PASSWORD);
    await form('register').locator('[name=termsAccepted]').check();
    await form('register').locator('[type=submit]').click();
    const link = new URL(await linkFromEmail(email, 'Potwierdź konto', '/konto/potwierdz'));
    await shop.goto(origin + link.pathname + link.hash);
    await form('verify').locator('[name=password]').fill(PASSWORD);
    await form('verify').locator('[type=submit]').click();
    await expect(shop).toHaveURL(origin + '/konto');
  }

  async function addProduct(name: string, photo: number) {
    const product = await api.send<{ id: string; variants: { id: string }[] }>('POST', base + '/products', {
      name, status: 'ACTIVE', version: 0,
      variants: [{ optionValues: {}, priceMinor: photo === 2 ? 4900 : 12900, trackInventory: false, allowBackorder: false, initialStock: 0 }],
    }, 201);
    if (scenario !== 'manual') {
      const { token } = await (await page.request.get('/api/v1/auth/csrf')).json();
      const upload = await page.request.post(`/api/v1${base}/products/${product.id}/images`, {
        headers: { 'X-XSRF-TOKEN': token },
        multipart: { file: { name: 'produkt.jpg', mimeType: 'image/jpeg',
          buffer: readFileSync(`../backend/src/main/resources/themes/${clothing ? 'district' : 'automoto'}/p-${photo}-w1200.jpg`) } },
      });
      expect(upload.status()).toBe(201);
    }
    return product.variants[0].id;
  }
  const variantId = await addProduct(clothing ? 'Kurtka Workwear' : 'Filtr oleju 1.6 TDI', 2);
  const shipping = (await api.send<{ id: string }[]>('GET', base + '/shipping-methods'))[0];
  const customer = { email, firstName: 'Ola', lastName: 'Testowa', marketingConsent: false,
    shippingAddress: { name: 'Ola Testowa', line1: 'ul. Polna 2', postalCode: '00-001', city: 'Warszawa', countryCode: 'PL' },
    shippingMethodId: shipping.id };
  const line = { variantId, quantity: 2 };
  type Order = { id: string; number: number; version: number };
  let order: Order;
  if (scenario !== 'manual') {
    // Only storefront orders receive review invitations.
    const lines = [line];
    if (scenario === 'multiple' || scenario === 'withdrawal' || clothing) lines.push({ variantId: await addProduct(clothing ? 'Puchówka Camo' : 'Olej silnikowy 5W-30', 1), quantity: 1 });
    await shop.evaluate(async ({ lines, customer, clothing }) => {
      const sf = '/api/v1/storefront';
      const { token } = await (await fetch(sf + '/cart', { method: 'POST' })).json();
      const headers = { 'X-Cart-Token': token, 'Content-Type': 'application/json' };
      async function post(path: string, data: object) {
        const response = await fetch(sf + path, { method: 'POST', headers, body: JSON.stringify(data) });
        if (!response.ok) throw new Error(path + ' ' + await response.text());
      }
      for (const item of lines) await post('/cart/items', item);
      const response = await fetch(sf + '/checkout', {
        method: 'POST', headers, body: JSON.stringify({ ...customer, paymentMethod: 'COD', termsAccepted: true }),
      });
      if (!response.ok) throw new Error(await response.text());
      if (clothing) {
        document.cookie = 'shopivo_order=' + (await response.json()).orderToken + '; Path=/';
        const cart = await (await fetch(sf + '/cart', { method: 'POST' })).json();
        headers['X-Cart-Token'] = cart.token;
        for (const item of lines) await post('/cart/items', item);
        document.cookie = 'shopivo_cart=' + cart.token + '; Path=/';
      }
    }, { lines, customer, clothing });
    order = (await api.send<{ items: Order[] }>('GET', base + '/orders?q=' + encodeURIComponent(email))).items[0];
  } else {
    order = await api.send<Order>('POST', base + '/orders', {
      lines: [line], customer: { ...customer, paymentMethod: 'MANUAL', termsAccepted: false },
    }, 201);
    await api.send('POST', base + '/orders/' + order.id + '/paid', { version: order.version }, 200);
  }
  const path = base + '/orders/' + order.id;
  for (const status of ['SHIPPED', 'COMPLETED']) {
    const { version } = await api.send<{ version: number }>('GET', path);
    await api.send('POST', path + '/status', { status, version }, 200);
  }
  return { origin, tenant, email, order, customer, line };
}

test('AutoMoto: reklamacja jednej sztuki, przyjęcie i wymiana w panelu sprzedawcy', async ({ page, browser }) => {
  const shop = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  const form = (name: string) => shop.locator(`[data-shop-form="${name}"]`);
  try {
    const { origin, tenant, email, order } = await completedPurchase(page, shop);
    await shop.goto(origin + '/konto/zamowienia/' + order.number);
    await shop.locator('[data-account-open=return]').click();
    await form('return').locator('[value=COMPLAINT]').check();
    await form('return').locator('[data-return-more]').click();
    const reason = 'Uszczelka jednego z filtrów jest pęknięta. Proszę o wymianę.';
    await form('return').locator('textarea').fill(reason);
    await form('return').locator('[type=submit]').click();
    const done = shop.locator('.sp-return + [data-shop-done]');
    await expect(done).toBeVisible();
    const number = await done.locator('[data-shop-done-number]').innerText();
    await done.getByRole('link').click();
    const entry = shop.locator('main').getByText('Reklamacja nr ' + number, { exact: true });
    await expect(entry).toBeVisible();
    const claim = shop.locator('.sp-case').filter({ has: shop.getByText('Reklamacja nr ' + number, { exact: true }) });
    await expect(claim).toContainText('49,00 zł');
    await expect(claim).toContainText('1 szt.');
    await expect(claim.locator('.sp-case-reply')).toHaveCount(0);
    expect((await emailTo(email, 'Przyjęliśmy zgłoszenie')).subject).toContain('Reklamacja nr ' + number);
    await expect(shop.locator('main')).toContainText('Oczekuje');

    await page.goto('/sklep/' + tenant + '/zwroty');
    await page.getByRole('button', { name: 'Reklamacja nr ' + number, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(reason);
    const accepted = 'Przyjęliśmy reklamację. Kurier odbierze uszkodzony filtr w dniu dostawy nowego.';
    await dialog.locator('#ret-note').fill(accepted);
    await dialog.getByRole('button', { name: 'Przyjmij', exact: true }).click();
    await expect(dialog.getByRole('radio', { name: /Wymieniono produkt/ })).toBeVisible();
    await shop.reload();
    await expect(claim.locator('.sp-case-reply')).toContainText(accepted);
    expect((await emailTo(email, 'Zgłoszenie zaakceptowane')).text).toContain('Przyjęliśmy reklamację.');
    await dialog.getByRole('radio', { name: /Wymieniono produkt/ }).check();
    await dialog.getByRole('radio', { name: /Przyjmij bez zmiany/ }).check();
    const closed = 'Wymieniliśmy filtr na nowy. Dziękujemy za przekazanie uszkodzonej sztuki kurierowi.';
    await dialog.locator('#ret-note').fill(closed);
    await dialog.getByRole('button', { name: 'Zakończ zgłoszenie' }).click();
    await expect(dialog).toBeHidden();
    await shop.reload();
    await expect(shop.locator('main')).toContainText('Zakończone');
    await expect(claim.locator('.sp-case-reply')).toContainText(closed);
    expect((await emailTo(email, 'Zgłoszenie zakończone')).text).toContain('Wymieniliśmy filtr na nowy.');
    await claim.locator('summary').click();
    await expect(claim.locator('details')).toContainText(reason);
    await expect(claim.locator('ol li')).toHaveCount(3);
    await claim.getByRole('link', { name: 'Zamówienie nr ' + order.number }).click();
    await shop.locator('[data-account-open=return]').click();
    await expect(form('return').locator('[data-return-item]')).toHaveAttribute('max', '1');

    // The second unit has its own decision and correspondence.
    await form('return').locator('[value=COMPLAINT]').check();
    await form('return').locator('[data-return-more]').click();
    await form('return').locator('textarea').fill('Drugi filtr ma inny odcień obudowy niż na zdjęciu.');
    await form('return').locator('[type=submit]').click();
    await expect(done).toBeVisible();
    const next = await done.locator('[data-shop-done-number]').innerText();
    expect(next).not.toBe(number);
    await done.getByRole('link').click();
    await page.reload();
    await page.getByRole('button', { name: 'Reklamacja nr ' + next, exact: true }).click();
    await dialog.getByRole('button', { name: 'Odrzuć', exact: true }).click();
    await expect(dialog).toContainText('Napisz klientowi, dlaczego odrzucasz zgłoszenie.');
    const rejection = 'Odcień obudowy zależy od partii produkcyjnej. Sprawdziliśmy oznaczenia i potwierdziliśmy zgodność filtra z zamówieniem.';
    await dialog.locator('#ret-note').fill(rejection);
    await dialog.getByRole('button', { name: 'Odrzuć', exact: true }).click();
    await expect(dialog).toBeHidden();
    await shop.reload();
    const rejected = shop.locator('.sp-case').filter({ has: shop.getByText('Reklamacja nr ' + next, { exact: true }) });
    await expect(rejected.locator('.sp-case-reply')).toContainText(rejection);
    await expect(claim.locator('.sp-case-reply')).toContainText(closed);
    await rejected.locator('summary').click();
    await expect(rejected.locator('ol li')).toHaveCount(2);
    await expect(rejected.locator('ol')).toContainText('Odrzucone');
    expect((await emailTo(email, 'Zgłoszenie odrzucone')).subject).toContain('Reklamacja nr ' + next);
    await rejected.getByRole('link', { name: 'Zamówienie nr ' + order.number }).click();
    const cases = shop.locator('.sp-order-case');
    await expect(cases).toHaveCount(2);
    await expect(cases.first()).toContainText('Reklamacja nr ' + next);
    await expect(cases.first()).toContainText('Odrzucone');
    await expect(cases.last()).toContainText('Zakończone');
    await cases.first().locator('summary').click();
    await expect(cases.first().locator('p')).toHaveText(rejection);
    await expect(cases.last().locator('p')).toBeHidden();
    await cases.last().locator('summary').click();
    await expect(cases.last().locator('p')).toHaveText(closed);
    await shop.goto(origin + '/konto');
    const links = shop.locator('.sp-case-link');
    await expect(links).toHaveCount(2);
    await expect(links.first()).toContainText('Odrzucone');
    await expect(links.last()).toContainText('Zakończone');
    await links.last().click();
    await expect(cases.last().locator('p')).toBeVisible();
    await expect(cases.first().locator('p')).toBeHidden();
  } finally {
    await shop.close();
  }
});

async function selectFourStars(form: Locator) {
  const fills = () => form.locator('.account-stars svg').evaluateAll(stars =>
    stars.map(star => getComputedStyle(star).fill !== 'none'));
  await expect(form.locator('input[name="rating"]:checked')).toHaveCount(0);
  await form.locator('.account-stars label').nth(2).click();
  await form.page().keyboard.press('ArrowRight');
  await expect(form.locator('input[name="rating"][value="4"]')).toBeChecked();
  expect(await fills()).toEqual([true, true, true, true, false]);
}

test('AutoMoto: ocena po zakupie, moderacja i odpowiedź sklepu', async ({ page, browser }) => {
  const shop = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  try {
    const { tenant, origin, order, email } = await completedPurchase(page, shop, 'review');
    await shop.goto(origin + '/konto/zamowienia/' + order.number);
    await shop.getByRole('link', { name: 'Oceń produkty' }).click();
    const open = shop.getByRole('button', { name: 'Oceń produkt' });
    const counters = shop.locator('[data-review-count]');
    await expect(counters).toHaveText(['(1)', '(1)']);
    const photo = shop.locator('.sp-account-task img.shop-review-photo');
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    const src = await photo.getAttribute('src');
    const invite = new URL(await linkFromEmail(email, 'Jak oceniasz zakupy', '/opinia'));
    const guest = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
    try {
      // Reopen the invitation with the product image already in the browser cache.
      await guest.goto(origin + invite.pathname + invite.hash);
      await guest.locator('[data-shop-review-name] img').evaluate((img: HTMLImageElement) => img.decode());
      await guest.goto('about:blank');
      await guest.goto(origin + invite.pathname + invite.hash);
      const invitedPhoto = guest.locator('[data-shop-review-name] img');
      await expect(invitedPhoto).toHaveAttribute('src', src!);
      await expect.poll(() => invitedPhoto.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      await selectFourStars(guest.locator('[data-shop-form="invite-review"]'));
    } finally {
      await guest.close();
    }
    await expect(open).toBeVisible();
    await open.click();
    const dialog = shop.getByRole('dialog');
    await expect(dialog).toContainText('Filtr oleju 1.6 TDI');
    await expect(dialog.locator('img.shop-review-photo')).toHaveAttribute('src', src!);
    const body = 'Uszczelka pasuje do obudowy, a po wymianie filtr pozostaje suchy.';
    await selectFourStars(dialog);
    await dialog.locator('textarea').fill(body);
    await dialog.getByRole('button', { name: 'Wyślij opinię' }).click();
    const confirmation = shop.locator('[data-shop-done]').first();
    await expect(confirmation).toBeFocused();
    await expect(confirmation).toContainText('Ocena 4 na 5');
    await expect(open).toBeHidden();
    await expect(shop.locator('[data-review-count]:not([hidden])')).toHaveCount(0);
    await shop.reload();
    await expect(shop.locator('main')).toContainText('Nie masz produktów do oceny');
    await shop.goto(origin + '/produkty');
    await shop.locator('a[href*="/produkt/"]').filter({ hasText: 'Filtr oleju 1.6 TDI' }).first().click();
    await expect(shop.locator('#opinie')).toHaveCount(1);
    await expect(shop.locator('#opinie')).not.toContainText(body);

    await page.goto('/sklep/' + tenant + '/opinie');
    await expect(page.getByText(body, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Odpowiedz publicznie' }).click();
    const reply = 'Dziękujemy za informację o dopasowaniu uszczelki.';
    await page.locator('textarea[name=reply]').fill(reply);
    await page.getByRole('button', { name: 'Zapisz odpowiedź' }).click();
    await expect(page.getByText(reply, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Opublikuj' }).click();
    await expect(page.getByRole('button', { name: 'Opublikuj' })).toHaveCount(0);
    await shop.reload();
    await shop.locator('#opinie summary').click();
    await expect(shop.locator('#opinie .shop-review__body')).toHaveText(body);
    await expect(shop.locator('#opinie .shop-review__reply')).toContainText(reply);
    await expect(shop.locator('#opinie .shop-review__verified')).toBeVisible();
  } finally {
    await shop.close();
  }
});

test('AutoMoto: opinia gościa z zaproszenia i ponowne otwarcie po publikacji', async ({ browser, page }) => {
  const guest = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  try {
    const { tenant, origin, email } = await completedPurchase(page, guest, 'guest');
    const invite = new URL(await linkFromEmail(email, 'Jak oceniasz zakupy', '/opinia'));
    const url = origin + invite.pathname + invite.hash;
    await guest.goto(url);
    const form = guest.locator('[data-shop-form="invite-review"]');
    const author = guest.locator('[data-shop-review-author]');
    const done = guest.locator('[data-shop-review-items] [data-shop-done]');
    const body = 'Filtr pasuje do obudowy, uszczelka była w zestawie.';
    await author.fill('Ola');
    await selectFourStars(form);
    await form.locator('textarea').fill(body);
    await form.getByRole('button', { name: 'Wyślij opinię' }).click();
    await expect(done).toBeFocused();
    await expect(done).toContainText('Ocena 4 na 5');
    await expect(author).toBeHidden();
    await expect(form).toBeHidden();
    await page.goto('/sklep/' + tenant + '/opinie');
    await expect(page.getByText(body, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Opublikuj' }).click();
    await expect(page.getByRole('button', { name: 'Opublikuj' })).toHaveCount(0);
    await guest.locator('[data-review-return]').click();
    await guest.goto(url);
    await expect(done.locator('[data-review-existing]')).toBeVisible();
    await expect(done.locator('[data-review-sent]')).toBeHidden();
    await expect(author).toBeHidden();
    await expect(form).toBeHidden();
    await guest.goto(origin + '/produkty');
    await guest.locator('a[href*="/produkt/"]').filter({ hasText: 'Filtr oleju 1.6 TDI' }).first().click();
    await guest.locator('#opinie summary').click();
    await expect(guest.locator('#opinie .shop-review__body')).toHaveText(body);
  } finally {
    await guest.close();
  }
});

test('AutoMoto: dwie opinie z jednego zaproszenia', async ({ browser, page }) => {
  const guest = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  try {
    const { email, origin } = await completedPurchase(page, guest, 'multiple');
    const invite = new URL(await linkFromEmail(email, 'Jak oceniasz zakupy', '/opinia'));
    const url = origin + invite.pathname + invite.hash;
    await guest.goto(url);
    const items = guest.locator('[data-shop-review-items] > li');
    const progress = guest.locator('.shop-review-progress strong');
    const author = guest.locator('[data-shop-review-author]');
    const back = guest.locator('[data-review-return]');
    await expect(progress).toHaveText('0 / 2');
    await author.fill('Ola');
    const first = items.first();
    const second = items.last();
    const nextName = await second.locator('h2').innerText();
    await second.locator('textarea').fill('Pasuje do mojego auta.');
    await selectFourStars(first);
    await first.getByRole('button', { name: 'Wyślij opinię' }).click();
    await expect(progress).toHaveText('1 / 2');
    await expect(second.locator('textarea')).toHaveValue('Pasuje do mojego auta.');
    await expect(author).toBeVisible();
    await expect(back).toBeHidden();
    await guest.goto('about:blank');
    await guest.goto(url);
    await expect(progress).toHaveText('1 / 2');
    await expect(first.locator('h2')).toHaveText(nextName);
    await expect(second.locator('[data-review-existing]')).toBeVisible();
    await author.fill('Ola');
    await first.locator('.account-stars label').last().click();
    await first.getByRole('button', { name: 'Wyślij opinię' }).click();
    await expect(progress).toHaveText('2 / 2');
    await expect(author).toBeHidden();
    await expect(back).toBeVisible();
    await expect(items.locator('form:visible')).toHaveCount(0);
  } finally {
    await guest.close();
  }
});

test('AutoMoto: częściowy zwrot dwóch produktów i pozostałe sztuki', async ({ browser, page }) => {
  const shop = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  try {
    const { origin, tenant, order } = await completedPurchase(page, shop, 'withdrawal');
    const url = origin + '/konto/zamowienia/' + order.number;
    await shop.goto(url);
    const thumbs = shop.locator('.sp-ord-lines .sp-ord-thumb');
    await expect(thumbs.locator('img')).toHaveCount(2);
    const photo = thumbs.first().locator('img');
    await photo.evaluate((img: HTMLImageElement) => img.decode());
    await expect(thumbs.first().locator('.sp-ord-noimg')).toBeHidden();
    // A deleted image must not leave the browser's broken-image glyph or affect its neighbour.
    await shop.route(await photo.evaluate((img: HTMLImageElement) => img.src), route => route.fulfill({ status: 404 }), { times: 1 });
    await shop.reload();
    await expect(thumbs.first().locator('.sp-ord-noimg')).toBeVisible();
    await expect(thumbs.last().locator('img')).toBeVisible();
    const open = shop.locator('[data-account-open=return]');
    await open.click();
    const form = shop.locator('[data-shop-form="return"]');
    await form.locator('[value=WITHDRAWAL]').check();
    const all = form.locator('[data-return-all]');
    const count = form.locator('[data-return-count]');
    await expect(count).toHaveText('0 / 3');
    await all.check();
    await expect(count).toHaveText('3 / 3');
    await all.uncheck();
    await expect(count).toHaveText('0 / 3');
    await all.check();
    const filter = form.locator('.sp-return-line').filter({ hasText: 'Filtr oleju' });
    await filter.locator('[data-return-less]').click();
    await expect(all).toHaveJSProperty('indeterminate', true);
    await expect(count).toHaveText('2 / 3');
    await form.locator('[type=submit]').click();
    const done = shop.locator('.sp-return + [data-shop-done]');
    await expect(done).toBeVisible();
    const number = await done.locator('[data-shop-done-number]').innerText();
    await done.getByRole('link').click();
    const entry = shop.locator('.sp-case').filter({ hasText: 'Zwrot nr ' + number });
    await expect(entry.locator('li').filter({ hasText: 'Filtr oleju' })).toContainText('49,00 zł');
    await expect(entry.locator('li').filter({ hasText: 'Olej silnikowy' })).toContainText('129,00 zł');
    await expect(entry).toContainText('178,00 zł');
    const photos = entry.locator('.sp-case-photo');
    await expect(photos).toHaveCount(2);
    await photos.evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())));
    expect(await photos.nth(0).getAttribute('src')).not.toBe(await photos.nth(1).getAttribute('src'));
    await page.goto('/sklep/' + tenant + '/zwroty');
    await page.getByRole('button', { name: 'Zwrot nr ' + number, exact: true }).click();
    const dialog = page.getByRole('dialog');
    const note = 'Przyjęliśmy zwrot. Zapakuj oba produkty w jedną paczkę.';
    await dialog.locator('#ret-note').fill(note);
    await dialog.getByRole('button', { name: 'Przyjmij', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Przyjmij', exact: true })).toHaveCount(0);
    await shop.reload();
    await expect(entry.locator('.sp-case-reply')).toContainText(note);
    await entry.locator('summary').click();
    await expect(entry.locator('ol li')).toHaveCount(2);
    await shop.goto(url);
    const cases = shop.locator('.sp-order-case');
    await expect(cases).toHaveCount(2);
    for (const item of await cases.all()) {
      await expect(item).toContainText('Zwrot nr ' + number + ' · 1 szt.');
      await expect(item).toContainText('Przyjęte');
    }
    await cases.first().locator('summary').click();
    await expect(cases.first().locator('p')).toHaveText(note);
    await shop.goto(origin + '/konto');
    const link = shop.locator('.sp-case-link');
    await expect(link).toHaveCount(1);
    await expect(link).toContainText('Odpowiedź sklepu');
    await link.click();
    await expect(shop.locator('[id="zgloszenie-' + number + '"]')).toHaveCount(1);
    await expect(cases.first().locator('p')).toBeVisible();
    await open.click();
    await expect(all).toBeHidden();
    await expect(form.locator('[data-return-item]')).toHaveCount(1);
    await expect(filter.locator('[data-return-item]')).toHaveAttribute('max', '1');
  } finally {
    await shop.close();
  }
});

test('AutoMoto: historia ponad 50 zakupów i powrót z ostatniej strony', async ({ page, browser }) => {
  test.slow();
  const shop = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  try {
    const { origin, tenant, order, customer, line } = await completedPurchase(page, shop);
    const api = new PanelApi(page.request);
    const created = [order.number];
    for (let i = 0; i < 50; i++) {
      const next = await api.send<{ number: number }>('POST', '/tenants/' + tenant + '/orders', {
        lines: [line], customer: { ...customer, paymentMethod: 'MANUAL', termsAccepted: false },
      }, 201);
      created.unshift(next.number);
    }
    await shop.goto(origin + '/konto');
    const cards = shop.locator('.sp-ord');
    const pager = shop.locator('.sp-history-pages').first();
    const filter = shop.locator('form.sp-history');
    const input = filter.locator('input');
    await input.fill('#' + created[50]);
    await input.press('Enter');
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText('nr ' + created[50]);
    await filter.getByText('Przyjęte').click();
    await expect(shop.locator('.sp-history-empty')).toBeVisible();
    await expect(cards).toHaveCount(0);
    await input.fill('oleju filtr');
    await filter.getByText('Szukaj').click();
    await expect(cards).toHaveCount(10);
    await pager.getByText('Starsze →').click();
    await expect(pager).toContainText('Strona 2');
    await expect(input).toHaveValue('oleju filtr');
    await expect(filter.getByText('Przyjęte')).toHaveAttribute('aria-pressed', 'true');
    await filter.getByText('Zrealizowane').click();
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText('nr ' + created[50]);
    await filter.getByText('Wyczyść filtry').click();
    await expect(shop).toHaveURL(origin + '/konto');
    for (let i = 0; i < 6; i++) {
      if (i) await pager.getByText('Starsze →').click();
      await expect(pager).toContainText('Strona ' + (i + 1));
      await expect(cards.locator('.sp-ord-meta:first-child strong')).toHaveText(
        created.slice(i * 10, i * 10 + 10).map(number => 'nr ' + number));
    }
    await expect(pager.getByText('Starsze →')).toHaveCount(0);
    await expect(input).toBeVisible();
    await pager.getByText('← Nowsze').click();
    await expect(pager).toContainText('Strona 5');
    await shop.goto(origin + '/konto?strona=7');
    await expect(shop).toHaveURL(origin + '/konto');

    // The completed purchase is now older than the 50 newest orders.
    const oldest = created[50];
    await shop.goto(origin + '/konto?zakladka=opinie');
    const tasks = shop.locator('[data-review-list] > li');
    await expect(tasks).toHaveCount(1);
    await expect(tasks).toContainText(String(oldest));
    await expect(tasks).toContainText('Filtr oleju 1.6 TDI');

    for (const kind of ['COMPLAINT', 'WITHDRAWAL']) {
      await shop.goto(origin + '/konto/zamowienia/' + oldest);
      await shop.locator('[data-account-open=return]').click();
      const form = shop.locator('[data-shop-form=return]');
      await form.locator('[value=' + kind + ']').check();
      await form.locator('[data-return-more]').click();
      if (kind === 'COMPLAINT') await form.locator('textarea').fill('Uszkodzona uszczelka filtra.');
      await form.locator('[type=submit]').click();
      await expect(shop.locator('.sp-return + [data-shop-done]')).toBeVisible();
    }
    await shop.goto(origin + '/konto?zakladka=zwroty');
    const cases = shop.locator('.sp-case');
    await expect(cases).toHaveCount(2);
    await expect(cases.first()).toContainText('Zwrot nr');
    await expect(cases.last()).toContainText('Reklamacja nr');
    for (const entry of await cases.all()) {
      await expect(entry).toContainText('49,00 zł');
      await expect(entry.locator('.sp-case-head a')).toHaveAttribute('href', '/konto/zamowienia/' + oldest);
    }

    await shop.goto(origin + '/konto?zakladka=opinie');
    await tasks.getByRole('button', { name: 'Oceń produkt' }).click();
    const dialog = shop.locator('dialog[open]');
    await selectFourStars(dialog);
    await dialog.getByRole('button', { name: 'Wyślij opinię' }).click();
    await expect(tasks.locator('[data-shop-done]')).toContainText('Ocena 4 na 5');
    await shop.reload();
    await expect(shop.locator('main')).toContainText('Nie masz produktów do oceny');
  } finally {
    await shop.close();
  }
});

test('AutoMoto: starsze zgłoszenia i oceny bez pomijania produktów po wystawieniu opinii', async ({ page, browser }) => {
  test.slow();
  const shop = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  try {
    const { origin, tenant, order, customer, line } = await completedPurchase(page, shop);
    await seedReturns(page, shop, { origin, tenant, order, customer, line });
    await shop.goto(origin + '/konto?zakladka=zwroty');
    const pager = shop.locator('.sp-history-pages').first();
    const cases = shop.locator('.sp-case');
    await expect(cases).toHaveCount(6);
    await shop.locator('form.sp-history input[type=search]').fill('filtr oleju');
    await shop.locator('form.sp-history button[type=submit]').first().click();
    await pager.getByText('Starsze →').click();
    await expect(cases).toHaveCount(1);
    await expect(cases).toContainText('Zamówienie nr ' + order.number);
    await expect(shop.locator('form.sp-history input[type=search]')).toHaveValue('filtr oleju');
    await shop.goto(origin + '/konto?zakladka=opinie');
    const tasks = shop.locator('[data-review-list] > li');
    const counters = shop.locator('[data-review-count]');
    await expect(tasks).toHaveCount(6);
    await expect(counters).toHaveText(['(7)', '(7)']);
    await tasks.first().getByRole('button', { name: 'Oceń produkt' }).click();
    const dialog = shop.locator('dialog[open]');
    await selectFourStars(dialog);
    await dialog.locator('[type=submit]').click();
    await expect(counters).toHaveText(['(6)', '(6)']);
    await pager.getByText('Starsze →').click();
    await expect(tasks).toHaveCount(1);
    await expect(tasks).toContainText('Zamówienie nr ' + order.number);
    await tasks.getByRole('button', { name: 'Oceń produkt' }).click();
    await selectFourStars(dialog);
    await dialog.locator('[type=submit]').click();
    await expect(counters).toHaveText(['(5)', '(5)']);
    await shop.reload();
    await expect(tasks).toHaveCount(5);
    await expect(pager).toHaveCount(0);
  } finally {
    await shop.close();
  }
});

async function seedReturns(page: Page, shop: Page, { origin, tenant, order, customer, line }: Pick<Awaited<ReturnType<typeof completedPurchase>>, 'origin' | 'tenant' | 'order' | 'customer' | 'line'>) {
  const api = new PanelApi(page.request);
  const path = '/tenants/' + tenant + '/orders';
  const numbers = [order.number];
  for (let i = 0; i < 6; i++) {
    const next = await api.send<{ id: string; version: number; number: number }>('POST', path, {
      lines: [line], customer: { ...customer, paymentMethod: 'MANUAL', termsAccepted: false },
    }, 201);
    const url = path + '/' + next.id;
    await api.send('POST', url + '/paid', { version: next.version }, 200);
    for (const status of ['SHIPPED', 'COMPLETED']) {
      const { version } = await api.send<{ version: number }>('GET', url);
      await api.send('POST', url + '/status', { status, version }, 200);
    }
    numbers.push(next.number);
  }
  for (const number of numbers) {
    await shop.goto(origin + '/konto/zamowienia/' + number);
    await shop.locator('[data-account-open=return]').click();
    const form = shop.locator('[data-shop-form=return]');
    await form.locator('[value=WITHDRAWAL]').check();
    await form.locator('[data-return-more]').first().click();
    await form.locator('[type=submit]').click();
    await expect(shop.locator('.sp-return + [data-shop-done]')).toBeVisible();
  }
}

// Opt-in visual regression using a single customer and identical products across storefronts.
test('Motywy: zdjęcia w kasie, potwierdzeniu, historii, zwrotach i ocenach', async ({ browser, page }, info) => {
  const themes = process.env['E2E_ORDER_THEMES']?.split(',') ?? [];
  test.skip(!themes.length, 'Set E2E_ORDER_THEMES to a comma-separated list of theme codes');
  test.setTimeout(150000 + themes.length * 120000);
  const shop = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  try {
    const purchase = await completedPurchase(page, shop, 'gallery');
    await seedReturns(page, shop, purchase);
    const api = new PanelApi(page.request);
    const base = '/tenants/' + purchase.tenant + '/theme';
    for (const code of themes) {
      await test.step(code, async () => {
        const { state } = await api.send<{ state: { version: number } }>('GET', base);
        await api.send('PUT', base, { code, version: state.version });
        await api.send('POST', base + '/publish', {});
        const theme = code.toLowerCase();
        async function capture(name: string, selector: string, count: number) {
          const label = theme + '/' + name;
          await expect(shop.locator('link[href^="/_t/' + theme + '/"][href$="/styles.css"]')).toHaveCount(1);
          const photos = shop.locator(selector);
          await expect(photos).toHaveCount(count);
          const sources = await photos.evaluateAll(async (nodes: HTMLImageElement[]) => {
            await Promise.all(nodes.map(img => { img.loading = 'eager'; return img.decode(); }));
            return nodes.map(img => img.src);
          });
          if (count === 2) expect(new Set(sources).size).toBe(2);
          for (const width of [320, 360, 375, 430, 768, 820, 1024, 1280, 1366, 1440, 1536, 1920, 390]) {
            await shop.setViewportSize({ width, height: 844 });
            const fits = await photos.evaluateAll(nodes => {
              window.scrollTo(0, 0);
              return document.documentElement.scrollWidth <= innerWidth && nodes.every(img => {
                const r = img.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth;
              });
            });
            expect.soft(fits, label + ' ' + width).toBeTruthy();
            if ([390, 1440].includes(width)) {
              await shop.screenshot({ path: info.outputPath(label + '-' + width + '.jpg'), fullPage: true, quality: 62, animations: 'disabled' });
            }
          }
        }
        await shop.goto(purchase.origin + '/zamowienie');
        await capture('kasa', '.sp-co-thumb img', 2);
        await shop.goto(purchase.origin + '/zamowienie/potwierdzenie');
        await capture('potwierdzenie', '.sp-ord-lines img', 2);
        await shop.goto(purchase.origin + '/konto/zamowienia/' + purchase.order.number);
        await capture('konto', '.sp-ord-lines img', 2);
        for (const [tab, selector] of [['zwroty', '.sp-case-photo'], ['opinie', '.sp-account-task .shop-review-photo']]) {
          await shop.goto(purchase.origin + '/konto?zakladka=' + tab);
          await capture(tab, selector, 6);
          await shop.locator('.sp-history-pages').first().getByText('Starsze →').click();
          await capture(tab + '-starsze', selector, tab === 'opinie' ? 2 : 1);
        }
        console.log('Checked', code);
      });
    }
  } finally {
    await shop.close();
  }
});

test('AutoMoto wymaga logowania do Ulubionych, a koszyk udostępnia gościom', async ({ page, browser }) => {
  const { origin } = await publishAutoMoto(page);
  const shop = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  try {
    await shop.goto(origin + '/ulubione');
    await expect(shop).toHaveURL(origin + '/konto/logowanie?powrot=%2Fulubione');
    await expect(shop.locator('[data-shop-form="login"]')).toBeVisible();
    await shop.goto(origin + '/koszyk');
    await expect(shop).toHaveURL(origin + '/koszyk');
    await expect(shop.locator('.buy-page .buy-empty')).toBeVisible();
  } finally {
    await shop.close();
  }
});
