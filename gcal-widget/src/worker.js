import { sign, verify, seal, unseal, safeEqual } from './crypto.js';
import { normalizeIcsUrl, parseIcs, sortKey } from './ics.js';
import * as google from './google.js';

const MAX_RANGE_DAYS = 62;
const ICS_TTL = 300; // seconds
const MAX_ICS_BYTES = 5 * 1024 * 1024;

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });

const fail = (status, error) => json({ error }, status);

function secret(env) {
  if (!env.APP_SECRET) throw new Error('APP_SECRET is not set');
  return env.APP_SECRET;
}

async function hasAccess(env, token) {
  const p = await verify(token || '', secret(env));
  return !!(p && p.t === 'access');
}

function parseRange(url) {
  const start = new Date(url.searchParams.get('start') || '');
  const end = new Date(url.searchParams.get('end') || '');
  if (isNaN(start) || isNaN(end) || end <= start) return null;
  if (end - start > MAX_RANGE_DAYS * 86400000) return null;
  return { start, end };
}

const googleReady = (env) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

async function fetchIcsText(icsUrl, ctx) {
  const cache = caches.default;
  const key = new Request('https://ics-cache.internal/?u=' + encodeURIComponent(icsUrl));
  const hit = await cache.match(key);
  if (hit) return hit.text();
  const res = await fetch(icsUrl, {
    headers: { accept: 'text/calendar, */*', 'user-agent': 'NotionCalendarWidget/2.0' },
    signal: AbortSignal.timeout(10000),
    redirect: 'follow',
  });
  if (!res.ok) {
    const err = new Error('ics_fetch_' + res.status);
    err.status = res.status;
    throw err;
  }
  const len = Number(res.headers.get('content-length') || 0);
  if (len > MAX_ICS_BYTES) throw Object.assign(new Error('too_big'), { status: 413 });
  const text = await res.text();
  if (text.length > MAX_ICS_BYTES) throw Object.assign(new Error('too_big'), { status: 413 });
  if (!text.includes('BEGIN:VCALENDAR')) throw Object.assign(new Error('not_ics'), { status: 422 });
  ctx.waitUntil(cache.put(key, new Response(text, { headers: { 'cache-control': `max-age=${ICS_TTL}` } })));
  return text;
}

