(function () {
  'use strict';
  var C = window.WidgetConfig;
  var TOKEN_KEY = 'gcw-access';
  var CFG_KEY = 'gcw-config';
  var $ = function (id) { return document.getElementById(id); };

  var urlParams = new URLSearchParams(location.search);
  var token = urlParams.get('k') || localStorage.getItem(TOKEN_KEY) || '';
  var googleOn = false;
  var googleCals = []; // per connected Google account: its calendars, or null while loading
  var cfg;

  // Older saves held one Google account (g, gEmail). Now: gs[] grants, gEmails[], and each calendar's account (a).
  function migrate(c) {
    if (!Array.isArray(c.gs)) c.gs = [];
    if (c.g && !c.gs.length) c.gs = [c.g];
    if (!Array.isArray(c.gEmails)) c.gEmails = c.gEmail ? [c.gEmail] : [];
    delete c.g; delete c.gEmail;
    c.google = (c.google || []).filter(function (x) { x.a = x.a || 0; return x.a < c.gs.length; });
    return c;
  }
  function loadCfg() {
    // A link opened from an existing widget (?v=…) wins, so buyers can edit what they already embedded.
    if (urlParams.has('v')) return migrate(C.fromParams(urlParams));
    try {
      var saved = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
      if (saved) return migrate(Object.assign(C.fromParams(new URLSearchParams()), saved));
    } catch (e) { /* start fresh */ }
    var c = C.fromParams(new URLSearchParams());
    var mine = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (C.ZONES.some(function (z) { return z.v === mine; })) c.tz = mine;
    return c;
  }
  function saveCfg() {
    var copy = Object.assign({}, cfg); delete copy.k; delete copy.demo; delete copy.g; delete copy.gEmail;
    localStorage.setItem(CFG_KEY, JSON.stringify(copy));
  }

  function dropAccount(i) {
    cfg.gs.splice(i, 1); cfg.gEmails.splice(i, 1); googleCals.splice(i, 1);
    cfg.google = cfg.google.filter(function (x) { return x.a !== i; });
    cfg.google.forEach(function (x) { if (x.a > i) x.a -= 1; });
  }
  function disconnectGoogle(i, btn) {
    btn.disabled = true; btn.textContent = 'Disconnecting…';
    api('api/google/disconnect?' + new URLSearchParams({ k: token }), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ g: cfg.gs[i] }) })
      .then(function () { dropAccount(i); changed(); renderGoogle(); }, function (err) {
        btn.disabled = false; btn.textContent = 'Disconnect';
        $('google-box').appendChild(el('p', { class: 'err', role: 'alert' }, [err.message]));
      });
  }

  function api(path, opts) {
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || 'Something went wrong'); e.status = r.status; throw e; }
        return j;
      });
    });
  }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'style') n.style.cssText = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }

  // ---------- gate ----------
  // Buyers signed in to the shop get straight in. The access code is a fallback until the shop's sign-in is connected.
  var SHOP = 'https://shop.virtuallymolli.com';
  function showGate(s) {
    s = s || {};
    $('gate').hidden = false; $('app').hidden = true;
    var useShop = s.available && !s.error;
    $('gate-shop').hidden = !useShop;
    $('gate-code').hidden = useShop && !s.code;
    if (useShop) {
      if (s.signedIn && !s.owns) {
        $('gate-shop-h').textContent = "This account doesn't have the calendar widget";
        $('gate-shop-p').textContent = "You're signed in, but the widget isn't in this library. If you bought it with another email, sign in with that one.";
        $('gate-shop-btn').textContent = 'See the calendar widget'; $('gate-shop-btn').href = SHOP + '/notion-calendar-widget';
      } else {
        $('gate-shop-btn').href = SHOP + '/login?next=' + encodeURIComponent(location.pathname);
        $('gate-shop-btn').textContent = 'Sign in';
      }
    }
    if (!$('gate-code').hidden) $('code').focus();
  }
  function tryShop() {
    return Promise.all([api('api/access/session'), api('api/config').catch(function () { return {}; })]).then(function (r) {
      var s = r[0]; s.code = r[1].code !== false;
      if (s.token) { token = s.token; localStorage.setItem(TOKEN_KEY, token); return start(); }
      // Once the access code is retired, a signed-out visitor goes straight to the shop's sign-in and comes back here.
      if (s.available && !s.error && !s.signedIn && !s.code) { location.replace(SHOP + '/login?next=' + encodeURIComponent(location.pathname)); return; }
      showGate(s);
    }, function () { showGate(); });
  }
  $('gate-form').addEventListener('submit', function (e) {
    e.preventDefault();
    $('gate-err').textContent = '';
    api('api/access', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: $('code').value }) })
      .then(function (j) { token = j.token; localStorage.setItem(TOKEN_KEY, token); start(); })
      .catch(function (err) { $('gate-err').textContent = err.message; });
  });

  // ---------- back link ----------
  // Goes back to wherever they came from; the library when there's nowhere sensible to go back to.
  (function () {
    var ref = document.referrer, back = $('back');
    if (!ref || history.length < 2 || /\/(login|auth)\b/.test(ref) || ref.indexOf(location.pathname) >= 0) return;
    back.textContent = '← Back';
    back.addEventListener('click', function (e) { e.preventDefault(); history.back(); });
  })();

  // ---------- help pop-up ----------
  var howto = $('howto');
  $('howto-open').addEventListener('click', function () { if (howto.showModal) howto.showModal(); else howto.setAttribute('open', ''); });
  $('howto-close').addEventListener('click', function () { howto.close ? howto.close() : howto.removeAttribute('open'); });
  howto.addEventListener('click', function (e) { if (e.target === howto) howto.close(); });

  var tabs = [].slice.call(howto.querySelectorAll('[role=tab]'));
  function showTab(t) {
    tabs.forEach(function (x) {
      var on = x === t;
      x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1;
      $(x.getAttribute('aria-controls')).hidden = !on;
    });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { showTab(t); });
    t.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      var n = tabs[(i + d + tabs.length) % tabs.length]; showTab(n); n.focus(); e.preventDefault();
    });
  });

  var stepsBox = $('steps');
  function openSteps() { if (stepsBox.showModal) { if (!stepsBox.open) stepsBox.showModal(); } else stepsBox.setAttribute('open', ''); }
  $('steps-open').addEventListener('click', openSteps);
  $('steps-close').addEventListener('click', function () { stepsBox.close ? stepsBox.close() : stepsBox.removeAttribute('open'); });
  stepsBox.addEventListener('click', function (e) { if (e.target === stepsBox) stepsBox.close(); });

  // ---------- calendars ----------
  function nextColor() {
    var used = cfg.google.map(function (g) { return g.color; }).concat(cfg.ics.map(function (c) { return c.color; }));
    return C.CAL_COLORS.filter(function (c) { return used.indexOf(c) < 0; })[0] || C.CAL_COLORS[used.length % C.CAL_COLORS.length];
  }

  // Rebuilding a list must never move the page: hold its height and the scroll position while it redraws.
  function renderGoogle() {
    var y = window.scrollY, box = $('google-box');
    box.style.minHeight = box.offsetHeight + 'px';
    renderGoogleNow();
    box.style.minHeight = '';
    if (window.scrollY !== y) window.scrollTo(0, y);
  }
  function renderGoogleNow() {
    var box = $('google-box');
    box.innerHTML = '';
    if (!googleOn) {
      box.appendChild(el('p', { class: 'help' }, ['Google sign-in isn\'t switched on for this widget yet. Add calendars with a public or secret iCal link below.']));
      return;
    }
    cfg.gs.forEach(function (g, i) {
      var cals = googleCals[i];
      var acct = el('div', { class: 'gacct' });
      var dis = el('button', { type: 'button' }, ['Disconnect']);
      dis.addEventListener('click', function () { disconnectGoogle(i, dis); });
      acct.appendChild(el('div', { class: 'gstatus' }, [
        el('span', { class: 'ok', 'aria-hidden': 'true' }),
        el('span', null, [cfg.gEmails[i] || 'Google account ' + (i + 1)]),
        dis
      ]));
      var list = el('ul', { class: 'cal-list' });
      if (!cals) list.appendChild(el('li', { class: 'help' }, ['Loading your calendars…']));
      (cals || []).forEach(function (gc) {
        var sel = cfg.google.filter(function (x) { return x.a === i && x.id === gc.id; })[0];
        var id = 'gc-' + i + '-' + btoa(unescape(encodeURIComponent(gc.id))).replace(/[^a-z0-9]/gi, '');
        list.appendChild(el('li', { class: 'cal' }, [
          el('input', { type: 'checkbox', id: id, checked: !!sel, onchange: function (e) {
            if (e.target.checked) cfg.google.push({ id: gc.id, name: gc.name, color: nextColor(), a: i });
            else cfg.google = cfg.google.filter(function (x) { return !(x.a === i && x.id === gc.id); });
            changed(); renderGoogle();
            var again = $(id); if (again) again.focus({ preventScroll: true });
          } }),
          el('label', { class: 'name', for: id }, [gc.name + (gc.primary ? ' (main)' : '')]),
          sel ? el('input', { type: 'color', class: 'color', value: sel.color, title: 'Change color', 'aria-label': 'Change color for ' + gc.name, onchange: function (e) { sel.color = e.target.value; changed(); renderGoogle(); } }) : null
        ]));
      });
      acct.appendChild(list);
      box.appendChild(acct);
    });
    box.appendChild(el('button', { class: cfg.gs.length ? 'key key--sm gadd' : 'key key--butter gadd', type: 'button', onclick: connectGoogle },
      [cfg.gs.length ? 'Add another Google account' : 'Connect Google Calendar']));
    box.appendChild(el('p', { class: 'help small' }, [cfg.gs.length
      ? 'Disconnecting an account turns off its events in every embed made with it.'
      : 'Read-only. The widget can see your events but can never change them.']));
  }

  function loadGoogleCals(i, pickMain) {
    googleCals[i] = null;
    renderGoogle();
    var g = cfg.gs[i];
    api('api/google/calendars?' + new URLSearchParams({ k: token, g: g })).then(function (j) {
      var at = cfg.gs.indexOf(g);
      if (at < 0) return;
      googleCals[at] = j.calendars;
      if (j.email) cfg.gEmails[at] = j.email;
      if (pickMain) {
        var p = j.calendars.filter(function (c) { return c.primary; })[0];
        if (p && !cfg.google.some(function (x) { return x.a === at && x.id === p.id; })) cfg.google.push({ id: p.id, name: p.name, color: nextColor(), a: at });
      }
      changed(); renderGoogle();
    }).catch(function (err) {
      var at = cfg.gs.indexOf(g);
      if (at >= 0) dropAccount(at);
      changed(); renderGoogle();
      $('google-box').appendChild(el('p', { class: 'err' }, [err.message]));
    });
  }
  function loadAllGoogle() {
    if (!googleOn) return renderGoogle();
    if (!cfg.gs.length) return renderGoogle();
    cfg.gs.forEach(function (_, i) { loadGoogleCals(i, false); });
  }

  function connectGoogle() {
    var w = 520, h = 640;
    var pop = window.open('auth/google?k=' + encodeURIComponent(token), 'gcal-auth', 'width=' + w + ',height=' + h + ',left=' + (screen.width - w) / 2 + ',top=' + (screen.height - h) / 2);
    if (!pop) location.href = 'auth/google?k=' + encodeURIComponent(token);
  }
  // The sign-in window hands back its result three ways, because Google's sign-in pages often cut
  // the link to the window that opened them: a direct message, a BroadcastChannel, and localStorage.
  var AUTH_KEY = 'gcw-auth-result';
  var seenAuth = {};
  function handleAuth(d) {
    if (!d || d.type !== 'gcal-widget-auth') return;
    if (d.id) { if (seenAuth[d.id]) return; seenAuth[d.id] = 1; }
    try { localStorage.removeItem(AUTH_KEY); } catch (_) {}
    if (d.error) { renderGoogle(); $('google-box').appendChild(el('p', { class: 'err' }, ["Google sign-in didn't finish. Try again, and tick the box that lets the widget see your calendar."])); return; }
    if (!d.grant) return;
    var email = d.email || '';
    var same = email ? cfg.gEmails.indexOf(email) : -1;
    if (same >= 0) {
      // Signed in to an account that's already here: swap in the fresh connection, keep its calendars.
      cfg.gs[same] = d.grant;
      return loadGoogleCals(same, false);
    }
    cfg.gs.push(d.grant); cfg.gEmails.push(email);
    loadGoogleCals(cfg.gs.length - 1, true);
  }
  function pendingAuth() {
    try {
      var d = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
      if (d && Date.now() - (d.at || 0) < 10 * 60 * 1000) handleAuth(d);
      else if (d) localStorage.removeItem(AUTH_KEY);
    } catch (_) {}
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin) return;
    handleAuth(e.data);
  });
  try { new BroadcastChannel('gcal-widget-auth').onmessage = function (e) { handleAuth(e.data); }; } catch (_) {}
  window.addEventListener('storage', function (e) { if (e.key === AUTH_KEY && e.newValue) pendingAuth(); });

  // Rebuilding a list must never move the page: hold its height and the scroll position while it redraws.
  function renderGoogle() {
    var y = window.scrollY, box = $('google-box');
    box.style.minHeight = box.offsetHeight + 'px';
    renderGoogleNow();
    box.style.minHeight = '';
    if (window.scrollY !== y) window.scrollTo(0, y);
  }
  function renderGoogleNow() {
    var box = $('google-box');
    box.innerHTML = '';
    if (!googleOn) {
      box.appendChild(el('p', { class: 'help' }, ['Google sign-in isn\'t switched on for this widget yet. Add calendars with a public or secret iCal link below.']));
      return;
    }
    cfg.gs.forEach(function (g, i) {
      var cals = googleCals[i];
      var acct = el('div', { class: 'gacct' });
      var dis = el('button', { type: 'button' }, ['Disconnect']);
      dis.addEventListener('click', function () { disconnectGoogle(i, dis); });
      acct.appendChild(el('div', { class: 'gstatus' }, [
        el('span', { class: 'ok', 'aria-hidden': 'true' }),
        el('span', null, [cfg.gEmails[i] || 'Google account ' + (i + 1)]),
        dis
      ]));
      var list = el('ul', { class: 'cal-list' });
      if (!cals) list.appendChild(el('li', { class: 'help' }, ['Loading your calendars…']));
      (cals || []).forEach(function (gc) {
        var sel = cfg.google.filter(function (x) { return x.a === i && x.id === gc.id; })[0];
        var id = 'gc-' + i + '-' + btoa(unescape(encodeURIComponent(gc.id))).replace(/[^a-z0-9]/gi, '');
        list.appendChild(el('li', { class: 'cal' }, [
          el('input', { type: 'checkbox', id: id, checked: !!sel, onchange: function (e) {
            if (e.target.checked) cfg.google.push({ id: gc.id, name: gc.name, color: nextColor(), a: i });
            else cfg.google = cfg.google.filter(function (x) { return !(x.a === i && x.id === gc.id); });
            changed(); renderGoogle();
            var again = $(id); if (again) again.focus({ preventScroll: true });
          } }),
          el('label', { class: 'name', for: id }, [gc.name + (gc.primary ? ' (main)' : '')]),
          sel ? el('input', { type: 'color', class: 'color', value: sel.color, title: 'Change color', 'aria-label': 'Change color for ' + gc.name, onchange: function (e) { sel.color = e.target.value; changed(); renderGoogle(); } }) : null
        ]));
      });
      acct.appendChild(list);
      box.appendChild(acct);
    });
    box.appendChild(el('button', { class: cfg.gs.length ? 'key key--sm gadd' : 'key key--butter gadd', type: 'button', onclick: connectGoogle },
      [cfg.gs.length ? 'Add another Google account' : 'Connect Google Calendar']));
    box.appendChild(el('p', { class: 'help small' }, [cfg.gs.length
      ? 'Disconnecting an account turns off its events in every embed made with it.'
      : 'Read-only. The widget can see your events but can never change them.']));
  }

  function loadGoogleCals(i, pickMain) {
    googleCals[i] = null;
    renderGoogle();
    var g = cfg.gs[i];
    api('api/google/calendars?' + new URLSearchParams({ k: token, g: g })).then(function (j) {
      var at = cfg.gs.indexOf(g);
      if (at < 0) return;
      googleCals[at] = j.calendars;
      if (j.email) cfg.gEmails[at] = j.email;
      if (pickMain) {
        var p = j.calendars.filter(function (c) { return c.primary; })[0];
        if (p && !cfg.google.some(function (x) { return x.a === at && x.id === p.id; })) cfg.google.push({ id: p.id, name: p.name, color: nextColor(), a: at });
      }
      changed(); renderGoogle();
    }).catch(function (err) {
      var at = cfg.gs.indexOf(g);
      if (at >= 0) dropAccount(at);
      changed(); renderGoogle();
      $('google-box').appendChild(el('p', { class: 'err' }, [err.message]));
    });
  }
  function loadAllGoogle() {
    if (!googleOn) return renderGoogle();
    if (!cfg.gs.length) return renderGoogle();
    cfg.gs.forEach(function (_, i) { loadGoogleCals(i, false); });
  }

  function connectGoogle() {
    var w = 520, h = 640;
    var pop = window.open('auth/google?k=' + encodeURIComponent(token), 'gcal-auth', 'width=' + w + ',height=' + h + ',left=' + (screen.width - w) / 2 + ',top=' + (screen.height - h) / 2);
    if (!pop) location.href = 'auth/google?k=' + encodeURIComponent(token);
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'gcal-widget-auth') return;
    if (e.data.error) { renderGoogle(); $('google-box').appendChild(el('p', { class: 'err' }, ["Google sign-in didn't finish. Try again, and tick the box that lets the widget see your calendar."])); return; }
    var email = e.data.email || '';
    var same = email ? cfg.gEmails.indexOf(email) : -1;
    if (same >= 0) {
      // Signed in to an account that's already here: swap in the fresh connection, keep its calendars.
      cfg.gs[same] = e.data.grant;
      return loadGoogleCals(same, false);
    }
    cfg.gs.push(e.data.grant); cfg.gEmails.push(email);
    loadGoogleCals(cfg.gs.length - 1, true);
  });

  // Rebuilding a list must never move the page: hold its height and the scroll position while it redraws.
  function renderIcs() {
    var y = window.scrollY, box = $('ics-list');
    box.style.minHeight = box.offsetHeight + 'px';
    renderIcsNow();
    box.style.minHeight = '';
    if (window.scrollY !== y) window.scrollTo(0, y);
  }
  function renderIcsNow() {
    var ul = $('ics-list');
    ul.innerHTML = '';
    cfg.ics.forEach(function (c, i) {
      ul.appendChild(el('li', { class: 'cal' }, [
        el('input', { type: 'color', class: 'color', value: c.color, title: 'Change color', 'aria-label': 'Change color for ' + c.name, onchange: function (e) { c.color = e.target.value; changed(); renderIcs(); } }),
        el('span', { class: 'name' }, [c.name]),
        el('button', { class: 'rm', type: 'button', onclick: function () { cfg.ics.splice(i, 1); changed(); renderIcs(); } }, ['Remove'])
      ]));
    });
  }
  $('ics-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var url = $('ics-url').value.trim();
    var name = $('ics-name').value.trim() || 'Calendar ' + (cfg.ics.length + 1);
    var btn = e.submitter || $('ics-form').querySelector('button');
    $('ics-err').textContent = '';
    btn.disabled = true; btn.textContent = 'Checking…';
    var now = new Date();
    var q = new URLSearchParams({ k: token, url: url, start: now.toISOString(), end: new Date(now.getTime() + 7 * 86400000).toISOString() });
    api('api/ics?' + q).then(function (j) {
      cfg.ics.push({ url: j.sealed || url, name: name, color: nextColor() });
      $('ics-url').value = ''; $('ics-name').value = '';
      changed(); renderIcs();
    }).catch(function (err) {
      if (err.status === 401) { localStorage.removeItem(TOKEN_KEY); return showGate(); }
      $('ics-err').textContent = err.message;
    }).then(function () { btn.disabled = false; btn.textContent = 'Add calendar'; });
  });

  // ---------- look ----------
  function pills(boxId, options, key) {
    var box = $(boxId);
    box.innerHTML = '';
    options.forEach(function (o) {
      box.appendChild(el('button', { class: 'pill', type: 'button', 'aria-pressed': String(cfg[key] === o.v), onclick: function () { cfg[key] = o.v; changed(); renderLook(); } },
        [o.sw ? el('span', { class: 'sw', style: 'background:' + o.sw }) : null, o.label]));
    });
  }
  function renderLook() {
    pills('accents', Object.keys(C.ACCENTS).map(function (k) { return { v: k, label: C.ACCENTS[k].name, sw: C.ACCENTS[k].solid }; }), 'accent');
    var pick = el('input', { type: 'color', class: 'pick', value: C.hex(cfg.ac, '#9b5b5c'), 'aria-label': 'Pick any accent color' });
    pick.addEventListener('input', function () { cfg.ac = pick.value; cfg.accent = 'custom'; changed(); syncCustom(); });
    var custom = el('label', { class: 'pill pill--pick', 'aria-pressed': String(cfg.accent === 'custom') }, [pick, 'Custom']);
    custom.addEventListener('click', function () { if (cfg.accent !== 'custom') { cfg.accent = 'custom'; changed(); syncCustom(); } });
    function syncCustom() { $('accents').querySelectorAll('.pill').forEach(function (p) { p.setAttribute('aria-pressed', String(p === custom ? cfg.accent === 'custom' : false)); }); }
    $('accents').appendChild(custom);
    pills('views', C.VIEWS, 'view');
    pills('bgs', [{ v: 'solid', label: 'Solid' }, { v: 'frosted', label: 'Frosted' }, { v: 'transparent', label: 'Transparent' }], 'bg');
    pills('themes', [{ v: 'light', label: 'Light' }, { v: 'dark', label: 'Dark' }, { v: 'auto', label: 'Match device' }], 'theme');
    pills('fonts', [{ v: 'sans', label: 'Sans' }, { v: 'serif', label: 'Serif' }], 'font');
    pills('tfs', [{ v: '12h', label: '12h' }, { v: '24h', label: '24h' }], 'tf');
  }
  var tzSel = $('tz');
  C.ZONES.forEach(function (z) { tzSel.appendChild(el('option', { value: z.v }, [z.label])); });
  tzSel.addEventListener('change', function () { cfg.tz = tzSel.value; changed(); });

  // Time zone picker: a styled list in place of the browser's own drop-down.
  var tzBtn = $('tz-btn'), tzList = $('tz-list'), tzActive = 0;
  C.ZONES.forEach(function (z, i) {
    var li = el('li', { role: 'option', id: 'tz-opt-' + i, 'data-v': z.v }, [z.label]);
    li.addEventListener('click', function () { pickTz(i); });
    li.addEventListener('mousemove', function () { markTz(i); });
    tzList.appendChild(li);
  });
  function tzIndex() { for (var i = 0; i < C.ZONES.length; i++) if (C.ZONES[i].v === tzSel.value) return i; return 0; }
  function syncTz() {
    var i = tzIndex();
    tzBtn.textContent = C.ZONES[i] ? C.ZONES[i].label : tzSel.value;
    [].forEach.call(tzList.children, function (li, n) { li.setAttribute('aria-selected', String(n === i)); });
  }
  function markTz(i) {
    tzActive = i;
    [].forEach.call(tzList.children, function (li, n) { li.classList.toggle('on', n === i); });
    tzList.setAttribute('aria-activedescendant', 'tz-opt-' + i);
    var li = tzList.children[i];
    if (li && (li.offsetTop < tzList.scrollTop || li.offsetTop + li.offsetHeight > tzList.scrollTop + tzList.clientHeight)) li.scrollIntoView({ block: 'nearest' });
  }
  function openTz() { tzList.hidden = false; tzBtn.setAttribute('aria-expanded', 'true'); markTz(tzIndex()); tzList.focus(); }
  function closeTz(refocus) { tzList.hidden = true; tzBtn.setAttribute('aria-expanded', 'false'); if (refocus) tzBtn.focus(); }
  function pickTz(i) { tzSel.value = C.ZONES[i].v; cfg.tz = tzSel.value; changed(); syncTz(); closeTz(true); }
  tzBtn.addEventListener('click', function () { tzList.hidden ? openTz() : closeTz(); });
  tzBtn.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openTz(); } });
  tzList.addEventListener('keydown', function (e) {
    var n = C.ZONES.length;
    if (e.key === 'ArrowDown') markTz(Math.min(tzActive + 1, n - 1));
    else if (e.key === 'ArrowUp') markTz(Math.max(tzActive - 1, 0));
    else if (e.key === 'Home') markTz(0);
    else if (e.key === 'End') markTz(n - 1);
    else if (e.key === 'Enter' || e.key === ' ') pickTz(tzActive);
    else if (e.key === 'Escape' || e.key === 'Tab') { closeTz(e.key === 'Escape'); if (e.key === 'Tab') return; }
    else return;
    e.preventDefault();
  });
  document.addEventListener('click', function (e) { if (!tzList.hidden && !e.target.closest('.dd')) closeTz(); });

  // ---------- preview ----------
  // A change loads the new widget in a hidden frame and swaps it in once its events are showing, so the preview never blanks.
  var pendingFrame = null, wantSrc = '';
  function showPreview(src) {
    var cur = $('preview');
    if (src === wantSrc || (!wantSrc && cur.getAttribute('src') === src)) return;
    wantSrc = src;
    if (!cur.getAttribute('src')) { cur.setAttribute('src', src); return; }
    if (pendingFrame) pendingFrame.remove();
    var f = el('iframe', { class: 'preview-next', title: 'Calendar widget preview', 'aria-hidden': 'true', tabindex: '-1' });
    f.src = src;
    pendingFrame = f;
    cur.parentNode.appendChild(f);
    var swap = function () {
      if (pendingFrame !== f) return;
      pendingFrame = null;
      var old = $('preview');
      f.id = 'preview'; f.className = ''; f.removeAttribute('aria-hidden'); f.removeAttribute('tabindex');
      old.remove();
    };
    setTimeout(swap, 5000);
    f._swap = swap;
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'gcw-ready') return;
    if (pendingFrame && e.source === pendingFrame.contentWindow) pendingFrame._swap();
  });

  // ---------- output ----------
  var t;
  function changed() {
    saveCfg();
    clearTimeout(t);
    t = setTimeout(refreshOutput, 200);
  }
  function refreshOutput() {
    var full = Object.assign({}, cfg, { k: token });
    var hasCals = cfg.ics.length || cfg.google.some(function (x) { return !!cfg.gs[x.a]; });
    var embed = location.origin + location.pathname.replace(/[^/]*$/, '') + 'w?' + C.toParams(full);
    $('embed').value = hasCals ? embed : '';
    $('embed').placeholder = 'Add a calendar to get your link';
    $('copy').disabled = !hasCals;
    var src = 'w?' + C.toParams(full, { demo: !hasCals });
    showPreview(src);
    var stage = $('stage');
    stage.classList.toggle('dark', cfg.theme === 'dark');
    stage.classList.toggle('blush', cfg.bg === 'frosted' && cfg.theme !== 'dark');
    tzSel.value = cfg.tz;
    syncTz();
  }
  $('copy').addEventListener('click', function () {
    var v = $('embed').value;
    var done = function () { openSteps(); $('copy').textContent = 'Copied'; setTimeout(function () { $('copy').textContent = 'Copy link'; }, 1600); };
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(done, function () { $('embed').select(); document.execCommand('copy'); done(); });
    else { $('embed').select(); document.execCommand('copy'); done(); }
  });

  // Links added before calendar links were encrypted: swap them for the encrypted form.
  function sealOldLinks() {
    var now = new Date();
    cfg.ics.forEach(function (c) {
      if (c.url.indexOf('e.') === 0) return;
      var q = new URLSearchParams({ k: token, url: c.url, start: now.toISOString(), end: new Date(now.getTime() + 86400000).toISOString() });
      api('api/ics?' + q).then(function (j) { if (j.sealed) { c.url = j.sealed; changed(); } }, function () {});
    });
  }

  // ---------- start ----------
  function start() {
    cfg = loadCfg();
    $('gate').hidden = true; $('app').hidden = false;
    renderLook(); renderIcs(); sealOldLinks();
    api('api/config').then(function (j) { googleOn = !!j.google; loadAllGoogle(); pendingAuth(); }, function () { renderGoogle(); });
    refreshOutput();
    if (urlParams.has('k')) history.replaceState(null, '', location.pathname);
  }

  if (!token) tryShop();
  else api('api/access/check?k=' + encodeURIComponent(token)).then(function (j) {
    if (j.ok) { localStorage.setItem(TOKEN_KEY, token); start(); } else { localStorage.removeItem(TOKEN_KEY); token = ''; tryShop(); }
  }, tryShop);
})();
