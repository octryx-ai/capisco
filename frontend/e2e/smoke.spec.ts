import { test, expect } from '@playwright/test';
import { login } from './adminLogin';

/**
 * Smoke suite: the core paths of the application against the local dev stack.
 * No test data setup - the tests check rendering and navigation, not
 * specific content.
 */

test.describe('Capisco smoke', () => {
  test.beforeEach(async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    (page as any).__pageErrors = pageErrors;
    await login(page);
  });

  test.afterEach(async ({ page }) => {
    const errors: string[] = (page as any).__pageErrors || [];
    expect(errors, `JS errors on the page: ${errors.join(' | ')}`).toHaveLength(0);
  });

  test('dashboard renders after login', async ({ page }) => {
    await expect(page.locator('body')).toContainText('Dashboard');
  });

  test('App Builder page list loads', async ({ page }) => {
    await page.goto('/appbuilder', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/App Builder|AppBuilder|Pages/i, {
      timeout: 30_000
    });
  });

  test('workflow overview loads', async ({ page }) => {
    await page.goto('/workflows', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/Workflow/i, { timeout: 30_000 });
  });

  test('audit log renders (ADMIN)', async ({ page }) => {
    await page.goto('/audit-log', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/Audit[- ]log/i, { timeout: 30_000 });
    await expect(page.locator('table')).toBeVisible({ timeout: 30_000 });
  });

  test('data source management loads', async ({ page }) => {
    await page.goto('/data-management/datasources', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/Data ?source/i, {
      timeout: 30_000
    });
  });

  test('menu management loads', async ({ page }) => {
    await page.goto('/menu-management', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/Menu/i, { timeout: 30_000 });
  });
});
