import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDataStore } from './server/lib/store.mjs';
import { sendJson, sendText, securityHeaders } from './server/lib/http.mjs';
import { buildPageSeo, buildRobotsTxt, buildSitemapXml, getPublicOrigin, renderSeoHtml } from './server/lib/seo.mjs';
import { handleCatalogRoutes } from './server/routes/catalog.mjs';
import { handleCalendarRoutes } from './server/routes/calendar.mjs';
import { handleMangaDexRoutes } from './server/routes/manga.mjs';
import { handleMalRoutes } from './server/routes/mal.mjs';
import { handleMediaRoutes } from './server/routes/media.mjs';
import { handleExtraRoutes } from './server/routes/extras.mjs';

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
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const DATA_DIR = fs.existsSync(path.join(ROOT, 'data', 'meta.json'))
  ? path.join(ROOT, 'data')
  : path.join(process.cwd(), 'data');
const store = createDataStore(DATA_DIR);

let cachedIndexHtml = null;
function loadIndexTemplate() {
  if (cachedIndexHtml && process.env.NODE_ENV === 'production') return cachedIndexHtml;
  const candidates = [
    path.join(DIST_DIR, 'index.html'),
    path.join(process.cwd(), 'dist', 'index.html'),
  ];
  for (const file of candidates) {
    try {
      const content = fs.readFileSync(file, 'utf8');
      cachedIndexHtml = content;
      return content;
    } catch {}
  }
  return null;
}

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
  const publicOrigin = getPublicOrigin(req);

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      version: '1.0.0',
      snapshot: store.meta.counts,
      generatedAt: store.meta.generatedAt,
    });
  }

  if (url.pathname.startsWith('/api/')) {
    if (handleExtraRoutes(req, res, url, store)) return;
    if (handleCatalogRoutes(req, res, url, store)) return;
    if (handleCalendarRoutes(req, res, url, store)) return;
    if (handleMangaDexRoutes(req, res, url)) return;
    if (handleMalRoutes(req, res, url, PORT)) return;
    if (handleMediaRoutes(req, res, url)) return;
    return sendJson(res, 404, { error: 'Unknown API endpoint.' });
  }

  if (req.method === 'GET' && url.pathname === '/robots.txt') {
    return sendText(res, 200, buildRobotsTxt(publicOrigin), 'text/plain; charset=utf-8', {
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    });
  }

  if (req.method === 'GET' && url.pathname === '/sitemap.xml') {
    return sendText(res, 200, buildSitemapXml(store, publicOrigin), 'application/xml; charset=utf-8', {
      'Cache-Control': 'public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400',
    });
  }

  // Serve built static assets from dist/ or fallback public/, and SSR-injected HTML for pages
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

    const template = loadIndexTemplate();
    if (!template) {
      return sendText(
        res,
        503,
        'Hekomi frontend is not built yet. Run "npm run build" first.',
        'text/plain; charset=utf-8',
      );
    }

    const seo = buildPageSeo(url, store, publicOrigin);
    const html = renderSeoHtml(template, seo);
    const robotsHeader = String(seo.robots || '').startsWith('noindex')
      ? { 'X-Robots-Tag': 'noindex, follow' }
      : {};
    res.writeHead(seo.status, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(html),
      'Cache-Control':
        seo.status === 200
          ? 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400'
          : 'no-store',
      ...securityHeaders(),
      ...robotsHeader,
    });
    res.end(req.method === 'HEAD' ? undefined : html);
    return;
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
