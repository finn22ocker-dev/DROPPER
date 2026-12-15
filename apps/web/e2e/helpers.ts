import { expect, type Page } from '@playwright/test';

export const PASSWORD = 'dropindex-dev-123';
export async function login(page: Page, email: string, next = '/') {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('E-Mail').fill(email);
  await page.getByLabel(/Passwort/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
