import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDataStore } from './server/lib/store.mjs';
import { sendJson, sendText, securityHeaders } from './server/lib/http.mjs';
import { handleCatalogRoutes } from './server/routes/catalog.mjs';
import { handleCalendarRoutes } from './server/routes/calendar.mjs';
import { handleMangaDexRoutes } from './server/routes/manga.mjs';
import { handleMalRoutes } from './server/routes/mal.mjs';
import { handleMediaRoutes } from './server/routes/media.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(ROOT, 'dist');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const DATA_DIR = fs.existsSync(path.join(ROOT, 'data', 'meta.json'))
  ? path.join(ROOT, 'data')
  : path.join(process.cwd(), 'data');
const store = createDataStore(DATA_DIR);

function serveStaticFile(res, filePath, immutable = false) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext] || 'application/octet-stream';
    const data = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': data.length,
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
      ...securityHeaders(),
    });
    res.end(data);
    return true;
  } catch {
    return false;
  }
}

function safeResolve(baseDir, reqPath) {
  const clean = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  const full = path.join(baseDir, clean);
  if (!full.startsWith(baseDir)) return null;
  return full;
}

export function requestHandler(req, res) {
  const host = req.headers.host || `localhost:${PORT}`;
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const url = new URL(req.url || '/', `${proto}://${host}`);

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      version: '1.0.0',
      snapshot: store.meta.counts,
      generatedAt: store.meta.generatedAt,
    });
  }

  if (url.pathname.startsWith('/api/')) {
    if (handleCatalogRoutes(req, res, url, store)) return;
    if (handleCalendarRoutes(req, res, url, store)) return;
    if (handleMangaDexRoutes(req, res, url)) return;
    if (handleMalRoutes(req, res, url, PORT)) return;
    if (handleMediaRoutes(req, res, url)) return;
    return sendJson(res, 404, { error: 'Unknown API endpoint.' });
  }

  if (req.method === 'GET' && url.pathname === '/robots.txt') {
    const origin = `${proto}://${host}`;
    return sendText(res, 200, `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
  }

  if (req.method === 'GET' && url.pathname === '/sitemap.xml') {
    const origin = `${proto}://${host}`;
    const urls = [
      '/',
      '/discover',
      '/calendar',
      '/library',
      ...store.anime.slice(0, 60).map((a) => `/anime/${a.id}-${a.slug}`),
      ...store.manga.slice(0, 40).map((m) => `/manga/${m.id}`),
    ];
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.map((u) => `  <url><loc>${origin}${u}</loc></url>`).join('\n') +
      '\n</urlset>';
    return sendText(res, 200, xml, 'application/xml; charset=utf-8');
  }

  // Serve built assets from dist/ or fallback public/
  if (req.method === 'GET' || req.method === 'HEAD') {
    const reqPath = decodeURIComponent(url.pathname);
    if (reqPath !== '/') {
      const distFile = safeResolve(DIST_DIR, reqPath);
      if (distFile && serveStaticFile(res, distFile, reqPath.startsWith('/assets/'))) return;
      const pubFile = safeResolve(PUBLIC_DIR, reqPath);
      if (pubFile && serveStaticFile(res, pubFile, false)) return;
      // Never return HTML for missing JS/CSS/media assets
      if (reqPath.startsWith('/assets/') || /\.[a-z0-9]{2,12}$/i.test(reqPath)) {
        return sendText(res, 404, 'Asset not found.');
      }
    }

    // SPA fallback to dist/index.html
    const indexHtml = path.join(DIST_DIR, 'index.html');
    if (serveStaticFile(res, indexHtml, false)) return;
    return sendText(
      res,
      503,
      'Hekomi frontend is not built yet. Run "npm run build" first.',
      'text/plain; charset=utf-8',
    );
  }

  return sendJson(res, 405, { error: 'Method not allowed.' });
}

export default requestHandler;

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain && !process.env.VERCEL) {
  const server = http.createServer(requestHandler);
  server.listen(PORT, () => {
    console.log(`Hekomi v1.0 running at http://localhost:${PORT} (${store.meta.counts.totalAnimeSearchable} anime, ${store.meta.counts.manga} manga)`);
  });
}
