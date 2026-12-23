import { sendJson, securityHeaders } from '../lib/http.mjs';
import { sharedCache } from '../lib/cache.mjs';

const ALLOWED_IMAGE_HOSTS = [
  's4.anilist.co',
  'uploads.mangadex.org',
  'cdn.myanimelist.net',
  'i.redd.it',
  'preview.redd.it',
  'cdn.anime-planet.com',
  'media.kitsu.io',
  'media.kitsu.app',
  'cdn.anisearch.com',
  'cdn.anidb.net',
];

function isAllowedImageHost(hostname) {
  const h = hostname.toLowerCase();
  if (ALLOWED_IMAGE_HOSTS.includes(h)) return true;
  if (h.endsWith('.mangadex.network')) return true;
  return false;
}

const FALLBACK_MEMES = [
  {
    id: 'hk-meme-1',
    category: 'ANIME',
    subreddit: 'Hekomi Lounge',
    title: 'Me saying "just one more episode before bed" at 1:47 AM, knowing full well the cliffhanger is coming.',
    caption: 'Spoiler: it was four more episodes and the OP is still stuck in my head.',
    upvotes: 1420,
    permalink: null,
    image: null,
    tag: 'LATE NIGHT',
  },
  {
    id: 'hk-meme-2',
    category: 'ANIME',
    subreddit: 'Hekomi Lounge',
    title: 'My "Plan to Watch" list has 143 shows and I still rewatched the same 12-episode comfort anime.',
    caption: 'Some shelves are meant to be admired, not finished.',
    upvotes: 2180,
    permalink: null,
    image: null,
    tag: 'PLAN TO WATCH',
  },
  {
    id: 'hk-meme-3',
    category: 'MANGA',
    subreddit: 'Hekomi Lounge',
    title: 'Finishing a 12-episode anime and immediately speedrunning 180 manga chapters before sunrise.',
    caption: 'Sleep is temporary. Finding out what happens in Chapter 84 is urgent.',
    upvotes: 1890,
    permalink: null,
    image: null,
    tag: 'MANGA READER',
  },
  {
    id: 'hk-meme-4',
    category: 'GAMES',
    subreddit: 'Hekomi Lounge',
    title: 'Buying three JRPGs on sale when you still haven’t left the tutorial town in the first one.',
    caption: 'In my defense, the soundtrack on the title screen was really good.',
    upvotes: 1640,
    permalink: null,
    image: null,
    tag: 'BACKLOG',
  },
];

async function fetchRedditMemes() {
  const subs = [
    { sub: 'Animemes', category: 'ANIME' },
    { sub: 'anime_irl', category: 'ANIME' },
    { sub: 'gamingmemes', category: 'GAMES' },
  ];
  const results = [];
  for (const { sub, category } of subs) {
    try {
      const r = await fetch(`https://www.reddit.com/r/${sub}/hot.json?limit=16`, {
        headers: { 'User-Agent': 'HekomiWeb/1.0 (+https://github.com/Siharu/Hekomi)', Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      });
      if (!r.ok) continue;
      const json = await r.json();
      for (const child of json?.data?.children || []) {
        const d = child?.data;
        if (!d || d.over_18 || d.stickied || d.is_video) continue;
        const imgUrl = String(d.url_overridden_by_dest || d.url || '');
        if (!/\.(jpg|jpeg|png|webp)(\?.*)?$/i.test(imgUrl)) continue;
        results.push({
          id: `reddit-${d.id}`,
          category,
          subreddit: `r/${d.subreddit}`,
          title: d.title || 'Untitled',
          upvotes: Number(d.ups || 0),
          permalink: `https://www.reddit.com${d.permalink}`,
          image: `/api/img?url=${encodeURIComponent(imgUrl)}`,
          tag: category,
        });
      }
    } catch {
      // ignore individual subreddit failure
    }
  }
  return results.length ? results : FALLBACK_MEMES;
}

export function handleMediaRoutes(req, res, url) {
  if (req.method !== 'GET') return false;

  if (url.pathname === '/api/img') {
    const raw = url.searchParams.get('url') || '';
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      sendJson(res, 400, { error: 'Invalid image URL.' });
      return true;
    }
    if (parsed.protocol !== 'https:' || !isAllowedImageHost(parsed.hostname)) {
      sendJson(res, 403, { error: 'Image host is not in the Hekomi allowlist.' });
      return true;
    }
    (async () => {
      try {
        const upstream = await fetch(parsed.toString(), {
          headers: {
            'User-Agent': 'HekomiImageProxy/1.0',
            Accept: 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8',
          },
          signal: AbortSignal.timeout(12000),
        });
        if (!upstream.ok) {
          res.writeHead(upstream.status, securityHeaders({ 'Cache-Control': 'no-store' }));
          res.end();
          return;
        }
        const contentType = upstream.headers.get('content-type') || 'image/jpeg';
        if (!contentType.startsWith('image/')) {
          sendJson(res, 415, { error: 'Upstream response is not an image.' });
          return;
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': buf.length,
          'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
          ...securityHeaders(),
        });
        res.end(buf);
      } catch {
        res.writeHead(502, securityHeaders({ 'Cache-Control': 'no-store' }));
        res.end();
      }
    })();
    return true;
  }

  if (url.pathname === '/api/memes') {
    (async () => {
      try {
        const items = await sharedCache.getOrFetch('memes:feed', 15 * 60 * 1000, fetchRedditMemes);
        sendJson(res, 200, { items, source: items === FALLBACK_MEMES ? 'hekomi-lounge' : 'reddit-cached' }, {
          'Cache-Control': 'public, max-age=300',
        });
      } catch {
        sendJson(res, 200, { items: FALLBACK_MEMES, source: 'hekomi-lounge' });
      }
    })();
    return true;
  }

  return false;
}
