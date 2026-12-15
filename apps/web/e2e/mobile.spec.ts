import { expect, test } from '@playwright/test';

test('Mobil: Filter öffnen als Bottom-Sheet, Tab-Leiste sichtbar', async ({ page }) => {
  await page.goto('/suche?q=hoodie');
  await page.getByRole('button', { name: /^Filter/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Filter' });
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(page.locator('.tabbar')).toBeVisible();
});
