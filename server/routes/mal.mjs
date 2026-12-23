import crypto from 'node:crypto';
import { readJsonBody, redirect, sendJson } from '../lib/http.mjs';

const MAL_SESSION_COOKIE = 'folio_mal_session';
const MAL_FLOW_COOKIE = 'folio_mal_oauth';
const FALLBACK_DEV_SECRET = crypto.randomBytes(32).toString('base64url');

function getSessionSecret() {
  return process.env.FOLIO_SESSION_SECRET || (process.env.NODE_ENV === 'production' ? '' : FALLBACK_DEV_SECRET);
}

export function malAuthConfigured() {
  return Boolean(process.env.MAL_CLIENT_ID && process.env.MAL_CLIENT_SECRET && getSessionSecret());
}

function sessionKey() {
  const secret = getSessionSecret();
  if (!secret) throw new Error('Hekomi MAL sign-in is not configured.');
  return crypto.createHash('sha256').update(secret).digest();
}

function sealJson(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', sessionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

function unsealJson(value) {
  try {
    const raw = Buffer.from(String(value || ''), 'base64url');
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const encrypted = raw.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', sessionKey(), iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8'));
  } catch {
    return null;
  }
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return '';
}

function isSecureRequest(req) {
  return (
    process.env.NODE_ENV === 'production' ||
    String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https'
  );
}

function cookieHeader(req, name, value, maxAge) {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isSecureRequest(req) ? '; Secure' : ''}`;
}

function getMalRedirectUri(req, port) {
  const configured = String(process.env.MAL_REDIRECT_URI || '').trim();
  if (configured) return configured;
  const renderUrl = String(process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, '');
  if (renderUrl) return `${renderUrl}/api/mal/auth/callback`;
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = req.headers.host || `localhost:${port}`;
  return `${proto}://${host}/api/mal/auth/callback`;
}

async function postMalToken(form) {
  const response = await fetch('https://myanimelist.net/v1/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: form,
    signal: AbortSignal.timeout(12000),
  });
  const text = await response.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = { message: text.slice(0, 300) }; }
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.message || `MAL token exchange failed (${response.status}).`);
  }
  return data;
}

async function getMalSession(req, res) {
  const session = unsealJson(readCookie(req, MAL_SESSION_COOKIE));
  if (session && session.accessToken && Number(session.expiresAt || 0) > Date.now() + 60000) return session;
  if (!session || !session.refreshToken || !malAuthConfigured()) return null;
  try {
    const form = new URLSearchParams({
      client_id: process.env.MAL_CLIENT_ID,
      client_secret: process.env.MAL_CLIENT_SECRET,
      grant_type: 'refresh_token',
      refresh_token: session.refreshToken,
    });
    const token = await postMalToken(form);
    const updated = {
      accessToken: token.access_token,
      refreshToken: token.refresh_token || session.refreshToken,
      expiresAt: Date.now() + (Number(token.expires_in) || 2592000) * 1000,
      username: session.username || '',
    };
    res.setHeader('Set-Cookie', cookieHeader(req, MAL_SESSION_COOKIE, sealJson(updated), 60 * 60 * 24 * 180));
    return updated;
  } catch {
    res.setHeader('Set-Cookie', cookieHeader(req, MAL_SESSION_COOKIE, '', 0));
    return null;
  }
}

