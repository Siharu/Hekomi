import { sendJson } from '../lib/http.mjs';
import { CURATED_THEMES, findAnimeGuide } from '../data/guides.mjs';

const themeCache = new Map();
const anilistCache = new Map();
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes

const MOOD_RULES = {
  cozy: {
    label: 'Cozy & Healing',
    genres: ['Slice of Life', 'Comedy', 'Fantasy'],
    tags: ['Iyashikei', 'Cute Girls Doing Cute Things', 'Food', 'Travel', 'Rural', 'Found Family'],
    avoid: ['Horror', 'Gore'],
  },
  hype: {
    label: 'Pure Hype & Action',
    genres: ['Action', 'Adventure', 'Sports'],
    tags: ['Shounen', 'Super Power', 'Martial Arts', 'Swordplay', 'Tournament'],
    avoid: [],
  },
  dark: {
    label: 'Dark & Psychological',
    genres: ['Thriller', 'Psychological', 'Horror', 'Mystery'],
    tags: ['Seinen', 'Gore', 'Tragedy', 'Anti-Hero', 'Crime', 'Survival'],
    avoid: ['Iyashikei'],
  },
  emotional: {
    label: 'Emotional & Deep',
    genres: ['Drama', 'Romance'],
    tags: ['Tragedy', 'Coming of Age', 'Family Life', 'Music', 'Philosophical'],
    avoid: [],
  },
  mindbend: {
    label: 'Mind-Bending Sci-Fi',
    genres: ['Sci-Fi', 'Mystery', 'Psychological'],
    tags: ['Time Manipulation', 'Cyberpunk', 'Philosophy', 'Conspiracy', 'Space'],
    avoid: [],
  },
  romance: {
    label: 'Romance & Chemistry',
    genres: ['Romance', 'Comedy', 'Drama'],
    tags: ['School', 'Couple', 'Romcom', 'Shoujo', 'Coming of Age'],
    avoid: ['Horror'],
  },
  funny: {
    label: 'Laugh-Out-Loud Comedy',
    genres: ['Comedy'],
    tags: ['Parody', 'Slapstick', 'Satire', 'Surreal Comedy', 'School'],
    avoid: ['Tragedy'],
  },
};

function classifyRelationRole(relationType, format) {
  const rel = String(relationType || '').toUpperCase();
  const fmt = String(format || '').toUpperCase();
  if (rel === 'SUMMARY') return 'Recap';
  if (rel === 'SIDE_STORY' || rel === 'SPIN_OFF' || rel === 'ALTERNATIVE') return 'Side / Spin-off';
  if (fmt === 'MOVIE') return 'Movie';
  if (fmt === 'OVA' || fmt === 'ONA' || fmt === 'SPECIAL') return 'OVA / Special';
  return 'Main Story';
}

function buildFranchiseTree(rootId, store) {
  const start = store.getAnimeById(rootId);
  if (!start) return null;

  const visited = new Map();
  const queue = [{ id: Number(start.id), depth: 0, relFrom: 'CURRENT' }];

  while (queue.length > 0 && visited.size < 24) {
    const { id, depth, relFrom } = queue.shift();
    if (visited.has(id)) continue;
    const item = store.getAnimeById(id);
    if (!item) continue;

    visited.set(id, {
      id: item.id,
      slug: item.slug,
      title: item.title,
      cover: item.cover,
      format: item.format || 'TV',
      episodes: item.episodes || null,
      year: item.seasonYear || item.year || null,
      season: item.season || null,
      score: item.score || null,
      status: item.status || null,
      role: Number(item.id) === Number(start.id) ? classifyRelationRole('MAIN', item.format) : classifyRelationRole(relFrom, item.format),
      relationHint: relFrom,
      isCurrent: Number(item.id) === Number(start.id),
    });

    if (depth >= 3) continue;
    const rels = Array.isArray(item.relations) ? item.relations : [];
    for (const r of rels) {
      const rId = Number(r.id);
      if (!rId || visited.has(rId)) continue;
      if (store.getAnimeById(rId)) {
        queue.push({ id: rId, depth: depth + 1, relFrom: r.relationType || 'RELATED' });
      }
    }
  }

  const seasonOrder = { WINTER: 1, SPRING: 2, SUMMER: 3, FALL: 4 };
  const all = [...visited.values()];

  const releaseOrder = [...all].sort((a, b) => {
    const ya = a.year || 9999;
    const yb = b.year || 9999;
    if (ya !== yb) return ya - yb;
    const sa = seasonOrder[String(a.season || '').toUpperCase()] || 5;
    const sb = seasonOrder[String(b.season || '').toUpperCase()] || 5;
    if (sa !== sb) return sa - sb;
    return Number(a.id) - Number(b.id);
  });

  // Main-story-first chronological order (Main Story & Movies first, then OVAs/Side Stories, then Recaps)
  const roleWeight = { 'Main Story': 1, Movie: 2, 'OVA / Special': 3, 'Side / Spin-off': 4, Recap: 5 };
  const mainOrder = [...releaseOrder].sort((a, b) => {
    const wa = roleWeight[a.role] || 3;
    const wb = roleWeight[b.role] || 3;
    if (wa <= 2 && wb <= 2) return 0; // keep chronological between TV + canonical Movies
    if (wa !== wb) return wa - wb;
    return 0;
  });

  return {
    rootId: Number(start.id),
    total: all.length,
    releaseOrder,
    mainOrder,
  };
}

