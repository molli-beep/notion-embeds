import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIcs, normalizeIcsUrl, findJoinLink } from '../src/ics.js';
import { sign, verify, seal, unseal } from '../src/crypto.js';

const ICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:test
BEGIN:VTIMEZONE
TZID:America/New_York
BEGIN:STANDARD
DTSTART:19701101T020000
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
TZOFFSETFROM:-0400
TZOFFSETTO:-0500
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:19700308T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
TZOFFSETFROM:-0500
TZOFFSETTO:-0400
END:DAYLIGHT
END:VTIMEZONE
BEGIN:VEVENT
UID:weekly-1
DTSTART;TZID=America/New_York:20261201T090000
DTEND;TZID=America/New_York:20261201T100000
RRULE:FREQ=WEEKLY;COUNT=10
SUMMARY:Weekly sync
LOCATION:https://zoom.us/j/123456
END:VEVENT
BEGIN:VEVENT
UID:weekly-1
RECURRENCE-ID;TZID=America/New_York:20261208T090000
DTSTART;TZID=America/New_York:20261208T150000
DTEND;TZID=America/New_York:20261208T160000
SUMMARY:Weekly sync (moved)
END:VEVENT
BEGIN:VEVENT
UID:allday-1
DTSTART;VALUE=DATE:20261210
DTEND;VALUE=DATE:20261212
SUMMARY:Offsite
END:VEVENT
BEGIN:VEVENT
UID:cancelled
DTSTART:20261209T150000Z
DTEND:20261209T160000Z
STATUS:CANCELLED
SUMMARY:Gone
END:VEVENT
END:VCALENDAR`;

test('expands recurrence, applies moved occurrence, keeps time zone', () => {
  const evs = parseIcs(ICS, new Date('2026-12-07T00:00:00Z'), new Date('2026-12-21T00:00:00Z'));
  const titles = evs.map((e) => e.title);
  assert.deepEqual(titles, ['Weekly sync (moved)', 'Offsite', 'Weekly sync']);
  assert.equal(evs[0].start.dateTime, '2026-12-08T20:00:00.000Z'); // 3pm EST
  assert.equal(evs[2].start.dateTime, '2026-12-15T14:00:00.000Z'); // 9am EST
  assert.equal(evs[2].join, 'https://zoom.us/j/123456');
  assert.deepEqual(evs[1].start, { date: '2026-12-10' });
  assert.equal(evs[1].allDay, true);
});

test('normalizes the links buyers paste', () => {
  assert.equal(normalizeIcsUrl('https://calendar.google.com/calendar/embed?src=abc%40group.calendar.google.com&ctz=America').url,
    'https://calendar.google.com/calendar/ical/abc%40group.calendar.google.com/public/basic.ics');
  assert.equal(normalizeIcsUrl('webcal://p01-calendars.icloud.com/published/2/x').url, 'https://p01-calendars.icloud.com/published/2/x');
  assert.equal(normalizeIcsUrl('http://insecure.example.com/a.ics'), null);
  assert.equal(normalizeIcsUrl('not a url'), null);
});

test('finds meeting links', () => {
  assert.equal(findJoinLink('Room 4', 'Join: https://meet.google.com/abc-defg-hij.'), 'https://meet.google.com/abc-defg-hij');
  assert.equal(findJoinLink('https://example.com/agenda'), undefined);
});

test('signed tokens and sealed grants round-trip and reject tampering', async () => {
  const t = await sign({ t: 'access' }, 's3cret');
  assert.deepEqual(await verify(t, 's3cret'), { t: 'access' });
  assert.equal(await verify(t, 'other'), null);
  assert.equal(await verify(t.slice(0, -2) + 'xx', 's3cret'), null);
  const g = await seal({ rt: 'refresh' }, 's3cret');
  assert.deepEqual(await unseal(g, 's3cret'), { rt: 'refresh' });
  assert.equal(await unseal(g, 'other'), null);
});

test('fixed seals are repeatable, private and still tamper-proof', async () => {
  const a = await seal({ u: 'me@example.com' }, 's3cret', { fixed: true });
  const b = await seal({ u: 'me@example.com' }, 's3cret', { fixed: true });
  const c = await seal({ u: 'you@example.com' }, 's3cret', { fixed: true });
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(!a.includes('example'));
  assert.deepEqual(await unseal(a, 's3cret'), { u: 'me@example.com' });
  assert.equal(await unseal(a, 'other'), null);
  const r1 = await seal({ u: 'x' }, 's3cret'), r2 = await seal({ u: 'x' }, 's3cret');
  assert.notEqual(r1, r2);
});
