// Settings shared by the builder and the widget. Everything a widget needs lives in its URL.
(function (root) {
  var ACCENTS = {
    mauve:    { name: 'Mauve',    solid: '#9b5b5c', text: '#6b3d3e', wash: '#fdf1ed', line: '#efa192', darkWash: 'rgba(155,91,92,0.22)' },
    mist:     { name: 'Mist',     solid: '#4e777e', text: '#4e777e', wash: '#eff6f8', line: '#a9ccd4', darkWash: 'rgba(78,119,126,0.25)' },
    sage:     { name: 'Sage',     solid: '#38634c', text: '#38634c', wash: '#e2efe7', line: '#5e9b7e', darkWash: 'rgba(94,155,126,0.22)' },
    charcoal: { name: 'Charcoal', solid: '#2a2a2a', text: '#2a2a2a', wash: '#f3efec', line: '#dad2cd', darkWash: 'rgba(255,255,255,0.08)' }
  };
  var CAL_COLORS = ['#9b5b5c', '#4e777e', '#5e9b7e', '#d08a3c', '#7a6aa8', '#c46b8f', '#3f6fb5', '#8a8178'];
  var VIEWS = [
    { v: 'next', label: 'Up next' },
    { v: 'week', label: 'Week' },
    { v: '2week', label: '2 Weeks' },
    { v: 'month', label: 'Month' }
  ];
  var ZONES = [
    { v: 'America/New_York', label: 'Eastern (EST)', short: 'ET' },
    { v: 'America/Chicago', label: 'Central (CST)', short: 'CT' },
    { v: 'America/Denver', label: 'Mountain (MST)', short: 'MT' },
    { v: 'America/Phoenix', label: 'Arizona (MST)', short: 'MT' },
    { v: 'America/Los_Angeles', label: 'Pacific (PST)', short: 'PT' },
    { v: 'America/Anchorage', label: 'Alaska', short: 'AKST' },
    { v: 'Pacific/Honolulu', label: 'Hawaii', short: 'HST' },
    { v: 'Europe/London', label: 'London', short: 'London' },
    { v: 'Europe/Paris', label: 'Paris / Berlin', short: 'CET' },
    { v: 'Asia/Dubai', label: 'Dubai', short: 'Dubai' },
    { v: 'Asia/Kolkata', label: 'India', short: 'IST' },
    { v: 'Asia/Singapore', label: 'Singapore', short: 'SGT' },
    { v: 'Asia/Tokyo', label: 'Tokyo', short: 'Tokyo' },
    { v: 'Australia/Sydney', label: 'Sydney', short: 'Sydney' },
    { v: 'Pacific/Auckland', label: 'Auckland', short: 'NZ' },
    { v: 'auto', label: "Viewer's own time zone", short: '' }
  ];

  var DEFAULTS = { view: 'next', accent: 'mauve', bg: 'solid', font: 'sans', tf: '12h', tz: 'America/New_York', theme: 'light' };

  var HEX = /^#[0-9a-f]{6}$/i;
  function hex(v, fallback) { return HEX.test(v || '') ? v.toLowerCase() : fallback; }
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function mix(h, to, t) { var a = rgb(h); return '#' + a.map(function (x, i) { var v = Math.round(x + (to[i] - x) * t); return ('0' + v.toString(16)).slice(-2); }).join(''); }
  function lum(h) { var a = rgb(h).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  // A custom accent: any color, with the lighter and darker shades worked out from it.
  function accentFor(c) {
    if (c.accent !== 'custom') return ACCENTS[c.accent] || ACCENTS.mauve;
    var h = hex(c.ac, '#9b5b5c'), L = lum(h), a = rgb(h);
    return {
      name: 'Custom',
      solid: L > 0.45 ? mix(h, [0, 0, 0], 0.35) : h,
      text: mix(h, [0, 0, 0], L > 0.3 ? 0.55 : 0.2),
      wash: mix(h, [255, 255, 255], 0.88),
      line: mix(h, [255, 255, 255], 0.5),
      darkWash: 'rgba(' + a.join(',') + ',0.24)'
    };
  }

  function pick(val, allowed, fallback) { return allowed.indexOf(val) >= 0 ? val : fallback; }

  function fromParams(params) {
    var c = {
      k: params.get('k') || '',
      gs: params.getAll('g').filter(Boolean),
      view: pick(params.get('v'), ['next', 'week', '2week', 'month'], DEFAULTS.view),
      accent: pick(params.get('a'), Object.keys(ACCENTS).concat('custom'), DEFAULTS.accent),
      ac: hex(params.get('ac'), '#9b5b5c'),
      bg: pick(params.get('bg'), ['solid', 'frosted', 'transparent'], DEFAULTS.bg),
      font: pick(params.get('f'), ['sans', 'serif'], DEFAULTS.font),
      tf: pick(params.get('tf'), ['12h', '24h'], DEFAULTS.tf),
      tz: params.get('tz') || DEFAULTS.tz,
      theme: pick(params.get('th'), ['light', 'dark', 'auto'], DEFAULTS.theme),
      demo: params.get('demo') === '1',
      google: [],
      ics: []
    };
    if (c.tz !== 'auto') {
      try { new Intl.DateTimeFormat('en-US', { timeZone: c.tz }); } catch (e) { c.tz = DEFAULTS.tz; }
    }
    // Google: one or more connected accounts (g), each calendar says which one it belongs to (ga, default 0).
    var gc = params.getAll('gc'), gn = params.getAll('gn'), gcol = params.getAll('gcol'), ga = params.getAll('ga');
    gc.forEach(function (id, i) {
      var a = parseInt(ga[i], 10);
      if (!(a >= 0 && a < c.gs.length)) a = 0;
      c.google.push({ id: id, name: gn[i] || 'Calendar', color: hex(gcol[i], CAL_COLORS[i % CAL_COLORS.length]), a: a });
    });
    var ic = params.getAll('ic'), inn = params.getAll('in'), icol = params.getAll('icol');
    ic.forEach(function (u, i) { c.ics.push({ url: u, name: inn[i] || 'Calendar', color: hex(icol[i], CAL_COLORS[(gc.length + i) % CAL_COLORS.length]) }); });
    return c;
  }

  function toParams(c, opts) {
    opts = opts || {};
    var p = new URLSearchParams();
    if (c.k) p.set('k', c.k);
    p.set('v', c.view); p.set('a', c.accent); if (c.accent === 'custom') p.set('ac', hex(c.ac, '#9b5b5c')); p.set('bg', c.bg); p.set('f', c.font);
    p.set('tf', c.tf); p.set('tz', c.tz); p.set('th', c.theme);
    // Only accounts with a chosen calendar go in the link, renumbered in order.
    var gs = c.gs || [], used = [];
    (c.google || []).forEach(function (x) { if (gs[x.a || 0] && used.indexOf(x.a || 0) < 0) used.push(x.a || 0); });
    used.sort(function (a, b) { return a - b; });
    used.forEach(function (a) { p.append('g', gs[a]); });
    (c.google || []).forEach(function (x) {
      var n = used.indexOf(x.a || 0);
      if (n < 0) return;
      p.append('gc', x.id); p.append('gn', x.name); p.append('gcol', x.color); p.append('ga', String(n));
    });
    c.ics.forEach(function (x) { p.append('ic', x.url); p.append('in', x.name); p.append('icol', x.color); });
    if (opts.demo) p.set('demo', '1');
    return p;
  }

  root.WidgetConfig = { ACCENTS: ACCENTS, CAL_COLORS: CAL_COLORS, VIEWS: VIEWS, ZONES: ZONES, DEFAULTS: DEFAULTS, accentFor: accentFor, hex: hex, fromParams: fromParams, toParams: toParams };
})(window);
