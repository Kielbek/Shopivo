import { expect, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

/** A saved view of the orders list: filters under a name, opened later with one click, renamed and removed. */
test('zapisany widok listy zamówień', async ({ page }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api);

  await page.goto(`/sklep/${store.tenant}/zamowienia`);
  const views = page.getByRole('group', { name: 'Zapisane widoki' });
  await expect(views).toHaveCount(0); // nothing to show without views or filters

  await page.getByRole('tab', { name: 'Nowe' }).click();
  await page.getByRole('button', { name: /^Filtry/ }).click();
  await page.getByRole('combobox', { name: 'Metoda płatności' }).click();
  await page.getByRole('option', { name: 'Za pobraniem' }).click();
  await views.getByRole('button', { name: 'Zapisz widok' }).click();
  const dialog = page.getByRole('dialog', { name: 'Zapisz widok' });
  await dialog.getByLabel('Nazwa').fill('Pobranie do wysłania');
  await dialog.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByText('Zapisano widok „Pobranie do wysłania”.')).toBeVisible();
  await expect(views.getByRole('button', { name: 'Pobranie do wysłania', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Later: the list opens without filters, one click brings them back
  await page.reload();
  const view = views.getByRole('button', { name: 'Pobranie do wysłania', exact: true });
  await expect(view).toHaveAttribute('aria-pressed', 'false');
  await view.click();
  await expect(view).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('tab', { name: 'Nowe' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('span:text-is("Za pobraniem"):visible')).toHaveCount(1);

  // A changed filter can be saved back into the view
  await page.getByRole('tab', { name: 'W realizacji' }).click();
  await views.getByRole('button', { name: 'Zapisz zmiany w widoku „Pobranie do wysłania”' }).click();
  await expect(page.getByText('Zapisano zmiany w widoku „Pobranie do wysłania”.')).toBeVisible();
  await expect(view).toHaveAttribute('aria-pressed', 'true');

  // Rename and remove
  await views.getByRole('button', { name: 'Opcje widoku Pobranie do wysłania' }).click();
  await page.getByRole('menuitem', { name: 'Zmień nazwę' }).click();
  const rename = page.getByRole('dialog', { name: 'Zmień nazwę widoku' });
  await rename.getByLabel('Nazwa').fill('Pobranie');
  await rename.getByRole('button', { name: 'Zapisz' }).click();
  await expect(views.getByRole('button', { name: 'Pobranie', exact: true })).toBeVisible();
  await views.getByRole('button', { name: 'Opcje widoku Pobranie', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Usuń widok' }).click();
  await expect(page.getByText('Usunięto widok „Pobranie”.')).toBeVisible();
  await expect(views.getByRole('button', { name: 'Pobranie', exact: true })).toHaveCount(0);
});
