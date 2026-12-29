import ICAL from 'ical.js';

const URL_RE = /https?:\/\/[^\s<>"')]+/gi;
const MEETING_HOSTS = /(zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|whereby\.com|webex\.com|around\.co|riverside\.fm|streamyard\.com)/i;

export function findJoinLink(...texts) {
  for (const t of texts) {
    if (!t) continue;
    const m = String(t).match(URL_RE) || [];
    const hit = m.find((u) => MEETING_HOSTS.test(u));
    if (hit) return hit.replace(/[.,;]+$/, '');
  }
  return undefined;
}

// Turn what a buyer pastes into a fetchable https ICS URL.
// Accepts: Google "embed" links, Google public/secret .ics links, webcal:// links, and any other https .ics feed.
export function normalizeIcsUrl(input, { allowHttp = false } = {}) {
  if (!input || typeof input !== 'string') return null;
  let raw = input.trim();
  if (raw.startsWith('webcal://')) raw = 'https://' + raw.slice('webcal://'.length);
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' && !(allowHttp && u.protocol === 'http:')) return null;
  if (u.hostname === 'calendar.google.com' && u.pathname.startsWith('/calendar/embed')) {
    const src = u.searchParams.get('src');
    if (!src) return null;
    return { url: `https://calendar.google.com/calendar/ical/${encodeURIComponent(src)}/public/basic.ics`, calendarId: src };
  }
  let calendarId = null;
  const m = u.pathname.match(/\/calendar\/ical\/([^/]+)\//);
  if (u.hostname === 'calendar.google.com' && m) calendarId = decodeURIComponent(m[1]);
  return { url: u.toString(), calendarId };
}

function gcalDayUrl(d, calendarId) {
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const da = String(d.getUTCDate()).padStart(2, '0');
  return `https://calendar.google.com/calendar/r/day/${y}/${mo}/${da}` + (calendarId ? `?cid=${encodeURIComponent(calendarId)}` : '');
}

function toOut(time) {
  // All-day dates stay as plain dates so they don't drift across time zones.
  if (time.isDate) return { date: time.toString().slice(0, 10) };
  return { dateTime: time.toJSDate().toISOString() };
}

// Expand an ICS document into concrete events between rangeStart and rangeEnd (Date objects).
export function parseIcs(text, rangeStart, rangeEnd, { calendarId = null, maxEvents = 500 } = {}) {
  const comp = new ICAL.Component(ICAL.parse(text));
  for (const tz of comp.getAllSubcomponents('vtimezone')) {
    try { ICAL.TimezoneService.register(tz); } catch { /* ignore a bad zone */ }
  }
  const vevents = comp.getAllSubcomponents('vevent');
  const masters = new Map();
  const exceptions = [];
  for (const v of vevents) {
    if (v.hasProperty('recurrence-id')) exceptions.push(v);
    else masters.set(v.getFirstPropertyValue('uid') || Math.random().toString(36), new ICAL.Event(v));
  }
  for (const v of exceptions) {
    const master = masters.get(v.getFirstPropertyValue('uid'));
    if (master) master.relateException(new ICAL.Event(v));
    else masters.set('exc-' + Math.random().toString(36), new ICAL.Event(v));
  }

  const startMs = rangeStart.getTime();
  const endMs = rangeEnd.getTime();
  const out = [];

  const push = (ev, item, s, e) => {
    const sMs = s.toJSDate().getTime();
    const eMs = (e || s).toJSDate().getTime();
    if (eMs < startMs || sMs > endMs) return;
    if (item.component.getFirstPropertyValue('status') === 'CANCELLED') return;
    const description = item.description || '';
    const location = item.location || '';
    out.push({
      id: `${item.uid || 'ev'}-${sMs}`,
      title: item.summary || '(No title)',
      start: toOut(s),
      end: toOut(e || s),
      allDay: !!s.isDate,
      location: location || undefined,
      join: findJoinLink(item.component.getFirstPropertyValue('url'), location, description),
      url: gcalDayUrl(s.toJSDate(), calendarId),
    });
  };

  for (const ev of masters.values()) {
    if (out.length >= maxEvents) break;
    if (ev.isRecurring()) {
      const it = ev.iterator();
      let next;
      let guard = 0;
      while ((next = it.next()) && guard++ < 5000) {
        if (next.toJSDate().getTime() > endMs) break;
        const d = ev.getOccurrenceDetails(next);
        push(ev, d.item, d.startDate, d.endDate);
        if (out.length >= maxEvents) break;
      }
    } else if (ev.startDate) {
      push(ev, ev, ev.startDate, ev.endDate);
    }
  }
  return out.sort((a, b) => sortKey(a) - sortKey(b));
}

export function sortKey(ev) {
  return new Date(ev.start.dateTime || ev.start.date + 'T00:00:00Z').getTime();
}
