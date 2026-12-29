(function () {
  'use strict';
  var C = window.WidgetConfig;
  var cfg = C.fromParams(new URLSearchParams(location.search));
  var root = document.getElementById('w');
  var TZ = cfg.tz === 'auto' ? undefined : cfg.tz;
  var REFRESH_MS = 5 * 60 * 1000;

  // ---------- look ----------
  var acc = C.accentFor(cfg);
  var rs = document.documentElement.style;
  rs.setProperty('--acc', acc.solid);
  rs.setProperty('--acc-text', acc.text);
  rs.setProperty('--acc-line', acc.line);
  if (cfg.font === 'serif') rs.setProperty('--title-font', "'Playfair Display', Georgia, serif");
  function applyTheme() {
    var dark = cfg.theme === 'dark' || (cfg.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
    rs.setProperty('--acc-wash', dark ? acc.darkWash : acc.wash);
    if (dark && cfg.accent === 'charcoal') rs.setProperty('--acc', '#5a5350');
  }
  applyTheme();
  if (cfg.theme === 'auto') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  root.className = 'w bg-' + cfg.bg + (cfg.font === 'serif' ? ' serif' : '');

  // ---------- dates (all in the chosen time zone) ----------
  var keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  function keyOf(d) { return keyFmt.format(d); }
  function kd(key) { return new Date(key + 'T12:00:00Z'); }
  function addDays(key, n) { var d = kd(key); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dow(key) { return kd(key).getUTCDay(); }
  function dayNum(key) { return String(+key.slice(8, 10)); }
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MON_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function monthOf(key) { return +key.slice(5, 7) - 1; }

  var tFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: cfg.tf === '12h' });
  var hFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' });
  function parts(d) {
    var p = {}; tFmt.formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return p;
  }
  function clock(d, withAp) {
    var p = parts(d);
    var s = p.hour + ':' + p.minute;
    if (cfg.tf === '24h') return s.length === 4 ? '0' + s : s;
    return withAp ? s + ' ' + p.dayPeriod : s;
  }
  function timeRange(a, b) {
    if (cfg.tf === '24h') return clock(a) + ' – ' + clock(b);
    var same = (+hFmt.format(a) >= 12) === (+hFmt.format(b) >= 12) && b - a < 86400000;
    return clock(a, !same) + ' – ' + clock(b, true);
  }
  function rel(ms) {
    var m = Math.round(ms / 60000);
    if (m <= 0) return 'now';
    if (m < 60) return 'in ' + m + ' min';
    var h = Math.round(m / 6) / 10;
    return 'in ' + (h % 1 === 0 ? h.toFixed(0) : h) + ' hr';
  }

  // ---------- state ----------
  var today = keyOf(new Date());
  var state = { view: cfg.view, cursor: today, events: [], errors: [], loading: true, syncedAt: 0, fetchedRange: null };
  var sources = [];
  cfg.google.forEach(function (g) { if (cfg.gs[g.a]) sources.push({ kind: 'google', id: g.id, name: g.name, color: g.color, a: g.a }); });
  cfg.ics.forEach(function (c) { sources.push({ kind: 'ics', url: c.url, name: c.name, color: c.color }); });

  function viewRange() {
    if (state.view === 'next') return { start: today, days: 21 };
    if (state.view === 'week') return { start: state.cursor, days: 7 };
    if (state.view === '2week') return { start: state.cursor, days: 14 };
    var first = state.cursor.slice(0, 8) + '01';
    var gridStart = addDays(first, -dow(first));
    return { start: gridStart, days: 42 };
  }

  // ---------- data ----------
  function demoEvents() {
    var mk = function (dayOff, h, m, dur, title, src, extra) {
      var base = kd(addDays(today, dayOff));
      // Build the time in the widget's zone: find the UTC instant whose local clock reads h:m.
      var guess = Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), h, m);
      var off = +hFmt.format(new Date(guess)) - h;
      if (off > 12) off -= 24; if (off < -12) off += 24;
      var start = new Date(guess - off * 3600000);
      return Object.assign({ id: title + dayOff, title: title, start: { dateTime: start.toISOString() }, end: { dateTime: new Date(start.getTime() + dur * 60000).toISOString() }, src: src, url: '#' }, extra || {});
    };
    var now = new Date();
    var hNow = +hFmt.format(now);
    var callH = Math.min(Math.max(hNow + 1, 9), 20);
    return [
      mk(0, Math.max(hNow - 2, 7), 0, 30, 'Morning reset + coffee', 1),
      mk(0, callH, 0, 60, 'Client call', 0, { location: 'Zoom', join: '#' }),
      mk(0, Math.min(callH + 2, 22), 0, 90, 'Deep work: client project', 0),
      mk(2, 8, 30, 30, 'Email + messages triage', 0),
      mk(2, 9, 0, 180, 'Content creation', 2),
      mk(3, 13, 0, 45, 'Weekly planning', 1),
      mk(4, 10, 0, 60, 'Discovery call', 0, { location: 'Google Meet', join: '#' }),
      mk(6, 11, 0, 60, 'Batch newsletter', 2),
      mk(9, 15, 0, 30, 'Invoice run', 0),
      { id: 'allday', title: 'Launch week', start: { date: addDays(today, 7) }, end: { date: addDays(today, 10) }, allDay: true, src: 2, url: '#' }
    ];
  }

  var demoSources = [
    { name: 'Work', color: acc.solid === '#2a2a2a' ? '#9b5b5c' : acc.solid },
    { name: 'Personal', color: '#a9ccd4' },
    { name: 'Content', color: '#5e9b7e' }
  ];

  function fetchJson(u) {
    return fetch(u, { credentials: 'omit' }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || 'Failed to load'); e.status = r.status; throw e; }
        return j;
      });
    });
  }

  // Tells the builder's preview when the first events are on screen, so it can swap frames without a flash.
  var readySent = false;
  function notifyReady() {
    if (readySent || window.parent === window) return;
    readySent = true;
    try { window.parent.postMessage({ type: 'gcw-ready' }, location.origin); } catch (e) {}
  }
  var loadSeq = 0;
  function load(force) {
    var r = viewRange();
    // Pad a day each side so time-zone shifts never drop an event at the edge.
    var startIso = kd(addDays(r.start, -1)).toISOString().slice(0, 10) + 'T00:00:00Z';
    var endIso = kd(addDays(r.start, r.days + 1)).toISOString().slice(0, 10) + 'T00:00:00Z';
    var rk = startIso + '|' + endIso;
    if (!force && state.fetchedRange === rk) return;
    var seq = ++loadSeq;
    state.loading = true; render();

    if (cfg.demo && !sources.length) {
      state.events = demoEvents().map(function (e) { var s = demoSources[e.src]; return Object.assign(e, { color: s.color, cal: s.name }); });
      state.errors = []; state.loading = false; state.syncedAt = Date.now(); state.fetchedRange = rk;
      render(); return notifyReady();
    }

    var jobs = sources.map(function (s) {
      var q = new URLSearchParams({ k: cfg.k, start: startIso, end: endIso });
      var u;
      if (s.kind === 'google') { q.set('g', cfg.gs[s.a]); q.set('cal', s.id); u = 'api/google/events?' + q; }
      else { q.set('url', s.url); u = 'api/ics?' + q; }
      return fetchJson(u).then(function (j) {
        return (j.events || []).map(function (e) { return Object.assign(e, { color: s.color, cal: s.name }); });
      }, function (err) { return { error: err, source: s }; });
    });
    Promise.all(jobs).then(function (results) {
      if (seq !== loadSeq) return;
      var evs = [], errs = [];
      results.forEach(function (x) { if (Array.isArray(x)) evs = evs.concat(x); else errs.push(x); });
      state.locked = errs.length && errs.every(function (x) { return x.error.status === 401 && x.error.message === 'locked'; });
      state.events = evs;
      state.errors = errs;
      state.loading = false;
      state.syncedAt = Date.now();
      state.fetchedRange = rk;
      render(); notifyReady();
    });
  }

  // ---------- shaping ----------
  function startMs(e) { return new Date(e.start.dateTime || e.start.date + 'T00:00:00Z').getTime(); }
  function endMs(e) { return new Date(e.end.dateTime || e.end.date + 'T00:00:00Z').getTime(); }
  function isAllDay(e) { return !e.start.dateTime; }

  function byDay() {
    var map = {};
    state.events.forEach(function (e) {
      if (isAllDay(e)) {
        var k = e.start.date, end = e.end.date || addDays(k, 1), guard = 0;
        do { (map[k] = map[k] || []).push(e); k = addDays(k, 1); } while (k < end && guard++ < 62);
      } else {
        var key = keyOf(new Date(e.start.dateTime));
        (map[key] = map[key] || []).push(e);
      }
    });
    Object.keys(map).forEach(function (k) {
      map[k].sort(function (a, b) {
        if (isAllDay(a) !== isAllDay(b)) return isAllDay(a) ? -1 : 1;
        return startMs(a) - startMs(b) || String(a.title).localeCompare(String(b.title));
      });
    });
    return map;
  }

  function nextEvent() {
    var now = Date.now(), best = null;
    state.events.forEach(function (e) {
      if (isAllDay(e) || endMs(e) <= now) return;
      if (!best || startMs(e) < startMs(best)) best = e;
    });
    return best;
  }

  // ---------- render helpers ----------
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'style') n.style.cssText = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  var ICON = {
    next: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M3 12h12M3 18h8"/></svg>',
    week: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18"/></svg>',
    '2week': '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18M3 16h18"/></svg>',
    month: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18M9 10v12M15 10v12"/></svg>',
    prev: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
    nxt: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
    ext: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
    refresh: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>'
  };

  function openUrl(u) { if (u && u !== '#') window.open(u, '_blank', 'noopener'); }

  function dayLabel(key) {
    if (key === today) return 'Today';
    if (key === addDays(today, 1)) return 'Tomorrow';
    if (key === addDays(today, -1)) return 'Yesterday';
    var d = DOW_LONG[dow(key)];
    var diff = (kd(key) - kd(today)) / 86400000;
    return diff > 0 && diff < 7 ? d : MON[monthOf(key)] + ' ' + dayNum(key);
  }

  function eventRow(e, nxt) {
    var now = Date.now();
    var past = endMs(e) <= now;
    var isNext = nxt === e;
    var meta;
    if (isAllDay(e)) meta = 'All day';
    else meta = timeRange(new Date(e.start.dateTime), new Date(e.end.dateTime));
    if (e.location && !/^https?:/i.test(e.location)) meta += ' · ' + e.location.split(',')[0];
    if (isNext && startMs(e) > now && startMs(e) - now < 6 * 3600000) meta += ' · ' + rel(startMs(e) - now);
    else if (isNext && startMs(e) <= now) meta += ' · happening now';
    var showJoin = e.join && !past && (isNext || startMs(e) - now < 30 * 60000);
    var row = el('div', {
      class: 'ev' + (isNext ? ' next' : '') + (past ? ' past' : ''),
      role: 'link', tabindex: '0',
      title: e.cal ? e.title + ' — ' + e.cal : e.title,
      onclick: function () { openUrl(e.url); },
      onkeydown: function (ev) { if (ev.key === 'Enter') openUrl(e.url); }
    }, [
      el('span', { class: 'dot', style: 'background:' + e.color, 'aria-hidden': 'true' }),
      el('div', { style: 'min-width:0' }, [el('div', { class: 't' }, [e.title]), el('div', { class: 'm' }, [meta])]),
      showJoin ? el('a', { class: 'join', href: e.join, target: '_blank', rel: 'noopener', onclick: function (ev) { ev.stopPropagation(); if (e.join === '#') ev.preventDefault(); } }, ['Join']) : null
    ]);
    return row;
  }

  function dayHeader(key) {
    return el('div', { class: 'day-h' + (key === today ? ' is-today' : '') + (key < today ? ' is-past' : '') }, [
      el('span', { class: 'day-l' }, [el('span', { class: 'num' + (key === today ? ' today' : '') }, [dayNum(key)]), dayLabel(key)]),
      el('span', { class: 'dow' }, [DOW[dow(key)]])
    ]);
  }


  function duration(e) {
    var m = Math.round((endMs(e) - startMs(e)) / 60000);
    if (m < 60) return m + ' min';
    var h = Math.round(m / 6) / 10;
    return (h % 1 === 0 ? h.toFixed(0) : h) + ' hr';
  }
  function shortClock(d) {
    var p = parts(d);
    if (cfg.tf === '24h') { var s = p.hour + ':' + p.minute; return s.length === 4 ? '0' + s : s; }
    return p.hour + ':' + p.minute;
  }
  function relShort(ms) {
    var m = Math.round(ms / 60000);
    if (m <= 0) return 'now';
    if (m < 60) return m + 'm';
    var h = Math.floor(m / 60), r = m % 60;
    return h + 'h' + (r ? ' ' + r + 'm' : '');
  }
  function sectionTitle(key) {
    if (key === today) return 'Today';
    if (key === addDays(today, 1)) return 'Tomorrow, ' + MON[monthOf(key)] + ' ' + dayNum(key);
    return DOW_LONG[dow(key)] + ', ' + MON[monthOf(key)] + ' ' + dayNum(key);
  }
  function unRow(e, nxt, now) {
    var past = !isAllDay(e) && endMs(e) <= now;
    var isNext = e === nxt;
    var live = isNext && startMs(e) <= now;
    var bits = [];
    if (e.cal) bits.push(e.cal);
    if (e.location) bits.push(/^https?:/i.test(e.location) ? (e.join ? meetingName(e.join) : 'Online') : e.location.split(',')[0]);
    else if (e.join) bits.push(meetingName(e.join));
    bits.push(isAllDay(e) ? 'All day' : duration(e));
    var kids = [
      el('span', { class: 'un-time' }, [isAllDay(e) ? 'All day' : shortClock(new Date(e.start.dateTime))]),
      el('span', { class: 'un-dot', style: 'background:' + e.color, 'aria-hidden': 'true' }),
      el('div', { class: 'un-main' }, [
        el('div', { class: 'un-t' }, [e.title]),
        el('div', { class: 'un-m' }, [bits.join(' · ')]),
        isNext ? (e.join
          ? el('a', { class: 'un-join', href: e.join, target: '_blank', rel: 'noopener', onclick: function (ev) { ev.stopPropagation(); if (e.join === '#') ev.preventDefault(); } }, [live ? 'Join now' : 'Join in ' + relShort(startMs(e) - now)])
          : el('div', { class: 'un-join' }, [live ? 'Happening now' : 'Starts in ' + relShort(startMs(e) - now)])) : null
      ])
    ];
    return el('div', {
      class: 'un-row' + (isNext ? ' next' : '') + (past ? ' past' : '') + (isAllDay(e) ? ' allday' : ''),
      role: 'link', tabindex: '0', title: e.title + (e.cal ? ' — ' + e.cal : ''),
      onclick: function () { openUrl(e.url); },
      onkeydown: function (ev) { if (ev.key === 'Enter') openUrl(e.url); }
    }, kids);
  }
  function meetingName(u) {
    if (/zoom\.us/i.test(u)) return 'Zoom';
    if (/meet\.google/i.test(u)) return 'Google Meet';
    if (/teams\./i.test(u)) return 'Teams';
    if (/webex/i.test(u)) return 'Webex';
    if (/whereby/i.test(u)) return 'Whereby';
    return 'Video call';
  }
  function nowLine(now) {
    return el('div', { class: 'un-now', 'aria-label': 'Now, ' + clock(new Date(now), true) }, [
      el('span', { class: 'un-time' }, [shortClock(new Date(now))]),
      el('span', { class: 'un-nowdot', 'aria-hidden': 'true' }),
      el('span', { class: 'un-nowline', 'aria-hidden': 'true' })
    ]);
  }
  function renderUpNext(body, map, nxt) {
    var now = Date.now(), r = viewRange(), shown = 0, limit = 12;
    for (var i = 0; i < r.days; i++) {
      var key = addDays(today, i);
      var evs = map[key] || [];
      if (i === 0) {
        // Keep the last couple of finished events for context, then the now line.
        var done = evs.filter(function (e) { return !isAllDay(e) && endMs(e) <= now; });
        var rest = evs.filter(function (e) { return isAllDay(e) || endMs(e) > now; });
        evs = done.slice(-2).concat(rest);
        var left = rest.filter(function (e) { return !isAllDay(e); }).length;
        var sec = el('section', { class: 'un-sec' }, [el('div', { class: 'un-h' }, [el('span', null, ['Today']), el('span', { class: 'un-c' }, [left ? left + ' left' : 'All done'])])]);
        var placed = false;
        evs.forEach(function (e) {
          if (!placed && !isAllDay(e) && startMs(e) > now) { sec.appendChild(nowLine(now)); placed = true; }
          sec.appendChild(unRow(e, nxt, now)); shown++;
        });
        if (!placed) sec.appendChild(nowLine(now));
        if (!rest.length) sec.appendChild(el('div', { class: 'un-empty' }, ['Nothing else today']));
        body.appendChild(sec);
        continue;
      }
      if (!evs.length) continue;
      if (shown >= limit) { body.appendChild(el('div', { class: 'more' }, ['More coming up. Switch to Week or Month to see it all.'])); break; }
      var s2 = el('section', { class: 'un-sec' }, [el('div', { class: 'un-h' }, [el('span', null, [sectionTitle(key)]), el('span', { class: 'un-c' }, [evs.length + (evs.length === 1 ? ' event' : ' events')])])]);
      evs.forEach(function (e) { s2.appendChild(unRow(e, nxt, now)); shown++; });
      body.appendChild(s2);
    }
  }

  function renderAgenda(body) {
    var map = byDay(), nxt = nextEvent(), r = viewRange();
    if (state.view === 'next') return renderUpNext(body, map, nxt);
    for (var d = 0; d < r.days; d++) {
      var k = addDays(r.start, d);
      body.appendChild(dayHeader(k));
      var list = map[k] || [];
      if (!list.length) body.appendChild(el('div', { class: 'empty' }, ['Nothing scheduled']));
      list.forEach(function (e) { body.appendChild(eventRow(e, nxt)); });
    }
    if (r.start <= today && today < addDays(r.start, r.days)) {
      requestAnimationFrame(function () {
        var hs = body.querySelectorAll('.num.today');
        if (hs[0] && state._scrollToToday) { var t = hs[0].parentNode.parentNode; body.scrollTop += t.getBoundingClientRect().top - body.getBoundingClientRect().top; /* scroll only the widget, never the page around it */ state._scrollToToday = false; }
      });
    }
  }

  function renderMonth(body) {
    var map = byDay(), r = viewRange(), month = monthOf(state.cursor), now = Date.now();
    var grid = el('div', { class: 'grid', role: 'grid' });
    for (var h = 0; h < 7; h++) grid.appendChild(el('div', { class: 'gh', role: 'columnheader' }, [DOW[h]]));
    var maxChips = root.clientHeight > 640 ? 4 : 3;
    for (var i = 0; i < r.days; i++) {
      (function (key) {
        var cell = el('div', { class: 'cell' + (monthOf(key) !== month ? ' out' : ''), role: 'gridcell' });
        cell.appendChild(el('button', {
          class: 'cn' + (key === today ? ' today' : ''), type: 'button', 'aria-label': 'Open ' + DOW_LONG[dow(key)] + ' ' + MON_LONG[monthOf(key)] + ' ' + dayNum(key),
          onclick: function () { state.view = 'week'; state.cursor = key; state._scrollToToday = false; load(); }
        }, [dayNum(key)]));
        var list = map[key] || [];
        list.slice(0, maxChips).forEach(function (e) {
          var label = isAllDay(e) ? e.title : clock(new Date(e.start.dateTime), false) + (cfg.tf === '12h' ? parts(new Date(e.start.dateTime)).dayPeriod.charAt(0).toLowerCase() : '') + ' ' + e.title;
          cell.appendChild(el('a', {
            class: 'chip' + (endMs(e) <= now ? ' past' : ''), href: e.url && e.url !== '#' ? e.url : null, target: '_blank', rel: 'noopener', title: e.title + (e.cal ? ' — ' + e.cal : ''),
            onclick: function (ev) { if (!e.url || e.url === '#') ev.preventDefault(); }
          }, [el('span', { class: 'd', style: 'background:' + e.color }), el('span', { class: 'x' }, [label])]));
        });
        if (list.length > maxChips) {
          cell.appendChild(el('button', { class: 'chip-more', type: 'button', onclick: function () { state.view = 'week'; state.cursor = key; load(); } }, ['+' + (list.length - maxChips) + ' more']));
        }
        grid.appendChild(cell);
      })(addDays(r.start, i));
    }
    body.appendChild(grid);
  }

  function rangeLabel() {
    var r = viewRange();
    if (state.view === 'month') return MON_LONG[monthOf(state.cursor)] + ' ' + state.cursor.slice(0, 4);
    var a = r.start, b = addDays(r.start, r.days - 1);
    return MON[monthOf(a)] + ' ' + dayNum(a) + ' – ' + (monthOf(a) === monthOf(b) ? '' : MON[monthOf(b)] + ' ') + dayNum(b);
  }

  function step(dir) {
    if (state.view === 'month') {
      var y = +state.cursor.slice(0, 4), m = monthOf(state.cursor) + dir;
      if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; }
      state.cursor = y + '-' + String(m + 1).padStart(2, '0') + '-01';
    } else {
      state.cursor = addDays(state.cursor, dir * (state.view === 'week' ? 7 : 14));
    }
    load();
  }

  function syncedText() {
    if (!state.syncedAt) return 'Syncing…';
    var m = Math.floor((Date.now() - state.syncedAt) / 60000);
    return m < 1 ? 'Synced just now' : 'Synced ' + m + ' min ago';
  }

  function builderLink() { return el('a', { href: './' + location.search.replace(/([?&])demo=1/, '$1'), target: '_blank', rel: 'noopener' }, ['Open the builder']); }

  function message(title, text, link) {
    root.innerHTML = '';
    root.appendChild(el('div', { class: 'msg' }, [el('h2', null, [title]), el('p', null, [text, link ? ' ' : null, link || null])]));
  }

  function render() {
    if (!cfg.demo && !cfg.k) return message('This calendar needs its access code', 'Open the builder from your Shortcut Shop library to make your embed link.', builderLink());
    if (state.locked) return message('This link has expired', 'Open the builder, enter your access code again, and paste the new link into Notion.', builderLink());
    if (!cfg.demo && !sources.length) return message('No calendars yet', 'Add a Google Calendar or a public calendar link in the builder, then copy your new embed link.', builderLink());

    root.innerHTML = '';
    root.classList.toggle('compact', root.clientWidth < 440);

    var keySrc = cfg.demo && !sources.length ? demoSources : sources;
    var tzShort = (C.ZONES.filter(function (z) { return z.v === cfg.tz; })[0] || {}).short || (TZ || Intl.DateTimeFormat().resolvedOptions().timeZone).split('/').pop().replace(/_/g, ' ');
    var head = el('div', { class: 'hd' }, [
      el('div', { class: 'hd-text' }, [
        el('div', { class: 'hd-date' }, [state.view === 'next' ? DOW_LONG[dow(today)] + ', ' + MON_LONG[monthOf(today)] + ' ' + dayNum(today) : rangeLabel()]),
        el('div', { class: 'hd-sub', title: keySrc.map(function (s) { return s.name; }).join(', ') }, [tzShort + ' · ' + keySrc.length + (keySrc.length === 1 ? ' calendar' : ' calendars')])
      ]),
      state.view !== 'next' ? el('div', { class: 'nav' }, [
        el('button', { class: 'btn-today', type: 'button', onclick: function () { state.cursor = state.view === 'month' ? today.slice(0, 8) + '01' : today; load(); } }, ['Today']),
        el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Previous', html: ICON.prev, onclick: function () { step(-1); } }),
        el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Next', html: ICON.nxt, onclick: function () { step(1); } })
      ]) : null
    ]);
    root.appendChild(head);
    var seg = el('div', { class: 'seg', role: 'tablist', 'aria-label': 'Calendar views' });
    C.VIEWS.forEach(function (v) {
      if (v.v === '2week' && root.clientWidth < 380) return;
      seg.appendChild(el('button', {
        class: 'seg-b', type: 'button', role: 'tab', 'aria-selected': String(state.view === v.v),
        onclick: function () { if (state.view === v.v) return; state.view = v.v; state.cursor = v.v === 'month' ? today.slice(0, 8) + '01' : today; state._scrollToToday = true; load(); }
      }, [v.label]));
    });
    root.appendChild(seg);

    var body = el('div', { class: 'body' });
    if (state.loading && !state.syncedAt) {
      body.appendChild(el('div', { class: 'sk s' })); body.appendChild(el('div', { class: 'sk l' })); body.appendChild(el('div', { class: 'sk l' }));
    } else if (state.view === 'month') renderMonth(body);
    else renderAgenda(body);
    root.appendChild(body);

    var foot = el('div', { class: 'foot' }, [
      el('span', null, [state.syncedAt ? syncedText().replace('Synced', 'Updated') : 'Updating…']),
      state.errors.length ? el('span', { class: 'warn', title: state.errors.map(function (x) { return x.source.name + ': ' + x.error.message; }).join('\n') }, [state.errors.length === 1 ? state.errors[0].source.name + " didn't load" : state.errors.length + " calendars didn't load"]) : null,
      el('span', { class: 'foot-r' }, [
        el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Refresh', title: 'Refresh', html: ICON.refresh.replace('<svg', '<svg class="' + (state.loading ? 'spin' : '') + '"'), onclick: function () { load(true); } }),
        el('a', { class: 'icon-btn', href: 'https://calendar.google.com/calendar/r', target: '_blank', rel: 'noopener', 'aria-label': 'Open Google Calendar', title: 'Open Google Calendar', html: ICON.ext })
      ])
    ]);
    root.appendChild(foot);
  }

  // ---------- lifecycle ----------
  if (cfg.k && !cfg.demo) {
    fetchJson('api/access/check?k=' + encodeURIComponent(cfg.k)).then(function (j) { if (!j.ok) { state.locked = true; render(); } }, function () {});
  }
  state._scrollToToday = true;
  load(true);
  setInterval(function () { load(true); }, REFRESH_MS);
  setInterval(function () {
    var t = keyOf(new Date());
    if (t !== today) { today = t; if (state.view === 'next') load(true); }
    render();
  }, 60000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && Date.now() - state.syncedAt > 60000) load(true);
  });
  var lastW = 0;
  new ResizeObserver(function () { var w = root.clientWidth; if (Math.abs(w - lastW) > 20) { lastW = w; render(); } }).observe(root);
})();
