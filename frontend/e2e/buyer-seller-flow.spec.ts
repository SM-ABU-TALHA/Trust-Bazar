import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';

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

async function loginWithOtp(page: Page) {
  const phone = `01711${String(Date.now()).slice(-6)}`;
  await page.goto('/en/login');
  await page.getByLabel(/mobile number/i).fill(phone);
  await page.getByRole('button', { name: /send code/i }).click();
  const codeInput = page.getByPlaceholder('000000');
  await expect(codeInput).toBeVisible();

  const outbox = await readFile(
    resolve(process.cwd(), '../backend/.dev-sms-outbox.jsonl'),
    'utf8',
  );
  const latestLine = outbox.trim().split(/\r?\n/).at(-1) ?? '';
  const latest = JSON.parse(latestLine) as { to: string; body: string };
  expect(latest.to).toBe(`+880${phone.slice(1)}`);
  const code = /code: (\d{6})/.exec(latest.body)?.[1];
  expect(code).toBeTruthy();

  await codeInput.fill(code!);
  await page.getByRole('button', { name: /verify/i }).click();
  await expect(page.getByRole('button', { name: /profile/i })).toBeVisible();
}

async function openSellerKycFromProfile(page: Page) {
  await page.getByRole('button', { name: /^profile$/i }).click();
  await page.getByRole('link', { name: /^profile$/i }).click();
  await expect(page).toHaveURL(/\/en\/me$/);
  await page.getByRole('link', { name: /become a seller/i }).click();
  await expect(page).toHaveURL(/\/en\/verify\/seller$/, { timeout: 30_000 });
}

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

test('OTP login hydrates the full profile without a render error', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await loginWithOtp(page);

  expect(pageErrors).toEqual([]);
});

test('seller KYC uploads three images and submits for review', async ({ page }) => {
  test.setTimeout(90_000);
  await loginWithOtp(page);
  await openSellerKycFromProfile(page);
  await expect(page.getByRole('heading', { name: 'Become a verified seller' })).toBeVisible();

  await page.getByLabel('Full name').fill('Rahim Uddin');
  await page.getByLabel('Phone number').fill('01712345678');
  await page.getByLabel('Email').fill('rahim@example.com');
  await page.getByLabel('Address').fill('House 12, Road 5, Dhanmondi, Dhaka');
  await page.getByLabel('NID number').fill('1990123456789');

  const pngBase64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 900;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    context.fillStyle = '#285a90';
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  const png = Buffer.from(pngBase64, 'base64');
  for (const kind of ['front', 'back', 'selfie']) {
    await page.locator(`#seller-kyc-${kind}`).setInputFiles({
      name: `${kind}.png`,
      mimeType: 'image/png',
      buffer: png,
    });
  }
  await expect(page.getByRole('button', { name: 'Remove', exact: true })).toHaveCount(3, {
    timeout: 30_000,
  });

  await page.getByRole('checkbox').check();
  const submitRequest = page.waitForRequest(
    (request) => request.url().endsWith('/kyc/seller') && request.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Submit for verification' }).click();
  expect((await submitRequest).postDataJSON()).toMatchObject({
    sellerName: 'Rahim Uddin',
    phone: '01712345678',
    email: 'rahim@example.com',
    address: 'House 12, Road 5, Dhanmondi, Dhaka',
    nidNumber: '1990123456789',
    consentVersion: 'v1',
  });
  await expect(page.getByRole('status').filter({ hasText: 'Verification in progress' })).toBeVisible({
    timeout: 15_000,
  });
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'Verification in progress' })).toBeVisible();
});

test('seller KYC renders with Bangla translations', async ({ page }) => {
  await loginWithOtp(page);
  await page.goto('/bn/verify/seller');

  await expect(page.getByRole('heading', { name: 'যাচাইকৃত বিক্রেতা হন' })).toBeVisible();
  await expect(page.getByText('এনআইডি সামনে', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('সেলফি', { exact: true }).first()).toBeVisible();
});

test('seller KYC shows rejection reason and allows a fresh retry', async ({ page }) => {
  await loginWithOtp(page);
  await page.route(`${API_BASE}/kyc/status`, (route) =>
    route.fulfill({
      json: {
        data: {
          roles: ['buyer'],
          submission: {
            id: '65f000000000000000000001',
            scope: 'seller',
            status: 'rejected',
            reasonCode: 'name_mismatch',
          },
        },
      },
    }),
  );

  await openSellerKycFromProfile(page);

  await expect(page.getByRole('alert').filter({ hasText: 'name_mismatch' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Submit for verification' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Submit for verification' })).toBeDisabled();
});

test('seller approval refreshes the session before loading the full profile', async ({ page }) => {
  await loginWithOtp(page);
  const calls: string[] = [];
  await page.route(`${API_BASE}/kyc/status`, (route) =>
    route.fulfill({
      json: {
        data: {
          roles: ['buyer'],
          submission: {
            id: '65f000000000000000000002',
            scope: 'seller',
            status: 'approved',
          },
        },
      },
    }),
  );
  await page.route(`${API_BASE}/auth/refresh`, async (route) => {
    calls.push('refresh');
    // Forward the real refresh so other header/API requests keep a valid token.
    const response = await route.fetch();
    await route.fulfill({ response });
  });
  await page.route(`${API_BASE}/me`, async (route) => {
    calls.push('me');
    await route.fulfill({
      json: {
        data: {
          id: '65f000000000000000000003',
          phone: '+8801700000000',
          roles: ['buyer', 'verifiedBuyer', 'seller'],
          profile: {
            displayName: 'Test Seller',
            photoMediaId: null,
            memberSince: '2026-01-01T00:00:00.000Z',
            sellerStats: { activeListings: 0, confirmedDeals: 0, disputes90d: 0 },
          },
          sellerPrefs: { showPhonePublic: true },
          notificationPrefs: { push: true, sms: true, digest: false, lang: 'en' },
          enforcement: { state: 'none' },
          deletion: null,
        },
      },
    });
  });

  await openSellerKycFromProfile(page);

  await expect(page.getByText('Seller verification approved. You can now publish listings.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Seller dashboard' })).toBeVisible();
  expect(calls).toEqual(['refresh', 'me']);
});

test('public listing search page renders', async ({ page }) => {
  await page.goto('/en/search');

  await expect(page.getByRole('heading', { level: 1, name: /search/i })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: /keyword/i })).toBeVisible();
});
