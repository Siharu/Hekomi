import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDataStore } from '../../server/lib/store.mjs';

const DATA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data');

describe('Self-owned Hekomi data store', () => {
  const store = createDataStore(DATA_DIR);

  it('loads a rich snapshot of anime, open-index anime, manga, and weekly airing slots', () => {
    expect(store.anime.length).toBeGreaterThan(200);
    expect(store.animeIndex.length).toBeGreaterThan(500);
    expect(store.manga.length).toBeGreaterThan(100);
    expect(store.airing.length).toBeGreaterThan(20);
    expect(store.meta.attribution.some((a) => a.name.includes('manami-project'))).toBe(true);
  });

  it('searches across both rich anime and the extended open-dataset index', () => {
    const res = store.queryCatalog({ type: 'anime', q: 'Frieren', limit: 10 });
    expect(res.total).toBeGreaterThan(0);
    expect(res.items[0].title.toLowerCase()).toContain('frieren');
  });

  it('filters manga catalog by genre and sorts by score', () => {
    const res = store.queryCatalog({ type: 'manga', genre: 'Action', sort: 'score', limit: 12 });
    expect(res.items.length).toBeGreaterThan(0);
    for (let i = 1; i < res.items.length; i++) {
      expect(res.items[i - 1].score || 0).toBeGreaterThanOrEqual(res.items[i].score || 0);
    }
  });

  it('builds complete home data with past/current/future seasons and 7-day calendar', () => {
    const home = store.getHomeData();
    expect(home.spotlight.length).toBeGreaterThan(0);
    expect(home.trendingAnime.length).toBeGreaterThan(0);
    expect(home.popularManga.length).toBeGreaterThan(0);
    expect(home.seasonal.past.items.length).toBeGreaterThan(0);
    expect(home.seasonal.current.items.length).toBeGreaterThan(0);
    expect(home.seasonal.future.items.length).toBeGreaterThan(0);

    const cal = store.getCalendarData();
    expect(cal.days).toHaveLength(7);
    expect(cal.timezone).toBe('Asia/Tokyo');
  });
});
