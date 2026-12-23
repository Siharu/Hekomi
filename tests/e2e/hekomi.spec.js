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
  await page.waitForSelector('h1');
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
  const card0 = page.locator('.media-card').nth(0);
  const card1 = page.locator('.media-card').nth(1);
  const add0 = card0.locator('.media-quick-add');
  const add1 = card1.locator('.media-quick-add');
  await card0.scrollIntoViewIfNeeded();
  await card0.hover();
  await add0.click();
  await expect(add0).toHaveClass(/in-list/);
  await card1.scrollIntoViewIfNeeded();
  await card1.hover();
  await add1.click();
  await expect(add1).toHaveClass(/in-list/);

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

test('Home seasonal switcher toggles Past, Current, and Future anime seasons', async ({ page }) => {
  await page.goto('/');
  const pastTab = page.getByRole('tab', { name: /^Past/i });
  const futureTab = page.getByRole('tab', { name: /^Future/i });
  await expect(pastTab).toBeVisible();
  await pastTab.click();
  await expect(page.locator('#seasonalHeading')).toContainText(/Last season/i);
  await futureTab.click();
  await expect(page.locator('#seasonalHeading')).toContainText(/Upcoming next season/i);
});

test('2D VTuber Hekomi-chan renders illustrated WebP sprite, switches outfits in Studio, and reacts', async ({ page }) => {
  await page.goto('/');
  const spriteBtn = page.locator('#hekomiChanSprite');
  const spriteImg = page.locator('#hekomiChanSprite img.hekomi-sprite-img');
  await expect(spriteBtn).toBeVisible();
  await expect(spriteImg).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(window.hekomiChan))).toBe(true);

  // Ensure the transparent WebP VTuber illustration actually loaded with real dimensions
  const loaded = await spriteImg.evaluate((img) => ({
    complete: img.complete,
    w: img.naturalWidth,
    h: img.naturalHeight,
    src: img.getAttribute('src'),
  }));
  expect(loaded.complete).toBe(true);
  expect(loaded.w).toBeGreaterThan(150);
  expect(loaded.h).toBeGreaterThan(250);
  expect(loaded.src).toContain('/hekomi-chan/');

  // Open 2D VTuber Wardrobe Studio and switch outfit + size
  await page.getByRole('button', { name: /open hekomi-chan wardrobe/i }).click();
  await expect(page.getByRole('dialog', { name: /customize hekomi-chan/i })).toBeVisible();

  await page.locator('[data-hekomi-outfit="school"]').click();
  await expect.poll(() => page.evaluate(() => window.hekomiChan.outfit)).toBe('school');
  await expect(spriteImg).toHaveAttribute('src', /\/hekomi-chan\/school\.webp$/);

  // Escape closes Studio
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  // Rapid pokes trigger pout expression
  for (let i = 0; i < 4; i++) {
    await spriteBtn.click();
  }
  await expect.poll(() => page.evaluate(() => window.hekomiChan.mood)).toBe('pout');

  // Nap button triggers cozy sleep pose
  await page.getByRole('button', { name: /take a nap/i }).click();
  await expect.poll(() => page.evaluate(() => window.hekomiChan.mood)).toBe('sleep');
  await expect(spriteImg).toHaveAttribute('src', /\/hekomi-chan\/sleep\.webp$/);

  // Recommendation picks a real anime from our catalog
  await page.getByRole('button', { name: /recommend/i }).click();
  await expect(page.locator('.hekomi-rec-link')).toBeVisible({ timeout: 5000 });
});

test('Clean SEO landing routes (/season/:seasonYear and /genre/:slug) render matching catalogs', async ({ page }) => {
  await page.goto('/season/winter-2027');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Winter 2027 Anime Lineup/i);
  await expect(page.locator('.media-card').first()).toBeVisible({ timeout: 6000 });

  await page.goto('/genre/fantasy');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Best Fantasy Anime/i);
  await expect(page.locator('.media-card').first()).toBeVisible({ timeout: 6000 });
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

  expect(layout.companionBottom).toBeLessThanOrEqual(layout.navTop + 4);
  expect(layout.docOverflow).toBeLessThanOrEqual(1);
});
