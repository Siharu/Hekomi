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

describe('Server-side SEO, structured data, sitemap, and robots', () => {
  it('injects WebSite + SearchAction JSON-LD, PNG OG image, and application-name on homepage', async () => {
    const r = await fetch(`${baseUrl}/`);
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain('<title>Hekomi: Anime &amp; Manga Tracker');
    expect(html).toContain('name="application-name" content="Hekomi"');
    expect(html).toContain('/hekomi-og.png');
    expect(html).toContain('rel="canonical"');
    expect(html).toContain('"@type":"WebSite"');
    expect(html).toContain('"@type":"SearchAction"');
    expect(html).toContain('"@type":"Organization"');
    expect(html).toContain('ssr-seo-fallback');
  });

  it('serves clean /season/:seasonYear and /genre/:slug SEO landing pages with ItemList JSON-LD', async () => {
    const seasonRes = await fetch(`${baseUrl}/season/winter-2027`);
    expect(seasonRes.status).toBe(200);
    const seasonHtml = await seasonRes.text();
    expect(seasonHtml).toContain('Winter 2027 Anime Lineup');
    expect(seasonHtml).toContain('"@type":"ItemList"');
    expect(seasonHtml).toContain('/season/winter-2027');

    const genreRes = await fetch(`${baseUrl}/genre/fantasy`);
    expect(genreRes.status).toBe(200);
    const genreHtml = await genreRes.text();
    expect(genreHtml).toContain('Best Fantasy Anime');
    expect(genreHtml).toContain('"@type":"ItemList"');
    expect(genreHtml).toContain('/genre/fantasy');
  });

  it('injects TVSeries JSON-LD, cover og:image, and canonical URL for anime detail pages', async () => {
    const r = await fetch(`${baseUrl}/anime/154587-frieren-beyond-journey-s-end`);
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toMatch(/<title>Frieren/i);
    expect(html).toContain('"@type":"TVSeries"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain('"@type":"AggregateRating"');
    expect(html).toContain('property="og:image" content="https://s4.anilist.co/');
    expect(html).toContain('rel="canonical" href="http://127.0.0.1:');
  });

  it('returns real HTTP 404 with noindex for unknown anime IDs (prevents soft-404s)', async () => {
    const r = await fetch(`${baseUrl}/anime/999999999-missing`);
    expect(r.status).toBe(404);
    const html = await r.text();
    expect(html).toContain('content="noindex, follow"');
  });

  it('adapts Discover metadata for seasonal pages and noindexes search queries', async () => {
    const seasonRes = await fetch(`${vBase}/api/index?__path=/discover&season=WINTER&year=2027`);
    expect(seasonRes.status).toBe(200);
    const seasonHtml = await seasonRes.text();
    expect(seasonHtml).toContain('Winter 2027 Anime Catalog');
    expect(seasonHtml).toContain('index, follow');

    const queryRes = await fetch(`${baseUrl}/discover?q=naruto`);
    expect(queryRes.status).toBe(200);
    expect(await queryRes.text()).toContain('content="noindex, follow"');
  });

  it('sets noindex on personal library and reader pages', async () => {
    const r = await fetch(`${baseUrl}/library`);
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('content="noindex, follow"');
  });

  it('generates a comprehensive sitemap.xml with >700 URLs, clean /season & /genre URLs, and clean robots.txt', async () => {
    const smRes = await fetch(`${baseUrl}/sitemap.xml`);
    expect(smRes.status).toBe(200);
    const xml = await smRes.text();
    const urlCount = (xml.match(/<url>/g) || []).length;
    expect(urlCount).toBeGreaterThan(700);
    expect(xml).toContain('<lastmod>');
    expect(xml).toContain('/calendar</loc>');
    expect(xml).toContain('/season/winter-2027</loc>');
    expect(xml).toContain('/genre/fantasy</loc>');
    expect(xml).toContain('/anime/154587-');

    const robRes = await fetch(`${baseUrl}/robots.txt`);
    const rob = await robRes.text();
    expect(rob).toContain('Disallow: /api/');
    expect(rob).toContain('Disallow: /read/');
    expect(rob).toContain('Sitemap:');
  });
});
