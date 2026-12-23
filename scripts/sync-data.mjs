#!/usr/bin/env node
/**
 * Hekomi Self-Owned Data Snapshot Builder
 *
 * Pulls open anime records from manami-project/anime-offline-database (ODbL),
 * enriches top/trending/seasonal/airing titles via AniList GraphQL,
 * and pulls popular manga & official catalog entries via MangaDex API.
 *
 * Output written to ./data/:
 *   - data/anime.json        (rich anime catalog: ~350-450 titles)
 *   - data/anime-index.json  (compact open-dataset catalog: ~2,500 titles for instant local search)
 *   - data/manga.json        (rich manga/manhwa catalog with MangaDex IDs + official links)
 *   - data/airing.json       (7-day broadcast airing schedule)
 *   - data/meta.json         (snapshot provenance, counts, available genres & seasons)
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'data');

const ANILIST_URL = 'https://graphql.anilist.co';
const MANGADEX_URL = 'https://api.mangadex.org';
const MANAMI_URL =
  'https://github.com/manami-project/anime-offline-database/releases/latest/download/anime-offline-database-minified.json';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function slugify(str) {
  return String(str || 'series')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'series';
}

function cleanSynopsis(html) {
  if (!html) return '';
  return String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const SEASON_ORDER = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];

function getCurrentSeason(now = new Date()) {
  const m = now.getUTCMonth() + 1;
  const year = now.getUTCFullYear();
  if (m <= 3) return { season: 'WINTER', year };
  if (m <= 6) return { season: 'SPRING', year };
  if (m <= 9) return { season: 'SUMMER', year };
  return { season: 'FALL', year };
}

function shiftSeason({ season, year }, delta) {
  const idx = SEASON_ORDER.indexOf(season);
  const total = year * 4 + idx + delta;
  const nextYear = Math.floor(total / 4);
  const nextSeason = SEASON_ORDER[((total % 4) + 4) % 4];
  return { season: nextSeason, year: nextYear };
}

async function anilistQuery(query, variables = {}, attempt = 0) {
  const res = await fetch(ANILIST_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'HekomiDataSync/1.0 (+https://github.com/Siharu/Hekomi)',
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(25000),
  });
  if (res.status === 429 && attempt < 4) {
    const retryAfter = Number(res.headers.get('retry-after') || 20);
    console.warn(`AniList 429 rate-limited; waiting ${retryAfter}s...`);
    await sleep(Math.min(retryAfter, 60) * 1000);
    return anilistQuery(query, variables, attempt + 1);
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`AniList HTTP ${res.status}: ${txt.slice(0, 200)}`);
  }
  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`AniList GraphQL error: ${json.errors[0].message}`);
  }
  return json.data;
}

const ANIME_FIELDS = `
  id
  idMal
  title { romaji english native }
  synonyms
  format
  status
  description(asHtml: false)
  season
  seasonYear
  episodes
  duration
  averageScore
  meanScore
  popularity
  trending
  favourites
  genres
  tags { name rank isMediaSpoiler isGeneralSpoiler }
  studios(isMain: true) { nodes { name } }
  coverImage { extraLarge large color }
  bannerImage
  trailer { id site }
  nextAiringEpisode { episode airingAt timeUntilAiring }
  startDate { year month day }
  externalLinks { site url type }
  relations {
    edges {
      relationType
      node {
        id
        type
        format
        title { romaji english }
        coverImage { large }
      }
    }
  }
  recommendations(perPage: 6, sort: RATING_DESC) {
    nodes {
      mediaRecommendation {
        id
        type
        format
        averageScore
        title { romaji english }
        coverImage { large }
      }
    }
  }
`;

function mapAniListAnime(m, manamiByAniListId) {
  const title = m.title?.english || m.title?.romaji || m.title?.native || 'Untitled';
  const openRec = manamiByAniListId.get(m.id);
  const sources = ['anilist'];
  if (openRec) sources.unshift('manami-offline-db');

  const studios = (m.studios?.nodes || []).map((s) => s.name).filter(Boolean);
  const tags = (m.tags || [])
    .filter((t) => !t.isMediaSpoiler && !t.isGeneralSpoiler && (t.rank || 0) >= 55)
    .slice(0, 8)
    .map((t) => t.name);

  const externalLinks = (m.externalLinks || [])
    .filter((l) => l?.url && (l.type === 'STREAMING' || l.type === 'INFO'))
    .slice(0, 8)
    .map((l) => ({ site: l.site, url: l.url, type: l.type }));

  const relations = (m.relations?.edges || [])
    .filter((e) => e?.node?.id && e.node.type === 'ANIME')
    .slice(0, 6)
    .map((e) => ({
      id: e.node.id,
      relationType: e.relationType,
      format: e.node.format || 'TV',
      title: e.node.title?.english || e.node.title?.romaji || 'Related',
      slug: slugify(e.node.title?.english || e.node.title?.romaji),
      cover: e.node.coverImage?.large || '',
    }));

  const recommendations = (m.recommendations?.nodes || [])
    .map((n) => n?.mediaRecommendation)
    .filter((r) => r?.id && r.type === 'ANIME')
    .slice(0, 6)
    .map((r) => ({
      id: r.id,
      format: r.format || 'TV',
      score: r.averageScore || null,
      title: r.title?.english || r.title?.romaji || 'Recommended',
      slug: slugify(r.title?.english || r.title?.romaji),
      cover: r.coverImage?.large || '',
    }));

  return {
    id: m.id,
    malId: m.idMal || openRec?.malId || null,
    slug: slugify(title),
    title,
    titleRomaji: m.title?.romaji || title,
    titleNative: m.title?.native || '',
    synonyms: (m.synonyms || []).slice(0, 4),
    format: m.format || 'TV',
    status: m.status || 'FINISHED',
    season: m.season || null,
    seasonYear: m.seasonYear || m.startDate?.year || null,
    episodes: m.episodes || null,
    duration: m.duration || null,
    score: m.averageScore || m.meanScore || null,
    popularity: m.popularity || 0,
    trending: m.trending || 0,
    favourites: m.favourites || 0,
    genres: (m.genres || []).slice(0, 6),
    tags,
    studios,
    cover: m.coverImage?.extraLarge || m.coverImage?.large || openRec?.picture || '',
    coverColor: m.coverImage?.color || '#b9a6ff',
    banner: m.bannerImage || '',
    synopsis: cleanSynopsis(m.description).slice(0, 1400),
    trailer: m.trailer?.site === 'youtube' && m.trailer?.id ? { site: 'youtube', id: m.trailer.id } : null,
    nextAiring: m.nextAiringEpisode
      ? { episode: m.nextAiringEpisode.episode, airingAt: m.nextAiringEpisode.airingAt }
      : null,
    externalLinks,
    relations,
    recommendations,
    openSources: openRec?.sources || [],
    sources,
  };
}

async function fetchManamiDatabase() {
  console.log('Fetching manami-project/anime-offline-database (ODbL)...');
  const byAniListId = new Map();
  const compactIndex = [];

  try {
    const res = await fetch(MANAMI_URL, {
      headers: { 'User-Agent': 'HekomiDataSync/1.0' },
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    const list = Array.isArray(payload?.data) ? payload.data : [];
    console.log(`Loaded ${list.length.toLocaleString()} entries from manami-project anime-offline-database.`);

    for (const entry of list) {
      let anilistId = null;
      let malId = null;
      const srcs = Array.isArray(entry.sources) ? entry.sources : [];
      for (const s of srcs) {
        const alMatch = String(s).match(/anilist\.co\/anime\/(\d+)/);
        if (alMatch) anilistId = Number(alMatch[1]);
        const malMatch = String(s).match(/myanimelist\.net\/anime\/(\d+)/);
        if (malMatch) malId = Number(malMatch[1]);
      }
      if (!anilistId) continue;

      const year = entry.animeSeason?.year || null;
      const status = entry.status || 'FINISHED';
      const type = entry.type || 'TV';
      const rec = {
        id: anilistId,
        malId,
        title: entry.title,
        synonyms: (entry.synonyms || []).slice(0, 3),
        format: type,
        status: status === 'ONGOING' ? 'RELEASING' : status === 'UPCOMING' ? 'NOT_YET_RELEASED' : 'FINISHED',
        episodes: entry.episodes || null,
        season: entry.animeSeason?.season && entry.animeSeason.season !== 'UNDEFINED' ? entry.animeSeason.season : null,
        seasonYear: year,
        picture: entry.picture || '',
        tags: (entry.tags || []).slice(0, 6),
        sources: srcs.slice(0, 4),
      };
      byAniListId.set(anilistId, rec);

      // Keep well-formed TV/Movie/ONA entries from 1985+ with pictures for the extended local search index
      if (rec.picture && year && year >= 1985 && ['TV', 'MOVIE', 'OVA', 'ONA'].includes(type)) {
        compactIndex.push({
          id: rec.id,
          malId: rec.malId,
          slug: slugify(rec.title),
          title: rec.title,
          format: rec.format,
          status: rec.status,
          episodes: rec.episodes,
          season: rec.season,
          seasonYear: rec.seasonYear,
          cover: rec.picture,
          tags: rec.tags.slice(0, 5),
        });
      }
    }

    // Sort newest & TV-first, keep 2,500 entries so local search covers a wide catalog cleanly
    compactIndex.sort((a, b) => (b.seasonYear || 0) - (a.seasonYear || 0) || (b.id - a.id));
    return { byAniListId, compactIndex: compactIndex.slice(0, 2500) };
  } catch (err) {
    console.warn(`Could not fetch manami-project database (${err.message}); continuing with AniList + MangaDex.`);
    return { byAniListId, compactIndex: [] };
  }
}

async function fetchAniListAnime(manamiByAniListId) {
  const current = getCurrentSeason();
  const prev1 = shiftSeason(current, -1);
  const prev2 = shiftSeason(current, -2);
  const next1 = shiftSeason(current, 1);
  const next2 = shiftSeason(current, 2);

  const seasonalQuery = `query ($p:Int, $s:MediaSeason, $y:Int){ Page(page:$p, perPage:50){ media(type:ANIME, season:$s, seasonYear:$y, sort:POPULARITY_DESC, isAdult:false){ ${ANIME_FIELDS} } } }`;

  const batches = [
    { label: 'trending', query: `query ($p:Int){ Page(page:$p, perPage:50){ media(type:ANIME, sort:TRENDING_DESC, isAdult:false){ ${ANIME_FIELDS} } } }`, pages: [1, 2] },
    { label: 'popular', query: `query ($p:Int){ Page(page:$p, perPage:50){ media(type:ANIME, sort:POPULARITY_DESC, isAdult:false){ ${ANIME_FIELDS} } } }`, pages: [1, 2] },
    { label: 'top-rated', query: `query ($p:Int){ Page(page:$p, perPage:50){ media(type:ANIME, sort:SCORE_DESC, isAdult:false){ ${ANIME_FIELDS} } } }`, pages: [1, 2] },
    { label: 'airing', query: `query ($p:Int){ Page(page:$p, perPage:50){ media(type:ANIME, status:RELEASING, sort:POPULARITY_DESC, isAdult:false){ ${ANIME_FIELDS} } } }`, pages: [1, 2] },
    { label: `current-${current.season}-${current.year}`, query: seasonalQuery, pages: [1], vars: { s: current.season, y: current.year } },
    { label: `past-${prev1.season}-${prev1.year}`, query: seasonalQuery, pages: [1], vars: { s: prev1.season, y: prev1.year } },
    { label: `past-${prev2.season}-${prev2.year}`, query: seasonalQuery, pages: [1], vars: { s: prev2.season, y: prev2.year } },
    { label: `future-${next1.season}-${next1.year}`, query: seasonalQuery, pages: [1], vars: { s: next1.season, y: next1.year } },
    { label: `future-${next2.season}-${next2.year}`, query: seasonalQuery, pages: [1], vars: { s: next2.season, y: next2.year } },
  ];

  const byId = new Map();
  for (const batch of batches) {
    for (const p of batch.pages) {
      console.log(`Fetching AniList anime [${batch.label} p${p}]...`);
      const data = await anilistQuery(batch.query, { p, ...(batch.vars || {}) });
      const items = data?.Page?.media || [];
      for (const m of items) {
        if (!byId.has(m.id)) {
          byId.set(m.id, mapAniListAnime(m, manamiByAniListId));
        }
      }
      await sleep(750);
    }
  }

  const list = [...byId.values()];
  // Compute score rank across catalog
  const byScore = [...list].filter((a) => a.score).sort((a, b) => (b.score || 0) - (a.score || 0) || b.popularity - a.popularity);
  byScore.forEach((a, i) => { a.rank = i + 1; });

  console.log(`Collected ${list.length} unique rich anime titles.`);
  return list;
}

async function fetchAiringSchedule() {
  const nowSec = Math.floor(Date.now() / 1000);
  // Start from Monday 00:00 JST of the current week, cover 10 days
  const startSec = nowSec - 3 * 86400;
  const endSec = nowSec + 8 * 86400;
  const query = `
    query ($p:Int, $start:Int, $end:Int) {
      Page(page:$p, perPage:50) {
        pageInfo { hasNextPage }
        airingSchedules(airingAt_greater:$start, airingAt_lesser:$end, sort:TIME) {
          id
          episode
          airingAt
          media {
            id
            idMal
            isAdult
            format
            episodes
            averageScore
            popularity
            genres
            title { romaji english native }
            coverImage { large color }
            studios(isMain: true) { nodes { name } }
          }
        }
      }
    }
  `;
  const slots = [];
  for (let p = 1; p <= 5; p++) {
    console.log(`Fetching AniList airing schedule [p${p}]...`);
    const data = await anilistQuery(query, { p, start: startSec, end: endSec });
    const rows = data?.Page?.airingSchedules || [];
    for (const row of rows) {
      const m = row.media;
      if (!m || m.isAdult) continue;
      const title = m.title?.english || m.title?.romaji || m.title?.native || 'Untitled';
      // Compute JST weekday (0=Mon .. 6=Sun)
      const jst = new Date((row.airingAt + 9 * 3600) * 1000);
      const jsDay = jst.getUTCDay(); // 0=Sun..6=Sat
      const weekday = jsDay === 0 ? 6 : jsDay - 1;
      const timeJst = `${String(jst.getUTCHours()).padStart(2, '0')}:${String(jst.getUTCMinutes()).padStart(2, '0')}`;
      slots.push({
        scheduleId: row.id,
        animeId: m.id,
        malId: m.idMal || null,
        slug: slugify(title),
        title,
        titleNative: m.title?.native || '',
        episode: row.episode,
        totalEpisodes: m.episodes || null,
        airingAt: row.airingAt,
        weekday,
        timeJst,
        format: m.format || 'TV',
        score: m.averageScore || null,
        popularity: m.popularity || 0,
        genres: (m.genres || []).slice(0, 4),
        studio: m.studios?.nodes?.[0]?.name || '',
        cover: m.coverImage?.large || '',
        coverColor: m.coverImage?.color || '#b9a6ff',
      });
    }
    if (!data?.Page?.pageInfo?.hasNextPage) break;
    await sleep(750);
  }

  // Dedupe by animeId + episode
  const seen = new Set();
  const unique = [];
  for (const s of slots) {
    const key = `${s.animeId}:${s.episode}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(s);
    }
  }
  console.log(`Collected ${unique.length} weekly airing schedule slots.`);
  return unique;
}

function pickLocalized(obj) {
  if (!obj || typeof obj !== 'object') return '';
  return obj.en || obj['ja-ro'] || obj['ko-ro'] || obj['zh-ro'] || Object.values(obj)[0] || '';
}

function mangaFormatFromLang(origLang) {
  if (origLang === 'ko') return 'MANHWA';
  if (origLang === 'zh' || origLang === 'zh-hk') return 'MANHUA';
  return 'MANGA';
}

async function fetchMangaDexCatalog() {
  const byId = new Map();
  const queries = [
    'order[followedCount]=desc&limit=100&offset=0',
    'order[followedCount]=desc&limit=100&offset=100',
    'order[rating]=desc&limit=80&offset=0',
  ];

  for (const q of queries) {
    console.log(`Fetching MangaDex catalog [${q}]...`);
    const url = `${MANGADEX_URL}/manga?${q}&includes[]=cover_art&includes[]=author&includes[]=artist&contentRating[]=safe&contentRating[]=suggestive&hasAvailableChapters=true`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'HekomiDataSync/1.0' },
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) {
      console.warn(`MangaDex HTTP ${res.status}`);
      continue;
    }
    const json = await res.json();
    for (const item of json.data || []) {
      if (byId.has(item.id)) continue;
      const attr = item.attributes || {};
      const rels = item.relationships || [];
      const coverRel = rels.find((r) => r.type === 'cover_art');
      const authorRel = rels.find((r) => r.type === 'author');
      const artistRel = rels.find((r) => r.type === 'artist');
      const fileName = coverRel?.attributes?.fileName;
      const cover = fileName ? `https://uploads.mangadex.org/covers/${item.id}/${fileName}.512.jpg` : '';
      if (!cover) continue;

      const title = pickLocalized(attr.title) || 'Untitled';
      const altTitles = (attr.altTitles || [])
        .map((a) => pickLocalized(a))
        .filter((t) => t && t !== title)
        .slice(0, 3);
      const nativeTitle = (attr.altTitles || []).map((a) => a.ja || a.ko || a.zh).find(Boolean) || '';

      const genres = (attr.tags || [])
        .filter((t) => t.attributes?.group === 'genre')
        .map((t) => pickLocalized(t.attributes?.name))
        .filter(Boolean)
        .slice(0, 6);
      const themes = (attr.tags || [])
        .filter((t) => t.attributes?.group === 'theme')
        .map((t) => pickLocalized(t.attributes?.name))
        .filter(Boolean)
        .slice(0, 5);

      const links = attr.links || {};
      const officialLinks = [];
      if (links.engtl) officialLinks.push({ site: 'Official English', url: links.engtl });
      if (links.raw) officialLinks.push({ site: 'Official Raw', url: links.raw });
      if (links.al) officialLinks.push({ site: 'AniList', url: `https://anilist.co/manga/${links.al}` });
      if (links.mal) officialLinks.push({ site: 'MyAnimeList', url: `https://myanimelist.net/manga/${links.mal}` });
      officialLinks.push({ site: 'MangaDex', url: `https://mangadex.org/title/${item.id}` });

      byId.set(item.id, {
        id: item.id,
        mangadexId: item.id,
        anilistId: links.al ? Number(links.al) || null : null,
        malId: links.mal ? Number(links.mal) || null : null,
        slug: slugify(title),
        title,
        titleNative: nativeTitle,
        synonyms: altTitles,
        format: mangaFormatFromLang(attr.originalLanguage),
        originalLanguage: attr.originalLanguage || 'ja',
        status: String(attr.status || 'ongoing').toUpperCase(),
        year: attr.year || null,
        demographic: attr.publicationDemographic || null,
        author: authorRel?.attributes?.name || '',
        artist: artistRel?.attributes?.name || '',
        genres,
        tags: themes,
        cover,
        synopsis: cleanSynopsis(pickLocalized(attr.description)).slice(0, 1400),
        availableLanguages: (attr.availableTranslatedLanguages || []).slice(0, 10),
        lastChapter: attr.lastChapter || null,
        officialLinks,
        sources: ['mangadex'],
      });
    }
    await sleep(600);
  }

  // Enrich with MangaDex statistics (rating + follows) in chunks of 100
  const ids = [...byId.keys()];
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const qs = chunk.map((id) => `manga[]=${encodeURIComponent(id)}`).join('&');
    try {
      const res = await fetch(`${MANGADEX_URL}/statistics/manga?${qs}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'HekomiDataSync/1.0' },
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) {
        const json = await res.json();
        for (const [id, stat] of Object.entries(json.statistics || {})) {
          const item = byId.get(id);
          if (!item) continue;
          const bayesian = stat?.rating?.bayesian || stat?.rating?.average;
          item.score = bayesian ? Math.round(bayesian * 10) : null;
          item.follows = stat?.follows || 0;
        }
      }
    } catch (err) {
      console.warn(`MangaDex stats chunk failed: ${err.message}`);
    }
    await sleep(400);
  }

  const list = [...byId.values()].sort((a, b) => (b.follows || 0) - (a.follows || 0));
  const byScore = [...list].filter((m) => m.score).sort((a, b) => (b.score || 0) - (a.score || 0));
  byScore.forEach((m, i) => { m.rank = i + 1; });

  console.log(`Collected ${list.length} unique manga/manhwa titles from MangaDex.`);
  return list;
}

async function main() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const { byAniListId, compactIndex } = await fetchManamiDatabase();
  const anime = await fetchAniListAnime(byAniListId);
  const airing = await fetchAiringSchedule();
  const manga = await fetchMangaDexCatalog();

  // Remove any IDs already present in rich anime.json from anime-index.json to avoid duplication
  const richIds = new Set(anime.map((a) => a.id));
  const extraIndex = compactIndex.filter((a) => !richIds.has(a.id));

  const animeGenres = [...new Set(anime.flatMap((a) => a.genres || []))].sort();
  const mangaGenres = [...new Set(manga.flatMap((m) => m.genres || []))].sort();
  const current = getCurrentSeason();
  const seasons = {
    past: [shiftSeason(current, -1), shiftSeason(current, -2), shiftSeason(current, -3)],
    current,
    future: [shiftSeason(current, 1), shiftSeason(current, 2)],
  };
  const years = [...new Set(anime.map((a) => a.seasonYear).filter(Boolean))].sort((a, b) => b - a);

  const meta = {
    generatedAt: new Date().toISOString(),
    season: current.season,
    seasonYear: current.year,
    seasons,
    years,
    counts: {
      anime: anime.length,
      animeIndex: extraIndex.length,
      totalAnimeSearchable: anime.length + extraIndex.length,
      manga: manga.length,
      airing: airing.length,
    },
    genres: {
      anime: animeGenres,
      manga: mangaGenres,
    },
    attribution: [
      { name: 'manami-project/anime-offline-database', license: 'MIT / ODbL', url: 'https://github.com/manami-project/anime-offline-database' },
      { name: 'AniList GraphQL API', license: 'Public API', url: 'https://anilist.co' },
      { name: 'MangaDex API', license: 'Official API', url: 'https://api.mangadex.org' },
    ],
  };

  await Promise.all([
    fs.writeFile(path.join(DATA_DIR, 'anime.json'), JSON.stringify(anime)),
    fs.writeFile(path.join(DATA_DIR, 'anime-index.json'), JSON.stringify(extraIndex)),
    fs.writeFile(path.join(DATA_DIR, 'manga.json'), JSON.stringify(manga)),
    fs.writeFile(path.join(DATA_DIR, 'airing.json'), JSON.stringify(airing)),
    fs.writeFile(path.join(DATA_DIR, 'meta.json'), JSON.stringify(meta, null, 2)),
  ]);

  console.log('Hekomi snapshot complete:', JSON.stringify(meta.counts));
}

main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
