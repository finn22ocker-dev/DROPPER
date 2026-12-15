import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('Marke reicht Anzeige ein, Admin gibt frei, Marke sieht Zahlungsschritt', async ({ browser }) => {
  const title = `E2E Deal ${Date.now().toString(36)}`;
  const brand = await (await browser.newContext()).newPage();
  await login(brand, 'brand-a@dropindex.local', '/brand');
  await brand.goto('/brand');
  await brand.getByRole('link', { name: 'Anzeige buchen' }).click();
  await brand.getByLabel('Gesponserter Deal').check();
  await brand.getByLabel('Titel').fill(title);
  await brand.getByRole('button', { name: 'Zur Prüfung einreichen' }).click();
  await expect(brand).toHaveURL(/\/brand\?b=/);
  const row = brand.getByRole('row', { name: new RegExp(title) });
  await expect(row).toContainText('In Prüfung');

  const admin = await (await browser.newContext()).newPage();
  await login(admin, 'admin@dropindex.local', '/admin');
  await admin.goto('/admin');
  await admin.getByRole('row', { name: new RegExp(title) }).getByRole('button', { name: 'Freigeben' }).click();
  await expect(admin.getByText('Kampagne freigegeben.')).toBeVisible();

  await brand.reload();
  await expect(row).toContainText('Freigegeben');
  await row.getByRole('button', { name: 'Jetzt bezahlen' }).click();
  // Ohne STRIPE_SECRET_KEY erscheint ein klarer Hinweis; mit Testschlüssel geht es zu Stripe Checkout.
  await expect.poll(async () => brand.url().startsWith('https://checkout.stripe.com')
    || await brand.getByText(/Zahlungen sind noch nicht eingerichtet/).isVisible(), { timeout: 20_000 }).toBe(true);
});
