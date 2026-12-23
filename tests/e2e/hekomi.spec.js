import { expect, test } from '@playwright/test';

test('all primary and legacy routes load with zero JS errors and modern typography', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  for (const route of ['/', '/discover', '/calendar', '/library', '/anime', '/manga']) {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('main');
    await page.waitForTimeout(300);
  }

  expect(errors).toEqual([]);

  // Verify modern Bricolage Grotesque / Inter Tight font stack (no Georgia fallback!)
  await page.goto('/');
  const fonts = await page.evaluate(() => {
    const bodyFont = getComputedStyle(document.body).fontFamily;
    const h1 = document.querySelector('h1');
    const h1Font = h1 ? getComputedStyle(h1).fontFamily : '';
    return { bodyFont, h1Font };
  });
  expect(fonts.bodyFont.toLowerCase()).toContain('inter tight');
  expect(fonts.bodyFont.toLowerCase()).not.toContain('georgia');
  expect(fonts.h1Font.toLowerCase()).toContain('bricolage grotesque');
  expect(fonts.h1Font.toLowerCase()).not.toContain('georgia');
});

test('Discover searches Hekomi local index and opens a title page', async ({ page }) => {
  await page.goto('/discover');
  const search = page.getByLabel('Search catalog');
  await search.fill('Frieren');
  await expect(page.locator('.media-card').first()).toBeVisible({ timeout: 6000 });
  await expect(page.locator('.media-card-title').first()).toContainText(/Frieren/i);

  // Open title detail page
  await page.locator('.media-card-title').first().click();
  await expect(page).toHaveURL(/\/anime\/\d+/);
  await expect(page.locator('.detail-cover')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Frieren/i);
});

test('Library supports adding, sorting, incrementing progress, and Weebology stats', async ({ page }) => {
  await page.goto('/discover');
  await expect(page.locator('.media-card').first()).toBeVisible();
  // Quick add first two titles
  await page.locator('.media-quick-add').nth(0).click({ force: true });
  await page.locator('.media-quick-add').nth(1).click({ force: true });

  await page.goto('/library');
  await expect(page.locator('.library-row')).toHaveCount(2);

  // Increment episodes and verify sort dropdown works without crashing
  await page.locator('.library-row button:has-text("+1 ep")').first().click();
  await page.getByLabel('Sort shelf').selectOption('title');
  await expect(page.locator('.weebology-grid')).toContainText('1');
});

test('Weekly calendar displays Monday-first tabs and filters schedules', async ({ page }) => {
  await page.goto('/calendar');
  await expect(page.getByRole('tab')).toHaveCount(7);
  await expect(page.getByRole('tab').first()).toContainText('Mon');
  await page.getByRole('tab').nth(2).click();
  await expect(page.getByRole('tab').nth(2)).toHaveAttribute('aria-selected', 'true');
});

test('Theme switches smoothly between Midnight, Dawn, and Auto', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'midnight');
  await page.getByRole('button', { name: /switch theme/i }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dawn');
});

test('Hekomi-chan 2.0 renders anime chibi, changes outfits, pouts on rapid pokes, and recommends anime', async ({ page }) => {
  await page.goto('/');
  const canvas = page.locator('#hekomiChanCanvas');
  await expect(canvas).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(window.hekomiChan))).toBe(true);

  // Verify non-empty high-DPI rendering
  const drawn = await page.evaluate(() => {
    const c = document.getElementById('hekomiChanCanvas');
    const ctx = c.getContext('2d');
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let nonZero = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) nonZero++;
    return { w: c.width, h: c.height, nonZero };
  });
  expect(drawn.w).toBeGreaterThanOrEqual(200);
  expect(drawn.nonZero).toBeGreaterThan(2000);

  // Open wardrobe and switch outfit
  await page.getByRole('button', { name: /open hekomi-chan wardrobe/i }).click();
  await expect(page.getByRole('dialog', { name: /pick an anime look/i })).toBeVisible();
  await page.locator('[data-hekomi-outfit="school"]').click();
  await expect.poll(() => page.evaluate(() => window.hekomiChan.outfit)).toBe('school');

  // Escape closes wardrobe
  await page.getByRole('button', { name: /open hekomi-chan wardrobe/i }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  // Rapid pokes trigger anime pout
  for (let i = 0; i < 4; i++) {
    await canvas.click();
  }
  await expect.poll(() => page.evaluate(() => window.hekomiChan.state)).toBe('annoyed');

  // Recommendation button picks a real title from Hekomi's snapshot
  await page.getByRole('button', { name: /recommend/i }).click();
  await expect(page.locator('.hekomi-rec-link')).toBeVisible({ timeout: 5000 });
});

test('Mobile layout keeps Hekomi-chan clear of the bottom navigation bar', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile-only layout check');
  await page.goto('/');
  await expect(page.locator('.mobile-nav')).toBeVisible();
  await expect(page.locator('#hekomiCompanion')).toBeVisible();

  const layout = await page.evaluate(() => {
    const nav = document.querySelector('.mobile-nav').getBoundingClientRect();
    const companion = document.getElementById('hekomiCompanion').getBoundingClientRect();
    return { navTop: nav.top, companionBottom: companion.bottom, docOverflow: document.documentElement.scrollWidth - window.innerWidth };
  });

  expect(layout.companionBottom).toBeLessThanOrEqual(layout.navTop + 2);
  expect(layout.docOverflow).toBeLessThanOrEqual(1);
});
