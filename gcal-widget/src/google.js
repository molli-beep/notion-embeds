import { findJoinLink } from './ics.js';

const SCOPES = ['https://www.googleapis.com/auth/calendar.readonly', 'openid', 'email'];

export function authUrl(env, redirectUri, state) {
  const p = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'select_account consent',
    include_granted_scopes: 'true',
    state,
  });
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + p;
}

async function tokenRequest(body) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error_description || json.error || 'token_error');
    err.status = res.status;
    err.code = json.error;
    throw err;
  }
  return json;
}

export async function exchangeCode(env, code, redirectUri) {
  return tokenRequest({
    code,
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });
}

// Access tokens live about an hour; keep them per isolate so every widget refresh
// doesn't trade the refresh token again.
const accessCache = new Map();

export async function accessToken(env, refreshToken) {
  const hit = accessCache.get(refreshToken);
  if (hit && hit.exp > Date.now() + 60_000) return hit.token;
  const json = await tokenRequest({
    refresh_token: refreshToken,
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    grant_type: 'refresh_token',
  });
  accessCache.set(refreshToken, { token: json.access_token, exp: Date.now() + (json.expires_in || 3000) * 1000 });
  if (accessCache.size > 500) accessCache.delete(accessCache.keys().next().value);
  return json.access_token;
}

/** Forget a cached access token (after Google says it's no longer valid). */
export function forget(refreshToken) {
  accessCache.delete(refreshToken);
}

/**
 * Disconnect: revoke the Google grant. Google then refuses every token from it,
 * so every embed made with this connection stops showing its events.
 */
export async function revoke(refreshToken) {
  forget(refreshToken);
  const res = await fetch('https://oauth2.googleapis.com/revoke', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token: refreshToken }),
  });
  // 400 invalid_token means it was already revoked: that's a success for us.
  return res.ok || res.status === 400;
}

async function gapi(token, path, params) {
  const res = await fetch('https://www.googleapis.com/calendar/v3/' + path + (params ? '?' + new URLSearchParams(params) : ''), {
    headers: { authorization: 'Bearer ' + token },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.error?.message || 'google_error');
    err.status = res.status;
    throw err;
  }
  return json;
}

export async function listCalendars(token) {
  const json = await gapi(token, 'users/me/calendarList', { minAccessRole: 'reader', maxResults: '250' });
  return (json.items || []).map((c) => ({
    id: c.id,
    name: c.summaryOverride || c.summary,
    color: c.backgroundColor,
    primary: !!c.primary,
  }));
}

export async function listEvents(token, calendarId, start, end) {
  const json = await gapi(token, `calendars/${encodeURIComponent(calendarId)}/events`, {
    timeMin: start.toISOString(),
    timeMax: end.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '500',
  });
  return (json.items || [])
    .filter((e) => e.status !== 'cancelled')
    .filter((e) => !(e.attendees || []).some((a) => a.self && a.responseStatus === 'declined'))
    .map((e) => ({
      id: e.id,
      title: e.summary || '(No title)',
      start: e.start?.dateTime ? { dateTime: e.start.dateTime } : { date: e.start?.date },
      end: e.end?.dateTime ? { dateTime: e.end.dateTime } : { date: e.end?.date },
      allDay: !e.start?.dateTime,
      location: e.location || undefined,
      join: e.hangoutLink
        || (e.conferenceData?.entryPoints || []).find((p) => p.entryPointType === 'video')?.uri
        || findJoinLink(e.location, e.description),
      url: e.htmlLink,
    }));
}
