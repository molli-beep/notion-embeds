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

const PRODUCT = 'notion-calendar-widget';
const OWNERSHIP_TTL = 3600; // seconds

// Ask the shop (through the SHOP service binding; keep this host, the shop picks the cookie name from it) who is signed in, or whether a customer still owns the widget.
async function entitlement(env, { cookie, customer }) {
  if (!env.SHOP) return null;
  const q = new URLSearchParams({ product: PRODUCT });
  if (customer) q.set('customer', customer);
  const headers = { accept: 'application/json' };
  if (cookie) headers.cookie = cookie;
  if (env.INTERNAL_SECRET) headers['x-internal-secret'] = env.INTERNAL_SECRET;
  const res = await env.SHOP.fetch('https://shop.virtuallymolli.com/internal/entitlement?' + q, { headers });
  if (!res.ok) throw new Error('entitlement_' + res.status);
  return res.json();
}

// A refunded buyer's links stop working. Answers are cached for an hour, and a shop outage never breaks embeds.
async function stillOwns(env, customer, ctx) {
  if (!env.SHOP) return true;
  const cache = caches.default;
  const key = new Request('https://owns-cache.internal/?c=' + encodeURIComponent(customer));
  const hit = await cache.match(key);
  if (hit) return (await hit.text()) === '1';
  let owns;
  try {
    owns = (await entitlement(env, { customer })).owns !== false;
  } catch (e) {
    console.error('entitlement check failed', e);
    return true;
  }
  const put = cache.put(key, new Response(owns ? '1' : '0', { headers: { 'cache-control': `max-age=${OWNERSHIP_TTL}` } }));
  if (ctx) ctx.waitUntil(put);
  return owns;
}

// Every link carries a signed pass. Passes made from the shop sign-in name the customer (never their email).
// Passes made with the old access code have no customer and keep working.
async function hasAccess(env, token, ctx) {
  const p = await verify(token || '', secret(env));
  if (!p || p.t !== 'access') return false;
  if (p.u) return stillOwns(env, String(p.u), ctx);
  return true;
}

