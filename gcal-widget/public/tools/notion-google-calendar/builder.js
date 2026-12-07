(function () {
  'use strict';
  var C = window.WidgetConfig;
  var TOKEN_KEY = 'gcw-access';
  var CFG_KEY = 'gcw-config';
  var $ = function (id) { return document.getElementById(id); };

  var urlParams = new URLSearchParams(location.search);
  var token = urlParams.get('k') || localStorage.getItem(TOKEN_KEY) || '';
  var googleOn = false;
  var googleCals = null; // calendars on the connected Google account
  var cfg;

  function loadCfg() {
    // A link opened from an existing widget (?v=…) wins, so buyers can edit what they already embedded.
    if (urlParams.has('v')) return C.fromParams(urlParams);
    try {
      var saved = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
      if (saved) return Object.assign(C.fromParams(new URLSearchParams()), saved);
    } catch (e) { /* start fresh */ }
    var c = C.fromParams(new URLSearchParams());
    var mine = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (C.ZONES.some(function (z) { return z.v === mine; })) c.tz = mine;
    return c;
  }
  function saveCfg() {
    var copy = Object.assign({}, cfg); delete copy.k; delete copy.demo;
    localStorage.setItem(CFG_KEY, JSON.stringify(copy));
  }

  function disconnectGoogle(e) {
    var btn = e && e.target; if (btn) { btn.disabled = true; btn.textContent = 'Disconnecting…'; }
    api('api/google/disconnect?' + new URLSearchParams({ k: token }), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ g: cfg.g }) })
      .then(function () {
        cfg.g = ''; cfg.gEmail = ''; cfg.google = []; googleCals = null; changed(); renderGoogle();
      }, function (err) {
        if (btn) { btn.disabled = false; btn.textContent = 'Disconnect'; }
        $('google-box').appendChild(el('p', { class: 'help small', role: 'alert' }, [err.message]));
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
    $('gate').hidden = false; $('app').hidden = true; $('steps').hidden = true;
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

  // ---------- calendars ----------
  function nextColor() {
    var used = cfg.google.map(function (g) { return g.color; }).concat(cfg.ics.map(function (c) { return c.color; }));
    return C.CAL_COLORS.filter(function (c) { return used.indexOf(c) < 0; })[0] || C.CAL_COLORS[used.length % C.CAL_COLORS.length];
  }
  function cycle(color) { var i = C.CAL_COLORS.indexOf(color); return C.CAL_COLORS[(i + 1) % C.CAL_COLORS.length]; }

  function renderGoogle() {
    var box = $('google-box');
    box.innerHTML = '';
    if (!googleOn) {
      box.appendChild(el('p', { class: 'help' }, ['Google sign-in isn\'t switched on for this widget yet. Add calendars with a public or secret iCal link below.']));
      return;
    }
    if (!cfg.g) {
      box.appendChild(el('button', { class: 'btn google', type: 'button', onclick: connectGoogle }, ['Connect Google Calendar']));
      box.appendChild(el('p', { class: 'help small' }, ['Read-only. The widget can see your events but can never change them.']));
      return;
    }
    box.appendChild(el('div', { class: 'gstatus' }, [
      el('span', { class: 'ok', 'aria-hidden': 'true' }),
      el('span', null, ['Google connected' + (cfg.gEmail ? ' · ' + cfg.gEmail : '')]),
      el('button', { type: 'button', onclick: disconnectGoogle }, ['Disconnect'])
    ]));
    box.appendChild(el('p', { class: 'help small' }, ['Disconnecting turns off Google events in every embed made with this connection.']));
    var list = el('ul', { class: 'cal-list' });
    if (!googleCals) list.appendChild(el('li', { class: 'help' }, ['Loading your calendars…']));
    (googleCals || []).forEach(function (gc) {
      var sel = cfg.google.filter(function (x) { return x.id === gc.id; })[0];
      var id = 'gc-' + btoa(unescape(encodeURIComponent(gc.id))).replace(/[^a-z0-9]/gi, '');
      list.appendChild(el('li', { class: 'cal' }, [
        el('input', { type: 'checkbox', id: id, checked: !!sel, onchange: function (e) {
          if (e.target.checked) cfg.google.push({ id: gc.id, name: gc.name, color: nextColor() });
          else cfg.google = cfg.google.filter(function (x) { return x.id !== gc.id; });
          changed(); renderGoogle();
        } }),
        el('label', { class: 'name', for: id }, [gc.name + (gc.primary ? ' (main)' : '')]),
        sel ? el('button', { class: 'color', type: 'button', style: 'background:' + sel.color, title: 'Change color', 'aria-label': 'Change color for ' + gc.name, onclick: function () { sel.color = cycle(sel.color); changed(); renderGoogle(); } }) : null
      ]));
    });
    box.appendChild(list);
  }

  function loadGoogleCals() {
    if (!googleOn || !cfg.g) return renderGoogle();
    renderGoogle();
    api('api/google/calendars?' + new URLSearchParams({ k: token, g: cfg.g })).then(function (j) {
      googleCals = j.calendars;
      if (j.email) cfg.gEmail = j.email;
      if (!cfg.google.length) {
        var p = googleCals.filter(function (c) { return c.primary; })[0];
        if (p) cfg.google.push({ id: p.id, name: p.name, color: nextColor() });
      }
      changed(); renderGoogle();
    }).catch(function (err) {
      googleCals = [];
      cfg.g = ''; cfg.google = [];
      changed(); renderGoogle();
      $('google-box').appendChild(el('p', { class: 'err' }, [err.message]));
    });
  }

  function connectGoogle() {
    var w = 520, h = 640;
    var pop = window.open('auth/google?k=' + encodeURIComponent(token), 'gcal-auth', 'width=' + w + ',height=' + h + ',left=' + (screen.width - w) / 2 + ',top=' + (screen.height - h) / 2);
    if (!pop) location.href = 'auth/google?k=' + encodeURIComponent(token);
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'gcal-widget-auth') return;
    if (e.data.error) { renderGoogle(); $('google-box').appendChild(el('p', { class: 'err' }, ["Google sign-in didn't finish. Try again, and tick the box that lets the widget see your calendar."])); return; }
    cfg.g = e.data.grant; cfg.gEmail = e.data.email || ''; cfg.google = []; googleCals = null;
    loadGoogleCals();
  });

  function renderIcs() {
    var ul = $('ics-list');
    ul.innerHTML = '';
    cfg.ics.forEach(function (c, i) {
      ul.appendChild(el('li', { class: 'cal' }, [
        el('button', { class: 'color', type: 'button', style: 'background:' + c.color, title: 'Change color', 'aria-label': 'Change color for ' + c.name, onclick: function () { c.color = cycle(c.color); changed(); renderIcs(); } }),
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
    pills('views', C.VIEWS, 'view');
    pills('bgs', [{ v: 'solid', label: 'Solid' }, { v: 'frosted', label: 'Frosted' }, { v: 'transparent', label: 'Transparent' }], 'bg');
    pills('themes', [{ v: 'light', label: 'Light' }, { v: 'dark', label: 'Dark' }, { v: 'auto', label: 'Match device' }], 'theme');
    pills('fonts', [{ v: 'sans', label: 'Sans' }, { v: 'serif', label: 'Serif' }], 'font');
    pills('tfs', [{ v: '12h', label: '12h' }, { v: '24h', label: '24h' }], 'tf');
  }
  var tzSel = $('tz');
  C.ZONES.forEach(function (z) { tzSel.appendChild(el('option', { value: z.v }, [z.label])); });
  tzSel.addEventListener('change', function () { cfg.tz = tzSel.value; changed(); });

  // ---------- output ----------
  var t;
  function changed() {
    saveCfg();
    clearTimeout(t);
    t = setTimeout(refreshOutput, 200);
  }
  function refreshOutput() {
    var full = Object.assign({}, cfg, { k: token });
    var hasCals = cfg.ics.length || (cfg.g && cfg.google.length);
    var embed = location.origin + location.pathname.replace(/[^/]*$/, '') + 'w?' + C.toParams(full);
    $('embed').value = hasCals ? embed : '';
    $('embed').placeholder = 'Add a calendar to get your link';
    $('copy').disabled = !hasCals;
    var src = 'w?' + C.toParams(full, { demo: !hasCals });
    if ($('preview').getAttribute('src') !== src) $('preview').setAttribute('src', src);
    $('preview-note').textContent = hasCals ? 'This is your real calendar. Click around, it works like the embed will.' : 'Sample events for now. Add a calendar to see yours.';
    var stage = $('stage');
    stage.classList.toggle('dark', cfg.theme === 'dark');
    stage.classList.toggle('blush', cfg.bg === 'frosted' && cfg.theme !== 'dark');
    tzSel.value = cfg.tz;
  }
  $('copy').addEventListener('click', function () {
    var v = $('embed').value;
    var done = function () { $('copy').textContent = 'Copied'; setTimeout(function () { $('copy').textContent = 'Copy link'; }, 1600); };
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
    $('gate').hidden = true; $('app').hidden = false; $('steps').hidden = false;
    renderLook(); renderIcs(); sealOldLinks();
    api('api/config').then(function (j) { googleOn = !!j.google; loadGoogleCals(); }, function () { renderGoogle(); });
    refreshOutput();
    if (urlParams.has('k')) history.replaceState(null, '', location.pathname);
  }

  if (!token) tryShop();
  else api('api/access/check?k=' + encodeURIComponent(token)).then(function (j) {
    if (j.ok) { localStorage.setItem(TOKEN_KEY, token); start(); } else { localStorage.removeItem(TOKEN_KEY); token = ''; tryShop(); }
  }, tryShop);
})();
