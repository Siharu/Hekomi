import { sendJson } from '../lib/http.mjs';
import { sharedCache } from '../lib/cache.mjs';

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
    .trim();
}

async function fetchLiveAnimeFallback(id) {
  const query = `
    query ($id: Int) {
      Media(id: $id, type: ANIME, isAdult: false) {
        id idMal format status season seasonYear episodes duration averageScore popularity trending
        genres
        tags { name rank isMediaSpoiler isGeneralSpoiler }
        studios(isMain: true) { nodes { name } }
        title { romaji english native }
        synonyms
        description(asHtml: false)
        coverImage { extraLarge large color }
        bannerImage
        trailer { id site }
        nextAiringEpisode { episode airingAt }
        externalLinks { site url type }
        relations { edges { relationType node { id type format title { romaji english } coverImage { large } } } }
        recommendations(perPage: 6, sort: RATING_DESC) { nodes { mediaRecommendation { id type format averageScore title { romaji english } coverImage { large } } } }
      }
    }
  `;
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables: { id: Number(id) } }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const json = await res.json();
  const m = json?.data?.Media;
  if (!m) return null;
  const title = m.title?.english || m.title?.romaji || m.title?.native || 'Untitled';
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'series';
  return {
    id: m.id,
    malId: m.idMal || null,
    slug,
    mediaType: 'anime',
    title,
    titleRomaji: m.title?.romaji || title,
    titleNative: m.title?.native || '',
    synonyms: (m.synonyms || []).slice(0, 4),
    format: m.format || 'TV',
    status: m.status || 'FINISHED',
    season: m.season || null,
    seasonYear: m.seasonYear || null,
    episodes: m.episodes || null,
    duration: m.duration || null,
    score: m.averageScore || null,
    popularity: m.popularity || 0,
    trending: m.trending || 0,
    genres: m.genres || [],
    tags: (m.tags || []).filter((t) => !t.isMediaSpoiler && !t.isGeneralSpoiler).slice(0, 8).map((t) => t.name),
    studios: (m.studios?.nodes || []).map((s) => s.name),
    cover: m.coverImage?.extraLarge || m.coverImage?.large || '',
    coverColor: m.coverImage?.color || '#b9a6ff',
    banner: m.bannerImage || '',
    synopsis: cleanSynopsis(m.description),
    trailer: m.trailer?.site === 'youtube' && m.trailer?.id ? { site: 'youtube', id: m.trailer.id } : null,
    nextAiring: m.nextAiringEpisode || null,
    externalLinks: (m.externalLinks || []).filter((l) => l?.url).slice(0, 8),
    relations: (m.relations?.edges || [])
      .filter((e) => e?.node?.id && e.node.type === 'ANIME')
      .slice(0, 6)
      .map((e) => ({
        id: e.node.id,
        relationType: e.relationType,
        format: e.node.format || 'TV',
        title: e.node.title?.english || e.node.title?.romaji || 'Related',
        cover: e.node.coverImage?.large || '',
      })),
    recommendations: (m.recommendations?.nodes || [])
      .map((n) => n?.mediaRecommendation)
      .filter((r) => r?.id && r.type === 'ANIME')
      .slice(0, 6)
      .map((r) => ({
        id: r.id,
        format: r.format || 'TV',
        score: r.averageScore || null,
        title: r.title?.english || r.title?.romaji || 'Recommended',
        cover: r.coverImage?.large || '',
      })),
    sources: ['anilist-live-cache'],
    isRich: true,
  };
}

export function handleCatalogRoutes(req, res, url, store) {
  if (req.method !== 'GET') return false;

  if (url.pathname === '/api/home') {
    sendJson(res, 200, store.getHomeData(), { 'Cache-Control': 'public, max-age=120' });
    return true;
  }

  if (url.pathname === '/api/meta') {
    sendJson(res, 200, store.meta, { 'Cache-Control': 'public, max-age=300' });
    return true;
  }

  if (url.pathname === '/api/catalog') {
    const q = url.searchParams;
    const result = store.queryCatalog({
      type: q.get('type') || 'anime',
      q: q.get('q') || '',
      genre: q.get('genre') || '',
      year: q.get('year') || '',
      season: q.get('season') || '',
      format: q.get('format') || '',
      status: q.get('status') || '',
      sort: q.get('sort') || 'popular',
      page: q.get('page') || 1,
      limit: q.get('limit') || 24,
    });
    sendJson(res, 200, result, { 'Cache-Control': 'public, max-age=60' });
    return true;
  }

  const animeMatch = url.pathname.match(/^\/api\/anime\/(\d+)$/);
  if (animeMatch) {
    const id = Number(animeMatch[1]);
    const local = store.getAnimeById(id);
    if (local && local.isRich) {
      sendJson(res, 200, local, { 'Cache-Control': 'public, max-age=300' });
      return true;
    }
    // Optional cached enrichment for open-dataset index entries or uncached IDs,
    // gracefully falling back to the local record if upstream is unreachable.
    (async () => {
      try {
        const enriched = await sharedCache.getOrFetch(`anime:${id}`, 60 * 60 * 1000, () => fetchLiveAnimeFallback(id));
        if (enriched) return sendJson(res, 200, enriched, { 'Cache-Control': 'public, max-age=300' });
      } catch {
        // Fall through to local open-dataset record
      }
      if (local) return sendJson(res, 200, local, { 'Cache-Control': 'public, max-age=120' });
      return sendJson(res, 404, { error: 'Anime not found in Hekomi catalog.' });
    })();
    return true;
  }

  const mangaMatch = url.pathname.match(/^\/api\/manga\/([a-zA-Z0-9-]+)$/);
  if (mangaMatch) {
    const id = mangaMatch[1];
    const local = store.getMangaById(id);
    if (local) {
      sendJson(res, 200, local, { 'Cache-Control': 'public, max-age=300' });
      return true;
    }
    sendJson(res, 404, { error: 'Manga not found in Hekomi catalog.' });
    return true;
  }

  return false;
}
