import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('Startseite zeigt Drops, Katalog, Deals und Marken', async ({ page }) => {
  await page.goto('/');
  for (const h of ['Drops diese Woche', 'Neu im Katalog', 'Hot Deals']) await expect(page.getByRole('heading', { name: h })).toBeVisible();
  await expect(page.getByRole('link', { name: /6PM/ }).first()).toBeVisible();
});

test('„six pm“ findet 6PM; Filterzustand steckt in der URL', async ({ page }) => {
  await page.goto('/suche?q=six%20pm');
  await expect(page.locator('.card .brand').first()).toHaveText('6PM');
  await page.getByLabel('Sortierung').selectOption('price_asc');
  await expect(page).toHaveURL(/sort=price_asc/);
  const url = page.url();
  await page.goto(url);
  await expect(page.getByLabel('Sortierung')).toHaveValue('price_asc');
});

test('NOFS Tracksuit schwarz: Marke erkannt, ähnliche Pieces klar gekennzeichnet', async ({ page }) => {
  await page.goto('/suche?q=NOFS%20Tracksuit%20schwarz');
  await expect(page.getByText(/ähnliche|Ähnliche/).first()).toBeVisible();
  await page.goto('/marken/nofs');
  await expect(page.getByRole('heading', { level: 1, name: 'NOFS' })).toBeVisible();
  await expect(page.locator('a[href="https://www.instagram.com/noneofus/"]').first()).toBeVisible();
});

test('Deals filtern, Produkt öffnen, Shop-Link extern', async ({ page }) => {
  await page.goto('/deals');
  const first = page.locator('.card .brand').first();
  const brand = await first.textContent();
  await page.locator('.filter-panel').getByRole('button', { name: new RegExp(`^${brand}`) }).first().click();
  await expect(page).toHaveURL(/brand=/);
  await page.locator('a.card').first().click();
  await expect(page).toHaveURL(/\/produkt\//);
  const shop = page.getByRole('link', { name: /Zum Shop/ }).first();
  await expect(shop).toHaveAttribute('target', '_blank');
  await expect(shop).toHaveAttribute('rel', /noopener/);
  await expect(page.getByText(/Stand|geprüft|aktualisiert/i).first()).toBeVisible();
});

test('6PM-Drop: Marke folgen und Erinnerung setzen bleibt gespeichert', async ({ page }) => {
  await login(page, 'fan@dropindex.local', '/marken/6pm');
  const stateLoaded = () => page.waitForResponse((r) => r.url().includes('/api/v1/me/state'));
  await Promise.all([stateLoaded(), page.goto('/marken/6pm')]);
  const follow = page.getByRole('button', { name: /6PM (nicht mehr )?folgen/ });
  if ((await follow.getAttribute('aria-label'))?.includes('nicht mehr')) await follow.click();
  await page.getByRole('button', { name: '6PM folgen' }).click();
  await expect(page.getByRole('button', { name: '6PM nicht mehr folgen' })).toBeVisible();
  await Promise.all([stateLoaded(), page.goto('/kalender?range=upcoming')]);
  const remind = page.getByRole('button', { name: /^Erinnerung für .* setzen$/ }).first();
  const label = (await remind.getAttribute('aria-label'))!;
  await remind.click();
  await expect(page.getByRole('button', { name: label.replace('setzen', 'entfernen') })).toBeVisible();
  await Promise.all([stateLoaded(), page.reload()]);
  await expect(page.getByRole('button', { name: label.replace('setzen', 'entfernen') })).toBeVisible();
  await page.goto('/konto');
  await expect(page.getByRole('heading', { name: 'Drop-Erinnerungen' })).toBeVisible();
});

test('Tastatur: Skip-Link und sichtbarer Fokus', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Zum Inhalt springen' })).toBeFocused();
});

test('Bildsuche: Upload-Bereich und Statushinweis', async ({ page }) => {
  await page.goto('/suche/bild');
  await expect(page.getByRole('button', { name: 'Bild auswählen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mit Bild suchen' })).toBeDisabled();
});
