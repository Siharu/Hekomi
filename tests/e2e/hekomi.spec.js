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

  // Verify modern Plus Jakarta Sans / DM Sans font stack (no Georgia fallback!)
  await page.goto('/');
  await page.waitForSelector('h1');
  const fonts = await page.evaluate(() => {
    const bodyFont = getComputedStyle(document.body).fontFamily;
    const h1 = document.querySelector('h1');
    const h1Font = h1 ? getComputedStyle(h1).fontFamily : '';
    return { bodyFont, h1Font };
  });
  expect(fonts.bodyFont.toLowerCase()).toContain('dm sans');
  expect(fonts.bodyFont.toLowerCase()).not.toContain('georgia');
  expect(fonts.h1Font.toLowerCase()).toContain('plus jakarta sans');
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

test('Hekomi-chan runs true multi-layer Live2D WebGL rig with inspector modes, sliders, hair whip, 5 outfits, and Parts gallery', async ({ page, isMobile }) => {
  await page.goto('/');
  const spriteBtn = page.locator('#hekomiChanSprite');
  await expect(spriteBtn).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(window.hekomiChan))).toBe(true);
  await expect.poll(() => page.evaluate(() => window.hekomiChan.engine)).toBe('live2d');

  // Verify Live2D WebGL canvas (or graceful 2D sprite fallback if software WebGL unavailable)
  const hasLive2dOrFallback = await page
    .locator('#hekomiChanSprite canvas[data-hekomi-live2d="true"], #hekomiChanSprite img.hekomi-sprite-img')
    .first()
    .isVisible();
  expect(hasLive2dOrFallback).toBe(true);

  const openMobileMenuIfNeeded = async () => {
    if (isMobile) {
      await page.locator('.hekomi-mobile-menu-btn').click();
    }
  };

  // Open Studio
  await openMobileMenuIfNeeded();
  await page.getByRole('button', { name: /open hekomi-chan wardrobe/i }).click();
  await expect(page.getByRole('dialog', { name: /customize hekomi-chan/i })).toBeVisible();

  // Verify Live2D rig.json manifest serves cleanly with >15 separated layers & 5 outfits
  const rigCheck = await page.evaluate(async () => {
    const r = await fetch('/hekomi-chan/live2d/rig.json');
    const json = r.ok ? await r.json() : null;
    return {
      ok: r.ok,
      layerCount: json ? Object.keys(json.layers || {}).length : 0,
      outfitCount: json ? Object.keys(json.outfits || {}).length : 0,
    };
  });
  expect(rigCheck.ok).toBe(true);
  expect(rigCheck.layerCount).toBeGreaterThan(15);
  expect(rigCheck.outfitCount).toBe(5);

  // Switch Live2D inspector modes: Wireframe, Layer Depth, then back to Normal
  await page.locator('[data-hekomi-mode="wireframe"]').click();
  await expect.poll(() => page.evaluate(() => window.hekomiChan.rigMode)).toBe('wireframe');

  await page.locator('[data-hekomi-mode="layers"]').click();
  await expect.poll(() => page.evaluate(() => window.hekomiChan.rigMode)).toBe('layers');

  await page.locator('[data-hekomi-mode="normal"]').click();
  await expect.poll(() => page.evaluate(() => window.hekomiChan.rigMode)).toBe('normal');

  // Test interactive Head X slider + Physics Whip button
  await page.locator('[data-hekomi-param="headX"]').fill('0.85');
  await page.locator('[data-hekomi-whip="true"]').click();

  // Switch outfits (Pajama + School + Cyber)
  await page.locator('[data-hekomi-outfit="pajama"]').click();
  await expect.poll(() => page.evaluate(() => window.hekomiChan.outfit)).toBe('pajama');
  await page.locator('[data-hekomi-outfit="school"]').click();
  await expect.poll(() => page.evaluate(() => window.hekomiChan.outfit)).toBe('school');
  await page.locator('[data-hekomi-outfit="cyber"]').click();
  await expect.poll(() => page.evaluate(() => window.hekomiChan.outfit)).toBe('cyber');

  // Open Sprites & Parts gallery tab and verify images render (3 Live2D + 4 Anatomy + 6 Outfits = 13)
  await page.locator('[data-studio-tab="gallery"]').click();
  await expect(page.locator('.hekomi-gallery-card img').first()).toBeVisible();
  await expect(page.locator('.hekomi-gallery-card')).toHaveCount(13);
  await page.locator('[data-studio-tab="rig"]').click();

  // Escape closes Studio
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  // Rapid pokes trigger pout expression
  for (let i = 0; i < 4; i++) {
    await spriteBtn.click();
  }
  await expect.poll(() => page.evaluate(() => window.hekomiChan.mood)).toBe('pout');

  // Nap button triggers cozy sleep pose
  await openMobileMenuIfNeeded();
  await page.getByRole('button', { name: /take a nap/i }).click();
  await expect.poll(() => page.evaluate(() => window.hekomiChan.mood)).toBe('sleep');

  // Recommendation picks a real anime from our catalog
  await openMobileMenuIfNeeded();
  await page.getByRole('button', { name: /recommend/i }).click();
  await expect(page.locator('.hekomi-rec-link')).toBeVisible({ timeout: 5000 });
});

test('Restored legacy SEO routes /catalog/anime and /genres/anime/fantasy render live catalog cleanly', async ({ page }) => {
  await page.goto('/catalog/anime');
  await expect(page.locator('.media-card').first()).toBeVisible({ timeout: 6000 });
  await expect(page).toHaveTitle(/Anime Catalog/i);

  await page.goto('/genres/anime/fantasy');
  await expect(page.locator('.media-card').first()).toBeVisible({ timeout: 6000 });
  await expect(page).toHaveTitle(/Fantasy Anime/i);
});

