import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import { requestHandler } from '../../server.mjs';
import vercelHandler from '../../api/index.mjs';

let server;
let baseUrl;
let vServer;
let vBase;

beforeAll(async () => {
  server = http.createServer(requestHandler);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  vServer = http.createServer(vercelHandler);
  await new Promise((r) => vServer.listen(0, '127.0.0.1', r));
  vBase = `http://127.0.0.1:${vServer.address().port}`;
});

afterAll(async () => {
  await Promise.all([
    new Promise((r) => server.close(r)),
    new Promise((r) => vServer.close(r)),
  ]);
});

describe('Restored a819034 Server-side SEO, structured data, sitemap, and robots', () => {
  it('serves exact a819034 homepage title, description, /assets/hekomi-social.svg, WebApplication JSON-LD, and no keyword stuffing', async () => {
    const r = await fetch(`${baseUrl}/`);
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain('<title>Hekomi — Discover Anime &amp; Manga, Track Your Watchlist</title>');
    expect(html).toContain('Discover anime and manga by genre, explore trending series, track your MyAnimeList watchlist, and keep your manga library in one place.');
    expect(html).toContain('/assets/hekomi-social.svg');
    expect(html).toContain('rel="canonical"');
    expect(html).toContain('"@type":"WebSite"');
    expect(html).toContain('"alternateName":["Hekomi Anime","Hekomi Manga","へこみ"]');
    expect(html).toContain('"@type":"SearchAction"');
    expect(html).toContain('"@type":"Organization"');
    expect(html).toContain('"@type":"WebApplication"');
    expect(html).toContain('"@type":"Offer"');
    expect(html).toContain('property="og:locale" content="en_US"');
    expect(html).not.toContain('name="keywords"');
    expect(html).toContain('/catalog/anime');
    expect(html).toContain('/catalog/manga');
    for (const slug of ['action', 'adventure', 'fantasy', 'horror', 'mystery', 'psychological', 'romance', 'sci-fi', 'slice-of-life', 'supernatural']) {
      expect(html).toContain(`/genres/anime/${slug}`);
    }
  });

  it('restores /catalog/* and /genres/* legacy indexed landing pages with ItemList JSON-LD and 404s unknown slugs', async () => {
    const catAnime = await fetch(`${baseUrl}/catalog/anime`);
    expect(catAnime.status).toBe(200);
    const catHtml = await catAnime.text();
    expect(catHtml).toContain('Anime Catalog');
    expect(catHtml).toContain('"@type":"ItemList"');
    expect(catHtml).toContain('/series/anime/');

    const catManga = await fetch(`${baseUrl}/catalog/manga`);
    expect(catManga.status).toBe(200);
    expect(await catManga.text()).toContain('Manga Catalog');

    const genreRes = await fetch(`${baseUrl}/genres/anime/fantasy`);
    expect(genreRes.status).toBe(200);
    const genreHtml = await genreRes.text();
    expect(genreHtml).toContain('Fantasy Anime');
    expect(genreHtml).toContain('"@type":"CollectionPage"');
    expect(genreHtml).toContain('/genres/anime/fantasy');

    const psychManga = await fetch(`${baseUrl}/genres/manga/psychological`);
    expect(psychManga.status).toBe(200);
    expect(await psychManga.text()).toContain('Psychological Manga');

    const badGenre = await fetch(`${baseUrl}/genres/anime/nonexistent-genre-xyz`);
    expect(badGenre.status).toBe(404);
    expect(await badGenre.text()).toContain('noindex,follow');
  });

  it('serves both /series/anime/* and /anime/* with TVSeries JSON-LD and canonical /series/anime/*', async () => {
    const r = await fetch(`${baseUrl}/series/anime/154587-frieren-beyond-journey-s-end`);
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toMatch(/<title>Frieren/i);
    expect(html).toContain('"@type":"TVSeries"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain('"@type":"AggregateRating"');
    expect(html).toContain('property="og:image" content="https://s4.anilist.co/');
    expect(html).toContain('/series/anime/154587-');

    const aliasRes = await fetch(`${baseUrl}/anime/154587-frieren-beyond-journey-s-end`);
    expect(aliasRes.status).toBe(200);
    expect(await aliasRes.text()).toContain('/series/anime/154587-');
  });

  it('returns real HTTP 404 with noindex header for unknown anime IDs', async () => {
    const r = await fetch(`${baseUrl}/series/anime/999999999-missing`);
    expect(r.status).toBe(404);
    expect(r.headers.get('x-robots-tag')).toBe('noindex, follow');
    expect(await r.text()).toContain('content="noindex,follow"');
  });

  it('restores a819034 metadata for /discover, /calendar, /manga, /anime, /profile', async () => {
    const discRes = await fetch(`${vBase}/api/index?__path=/discover`);
    expect(discRes.status).toBe(200);
    expect(await discRes.text()).toContain('Anime &amp; Manga Discovery — Search &amp; Trending | Hekomi');

    const queryRes = await fetch(`${baseUrl}/discover?q=naruto`);
    expect(queryRes.status).toBe(200);
    expect(await queryRes.text()).toContain('content="noindex,follow"');

    const calRes = await fetch(`${baseUrl}/calendar`);
    expect(calRes.status).toBe(200);
    expect(await calRes.text()).toContain('Weekly Anime Episode Schedule | Hekomi');

    const mangaRes = await fetch(`${baseUrl}/manga`);
    expect(mangaRes.status).toBe(200);
    const mangaHtml = await mangaRes.text();
    expect(mangaHtml).toContain('Manga Discovery &amp; Personal Library | Hekomi');
    expect(mangaHtml).toContain('index,follow,max-image-preview:large');

    const libRes = await fetch(`${baseUrl}/library`);
    expect(libRes.status).toBe(200);
    expect(libRes.headers.get('x-robots-tag')).toBe('noindex, follow');
    expect(await libRes.text()).toContain('content="noindex,follow"');
  });

  it('serves clean focused a819034 sitemap.xml and robots.txt', async () => {
    const smRes = await fetch(`${baseUrl}/sitemap.xml`);
    expect(smRes.status).toBe(200);
    const xml = await smRes.text();
    const urlCount = (xml.match(/<url>/g) || []).length;
    expect(urlCount).toBeGreaterThanOrEqual(80);
    expect(urlCount).toBeLessThan(180);
    expect(xml).toContain('/calendar</loc>');
    expect(xml).toContain('/manga</loc>');
    expect(xml).toContain('/catalog/anime</loc>');
    expect(xml).toContain('/catalog/manga</loc>');
    expect(xml).toContain('/genres/anime/fantasy</loc>');
    expect(xml).toContain('/genres/manga/fantasy</loc>');
    expect(xml).toContain('/series/anime/');

    const robRes = await fetch(`${baseUrl}/robots.txt`);
    const rob = await robRes.text();
    expect(rob).toBe(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: http://127.0.0.1:${server.address().port}/sitemap.xml\n`);
  });

  it('serves restored /assets/hekomi-social.svg with image/svg+xml', async () => {
    const svgRes = await fetch(`${baseUrl}/assets/hekomi-social.svg`);
    expect(svgRes.status).toBe(200);
    expect(svgRes.headers.get('content-type')).toContain('image/svg+xml');
  });
});
