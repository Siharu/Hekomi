import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import { requestHandler } from '../../server.mjs';

let server;
let baseUrl;

beforeAll(async () => {
  server = http.createServer(requestHandler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe('Hekomi API server', () => {
  it('responds healthy with snapshot metadata', async () => {
    const r = await fetch(`${baseUrl}/api/health`);
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.ok).toBe(true);
    expect(body.snapshot.totalAnimeSearchable).toBeGreaterThan(1000);
  });

  it('serves home, catalog, calendar, and robots/sitemap locally', async () => {
    const [homeR, catR, calR, robR] = await Promise.all([
      fetch(`${baseUrl}/api/home`),
      fetch(`${baseUrl}/api/catalog?type=anime&limit=5`),
      fetch(`${baseUrl}/api/calendar`),
      fetch(`${baseUrl}/robots.txt`),
    ]);
    expect(homeR.status).toBe(200);
    expect(catR.status).toBe(200);
    expect((await catR.json()).items).toHaveLength(5);
    expect(calR.status).toBe(200);
    expect((await calR.json()).days).toHaveLength(7);
    expect(robR.status).toBe(200);
    expect(await robR.text()).toContain('Sitemap:');
  });

  it('blocks non-allowlisted hosts on the image proxy', async () => {
    const r = await fetch(`${baseUrl}/api/img?url=${encodeURIComponent('http://127.0.0.1:80/secret')}`);
    expect(r.status).toBe(403);
    const r2 = await fetch(`${baseUrl}/api/img?url=${encodeURIComponent('https://evil.example/img.png')}`);
    expect(r2.status).toBe(403);
  });

  it('reports MAL auth status cleanly when unconfigured', async () => {
    const r = await fetch(`${baseUrl}/api/mal/auth/status`);
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.connected).toBe(false);
  });

  it('returns 404 instead of HTML for missing static assets', async () => {
    const r = await fetch(`${baseUrl}/assets/does-not-exist.js`);
    expect(r.status).toBe(404);
    expect(r.headers.get('content-type')).not.toContain('text/html');
  });

  it('Vercel api/index.mjs restores rewritten __path and query params', async () => {
    const { default: vercelHandler } = await import('../../api/index.mjs');
    const vServer = http.createServer(vercelHandler);
    await new Promise((resolve) => vServer.listen(0, '127.0.0.1', resolve));
    const vBase = `http://127.0.0.1:${vServer.address().port}`;
    try {
      const r = await fetch(`${vBase}/api/index?__path=/api/catalog&type=anime&limit=3`);
      expect(r.status).toBe(200);
      const body = await r.json();
      expect(body.items).toHaveLength(3);

      const rob = await fetch(`${vBase}/api/index?__path=/robots.txt`);
      expect(rob.status).toBe(200);
      expect(await rob.text()).toContain('Sitemap:');
    } finally {
      await new Promise((resolve) => vServer.close(resolve));
    }
  });
});