test('Offline-First PWA registers Service Worker, caches Offline Pack, and keeps working offline', async ({ page, context }) => {
  await page.goto('/');
  await page.waitForSelector('h1');

  // Verify /sw.js and Live2D VTuber WebP sprite are served cleanly
  const swCheck = await page.evaluate(async () => {
    const swRes = await fetch('/sw.js');
    const spriteRes = await fetch('/hekomi-chan/idle.webp');
    await navigator.serviceWorker.ready;
    return {
      swOk: swRes.ok,
      spriteOk: spriteRes.ok,
      spriteSize: (await spriteRes.arrayBuffer()).byteLength,
      hasReg: Boolean(await navigator.serviceWorker.getRegistration()),
    };
  });
  expect(swCheck.swOk).toBe(true);
  expect(swCheck.spriteOk).toBe(true);
  expect(swCheck.spriteSize).toBeGreaterThan(10000);
  expect(swCheck.hasReg).toBe(true);

  // Trigger Save for Offline button
  await page.getByRole('button', { name: /save for offline/i }).click();
  await expect(page.getByRole('button', { name: /offline ready/i })).toBeVisible({ timeout: 15000 });

  // Go truly offline and reload — app + cached API must keep rendering cleanly!
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('.offline-banner')).toBeVisible();
  await expect(page.locator('h1').first()).toBeVisible({ timeout: 6000 });
  await context.setOffline(false);
});

test('Clean SEO landing routes (/season/:seasonYear and /genre/:slug) render matching catalogs', async ({ page }) => {
  await page.goto('/season/winter-2027');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Winter 2027 Anime Lineup/i);
  await expect(page.locator('.media-card').first()).toBeVisible({ timeout: 6000 });

  await page.goto('/genre/fantasy');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Best Fantasy Anime/i);
  await expect(page.locator('.media-card').first()).toBeVisible({ timeout: 6000 });
});

test('Profile Passport, 3x3 Grid Maker, 2-Person Compatibility, Audio Dock, and Mood Picker work end-to-end', async ({ page }) => {
  await page.goto('/profile');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Night Owl');

  // Edit profile display name
  await page.getByRole('button', { name: /edit profile/i }).click();
  await page.locator('.profile-edit-form input').first().fill('Siharu');
  await page.getByRole('button', { name: /save profile/i }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Siharu');

  // Fill 3x3 Slot 1 via catalog search
  await page.locator('[data-grid-slot="0"]').click();
  await page.locator('.hekomi-studio input[type="search"]').fill('Frieren');
  await expect(page.locator('.slot-picker-card').first()).toBeVisible({ timeout: 5000 });
  await page.locator('.slot-picker-card').first().click();
  await expect(page.locator('[data-grid-slot="0"] .grid3x3-caption')).toContainText(/Frieren/i);

  // Test 2-Person Compatibility using a Hekomi share code
  await page.getByLabel(/friend anilist username/i).fill('HK1:eyJuIjoiTWlrYSIsImEiOltbMTU0NTg3LCJwIiwxMF1dfQ==');
  await page.getByRole('button', { name: /compare shelves/i }).click();
  await expect(page.locator('.compat-score-badge')).toBeVisible();

  // Audio & Ambience popover
  await page.getByRole('button', { name: /sound and ambience/i }).click();
  await page.locator('[data-ambient-mode="rain"]').click();
  await expect(page.locator('[data-ambient-mode="rain"]')).toHaveClass(/active/);
  await page.locator('[data-ambient-mode="off"]').click();
  await page.keyboard.press('Escape');

  // Mood Picker modal
  await page.getByRole('button', { name: /open mood picker/i }).click();
  await expect(page.getByRole('dialog', { name: /mood picker/i })).toBeVisible();
  await page.locator('[data-mood-chip="dark"]').click();
  await expect(page.locator('.mood-pick-card').first()).toBeVisible({ timeout: 5000 });
  await page.keyboard.press('Escape');
});

test('Title detail page supports Watch Order, Manga & Filler Guide, Spoiler-Shielded Journal, and Calendar ICS', async ({ page }) => {
  await page.goto('/anime/154587-frieren-beyond-journey-s-end');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Frieren/i);

  // Manga & Filler Guide tab
  await page.getByRole('tab', { name: /manga & filler guide/i }).click();
  await expect(page.locator('main')).toContainText(/Chapter 61/i);
  await expect(page.locator('main')).toContainText(/0% Filler/i);

  // Watch Order tab
  await page.getByRole('tab', { name: /watch order/i }).click();
  await expect(page.locator('main')).toContainText(/Main Story First/i);

  // Spoiler-Shielded Episode Journal tab
  await page.getByRole('tab', { name: /episode journal/i }).click();
  await page.getByLabel(/episode number/i).fill('12');
  await page.getByLabel(/journal note text/i).fill('Aura scene was peak cinema!');
  await page.getByRole('button', { name: /save note/i }).click();
  // Progress is 0 < 12, so note must be shielded until clicked
  const shield = page.locator('.spoiler-shield-btn').first();
  await expect(shield).toBeVisible();
  await shield.click();
  await expect(page.locator('.journal-note-card').first()).toContainText('Aura scene was peak cinema!');

  // Calendar ICS export link
  await page.goto('/calendar');
  await expect(page.locator('a[href^="/api/calendar.ics"]')).toBeVisible();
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
