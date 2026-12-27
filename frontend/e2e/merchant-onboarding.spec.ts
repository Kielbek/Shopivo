import { expect, test } from '@playwright/test';
import { linkFromEmail, uniqueEmail } from './support/mailpit';

const PASSWORD = 'E2e-Bezpieczne-Haslo-2026';

test('nowy sprzedawca: rejestracja, potwierdzenie e-maila, sklep, pierwszy produkt', async ({ page }) => {
  const email = uniqueEmail('sprzedawca');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // Registration
  await page.goto('/rejestracja');
  await page.locator('#firstName').fill('Anna');
  await page.locator('#lastName').fill('Testowa');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('input[formcontrolname="acceptTerms"]').check();
  // Earlier tests of a full run register from the same IP (5 per minute, as in production): when the form gets the
  // limit, wait the time the server names and submit once more, like a person would.
  const register = page.waitForResponse((r) => r.url().endsWith('/api/v1/auth/register'));
  await page.getByRole('button', { name: 'Utwórz konto' }).click();
  const first = await register;
  if (first.status() === 429) {
    const wait = ((await first.json()) as { retryAfterSeconds?: number }).retryAfterSeconds ?? 60;
    await page.waitForTimeout((Math.min(wait, 70) + 1) * 1000);
    await page.getByRole('button', { name: 'Utwórz konto' }).click();
  }
  await expect(page.getByText(email)).toBeVisible();

  // The link from the e-mail (Mailpit) confirms the address
  const link = await linkFromEmail(email, 'Potwierdź adres e-mail', 'weryfikacja-email');
  await page.goto(new URL(link).pathname + new URL(link).search);
  await expect(page.getByText(/potwierdzon/i).first()).toBeVisible();

  // Sign in
  await page.goto('/logowanie');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await page.waitForURL(/\/(nowy-sklep|sklepy|sklep\/)/);

  // Store wizard: name → industry (skipped) → template (skipped) → company (later) → order e-mail
  if (!page.url().includes('/nowy-sklep')) await page.goto('/nowy-sklep');
  await page.locator('#name').fill(`Pracownia E2E ${Date.now() % 100000}`);
  await expect(page.locator('#slug-hint')).toContainText('Adres jest wolny');
  await page.getByRole('button', { name: 'Dalej' }).click();
  await page.getByRole('button', { name: 'Pomiń' }).click();
  await expect(page.getByRole('heading', { name: 'Wybierz wygląd sklepu' })).toBeVisible();
  await page.getByRole('button', { name: 'Pomiń' }).click();
  await page.getByRole('button', { name: 'Uzupełnię później' }).click();
  await page.locator('#orderEmail').fill(email);
  await page.getByRole('button', { name: 'Utwórz sklep' }).click();
  await page.waitForURL(/\/sklep\/[0-9a-f-]{36}/, { timeout: 30_000 });
  const tenant = page.url().match(/\/sklep\/([0-9a-f-]{36})/)![1];

  // First product
  await page.goto(`/sklep/${tenant}/produkty/nowy`);
  await page.locator('#p-name').fill('Kubek ceramiczny 350 ml');
  await page.locator('#v0-price').fill('59,90');
  // No photo yet: publishing asks for confirmation first
  await page.getByRole('button', { name: 'Opublikuj', exact: true }).click();
  await page.getByRole('button', { name: 'Opublikuj mimo to' }).click();
  await page.waitForURL(new RegExp(`/sklep/${tenant}/produkty/[0-9a-f-]{36}`));
  await page.goto(`/sklep/${tenant}/produkty`);
  await expect(page.getByText('Kubek ceramiczny 350 ml')).toBeVisible();
  await expect(page.getByText('59,90 zł').first()).toBeVisible();

  // Account: a copy of personal data downloads as JSON (Konto → Prywatność)
  await page.goto('/konto');
  await page.getByRole('link', { name: 'Prywatność' }).click();
  await expect(page).toHaveURL(/\/konto\/dane$/);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Pobierz', exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('sklepoo-moje-dane.json');

  expect(errors).toEqual([]);
});

test('logowanie złym hasłem pokazuje błąd i nie wpuszcza do panelu', async ({ page }) => {
  await page.goto('/logowanie');
  await page.locator('#email').fill(uniqueEmail('nieznany'));
  await page.locator('#password').fill('Zle-Haslo-123456');
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page).toHaveURL(/\/logowanie/);
});
