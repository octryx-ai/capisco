import { Page, expect } from '@playwright/test';

/**
 * Test user: a fresh installation's administrator (E2E_USER, default "admin") must replace the initial password
 * (E2E_INITIAL_PASSWORD, default "admin") at the first sign-in. The suite does that itself and then signs in with
 * E2E_ADMIN_PASSWORD (at least 12 characters; E2E_PASS is read as an alias).
 */
export const E2E_USER = process.env.E2E_USER || 'admin';
export const E2E_INITIAL_PASSWORD = process.env.E2E_INITIAL_PASSWORD || 'admin';
export const E2E_ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || process.env.E2E_PASS || '';

const userField = (page: Page) => page.locator('input[name="username"], input[type="text"]').first();
const passwordChangeForm = (page: Page) => page.locator('#pwc-current');

/** Submits the sign-in form; true when the app left the login page. */
async function signIn(page: Page, password: string): Promise<boolean> {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const user = userField(page);
  await user.waitFor({ timeout: 60_000 });
  await user.fill(E2E_USER);
  await page.locator('input[type="password"]').first().fill(password);
  await page.locator('button[type="submit"]').first().click();
  try {
    await expect
      .poll(async () => (await passwordChangeForm(page).count()) > 0 || !/\/login/.test(page.url()), { timeout: 15_000 })
      .toBe(true);
    return true;
  } catch {
    return false;
  }
}

/** Replaces the initial password on the forced change screen. */
async function changeInitialPassword(page: Page, current: string): Promise<void> {
  if (!E2E_ADMIN_PASSWORD || E2E_ADMIN_PASSWORD.length < 12) {
    throw new Error('The administrator must set a new password first: set E2E_ADMIN_PASSWORD (at least 12 characters).');
  }
  await passwordChangeForm(page).fill(current);
  await page.locator('#pwc-new').fill(E2E_ADMIN_PASSWORD);
  await page.locator('#pwc-confirm').fill(E2E_ADMIN_PASSWORD);
  await page.locator('button[type="submit"]').first().click();
  await expect(passwordChangeForm(page)).toHaveCount(0, { timeout: 30_000 });
}

/** Signs the test user in (handling the forced password change) and waits for the dashboard. */
export async function login(page: Page): Promise<void> {
  let used = '';
  for (const candidate of [E2E_ADMIN_PASSWORD, E2E_INITIAL_PASSWORD].filter(Boolean)) {
    if (await signIn(page, candidate)) { used = candidate; break; }
  }
  if (!used) throw new Error(`Sign-in as ${E2E_USER} failed with E2E_ADMIN_PASSWORD and E2E_INITIAL_PASSWORD.`);
  if (await passwordChangeForm(page).count()) await changeInitialPassword(page, used);
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/dashboard/, { timeout: 30_000 });
}