export function handleMalRoutes(req, res, url, port = 4173) {
  if (!url.pathname.startsWith('/api/mal/')) return false;

  (async () => {
    try {
      if (req.method === 'GET' && url.pathname === '/api/mal/auth/status') {
        const session = malAuthConfigured() ? await getMalSession(req, res) : null;
        return sendJson(res, 200, {
          configured: malAuthConfigured(),
          connected: Boolean(session?.accessToken),
          username: session?.username || '',
        });
      }

      if (req.method === 'GET' && url.pathname === '/api/mal/auth/start') {
        if (!malAuthConfigured()) {
          return sendJson(res, 503, {
            error: 'MAL sign-in is not configured on this server (add MAL_CLIENT_ID, MAL_CLIENT_SECRET, FOLIO_SESSION_SECRET).',
          });
        }
        const state = crypto.randomBytes(24).toString('hex');
        const verifier = crypto.randomBytes(32).toString('base64url');
        const redirectUri = getMalRedirectUri(req, port);
        const flow = { state, verifier, redirectUri, expiresAt: Date.now() + 10 * 60 * 1000 };
        const authorize = new URL('https://myanimelist.net/v1/oauth2/authorize');
        authorize.search = new URLSearchParams({
          response_type: 'code',
          client_id: process.env.MAL_CLIENT_ID,
          code_challenge: verifier,
          code_challenge_method: 'plain',
          state,
          redirect_uri: redirectUri,
        }).toString();
        res.setHeader('Set-Cookie', cookieHeader(req, MAL_FLOW_COOKIE, sealJson(flow), 600));
        return redirect(res, authorize.toString(), 302);
      }

      if (req.method === 'GET' && url.pathname === '/api/mal/auth/callback') {
        const flow = unsealJson(readCookie(req, MAL_FLOW_COOKIE));
        const state = url.searchParams.get('state') || '';
        const code = url.searchParams.get('code') || '';
        if (!malAuthConfigured() || url.searchParams.get('error') || !flow || state !== flow.state || Date.now() > Number(flow.expiresAt || 0) || !code) {
          res.setHeader('Set-Cookie', cookieHeader(req, MAL_FLOW_COOKIE, '', 0));
          return redirect(res, '/library?mal=error', 303);
        }
        const token = await postMalToken(
          new URLSearchParams({
            client_id: process.env.MAL_CLIENT_ID,
            client_secret: process.env.MAL_CLIENT_SECRET,
            grant_type: 'authorization_code',
            code,
            code_verifier: flow.verifier,
            redirect_uri: flow.redirectUri,
          }),
        );
        let username = '';
        try {
          const profile = await fetch('https://api.myanimelist.net/v2/users/@me', {
            headers: { 'X-MAL-CLIENT-ID': process.env.MAL_CLIENT_ID, Authorization: `Bearer ${token.access_token}` },
            signal: AbortSignal.timeout(10000),
          });
          if (profile.ok) username = String((await profile.json()).name || '');
        } catch {}
        const session = {
          accessToken: token.access_token,
          refreshToken: token.refresh_token || '',
          expiresAt: Date.now() + (Number(token.expires_in) || 2592000) * 1000,
          username,
        };
        res.setHeader('Set-Cookie', [
          cookieHeader(req, MAL_SESSION_COOKIE, sealJson(session), 60 * 60 * 24 * 180),
          cookieHeader(req, MAL_FLOW_COOKIE, '', 0),
        ]);
        return redirect(res, '/library?mal=connected', 303);
      }

      if (req.method === 'POST' && url.pathname === '/api/mal/auth/logout') {
        res.setHeader('Set-Cookie', [
          cookieHeader(req, MAL_SESSION_COOKIE, '', 0),
          cookieHeader(req, MAL_FLOW_COOKIE, '', 0),
        ]);
        return sendJson(res, 200, { ok: true });
      }

      const clientId = process.env.MAL_CLIENT_ID;
      if (!clientId) return sendJson(res, 503, { error: 'MAL API is not configured on this server.' });
      const subPath = url.pathname.slice('/api/mal'.length);
      if (!['/me', '/list', '/update', '/search'].includes(subPath)) {
        return sendJson(res, 404, { error: 'Unknown MAL endpoint.' });
      }

      let session = null;
      if (subPath !== '/search') {
        session = await getMalSession(req, res);
        if (!session?.accessToken) return sendJson(res, 401, { error: 'Sign in with MyAnimeList first.' });
      }

      const headers = { 'X-MAL-CLIENT-ID': clientId, Accept: 'application/json' };
      if (session) headers.Authorization = `Bearer ${session.accessToken}`;

      if (subPath === '/list') {
        const fields = 'list_status,mean,genres,num_episodes,media_type,main_picture,start_date,status,start_season,studios,updated_at';
        let nextUrl = `https://api.myanimelist.net/v2/users/@me/animelist?limit=500&fields=${fields}`;
        const entries = [];
        const seen = new Set();
        let pages = 0;
        while (nextUrl && pages < 10) {
          const parsed = new URL(nextUrl);
          if (parsed.origin !== 'https://api.myanimelist.net') break;
          const r = await fetch(nextUrl, { headers, signal: AbortSignal.timeout(12000) });
          const data = await r.json();
          if (!r.ok) return sendJson(res, r.status, { error: data.message || 'Could not load MAL list.' });
          for (const row of data.data || []) {
            const id = row?.node?.id;
            if (id && !seen.has(id)) {
              seen.add(id);
              entries.push(row);
            }
          }
          nextUrl = data.paging?.next || '';
          pages += 1;
        }
        return sendJson(res, 200, { data: entries });
      }

      if (subPath === '/update' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const id = Number(body.id);
        if (!Number.isInteger(id) || id < 1) return sendJson(res, 400, { error: 'Valid anime ID required.' });
        const form = new URLSearchParams();
        for (const k of ['status', 'score', 'num_watched_episodes']) {
          if (body[k] !== undefined && body[k] !== null && body[k] !== '') form.set(k, String(body[k]));
        }
        const r = await fetch(`https://api.myanimelist.net/v2/anime/${id}/my_list_status`, {
          method: 'PATCH',
          headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form,
          signal: AbortSignal.timeout(12000),
        });
        const data = await r.json().catch(() => ({}));
        return sendJson(res, r.status, data);
      }

      if (subPath === '/me') {
        const r = await fetch('https://api.myanimelist.net/v2/users/@me?fields=name,picture', {
          headers,
          signal: AbortSignal.timeout(10000),
        });
        return sendJson(res, r.status, await r.json().catch(() => ({})));
      }

      if (subPath === '/search') {
        const q = String(url.searchParams.get('q') || '').trim();
        const r = await fetch(
          `https://api.myanimelist.net/v2/anime?q=${encodeURIComponent(q)}&limit=12&fields=mean,num_episodes,media_type,main_picture,start_season`,
          { headers, signal: AbortSignal.timeout(10000) },
        );
        return sendJson(res, r.status, await r.json().catch(() => ({})));
      }
    } catch (err) {
      return sendJson(res, 500, { error: err.message || 'MAL request failed.' });
    }
  })();

  return true;
}
