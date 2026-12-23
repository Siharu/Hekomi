import { sendJson } from '../lib/http.mjs';
import { sharedCache } from '../lib/cache.mjs';

const MANGADEX_API = 'https://api.mangadex.org';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Legal MangaDex Official API routes only.
 * Chapters hosted on MangaDex (pages > 0, no externalUrl) can be opened in the
 * Hekomi Reading Room. Chapters licensed to external publishers (e.g. MANGA Plus)
 * return their official externalUrl so Hekomi links directly to the publisher.
 */
export function handleMangaDexRoutes(req, res, url) {
  if (req.method !== 'GET') return false;

  if (url.pathname === '/api/mangadex/chapters') {
    const mangaId = String(url.searchParams.get('mangaId') || '').trim();
    const lang = String(url.searchParams.get('lang') || 'en').replace(/[^a-z-]/gi, '').slice(0, 8) || 'en';
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get('limit')) || 60));
    const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
    if (!UUID_RE.test(mangaId)) {
      sendJson(res, 400, { error: 'A valid MangaDex title ID is required.' });
      return true;
    }
    const cacheKey = `md:chapters:${mangaId}:${lang}:${limit}:${offset}`;
    (async () => {
      try {
        const data = await sharedCache.getOrFetch(cacheKey, 5 * 60 * 1000, async () => {
          const qs = new URLSearchParams({
            limit: String(limit),
            offset: String(offset),
            'translatedLanguage[]': lang,
            'order[chapter]': 'desc',
            'includes[]': 'scanlation_group',
          });
          qs.append('contentRating[]', 'safe');
          qs.append('contentRating[]', 'suggestive');
          const r = await fetch(`${MANGADEX_API}/manga/${mangaId}/feed?${qs}`, {
            headers: { Accept: 'application/json', 'User-Agent': 'Hekomi/1.0' },
            signal: AbortSignal.timeout(12000),
          });
          if (!r.ok) throw new Error(`MangaDex feed returned HTTP ${r.status}`);
          const json = await r.json();
          const chapters = (json.data || []).map((ch) => {
            const attr = ch.attributes || {};
            const group = (ch.relationships || []).find((rel) => rel.type === 'scanlation_group')?.attributes?.name || '';
            const externalUrl = attr.externalUrl || null;
            const readable = !externalUrl && Number(attr.pages || 0) > 0;
            return {
              id: ch.id,
              volume: attr.volume || null,
              chapter: attr.chapter || null,
              title: attr.title || '',
              language: attr.translatedLanguage || lang,
              pages: Number(attr.pages || 0),
              publishAt: attr.publishAt || attr.readableAt || null,
              group,
              externalUrl,
              readable,
            };
          });
          return {
            mangaId,
            total: Number(json.total || chapters.length),
            limit,
            offset,
            chapters,
          };
        });
        sendJson(res, 200, data, { 'Cache-Control': 'public, max-age=180' });
      } catch (err) {
        sendJson(res, 502, { error: err.message || 'Could not load chapters from MangaDex.' });
      }
    })();
    return true;
  }

  const pagesMatch = url.pathname.match(/^\/api\/mangadex\/pages\/([0-9a-f-]+)$/i);
  if (pagesMatch) {
    const chapterId = pagesMatch[1];
    if (!UUID_RE.test(chapterId)) {
      sendJson(res, 400, { error: 'Invalid chapter ID.' });
      return true;
    }
    const quality = url.searchParams.get('quality') === 'saver' ? 'dataSaver' : 'data';
    const cacheKey = `md:pages:${chapterId}:${quality}`;
    (async () => {
      try {
        const payload = await sharedCache.getOrFetch(cacheKey, 10 * 60 * 1000, async () => {
          const r = await fetch(`${MANGADEX_API}/at-home/server/${chapterId}`, {
            headers: { Accept: 'application/json', 'User-Agent': 'Hekomi/1.0' },
            signal: AbortSignal.timeout(12000),
          });
          if (!r.ok) throw new Error(`MangaDex at-home server returned HTTP ${r.status}`);
          const json = await r.json();
          const baseUrl = json.baseUrl;
          const hash = json.chapter?.hash;
          const files = quality === 'dataSaver' ? json.chapter?.dataSaver : json.chapter?.data;
          if (!baseUrl || !hash || !Array.isArray(files) || !files.length) {
            throw new Error('This chapter has no MangaDex-hosted pages.');
          }
          const dir = quality === 'dataSaver' ? 'data-saver' : 'data';
          const pages = files.map((file, idx) => {
            const upstream = `${baseUrl}/${dir}/${hash}/${file}`;
            return {
              index: idx + 1,
              url: `/api/img?url=${encodeURIComponent(upstream)}`,
            };
          });
          return { chapterId, quality, count: pages.length, pages };
        });
        sendJson(res, 200, payload, { 'Cache-Control': 'private, max-age=300' });
      } catch (err) {
        sendJson(res, 502, { error: err.message || 'Could not load chapter pages.' });
      }
    })();
    return true;
  }

  return false;
}
