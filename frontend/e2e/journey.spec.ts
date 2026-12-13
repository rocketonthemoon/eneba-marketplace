// The buyer journey end to end (specification/ci.md §3, specs.md §7):
// sign in → browse → product → cart → checkout (mock payment) → reveal key.
// global-setup.ts starts Postgres, the API and the seed.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { BUYER } from './global-setup';

// Cover images point at a host that doesn't exist (R2 comes with roadmap PR 19b).
const COVER = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#4618AC"/><stop offset="1" stop-color="#F2A93B"/></linearGradient></defs>
  <rect width="300" height="400" fill="url(#g)"/></svg>`;

/** Saves a screenshot when E2E_SCREENSHOT_DIR is set (for the PR changelog). */
async function snap(page: Page, name: string): Promise<void> {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${name}.png`) });
}

async function verifyOrderAndRevealKey(page: Page): Promise<void> {
  await page.goto('/en/orders');
  const order = page.getByTestId('order-card').first();
  await expect(order.getByTestId('status-badge')).toHaveText('Completed');
  await order.getByRole('button', { expanded: false }).click();
  await order.getByRole('link', { name: 'View in Keys library' }).click();
  await expect(page).toHaveURL(/\/en\/keys$/);
  const entry = page.getByTestId('library-entry').first();
  await entry.getByRole('button', { name: 'Reveal Key' }).click();
  const code = entry.getByTestId('key-code');
  await expect(code).toHaveCount(1);
  await expect(code).not.toBeEmpty();
  await snap(page, '08-key-revealed');
}

test('a buyer signs in, buys a game with the mock payment and reveals the key', async ({ page, context }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  // Printed to the job log, so a CI failure can be read without the uploaded report.
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(`[browser console] ${m.text()} (${m.location().url})`);
  });
  page.on('requestfailed', (r) => {
    const why = r.failure()?.errorText;
    if (why !== 'net::ERR_ABORTED') console.log(`[request failed] ${r.method()} ${r.url()}: ${why}`); // aborts are navigations
  });
  page.on('response', (r) => {
    if (r.status() >= 400) console.log(`[response ${r.status()}] ${r.request().method()} ${r.url()}`);
  });
  await context.route('https://covers.example.invalid/**', (r) =>
    r.fulfill({ status: 200, contentType: 'image/svg+xml', body: COVER }),
  );

  await test.step('sign-in sends the buyer to Google with state and nonce', async () => {
    // Playwright doesn't route the request a redirect leads to, so the test
    // routes our own /api/auth/google call: the real API answers it, the test
    // reads the redirect, and the browser gets a stand-in page. Google is never contacted.
    let googleUrl: URL | undefined;
    let setsStateCookie = false;
    await context.route('**/api/auth/google?*', async (r) => {
      const res = await r.fetch({ maxRedirects: 0 });
      expect(res.status()).toBe(302);
      googleUrl = new URL(res.headers()['location']);
      setsStateCookie = /^__Host-oauth=/m.test(res.headers()['set-cookie'] ?? '');
      await r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Google (stand-in)</h1>' });
    });
    await page.goto('/en/login');
    await snap(page, '01-login');
    await page.getByRole('button', { name: /Continue with Google/ }).click();
    await page.getByRole('heading', { name: 'Google (stand-in)' }).waitFor();
    expect(googleUrl?.searchParams.get('client_id')).toBe('e2e-client-id');
    expect(googleUrl?.searchParams.get('redirect_uri')).toBe('http://localhost:5173/api/auth/google/callback');
    expect(googleUrl?.searchParams.get('state')).toBeTruthy();
    expect(googleUrl?.searchParams.get('nonce')).toBeTruthy();
    expect(`${googleUrl?.origin}${googleUrl?.pathname}`).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(setsStateCookie, 'the API sets the signed state cookie').toBe(true);
  });

  await test.step('signed in', async () => {
    // Google's half runs server to server; global-setup made the session the callback would.
    const session = process.env.E2E_SESSION;
    expect(session, 'global-setup sets E2E_SESSION').toBeTruthy();
    await context.addCookies([
      { name: '__Host-session', value: session!, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' },
    ]);
    const me = await page.request.get('/api/auth/me');
    expect(me.status()).toBe(200);
    expect((await me.json()).user.email).toBe(BUYER.email);
    await page.goto('/en');
    await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible();
  });

  await test.step('browse the store and open a product', async () => {
    await page.goto('/en/store?type=game');
    const card = page.locator('.eneba-card', { hasText: 'Cyberpunk 2077' }).first();
    await card.waitFor();
    await snap(page, '02-store');
    await card.click();
    await expect(page).toHaveURL(/\/en\/product\/cyberpunk-2077$/);
    await page.getByRole('button', { name: 'Add to cart' }).first().waitFor();
    await snap(page, '03-product');
  });

  await test.step('add to cart and go to checkout', async () => {
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    await page.goto('/en/cart');
    await expect(page.getByTestId('cart-line')).toHaveCount(1);
    await snap(page, '04-cart');
    await page.getByRole('button', { name: 'Proceed to checkout' }).click();
    await expect(page).toHaveURL(/\/en\/checkout$/);
  });

  await test.step('pay on the mock payment page', async () => {
    const pay = page.getByRole('button', { name: /Pay now/ });
    await expect(pay).toBeDisabled(); // the withdrawal waiver comes first
    await page.getByTestId('waiver').check();
    await snap(page, '05-checkout');
    await pay.click();
    await page.waitForURL(/\/api\/dev\/mock-checkout\//);
    await page.getByRole('heading', { name: 'Test payment' }).waitFor();
    await snap(page, '06-mock-payment');
    await page.getByRole('button', { name: /^Pay / }).click();
    await page.waitForURL(/\/en\/orders\/.+\/confirmation/);
    await expect(page.locator('[data-testid=confirmation][data-view=success]')).toBeVisible({ timeout: 15_000 });
    await snap(page, '07-confirmation');
  });

  await test.step('verify order status and reveal key in keys library', async () => {
    await verifyOrderAndRevealKey(page);
  });

  expect(pageErrors).toEqual([]);
});
