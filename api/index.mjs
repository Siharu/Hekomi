import { requestHandler } from '../server.mjs';

/**
 * Vercel serverless entry point for /api/*, /robots.txt, and /sitemap.xml.
 * Restores the original request path from the __path rewrite param while
 * preserving all original query parameters.
 */
export default function handler(req, res) {
  const parsed = new URL(req.url || '/', 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__path');
  if (rewrittenPath) {
    parsed.searchParams.delete('__path');
    const qs = parsed.searchParams.toString();
    req.url = qs ? `${rewrittenPath}?${qs}` : rewrittenPath;
  }
  return requestHandler(req, res);
}