const SEALED = 'e.';
const sealId = async (env, value) => SEALED + (await seal({ u: value }, secret(env), { fixed: true }));
// Calendar links and Google calendar IDs (often an email address) travel encrypted in embed URLs.
async function icsParam(env, raw) {
  if (raw && raw.startsWith(SEALED)) {
    const o = await unseal(raw.slice(SEALED.length), secret(env));
    return o && typeof o.u === 'string' ? o.u : null;
  }
  return raw;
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
  if (payload.error) console.error('[gcal] sign-in callback error:', payload.error);
  // Hands the sealed grant back to the builder. Google's sign-in pages often cut window.opener,
  // so it also goes out on a BroadcastChannel and through localStorage (same origin as the builder).
  // If this page isn't a popup (pop-ups blocked), it sends the person back to the builder instead.
  const data = JSON.stringify(payload).replace(/</g, '\\u003c');
  const html = `<!doctype html><meta charset="utf-8"><title>Connecting…</title>
<body style="font-family:Figtree,system-ui,sans-serif;color:#2a2a2a;padding:32px">
<p id="m">Connecting your Google Calendar…</p>
<script>
  var d = Object.assign({ type: 'gcal-widget-auth', id: Math.random().toString(36).slice(2), at: Date.now() }, ${data});
  try { if (window.opener) window.opener.postMessage(d, ${JSON.stringify(origin)}); } catch (e) {}
  try { new BroadcastChannel('gcal-widget-auth').postMessage(d); } catch (e) {}
  try { localStorage.setItem('gcw-auth-result', JSON.stringify(d)); } catch (e) {}
  // A pop-up closes itself. If this is a full tab (pop-ups blocked), close() does nothing, so go back to the builder.
  setTimeout(function () { try { window.close(); } catch (e) {} }, 300);
  setTimeout(function () {
    if (window.opener || window.name === 'gcal-auth') {
      document.getElementById('m').textContent = d.error ? 'Google sign-in didn\\'t finish. Close this tab and try again.' : 'Connected. You can close this tab and go back to the builder.';
    } else {
      location.replace(${JSON.stringify(origin)} + '/tools/notion-google-calendar/');
    }
  }, 900);
</script>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

// The widget lives under this path, e.g. shop.virtuallymolli.com/tools/notion-google-calendar/
const BASE = '/tools/notion-google-calendar';

function withAuthUser(link, email) {
  try {
    const u = new URL(link);
    if (u.hostname !== 'www.google.com' && u.hostname !== 'calendar.google.com') return link;
    u.searchParams.set('authuser', email);
    return u.toString();
  } catch {
    return link;
  }
}

async function route(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname === '/' || url.pathname === BASE) return Response.redirect(url.origin + BASE + '/' + url.search, 301);
  if (!url.pathname.startsWith(BASE + '/')) return null;
  const pathname = url.pathname.slice(BASE.length);
  const k = url.searchParams.get('k');

  if (pathname === '/api/config') {
    return json({ google: googleReady(env), shop: !!env.SHOP, code: !!env.ACCESS_CODE });
  }

  // Signed in to the shop and owns the widget? Hand out a pass, no code needed.
  if (pathname === '/api/access/session') {
    if (!env.SHOP) return json({ available: false });
    let e;
    try {
      e = await entitlement(env, { cookie: request.headers.get('cookie') || '' });
    } catch (err) {
      console.error(err);
      return json({ available: true, error: true });
    }
    if (!e || !e.signedIn) return json({ available: true, signedIn: false });
    if (!e.owns || !e.customerId) return json({ available: true, signedIn: true, owns: false });
    const token = await sign({ t: 'access', iat: Math.floor(Date.now() / 1000), u: String(e.customerId) }, secret(env));
    return json({ available: true, signedIn: true, owns: true, token });
  }

  if (pathname === '/api/access' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const code = String(body.code || '').trim().toUpperCase();
    const valid = String(env.ACCESS_CODE || '').trim().toUpperCase();
    if (!valid) return fail(410, 'Access codes are retired. Open this from your Shortcut Shop library instead.');
    if (!code || !safeEqual(code, valid)) {
      await new Promise((r) => setTimeout(r, 400));
      return fail(401, "That code didn't work. Check it against your library and try again.");
    }
    return json({ token: await sign({ t: 'access', iat: Math.floor(Date.now() / 1000) }, secret(env)) });
  }

  if (pathname === '/api/access/check') {
    return json({ ok: await hasAccess(env, k, ctx) });
  }

  if (pathname.startsWith('/api/')) {
    if (!(await hasAccess(env, k, ctx))) return fail(401, 'locked');
  }

  if (pathname === '/api/ics') {
    const range = parseRange(url);
    if (!range) return fail(400, 'Bad date range.');
    const raw = url.searchParams.get('url') || '';
    const wasSealed = raw.startsWith(SEALED);
    const norm = normalizeIcsUrl(await icsParam(env, raw), { allowHttp: env.DEV_ALLOW_HTTP_ICS === '1' });
    if (!norm) return fail(400, "That doesn't look like a calendar link. Paste a public Google Calendar or .ics link.");
    try {
      const text = await fetchIcsText(norm.url, ctx);
      const events = parseIcs(text, range.start, range.end, { calendarId: norm.calendarId });
      // A plain link comes from the builder checking it: send back the encrypted form for the embed URL.
      return json(wasSealed ? { events } : { events, sealed: await sealId(env, norm.url) });
    } catch (e) {
      if (e.status === 404 || e.status === 403 || e.status === 401) {
        return fail(404, "We couldn't open that calendar. Make sure it's shared publicly, or use the secret iCal address.");
      }
      if (e.status === 422) return fail(422, "That link didn't return a calendar feed.");
      return fail(502, "That calendar didn't load. We'll try again on the next refresh.");
    }
  }

  if (pathname === '/api/google/disconnect' && request.method === 'POST') {
    if (!googleReady(env)) return fail(503, 'Google sign-in is not set up yet.');
    const body = await request.json().catch(() => ({}));
    const grant = await unseal(typeof body.g === 'string' ? body.g : '', secret(env));
    if (!grant || !grant.rt) return json({ ok: true });
    const ok = await google.revoke(grant.rt).catch(() => false);
    return ok ? json({ ok: true }) : fail(502, "Google didn't answer. Try Disconnect again in a minute.");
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
        const cals = await google.listCalendars(token);
        for (const c of cals) {
          c.id = await sealId(env, c.id);
          // Google names the main calendar after the account's email. Keep emails out of embed links.
          if (c.name && c.name.includes('@')) c.name = c.primary ? 'Main calendar' : c.name.split('@')[0];
        }
        return json({ email: grant.e || null, calendars: cals });
      }
      const range = parseRange(url);
      if (!range) return fail(400, 'Bad date range.');
      const cal = (await icsParam(env, url.searchParams.get('cal') || 'primary')) || '';
      if (!cal) return fail(400, 'Reconnect Google in the builder to refresh this link.');
      const events = await google.listEvents(token, cal, range.start, range.end);
      // Open events in the Google account that made this embed, not whichever one the browser picks.
      // The email is added here, in the response, so it never sits in the embed URL.
      if (grant.e) for (const ev of events) ev.url = withAuthUser(ev.url, grant.e);
      return json({ events: events.sort((a, b) => sortKey(a) - sortKey(b)) });
    } catch (e) {
      if (e.status === 401) {
        google.forget(grant.rt);
        return fail(401, 'Google access was removed. Reconnect Google in the builder and copy your new link.');
      }
      if (e.status === 404) return fail(404, "That calendar isn't on this Google account anymore.");
      return fail(502, "Google didn't answer. We'll try again on the next refresh.");
    }
  }

  if (pathname === '/auth/google') {
    if (!googleReady(env)) return new Response('Google sign-in is not set up yet.', { status: 503 });
    if (!(await hasAccess(env, k, ctx))) return new Response('Open the builder from your Shortcut Shop library first.', { status: 401 });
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
