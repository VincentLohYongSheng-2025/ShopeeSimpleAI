import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import type { Page } from 'playwright';

const baseURL = process.env.TEST_URL ?? 'http://127.0.0.1:4173';
const output = process.env.TEST_SCREENSHOTS;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH }
  : process.platform === 'darwin' ? { channel: 'chrome' } : {});
const errors: string[] = [];
const watch = (page: Page) => page.on('pageerror', error => errors.push(error.message));
const hasText = async (page: Page, text: string) => { await page.getByText(text, { exact: true }).first().waitFor(); };
const headerSearch = (page: Page) => page.getByRole('searchbox', { name: 'Search ShopSimple' });
async function capture(page: Page, name: string) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: join(output, name + '.png'), fullPage: true });
}
async function noOverflow(page: Page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'The viewport must not horizontally overflow');
}
async function checkout(page: Page) {
  await page.getByRole('link', { name: 'Continue to checkout' }).click();
  await page.getByRole('button', { name: 'Continue to delivery' }).click();
  await page.getByRole('button', { name: 'Continue to payment' }).click();
  await page.getByRole('radio', { name: 'Demo card', exact: false }).check();
  await page.getByRole('button', { name: 'Continue to confirmation' }).click();
  await page.getByRole('button', { name: 'Place demo order' }).waitFor();
  if (page.viewportSize()?.width === 390) await page.locator('.confirm-total').waitFor();
  await capture(page, page.viewportSize()?.width === 390 ? 'mobile-checkout' : 'checkout');
  await page.getByRole('button', { name: 'Place demo order' }).click();
  await page.getByRole('heading', { name: 'Demo order placed' }).waitFor();
}

try {
  const desktop = await browser.newPage({ baseURL, viewport: { width: 1440, height: 1000 } });
  watch(desktop);
  await desktop.goto('/');
  await desktop.getByRole('heading', { name: 'Featured products' }).waitFor();
  await desktop.locator('.product-card').first().waitFor();
  await desktop.evaluate(() => document.fonts.ready);
  await capture(desktop, 'home');
  await noOverflow(desktop);
  const images = await desktop.locator('main img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0));
  assert.equal(images, true, 'Storefront photos must load');
  await desktop.getByRole('button', { name: 'Headphones under RM100' }).click();
  await desktop.getByRole('heading', { name: 'Your shopping matches' }).waitFor();
  await desktop.locator('.match-card').nth(2).waitFor();
  assert.equal(await desktop.locator('.match-card').count(), 3);
  const matchPhotos = await desktop.locator('.match-card img').evaluateAll(images => images.map(image => image.getAttribute('src')));
  assert.equal(new Set(matchPhotos).size, 3);
  assert.deepEqual(await desktop.locator('.match-card .product-price').allTextContents(), ['RM89.00', 'RM59.00', 'RM99.00']);
  await capture(desktop, 'matches');
  await desktop.locator('.match-card').nth(0).getByRole('button', { name: 'Compare' }).click();
  await desktop.locator('.match-card').nth(1).getByRole('button', { name: 'Compare' }).click();
  await desktop.getByRole('link', { name: 'Compare', exact: true }).click();
  await desktop.getByRole('table').waitFor();
  await desktop.getByRole('rowheader', { name: 'Battery life' }).waitFor();
  await desktop.getByRole('link', { name: 'StudySound H20 Wireless Headphones' }).click();
  await hasText(desktop, 'RM84.00');
  await desktop.getByRole('button', { name: 'Cloud grey' }).click();
  await hasText(desktop, 'RM89.00');
  await desktop.getByRole('button', { name: 'Charcoal' }).click();
  await hasText(desktop, 'RM84.00');
  await capture(desktop, 'trueprice');
  await desktop.getByRole('button', { name: 'Add to cart' }).click();
  await desktop.getByRole('status').filter({ hasText: 'added to your cart' }).waitFor();
  await desktop.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: /Cart/ }).click();
  await hasText(desktop, 'RM84.00');
  await checkout(desktop);
  const orderUrl = desktop.url().replace('/confirmation', '');
  await headerSearch(desktop).fill('Where is my parcel?');
  await headerSearch(desktop).press('Enter');
  await desktop.getByRole('heading', { name: 'Track order' }).waitFor();
  assert.equal(desktop.url(), orderUrl);
  await desktop.getByRole('button', { name: 'Cancel demo order' }).click();
  await desktop.getByRole('button', { name: 'Confirm cancellation' }).click();
  await hasText(desktop, 'This demo order was cancelled.');
  const analytics = await (await desktop.request.get('/api/analytics')).json() as { name: string; interactions: number }[];
  assert.ok(analytics.some(event => event.name === 'checkout_completed'));
  assert.ok(analytics.some(event => event.name === 'task_completed' && event.interactions > 0));

  const mobile = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  watch(mobile);
  await mobile.goto('/');
  await mobile.locator('.product-card').first().waitFor();
  await mobile.evaluate(() => document.fonts.ready);
  await capture(mobile, 'mobile');
  await noOverflow(mobile);
  await mobile.getByRole('link', { name: /Fashion & footwear/ }).click();
  await mobile.getByRole('link', { name: 'Stride Everyday Running Shoes' }).click();
  await mobile.getByRole('button', { name: 'EU 40' }).click();
  await mobile.getByRole('button', { name: 'Add to cart' }).click();
  await mobile.getByRole('status').filter({ hasText: 'added to your cart' }).waitFor();
  await mobile.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: /Cart/ }).click();
  await mobile.getByRole('button', { name: 'Increase quantity' }).click();
  await hasText(mobile, 'RM158.00');
  await noOverflow(mobile);
  await checkout(mobile);
  await noOverflow(mobile);
  await mobile.reload();
  await mobile.getByRole('heading', { name: 'Demo order placed' }).waitFor();
  await mobile.goto(orderUrl);
  await mobile.getByRole('alert').filter({ hasText: 'We could not find this order in your account.' }).waitFor();
  await headerSearch(mobile).fill('Saya nak beli kasut bawah RM80');
  await headerSearch(mobile).press('Enter');
  await mobile.getByRole('heading', { name: 'Your shopping matches' }).waitFor();
  await hasText(mobile, 'Up to RM80.00');
  await mobile.getByRole('link', { name: 'Stride Everyday Running Shoes' }).waitFor();
  await headerSearch(mobile).fill('Find me something below RM100');
  await headerSearch(mobile).press('Enter');
  await hasText(mobile, 'What kind of product are you looking for?');
  await headerSearch(mobile).fill('wireless headphones');
  await headerSearch(mobile).press('Enter');
  await mobile.getByRole('link', { name: 'StudySound H20 Wireless Headphones' }).waitFor();
  await noOverflow(mobile);
  assert.deepEqual(errors, []);
  console.log('Passed desktop guided shopping and mobile conventional checkout, plus tracking, cancellation, data isolation, analytics and bilingual search.');
} finally { await browser.close(); }
