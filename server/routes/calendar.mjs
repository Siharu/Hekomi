import { sendJson } from '../lib/http.mjs';

export function handleCalendarRoutes(req, res, url, store) {
  if (req.method !== 'GET' || url.pathname !== '/api/calendar') return false;
  const data = store.getCalendarData();
  sendJson(res, 200, data, { 'Cache-Control': 'public, max-age=300' });
  return true;
}
