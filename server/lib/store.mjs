import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_DATA_DIR = path.join(ROOT, 'data');

function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function normalizeQuery(q) {
  return String(q || '').toLowerCase().trim();
}

export function createDataStore(dataDir = DEFAULT_DATA_DIR) {
  const anime = readJsonSafe(path.join(dataDir, 'anime.json'), []);
  const animeIndex = readJsonSafe(path.join(dataDir, 'anime-index.json'), []);
  const manga = readJsonSafe(path.join(dataDir, 'manga.json'), []);
  const airing = readJsonSafe(path.join(dataDir, 'airing.json'), []);
  const meta = readJsonSafe(path.join(dataDir, 'meta.json'), {
    generatedAt: null,
    season: 'FALL',
    seasonYear: new Date().getUTCFullYear(),
    counts: { anime: anime.length, animeIndex: animeIndex.length, manga: manga.length, airing: airing.length },
    genres: { anime: [], manga: [] },
    attribution: [],
  });

  const animeById = new Map();
  const animeByMalId = new Map();
  for (const item of anime) {
    animeById.set(Number(item.id), { ...item, mediaType: 'anime', isRich: true });
    if (item.malId) animeByMalId.set(Number(item.malId), item);
  }

  const animeIndexById = new Map();
  for (const item of animeIndex) {
    if (!animeById.has(Number(item.id))) {
      animeIndexById.set(Number(item.id), {
        ...item,
        mediaType: 'anime',
        isRich: false,
        genres: item.tags || [],
        sources: ['manami-offline-db'],
      });
    }
  }

  const mangaById = new Map();
  for (const item of manga) {
    mangaById.set(String(item.id), { ...item, mediaType: 'manga', isRich: true });
  }

  const allSearchableAnime = [
    ...anime.map((a) => ({ ...a, mediaType: 'anime', isRich: true })),
    ...animeIndex.filter((a) => !animeById.has(Number(a.id))).map((a) => ({
      ...a,
      mediaType: 'anime',
      isRich: false,
      genres: a.tags || [],
    })),
  ];

  function matchesText(item, q) {
    if (!q) return true;
    const hay = [
      item.title,
      item.titleRomaji,
      item.titleNative,
      ...(item.synonyms || []),
      ...(item.studios || []),
      item.author,
      ...(item.genres || []),
      ...(item.tags || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return q.split(/\s+/).every((tok) => hay.includes(tok));
  }

  function getAnimeById(id) {
    const num = Number(id);
    if (!Number.isFinite(num)) return null;
    return animeById.get(num) || animeIndexById.get(num) || null;
  }

  function getAnimeByMalId(malId) {
    return animeByMalId.get(Number(malId)) || null;
  }

  function getMangaById(id) {
    return mangaById.get(String(id)) || null;
  }

  function queryCatalog({
    type = 'anime',
    q = '',
    genre = '',
    year = '',
    season = '',
    format = '',
    status = '',
    sort = 'popular',
    page = 1,
    limit = 24,
  } = {}) {
    const queryStr = normalizeQuery(q);
    const genreLower = normalizeQuery(genre);
    const yearNum = year ? Number(year) : null;
    const seasonUp = String(season || '').toUpperCase();
    const formatUp = String(format || '').toUpperCase();
    const statusUp = String(status || '').toUpperCase();

    let pool;
    if (type === 'manga') {
      pool = manga.map((m) => ({ ...m, mediaType: 'manga' }));
    } else if (type === 'all') {
      pool = [
        ...(queryStr ? allSearchableAnime : anime.map((a) => ({ ...a, mediaType: 'anime', isRich: true }))),
        ...manga.map((m) => ({ ...m, mediaType: 'manga' })),
      ];
    } else {
      // Include extended open-dataset index when searching by keyword, season, or year
      pool = queryStr || yearNum || seasonUp
        ? allSearchableAnime
        : anime.map((a) => ({ ...a, mediaType: 'anime', isRich: true }));
    }

    let filtered = pool.filter((item) => {
      if (queryStr && !matchesText(item, queryStr)) return false;
      if (genreLower) {
        const list = [...(item.genres || []), ...(item.tags || [])].map((g) => String(g).toLowerCase());
        if (!list.some((g) => g === genreLower || g.includes(genreLower))) return false;
      }
      if (yearNum && (item.seasonYear || item.year) !== yearNum) return false;
      if (seasonUp && item.season !== seasonUp) return false;
      if (formatUp && String(item.format || '').toUpperCase() !== formatUp) return false;
      if (statusUp && String(item.status || '').toUpperCase() !== statusUp) return false;
      return true;
    });

    const scoreVal = (x) => Number(x.score || 0);
    const popVal = (x) => Number(x.popularity || x.follows || 0);
    const trendVal = (x) => Number(x.trending || x.follows || 0);
    const yearVal = (x) => Number(x.seasonYear || x.year || 0);

    filtered.sort((a, b) => {
      if (queryStr) {
        const at = String(a.title || '').toLowerCase();
        const bt = String(b.title || '').toLowerCase();
        const aExact = at === queryStr ? 3 : at.startsWith(queryStr) ? 2 : at.includes(queryStr) ? 1 : 0;
        const bExact = bt === queryStr ? 3 : bt.startsWith(queryStr) ? 2 : bt.includes(queryStr) ? 1 : 0;
        if (bExact !== aExact) return bExact - aExact;
      }
      if (Boolean(b.isRich) !== Boolean(a.isRich)) return b.isRich ? 1 : -1;
      if (sort === 'score') return scoreVal(b) - scoreVal(a) || popVal(b) - popVal(a);
      if (sort === 'trending') return trendVal(b) - trendVal(a) || popVal(b) - popVal(a);
      if (sort === 'newest') return yearVal(b) - yearVal(a) || popVal(b) - popVal(a);
      if (sort === 'title') return String(a.title || '').localeCompare(String(b.title || ''));
      return popVal(b) - popVal(a) || scoreVal(b) - scoreVal(a);
    });

    const safeLimit = Math.max(1, Math.min(60, Number(limit) || 24));
    const safePage = Math.max(1, Number(page) || 1);
    const start = (safePage - 1) * safeLimit;
    const items = filtered.slice(start, start + safeLimit);

    return {
      items,
      total: filtered.length,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(filtered.length / safeLimit)),
    };
  }

  function pickSeasonList(seasonObj, limit = 14) {
    if (!seasonObj) return [];
    return [...anime]
      .filter((a) => a.season === seasonObj.season && a.seasonYear === seasonObj.year)
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0) || (b.score || 0) - (a.score || 0))
      .slice(0, limit);
  }

  function getHomeData() {
    // Spotlight: rich anime with high-res banners & strong synopsis
    const spotlight = [...anime]
      .filter((a) => a.banner && a.synopsis && a.cover)
      .sort((a, b) => (b.trending || 0) * 2 + (b.popularity || 0) / 100 - ((a.trending || 0) * 2 + (a.popularity || 0) / 100))
      .slice(0, 6);

    const trendingAnime = [...anime]
      .sort((a, b) => (b.trending || 0) - (a.trending || 0) || (b.popularity || 0) - (a.popularity || 0))
      .slice(0, 14);

    const currentS = meta.seasons?.current || { season: meta.season || 'FALL', year: meta.seasonYear || 2026 };
    const pastS = meta.seasons?.past?.[0] || { season: 'SUMMER', year: currentS.year };
    const futureS = meta.seasons?.future?.[0] || { season: 'WINTER', year: currentS.year + 1 };

    const currentItems = pickSeasonList(currentS, 14);
    const seasonalAnime = currentItems.length
      ? currentItems
      : [...anime].filter((a) => a.status === 'RELEASING').sort((a, b) => (b.popularity || 0) - (a.popularity || 0)).slice(0, 14);

    const pastItems = pickSeasonList(pastS, 14);
    const futureItems = pickSeasonList(futureS, 14);

    const topRatedAnime = [...anime]
      .filter((a) => a.score)
      .sort((a, b) => (b.score || 0) - (a.score || 0) || (b.popularity || 0) - (a.popularity || 0))
      .slice(0, 10);

    const popularManga = [...manga]
      .sort((a, b) => (b.follows || 0) - (a.follows || 0))
      .slice(0, 14);

    const topManga = [...manga]
      .filter((m) => m.score)
      .sort((a, b) => (b.score || 0) - (a.score || 0) || (b.follows || 0) - (a.follows || 0))
      .slice(0, 8);

    // Pick today's JST weekday slots
    const nowJst = new Date(Date.now() + 9 * 3600 * 1000);
    const jsDay = nowJst.getUTCDay();
    const todayWeekday = jsDay === 0 ? 6 : jsDay - 1;
    const seenToday = new Set();
    const airingToday = airing
      .filter((s) => {
        if (s.weekday !== todayWeekday || seenToday.has(s.animeId)) return false;
        seenToday.add(s.animeId);
        return true;
      })
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
      .slice(0, 10);

    return {
      spotlight,
      airingToday,
      todayWeekday,
      trendingAnime,
      seasonalAnime,
      seasonal: {
        past: { ...pastS, items: pastItems },
        current: { ...currentS, items: seasonalAnime },
        future: { ...futureS, items: futureItems },
      },
      topRatedAnime,
      popularManga,
      topManga,
      meta,
    };
  }

  function getCalendarData() {
    const days = Array.from({ length: 7 }, (_, idx) => ({
      weekday: idx,
      slots: [],
    }));
    const seenPerDay = Array.from({ length: 7 }, () => new Set());
    for (const slot of airing) {
      if (slot.weekday >= 0 && slot.weekday < 7 && !seenPerDay[slot.weekday].has(slot.animeId)) {
        seenPerDay[slot.weekday].add(slot.animeId);
        days[slot.weekday].slots.push(slot);
      }
    }
    let uniqueTotal = 0;
    for (const day of days) {
      day.slots.sort((a, b) => a.timeJst.localeCompare(b.timeJst) || (b.popularity || 0) - (a.popularity || 0));
      uniqueTotal += day.slots.length;
    }
    return {
      timezone: 'Asia/Tokyo',
      generatedAt: meta.generatedAt,
      total: uniqueTotal,
      days,
    };
  }

  return {
    meta,
    anime,
    animeIndex,
    manga,
    airing,
    getAnimeById,
    getAnimeByMalId,
    getMangaById,
    queryCatalog,
    getHomeData,
    getCalendarData,
  };
}
