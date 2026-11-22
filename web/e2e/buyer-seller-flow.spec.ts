import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:4000/api/v1';

/** The API (and its MongoDB) may be unavailable in CI, so probes short-circuit the suite. */
async function isBackendUp(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/config`, {
      signal: AbortSignal.timeout(2000),
      headers: { accept: 'application/json' },
    });
    return res.ok;
  } catch {
    return false;
  }
}

test.beforeEach(async () => {
  test.skip(!(await isBackendUp()), 'backend API not reachable on :4000');
});

test('guest is redirected to login from a protected page', async ({ page }) => {
  await page.goto('/en/me');
  await expect(page).toHaveURL(/\/login/);
});

test('OTP login reaches the verify step', async ({ page }) => {
  await page.goto('/en/login');

  await page.getByLabel(/mobile number/i).fill('01711000001');
  await page.getByRole('button', { name: /send code/i }).click();

  await expect(page.getByPlaceholder('000000')).toBeVisible();
  await expect(page.getByText(/6-digit code/i)).toBeVisible();
});

test('public listing search page renders', async ({ page }) => {
  await page.goto('/en/search');

  await expect(page.getByRole('heading', { level: 1, name: /search/i })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: /keyword/i })).toBeVisible();
});