function callbackPage(origin, payload) {
  // Hands the sealed grant back to the builder window that opened the popup.
  const data = JSON.stringify(payload).replace(/</g, '\\u003c');
  const html = `<!doctype html><meta charset="utf-8"><title>Connecting…</title>
<body style="font-family:Figtree,system-ui,sans-serif;color:#2a2a2a;padding:32px">
<p id="m">Connecting your Google Calendar…</p>
<script>
  var d = ${data};
  try { if (window.opener) { window.opener.postMessage(Object.assign({ type: 'gcal-widget-auth' }, d), ${JSON.stringify(origin)}); window.close(); } } catch (e) {}
  setTimeout(function () {
    document.getElementById('m').textContent = d.error ? 'Google sign-in didn\\'t finish. Close this tab and try again.' : 'Connected. You can close this tab and go back to the builder.';
  }, 400);
</script>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

// The widget lives under this path, e.g. shop.virtuallymolli.com/tools/notion-google-calendar/
const BASE = '/tools/notion-google-calendar';

async function route(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname === '/' || url.pathname === BASE) return Response.redirect(url.origin + BASE + '/' + url.search, 301);
  if (!url.pathname.startsWith(BASE + '/')) return null;
  const pathname = url.pathname.slice(BASE.length);
  const k = url.searchParams.get('k');

  if (pathname === '/api/config') {
    return json({ google: googleReady(env) });
  }

  if (pathname === '/api/access' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const code = String(body.code || '').trim().toUpperCase();
    const valid = String(env.ACCESS_CODE || '').trim().toUpperCase();
    if (!valid) return fail(500, 'Access codes are not set up yet.');
    if (!code || !safeEqual(code, valid)) {
      await new Promise((r) => setTimeout(r, 400));
      return fail(401, "That code didn't work. Check it against your library and try again.");
    }
    return json({ token: await sign({ t: 'access', iat: Math.floor(Date.now() / 1000) }, secret(env)) });
  }

  if (pathname === '/api/access/check') {
    return json({ ok: await hasAccess(env, k) });
  }

  if (pathname.startsWith('/api/')) {
    if (!(await hasAccess(env, k))) return fail(401, 'locked');
  }

  if (pathname === '/api/ics') {
    const range = parseRange(url);
    if (!range) return fail(400, 'Bad date range.');
    const norm = normalizeIcsUrl(url.searchParams.get('url'), { allowHttp: env.DEV_ALLOW_HTTP_ICS === '1' });
    if (!norm) return fail(400, "That doesn't look like a calendar link. Paste a public Google Calendar or .ics link.");
    try {
      const text = await fetchIcsText(norm.url, ctx);
      const events = parseIcs(text, range.start, range.end, { calendarId: norm.calendarId });
      return json({ events });
    } catch (e) {
      if (e.status === 404 || e.status === 403 || e.status === 401) {
        return fail(404, "We couldn't open that calendar. Make sure it's shared publicly, or use the secret iCal address.");
      }
      if (e.status === 422) return fail(422, "That link didn't return a calendar feed.");
      return fail(502, "That calendar didn't load. We'll try again on the next refresh.");
    }
  }

  if (pathname === '/api/google/calendars' || pathname === '/api/google/events') {
    if (!googleReady(env)) return fail(503, 'Google sign-in is not set up yet.');
    const grant = await unseal(url.searchParams.get('g') || '', secret(env));
    if (!grant || !grant.rt) return fail(401, 'Reconnect Google in the builder to refresh this link.');
    let token;
    try {
      token = await google.accessToken(env, grant.rt);
    } catch (e) {
      if (e.code === 'invalid_grant') return fail(401, 'Google access was removed. Reconnect Google in the builder and copy your new link.');
      return fail(502, "Google didn't answer. We'll try again on the next refresh.");
    }
    try {
      if (pathname === '/api/google/calendars') {
        return json({ email: grant.e || null, calendars: await google.listCalendars(token) });
      }
      const range = parseRange(url);
      if (!range) return fail(400, 'Bad date range.');
      const cal = url.searchParams.get('cal') || 'primary';
      const events = await google.listEvents(token, cal, range.start, range.end);
      return json({ events: events.sort((a, b) => sortKey(a) - sortKey(b)) });
    } catch (e) {
      if (e.status === 404) return fail(404, "That calendar isn't on this Google account anymore.");
      return fail(502, "Google didn't answer. We'll try again on the next refresh.");
    }
  }

  if (pathname === '/auth/google') {
    if (!googleReady(env)) return new Response('Google sign-in is not set up yet.', { status: 503 });
    if (!(await hasAccess(env, k))) return new Response('Enter your access code in the builder first.', { status: 401 });
    const state = await sign({ t: 'state', exp: Date.now() + 10 * 60 * 1000, n: crypto.randomUUID() }, secret(env));
    return Response.redirect(google.authUrl(env, url.origin + BASE + '/auth/google/callback', state), 302);
  }

  if (pathname === '/auth/google/callback') {
    const st = await verify(url.searchParams.get('state') || '', secret(env));
    if (!st || st.t !== 'state' || st.exp < Date.now()) return callbackPage(url.origin, { error: 'expired' });
    if (url.searchParams.get('error')) return callbackPage(url.origin, { error: url.searchParams.get('error') });
    try {
      const tok = await google.exchangeCode(env, url.searchParams.get('code') || '', url.origin + BASE + '/auth/google/callback');
      if (!tok.refresh_token) return callbackPage(url.origin, { error: 'no_refresh_token' });
      let email = null;
      try {
        const payload = JSON.parse(atob(tok.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        email = payload.email || null;
      } catch { /* email is only for display */ }
      const g = await seal({ rt: tok.refresh_token, e: email }, secret(env));
      return callbackPage(url.origin, { grant: g, email });
    } catch {
      return callbackPage(url.origin, { error: 'exchange_failed' });
    }
  }

  return null;
}

export default {
  async fetch(request, env, ctx) {
    try {
      const res = await route(request, env, ctx);
      if (res) return res;
    } catch (e) {
      console.error(e);
      return fail(500, 'Something went wrong on our side.');
    }
    return env.ASSETS.fetch(request);
  },
};
