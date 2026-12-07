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
    { v: 'America/New_York', label: 'Eastern (EST)', short: 'EST' },
    { v: 'America/Chicago', label: 'Central (CST)', short: 'CST' },
    { v: 'America/Denver', label: 'Mountain (MST)', short: 'MST' },
    { v: 'America/Phoenix', label: 'Arizona (MST)', short: 'AZ' },
    { v: 'America/Los_Angeles', label: 'Pacific (PST)', short: 'PST' },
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

  function pick(val, allowed, fallback) { return allowed.indexOf(val) >= 0 ? val : fallback; }

  function fromParams(params) {
    var c = {
      k: params.get('k') || '',
      g: params.get('g') || '',
      view: pick(params.get('v'), ['next', 'week', '2week', 'month'], DEFAULTS.view),
      accent: pick(params.get('a'), Object.keys(ACCENTS), DEFAULTS.accent),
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
    var gc = params.getAll('gc'), gn = params.getAll('gn'), gcol = params.getAll('gcol');
    gc.forEach(function (id, i) { c.google.push({ id: id, name: gn[i] || 'Calendar', color: gcol[i] || CAL_COLORS[i % CAL_COLORS.length] }); });
    var ic = params.getAll('ic'), inn = params.getAll('in'), icol = params.getAll('icol');
    ic.forEach(function (u, i) { c.ics.push({ url: u, name: inn[i] || 'Calendar', color: icol[i] || CAL_COLORS[(gc.length + i) % CAL_COLORS.length] }); });
    return c;
  }

  function toParams(c, opts) {
    opts = opts || {};
    var p = new URLSearchParams();
    if (c.k) p.set('k', c.k);
    p.set('v', c.view); p.set('a', c.accent); p.set('bg', c.bg); p.set('f', c.font);
    p.set('tf', c.tf); p.set('tz', c.tz); p.set('th', c.theme);
    if (c.g && c.google.length) {
      p.set('g', c.g);
      c.google.forEach(function (x) { p.append('gc', x.id); p.append('gn', x.name); p.append('gcol', x.color); });
    }
    c.ics.forEach(function (x) { p.append('ic', x.url); p.append('in', x.name); p.append('icol', x.color); });
    if (opts.demo) p.set('demo', '1');
    return p;
  }

  root.WidgetConfig = { ACCENTS: ACCENTS, CAL_COLORS: CAL_COLORS, VIEWS: VIEWS, ZONES: ZONES, DEFAULTS: DEFAULTS, fromParams: fromParams, toParams: toParams };
})(window);