async function findItunesPreview(queryTerm) {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(queryTerm)}&media=music&entity=song&limit=4`;
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return null;
    const json = await r.json();
    const results = json?.results || [];
    // Prefer non-karaoke official tracks with a previewUrl
    const best =
      results.find((x) => x.previewUrl && !/karaoke|off vocal|instrumental|8-?bit/i.test(`${x.trackName} ${x.artistName}`)) ||
      results.find((x) => x.previewUrl);
    return best || null;
  } catch {
    return null;
  }
}

function parseJikanThemeString(str, type, idx) {
  // Format: '1: "Yuusha (勇者)" by YOASOBI (eps 1-16)'
  const clean = String(str || '').replace(/^\d+:\s*/, '').trim();
  const titleMatch = clean.match(/"([^"]+)"/);
  const songTitle = titleMatch ? titleMatch[1].replace(/\s*\([^)]*\)\s*/g, ' ').trim() : clean.split(' by ')[0].trim();
  const byPart = clean.split(/\s+by\s+/i)[1] || '';
  const epMatch = byPart.match(/\(eps?\s*([^)]+)\)/i);
  const artist = byPart.replace(/\(eps?[^)]*\)/i, '').trim();
  return {
    type,
    slug: `${type}${idx + 1}`,
    songTitle: songTitle || `${type}${idx + 1}`,
    artists: artist ? [artist] : [],
    episodes: epMatch ? epMatch[1].trim() : '',
  };
}

async function fetchAnimeThemes(animeId, anime) {
  const key = String(animeId);
  const cached = themeCache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return cached.data;

  let seedTracks = CURATED_THEMES[Number(animeId)] || [];

  // Tier 2: Fetch official MAL OP/ED list from Jikan v4 when not in curated map
  if (!seedTracks.length && anime?.malId) {
    try {
      const r = await fetch(`https://api.jikan.moe/v4/anime/${encodeURIComponent(anime.malId)}/themes`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4500),
      });
      if (r.ok) {
        const json = await r.json();
        const ops = (json?.data?.openings || []).slice(0, 3).map((s, i) => parseJikanThemeString(s, 'OP', i));
        const eds = (json?.data?.endings || []).slice(0, 2).map((s, i) => parseJikanThemeString(s, 'ED', i));
        seedTracks = [...ops, ...eds];
      }
    } catch {}
  }

  const themes = [];
  if (seedTracks.length) {
    const resolved = await Promise.all(
      seedTracks.slice(0, 5).map(async (track, idx) => {
        const query = `${track.songTitle} ${(track.artists || []).join(' ')}`.trim();
        const hit = await findItunesPreview(query);
        if (!hit?.previewUrl) return null;
        return {
          id: `${animeId}-${track.slug}-${idx}`,
          type: track.type,
          slug: track.slug,
          songTitle: track.songTitle,
          artists: track.artists?.length ? track.artists : [hit.artistName].filter(Boolean),
          episodes: track.episodes || '',
          audioUrl: hit.previewUrl,
          streamUrl: hit.previewUrl,
          artwork: hit.artworkUrl100 || null,
          isAudioOnly: true,
        };
      }),
    );
    themes.push(...resolved.filter(Boolean));
  }

  // Tier 3: Direct iTunes soundtrack search fallback for any anime title
  if (!themes.length && anime?.title) {
    try {
      const q = `${String(anime.title).replace(/[:\-–—].*$/, '').trim()} anime`;
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=6`;
      const r = await fetch(url, { signal: AbortSignal.timeout(5500) });
      if (r.ok) {
        const json = await r.json();
        const seen = new Set();
        for (const item of json?.results || []) {
          if (!item.previewUrl || /karaoke|8-?bit/i.test(`${item.trackName} ${item.artistName}`)) continue;
          const k = `${item.trackName}|${item.artistName}`.toLowerCase();
          if (seen.has(k)) continue;
          seen.add(k);
          themes.push({
            id: `${animeId}-ost-${item.trackId}`,
            type: 'OST',
            slug: `OST${themes.length + 1}`,
            songTitle: item.trackName,
            artists: [item.artistName].filter(Boolean),
            episodes: '',
            audioUrl: item.previewUrl,
            streamUrl: item.previewUrl,
            artwork: item.artworkUrl100 || null,
            isAudioOnly: true,
          });
          if (themes.length >= 4) break;
        }
      }
    } catch {}
  }

  const data = {
    animeId: Number(animeId),
    source: 'Apple Music Preview',
    themes,
  };
  themeCache.set(key, { ts: Date.now(), data });
  return data;
}

async function fetchAniListProfile(username) {
  const clean = String(username || '').trim();
  if (!clean || clean.length > 48 || !/^[a-zA-Z0-9_-]+$/.test(clean)) {
    throw new Error('Please enter a valid AniList username (letters, numbers, _, -).');
  }

  const key = clean.toLowerCase();
  const cached = anilistCache.get(key);
  if (cached && Date.now() - cached.ts < 1000 * 60 * 5) return cached.data;

  const query = `
    query ($name: String) {
      User(name: $name) {
        id
        name
        avatar { large }
        bannerImage
        about(asHtml: false)
        statistics {
          anime { count episodesWatched minutesWatched meanScore }
          manga { count chaptersRead meanScore }
        }
      }
      animeList: MediaListCollection(userName: $name, type: ANIME) {
        lists {
          entries {
            status
            score(format: POINT_10)
            progress
            repeat
            media {
              id
              idMal
              title { english romaji }
              coverImage { large }
              format
              episodes
              seasonYear
              genres
            }
          }
        }
      }
      mangaList: MediaListCollection(userName: $name, type: MANGA) {
        lists {
          entries {
            status
            score(format: POINT_10)
            progress
            repeat
            media {
              id
              idMal
              title { english romaji }
              coverImage { large }
              format
              chapters
              startDate { year }
              genres
            }
          }
        }
      }
    }
  `;

  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'Hekomi/2.0',
    },
    body: JSON.stringify({ query, variables: { name: clean } }),
    signal: AbortSignal.timeout(10000),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.data?.User) {
    throw new Error(json?.errors?.[0]?.message || `AniList user "${clean}" not found or profile is private.`);
  }

  const mapAnimeStatus = (s) => {
    const m = {
      CURRENT: 'watching',
      REPEATING: 'watching',
      COMPLETED: 'completed',
      PLANNING: 'plan_to_watch',
      PAUSED: 'paused',
      DROPPED: 'dropped',
    };
    return m[s] || 'plan_to_watch';
  };

  const mapMangaStatus = (s) => {
    const m = {
      CURRENT: 'reading',
      REPEATING: 'reading',
      COMPLETED: 'completed',
      PLANNING: 'plan_to_read',
      PAUSED: 'paused',
      DROPPED: 'dropped',
    };
    return m[s] || 'plan_to_read';
  };

  const dedupe = (lists, mapper) => {
    const map = new Map();
    for (const l of lists || []) {
      for (const e of l.entries || []) {
        if (!e?.media?.id) continue;
        map.set(e.media.id, mapper(e));
      }
    }
    return [...map.values()];
  };

  const anime = dedupe(json.data.animeList?.lists, (e) => ({
    id: e.media.id,
    malId: e.media.idMal || null,
    title: e.media.title?.english || e.media.title?.romaji || 'Untitled',
    cover: e.media.coverImage?.large || '',
    format: e.media.format || 'TV',
    total: e.media.episodes || null,
    year: e.media.seasonYear || null,
    genres: e.media.genres || [],
    status: mapAnimeStatus(e.status),
    score: Number(e.score || 0),
    progress: Number(e.progress || 0),
    rewatches: Number(e.repeat || 0),
  }));

  const manga = dedupe(json.data.mangaList?.lists, (e) => ({
    id: String(e.media.id),
    malId: e.media.idMal || null,
    title: e.media.title?.english || e.media.title?.romaji || 'Untitled',
    cover: e.media.coverImage?.large || '',
    format: e.media.format || 'MANGA',
    total: e.media.chapters || null,
    year: e.media.startDate?.year || null,
    genres: e.media.genres || [],
    status: mapMangaStatus(e.status),
    score: Number(e.score || 0),
    progress: Number(e.progress || 0),
    rewatches: Number(e.repeat || 0),
  }));

  const data = {
    user: {
      name: json.data.User.name,
      avatar: json.data.User.avatar?.large || '',
      banner: json.data.User.bannerImage || '',
      about: String(json.data.User.about || '').slice(0, 260),
      stats: json.data.User.statistics || {},
    },
    anime,
    manga,
  };

  anilistCache.set(key, { ts: Date.now(), data });
  return data;
}

export function handleExtraRoutes(req, res, url, store) {
  // 1. Franchise Watch Order Tree: GET /api/anime/:id/franchise
  const franchiseMatch = req.method === 'GET' && url.pathname.match(/^\/api\/anime\/(\d+)\/franchise$/);
  if (franchiseMatch) {
    const tree = buildFranchiseTree(Number(franchiseMatch[1]), store);
    if (!tree) return sendJson(res, 404, { error: 'Anime not found.' });
    sendJson(res, 200, tree, { 'Cache-Control': 'public, max-age=3600' });
    return true;
  }

  // 2. Manga Continuation & Filler Guide: GET /api/anime/:id/guide
  const guideMatch = req.method === 'GET' && url.pathname.match(/^\/api\/anime\/(\d+)\/guide$/);
  if (guideMatch) {
    const anime = store.getAnimeById(Number(guideMatch[1]));
    if (!anime) return sendJson(res, 404, { error: 'Anime not found.' });
    const guide = findAnimeGuide(anime, store);
    sendJson(res, 200, guide, { 'Cache-Control': 'public, max-age=3600' });
    return true;
  }

  // 3. OP / ED Themes (Curated + Jikan + Apple Music Preview): GET /api/themes/:id
  const themesMatch = req.method === 'GET' && url.pathname.match(/^\/api\/themes\/(\d+)$/);
  if (themesMatch) {
    const id = Number(themesMatch[1]);
    const anime = store.getAnimeById(id);
    fetchAnimeThemes(id, anime)
      .then((data) => sendJson(res, 200, data, { 'Cache-Control': 'public, max-age=1800' }))
      .catch(() => sendJson(res, 200, { animeId: id, source: 'Apple Music Preview', themes: [] }));
    return true;
  }

  // 4. AniList Public Username Importer & Compatibility: GET /api/anilist/user/:username
  const alMatch = req.method === 'GET' && url.pathname.match(/^\/api\/anilist\/user\/([^/]+)$/);
  if (alMatch) {
    const username = decodeURIComponent(alMatch[1]);
    fetchAniListProfile(username)
      .then((data) => sendJson(res, 200, data, { 'Cache-Control': 'public, max-age=300' }))
      .catch((err) => sendJson(res, 404, { error: err.message || 'Could not load AniList user.' }));
    return true;
  }

  // 5. Smart Mood & Time Picker: GET /api/mood-pick
  if (req.method === 'GET' && url.pathname === '/api/mood-pick') {
    const moodKey = String(url.searchParams.get('mood') || 'cozy').toLowerCase();
    const commitment = String(url.searchParams.get('commitment') || 'any').toLowerCase(); // quick | weekend | epic | any
    const minScore = Number(url.searchParams.get('minScore') || 70);
    const finishedOnly = url.searchParams.get('finishedOnly') === '1';
    const excludeSet = new Set(
      String(url.searchParams.get('exclude') || '')
        .split(',')
        .map((x) => Number(x.trim()))
        .filter(Boolean),
    );

    const rule = MOOD_RULES[moodKey] || MOOD_RULES.cozy;
    const pool = store.queryCatalog({ type: 'anime', sort: 'score', limit: 600 }).items || [];

    const scored = [];
    for (const a of pool) {
      if (excludeSet.has(Number(a.id))) continue;
      if (minScore && Number(a.score || 0) < minScore) continue;
      if (finishedOnly && a.status !== 'FINISHED') continue;

      const eps = Number(a.episodes || 0);
      if (commitment === 'quick' && !(a.format === 'MOVIE' || (eps > 0 && eps <= 13))) continue;
      if (commitment === 'weekend' && !(eps >= 10 && eps <= 26)) continue;
      if (commitment === 'epic' && !(eps >= 25)) continue;

      const gSet = new Set((a.genres || []).map((x) => String(x).toLowerCase()));
      const tSet = new Set((a.tags || []).map((x) => String(x).toLowerCase()));

      if (rule.avoid.some((av) => gSet.has(av.toLowerCase()) || tSet.has(av.toLowerCase()))) continue;

      let fit = 0;
      const reasons = [];
      for (const g of rule.genres) {
        if (gSet.has(g.toLowerCase())) {
          fit += 28;
          if (reasons.length < 2) reasons.push(g);
        }
      }
      for (const t of rule.tags) {
        if (tSet.has(t.toLowerCase())) {
          fit += 20;
          if (reasons.length < 3) reasons.push(t);
        }
      }
      if (fit === 0) continue;

      const qualityBoost = Number(a.score || 70) * 0.45 + Math.log10(Math.max(100, Number(a.popularity || 100))) * 6;
      scored.push({
        ...a,
        fitScore: Math.round(fit + qualityBoost),
        matchReason: reasons.length
          ? `Matches ${rule.label} (${reasons.join(' · ')})`
          : `Strong ${rule.label} pick`,
      });
    }

    scored.sort((a, b) => b.fitScore - a.fitScore);
    sendJson(
      res,
      200,
      {
        mood: moodKey,
        moodLabel: rule.label,
        commitment,
        totalMatches: scored.length,
        picks: scored.slice(0, 6),
      },
      { 'Cache-Control': 'public, max-age=120' },
    );
    return true;
  }

  // 6. Sequel & Airing Radar for user's shelf: GET /api/radar?ids=1,2,3
  if (req.method === 'GET' && url.pathname === '/api/radar') {
    const ids = String(url.searchParams.get('ids') || '')
      .split(',')
      .map((x) => Number(x.trim()))
      .filter(Boolean)
      .slice(0, 120);
    const idSet = new Set(ids);
    const alerts = [];
    const seen = new Set();

    for (const id of ids) {
      const anime = store.getAnimeById(id);
      if (!anime) continue;

      // Check for sequel or parent not yet on shelf
      for (const rel of anime.relations || []) {
        const relType = String(rel.relationType || '').toUpperCase();
        const rId = Number(rel.id);
        if (!rId || idSet.has(rId) || seen.has(rId)) continue;
        if (relType === 'SEQUEL') {
          const seq = store.getAnimeById(rId);
          if (seq) {
            seen.add(rId);
            alerts.push({
              kind: seq.status === 'NOT_YET_RELEASED' ? 'upcoming_sequel' : seq.status === 'RELEASING' ? 'airing_sequel' : 'sequel_available',
              sourceTitle: anime.title,
              target: {
                id: seq.id,
                slug: seq.slug,
                title: seq.title,
                cover: seq.cover,
                format: seq.format,
                season: seq.season,
                seasonYear: seq.seasonYear,
                status: seq.status,
                score: seq.score,
              },
            });
          }
        }
      }
    }

    sendJson(res, 200, { alerts: alerts.slice(0, 12) }, { 'Cache-Control': 'private, max-age=120' });
    return true;
  }

  return false;
}
