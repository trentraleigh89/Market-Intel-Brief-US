/* Market Intel Brief 2 (beta). Vanilla JS, no framework.
 * Mount contract (same as doi/loader.js): window.DOI_ROOT (shadow root), window.DOI_MOUNT, window.DOI_DATA.
 * Region tabs NAMER | EMEA | DACH | APAC | Global. Intel | Competitive toggle. Today | Week | Month views.
 */
(function () {
  'use strict';
  var SCRIPT = document.currentScript && document.currentScript.src || '';
  var BASE = SCRIPT ? SCRIPT.replace(/app\.js(\?.*)?$/, '') : './';
  var ROOT = window.DOI_ROOT || document;
  var MOUNT = window.DOI_MOUNT || document.getElementById('root');
  var DATA = window.DOI_DATA || { items: [], issues: [] };
  var track = function (name, props) {
    try { if (window.plausible) window.plausible(name, { props: Object.assign({ brief: 'v2-beta' }, props || {}) }); } catch (e) { /* no-op */ }
  };

  // ---------------- tokens (match the live brief) ----------------
  var C = {
    bg: '#e9eaea', surface: '#ffffff', surfaceAlt: '#eef0f0', ink: '#191919', body: '#2a2a2a',
    mute: '#5f5f5f', muteSoft: '#8c8c8c', line: 'rgba(25,25,25,0.13)', red: '#a6192f', redDark: '#7c1122',
    redWash: 'rgba(166,25,47,0.07)', amber: '#8A5A10', amberWash: '#FEF6E7', amberLine: '#F4C758'
  };

  var SEGMENTS = [
    { id: 'health-clubs', name: 'Health Clubs', abbr: 'HC' },
    { id: 'private-clubs', name: 'Private Clubs', abbr: 'PC' },
    { id: 'hospitality', name: 'Hospitality', abbr: 'HO' },
    { id: 'multi-unit', name: 'Multi-Unit Housing', abbr: 'MU' },
    { id: 'performance', name: 'Performance', abbr: 'PA' },
    { id: 'campus-rec', name: 'Campus Rec', abbr: 'CR' },
    { id: 'military', name: 'Military', abbr: 'MI' },
    { id: 'industry', name: 'Cross-Segment', abbr: 'X' }
  ];
  var SEG = {}; SEGMENTS.forEach(function (s) { SEG[s.id] = s; });

  var SIGNALS = {
    opening: 'Opening', renovation: 'Renovation', capital: 'Capital and M&A', rfp: 'RFP and Contracts',
    trend: 'Trend and Data', launch: 'Product Launch', install: 'Install or Win', pricing: 'Pricing',
    partnership: 'Partnership', promo: 'Promo and Marketing', leadership: 'Leadership', policy: 'Policy'
  };

  var REGIONS = [
    { id: 'namer', name: 'NAMER' }, { id: 'emea', name: 'EMEA' }, { id: 'dach', name: 'DACH' },
    { id: 'apac', name: 'APAC' }, { id: 'global', name: 'ALL' }
  ];
  var US_REGIONS = ['Northeast', 'Southeast', 'Midwest', 'Southwest', 'West', 'National'];

  var MONTHS_AP = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
  var MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // ---------------- date helpers (dates are YYYY-MM-DD strings, treated as UTC days) ----------------
  function D(s) { var p = s.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function addDays(s, n) { var d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
  function weekStart(s) { var d = D(s); var wd = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - wd); return iso(d); }
  function monthKey(s) { return s.slice(0, 7); }
  function apDate(s, withYear) { var d = D(s); return MONTHS_AP[d.getUTCMonth()] + ' ' + d.getUTCDate() + (withYear ? ', ' + d.getUTCFullYear() : ''); }
  function apDay(s) { return DAYS[D(s).getUTCDay()] + ', ' + apDate(s); }
  function weekLabel(ws) {
    var we = addDays(ws, 6), a = D(ws), b = D(we);
    var left = MONTHS_AP[a.getUTCMonth()] + ' ' + a.getUTCDate();
    var right = (a.getUTCMonth() === b.getUTCMonth() ? '' : MONTHS_AP[b.getUTCMonth()] + ' ') + b.getUTCDate();
    return left + ' to ' + right;
  }
  function monthLabel(mk) { var p = mk.split('-'); return MONTHS_FULL[+p[1] - 1] + ' ' + p[0]; }

  // ---------------- data prep ----------------
  var ITEMS = (DATA.items || []).slice();
  var ISSUES = DATA.issues || [];
  var SUMMARIES = DATA.summaries || [];
  var LANES = {}; (DATA.lanes || []).forEach(function (l) { LANES[l.segment] = l; });
  ITEMS.forEach(function (it) {
    it._ws = weekStart(it.date); it._mk = monthKey(it.date);
    it._text = [it.headline, it.summary, it.company, it.competitor, it.city, it.state, (it.tags || []).join(' '), it.sourceName].join(' ').toLowerCase();
    it._score = (it.priority === 'flag' ? 30 : it.priority === 'watch' ? 20 : 10) + (it.confidence === 'high' ? 5 : it.confidence === 'medium' ? 2 : 0) + (it.origin === 'curated' ? 4 : 0);
  });
  var ALL_DATES = uniq(ITEMS.map(function (i) { return i.date; })).sort();
  var DAILY_DATES = uniq(ITEMS.filter(function (i) { return i.origin === 'daily'; }).map(function (i) { return i.date; })).sort();
  var LATEST = DAILY_DATES[DAILY_DATES.length - 1] || ALL_DATES[ALL_DATES.length - 1];

  function uniq(a) { var o = {}, r = []; a.forEach(function (x) { if (x && !o[x]) { o[x] = 1; r.push(x); } }); return r; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------------- state (mirrored to the URL hash so reps can share a view) ----------------
  var DEFAULT = { r: 'namer', c: 'US', sr: 'all', m: 'intel', t: 'week', d: LATEST, seg: 'all', f: 'all', fl: 0, q: '', saved: 0, v: 'auto' };
  var PREF_KEYS = ['r', 'c', 'sr'];
  var S = readHash();
  var EXPANDED = {}; var OPEN = {}; var SHOWALL = {};
  var SAVED = loadSaved();

  function readHash() {
    var s = Object.assign({}, DEFAULT);
    try { var p = JSON.parse(localStorage.getItem('mib2_prefs') || '{}'); PREF_KEYS.forEach(function (k) { if (p[k]) s[k] = p[k]; }); } catch (e) { /* ignore */ }
    try {
      var h = (location.hash || '').replace(/^#/, '');
      if (h.indexOf('mib=') === 0) {
        h.slice(4).split('|').forEach(function (kv) { var p = kv.split(':'); if (p.length === 2 && p[0] in s) s[p[0]] = decodeURIComponent(p[1]); });
      }
    } catch (e) { /* ignore */ }
    s.saved = +s.saved || 0; s.fl = +s.fl || 0;
    if (s.f === 'flag') { s.f = 'all'; s.fl = 1; }
    if (s.v !== 'list' && s.v !== 'cards') s.v = 'auto';
    if (ALL_DATES.indexOf(s.d) < 0 && !/^\d{4}-\d{2}-\d{2}$/.test(s.d)) s.d = LATEST;
    return s;
  }
  function writeHash() {
    var parts = [];
    Object.keys(DEFAULT).forEach(function (k) { if (String(S[k]) !== String(DEFAULT[k])) parts.push(k + ':' + encodeURIComponent(S[k])); });
    try { var p = {}; PREF_KEYS.forEach(function (k) { p[k] = S[k]; }); localStorage.setItem('mib2_prefs', JSON.stringify(p)); } catch (e) { /* ignore */ }
    try { history.replaceState(null, '', parts.length ? '#mib=' + parts.join('|') : location.pathname + location.search); } catch (e) { /* ignore */ }
  }
  function loadSaved() { try { return JSON.parse(localStorage.getItem('mib2_saved') || '{}'); } catch (e) { return {}; } }
  function storeSaved() { try { localStorage.setItem('mib2_saved', JSON.stringify(SAVED)); } catch (e) { /* ignore */ } }

  // ---------------- filtering ----------------
  function inRegion(it, r) {
    var g = it.regions || [];
    if (r === 'global') return true;
    return g.indexOf(r) >= 0 || g.indexOf('global') >= 0;
  }
  function inCountry(it) {
    if (S.r !== 'namer' || S.c === 'all') return true;
    if (it.country === 'GLOBAL' || !it.country) return S.c === 'US' ? it.country !== 'CA' : false;
    return it.country === S.c;
  }
  function inSubRegion(it) {
    if (S.r !== 'namer' || S.c !== 'US' || S.sr === 'all') return true;
    return (it.usRegion || 'National') === S.sr;
  }
  function inTime(it) {
    if (S.t === 'today') return it.date === S.d;
    if (S.t === 'week') return it._ws === weekStart(S.d);
    return it._mk === monthKey(S.d);
  }
  function base(opts) {
    opts = opts || {};
    return ITEMS.filter(function (it) {
      if (!opts.anyKind && it.kind !== (S.m === 'comp' ? 'comp' : 'intel')) return false;
      if (!opts.anyRegion && !inRegion(it, S.r)) return false;
      if (!opts.anyRegion && !inCountry(it)) return false;
      if (!opts.anySub && !inSubRegion(it)) return false;
      if (!opts.anyTime && !inTime(it)) return false;
      if (!opts.anySeg && S.seg !== 'all' && it.segment !== S.seg) return false;
      if (!opts.anyFacet && S.f !== 'all') {
        if (S.m === 'comp') { if (it.competitor !== S.f) return false; }
        else if (it.signal !== S.f) return false;
      }
      if (!opts.anyFl && S.fl && it.priority !== 'flag') return false;
      if (S.saved && !SAVED[it.id]) return false;
      if (S.q) { var words = S.q.toLowerCase().split(/\s+/).filter(Boolean); for (var i = 0; i < words.length; i++) if (it._text.indexOf(words[i]) < 0) return false; }
      return true;
    });
  }
  function rank(a, b) { return b._score - a._score || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0); }
  function count(list, key) { var o = {}; list.forEach(function (i) { var k = i[key]; if (k) o[k] = (o[k] || 0) + 1; }); return o; }

  // ---------------- date navigation ----------------
  function periodsAvailable() {
    var dates = ITEMS.filter(function (it) { return it.kind === (S.m === 'comp' ? 'comp' : 'intel') && inRegion(it, S.r); }).map(function (i) { return i.date; });
    if (S.t === 'today') return uniq(dates.filter(function (d) { return DAILY_DATES.indexOf(d) >= 0; })).sort();
    if (S.t === 'week') return uniq(dates.map(weekStart)).sort();
    return uniq(dates.map(monthKey)).sort();
  }
  function currentPeriod() { return S.t === 'today' ? S.d : S.t === 'week' ? weekStart(S.d) : monthKey(S.d); }
  function stepPeriod(dir) {
    var list = periodsAvailable(), cur = currentPeriod(), idx = list.indexOf(cur), next;
    if (idx < 0) { next = dir < 0 ? list.filter(function (p) { return p < cur; }).pop() : list.filter(function (p) { return p > cur; })[0]; }
    else next = list[idx + dir];
    if (!next) return;
    S.d = S.t === 'month' ? next + (next === monthKey(LATEST) ? LATEST.slice(7) : '-28') : S.t === 'week' ? addDays(next, 6 > 0 ? Math.min(6, Math.max(0, daysBetween(next, LATEST))) : 0) : next;
    if (S.t === 'week' && S.d > LATEST) S.d = LATEST;
  }
  function daysBetween(a, b) { return Math.round((D(b) - D(a)) / 86400000); }
  function periodShort() {
    if (S.t === 'today') return apDate(S.d);
    if (S.t === 'week') return weekLabel(weekStart(S.d));
    return monthLabel(monthKey(S.d));
  }
  function periodLabel() {
    if (S.t === 'today') return apDay(S.d);
    if (S.t === 'week') return 'Week of ' + weekLabel(weekStart(S.d));
    return monthLabel(monthKey(S.d));
  }

  // ---------------- view pieces ----------------
  var ICON = {
    pin: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    book: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    bookOn: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    ext: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3h7v7"/><path d="M10 14L21 3"/><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/></svg>',
    spark: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/></svg>',
    left: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    target: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>',
    flame: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-6 6-6 10-1-1-2-2-2-4-1 2-1 4-1 6 0 4 3 7 7 7z"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    xl: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    cards: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    list: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>',
    down: '<svg class="chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    up: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>'
  };

  // UI-only state (not in the URL)
  var SHEET = false, SHEET_ANIM = false, SEARCH = false, FACET_ALL = false, ROWOPEN = {};

  function scopeLabel() {
    if (S.r !== 'namer') return S.r === 'global' ? 'All regions' : S.r.toUpperCase();
    if (S.c === 'CA') return 'Canada';
    if (S.c === 'all') return 'All NAMER';
    return S.sr === 'all' ? 'United States' : 'US · ' + S.sr;
  }
  function noun(n) { return S.m === 'comp' ? (n === 1 ? 'competitive signal' : 'competitive signals') : (n === 1 ? 'insight' : 'insights'); }
  function facetName(k) { return S.m === 'comp' ? k : (SIGNALS[k] || k); }
  function view() { return S.v === 'auto' ? (S.t === 'today' ? 'cards' : 'list') : S.v; }
  function unfiltered() { return S.seg === 'all' && S.f === 'all' && !S.fl && !S.q && !S.saved; }
  function isFiltered() { return !unfiltered() || S.sr !== 'all'; }
  function filterCount() { return (S.r !== 'namer' || S.c !== 'US' ? 1 : 0) + (S.sr !== 'all' ? 1 : 0) + (S.f !== 'all' ? 1 : 0) + S.fl + S.saved; }

  function header() {
    return '<header class="hdr"><div class="hdr-in">' +
      '<img class="logo" src="' + BASE + 'assets/lfhs-logo.webp" alt="Life Fitness and Hammer Strength">' +
      '<div class="hdr-r"><span class="hdr-k">US Segment Marketing</span><span class="pill-o">' + ICON.lock + ' Internal</span><span class="pill-beta">Beta</span></div>' +
      '</div><div class="hdr-bar"></div></header>';
  }

  function hero(list) {
    var periods = periodsAvailable(), cur = currentPeriod(), idx = periods.indexOf(cur);
    var hasPrev = idx > 0 || (idx < 0 && periods.some(function (p) { return p < cur; }));
    var hasNext = (idx >= 0 && idx < periods.length - 1) || (idx < 0 && periods.some(function (p) { return p > cur; }));
    return '<section class="hero"><div class="eyebrow"><b>' + (S.m === 'comp' ? 'Competitive' : 'Intel') + ' brief</b><span>' + esc(scopeLabel()) + '</span></div>' +
      '<div class="hero-row"><h1>' + esc(periodLabel()) + '</h1><div class="pn">' +
      '<button class="ib" data-act="prev" ' + (hasPrev ? '' : 'disabled') + ' aria-label="Previous ' + (S.t === 'today' ? 'day' : S.t) + '">' + ICON.left + '</button>' +
      '<button class="ib" data-act="next" ' + (hasNext ? '' : 'disabled') + ' aria-label="Next ' + (S.t === 'today' ? 'day' : S.t) + '">' + ICON.right + '</button></div></div>' +
      '</section>';
  }

  function searchBox(which) {
    return '<label class="search">' + ICON.search + '<input type="search" enterkeyhint="search" placeholder="Search accounts, cities, competitors" value="' + esc(S.q) + '" data-act="q" data-q="' + which + '" aria-label="Search"></label>';
  }

  function stickyBar() {
    var forSeg = base({ anySeg: true }), bySeg = count(forSeg, 'segment'), fc = filterCount();
    var selSeg = '<label class="selw' + (S.seg !== 'all' ? ' on' : '') + '"><span class="sl">Segment</span><select data-act="segsel" aria-label="Segment">' +
      '<option value="all"' + (S.seg === 'all' ? ' selected' : '') + '>All (' + forSeg.length + ')</option>' +
      SEGMENTS.map(function (sg) {
        return '<option value="' + sg.id + '"' + (S.seg === sg.id ? ' selected' : '') + '>' + esc(sg.name) + ' (' + (bySeg[sg.id] || 0) + ')</option>';
      }).join('') + '</select>' + ICON.down + '</label>';
    var h = '<div class="sticky"><div class="sb1">' +
      '<div class="mode" role="tablist" aria-label="Intel or competitive">' +
      '<button role="tab" class="' + (S.m === 'intel' ? 'on' : '') + '" data-act="mode" data-v="intel">Intel</button>' +
      '<button role="tab" class="' + (S.m === 'comp' ? 'on comp' : '') + '" data-act="mode" data-v="comp">Competitive</button></div>' +
      '<div class="seg3" role="tablist" aria-label="Time range">' + ['today', 'week', 'month'].map(function (t) {
        return '<button role="tab" class="' + (S.t === t ? 'on' : '') + '" data-act="time" data-v="' + t + '">' + (t === 'today' ? 'Day' : t === 'week' ? 'Week' : 'Month') + '</button>';
      }).join('') + '</div><div class="d-only">' + selSeg + '</div><div class="d-only grow">' + searchBox('d') + '</div></div>';
    h += '<div class="sb2 m-only">';
    if (SEARCH) {
      h += searchBox('m') + '<button class="txtbtn" data-act="search-close">Done</button>';
    } else {
      h += '<button class="fbtn' + (fc ? ' has' : '') + '" data-act="sheet">' + ICON.sliders + ' Filters' + (fc ? '<span class="badge">' + fc + '</span>' : '') + '</button>' +
        '<button class="ib2' + (S.q ? ' on' : '') + '" data-act="search-open" aria-label="Search">' + ICON.search + '</button>' + selSeg;
    }
    return h + '</div></div>';
  }

  function tokens() {
    var t = [];
    if (S.r === 'namer' && S.c === 'US' && S.sr !== 'all') t.push(['sr', S.sr, '']);
    if (S.f !== 'all') t.push(['f', facetName(S.f), '']);
    if (S.fl) t.push(['fl', 'Flags only', '']);
    if (S.saved) t.push(['saved', 'Saved only', '']);
    if (S.q) t.push(['q', '"' + S.q + '"', '']);
    if (!t.length) return '';
    return '<div class="tokens">' + t.map(function (x) {
      return '<button class="tok ' + x[2] + '" data-act="rm" data-v="' + x[0] + '" aria-label="Remove ' + esc(x[1]) + '">' + esc(x[1]) + ICON.x + '</button>';
    }).join('') + (t.length > 1 ? '<button class="linkbtn" data-act="clear">Clear all</button>' : '') + '</div>';
  }

  function opt(label, act, v, on, n, extra) {
    return '<button class="opt' + (on ? ' on' : '') + (!n && !on ? ' dim' : '') + (extra || '') + '" data-act="' + act + '" data-v="' + esc(v) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      '<span class="ol">' + (extra === ' chk' ? '<span class="box">' + (on ? ICON.check : '') + '</span>' : '') + esc(label) + '</span><span class="n">' + (n == null ? '' : n) + '</span></button>';
  }
  function psec(title, body, right) { return '<div class="psec"><div class="ph"><span>' + title + '</span>' + (right || '') + '</div>' + body + '</div>'; }

  function panel() {
    var forScope = base({ anyRegion: true, anySub: true });
    var nm = forScope.filter(function (i) { return inRegion(i, 'namer'); });
    var us = nm.filter(function (i) { return i.country !== 'CA'; }), ca = nm.filter(function (i) { return i.country === 'CA'; });
    var h = psec('Region', '<div class="segN">' + REGIONS.map(function (r) {
      return '<button class="' + (S.r === r.id ? 'on' : '') + '" data-act="region" data-v="' + r.id + '">' + (r.id === 'global' ? 'All' : r.name) + '</button>';
    }).join('') + '</div>' +
      (S.r === 'namer' ? '<div class="segN sm">' +
        '<button class="' + (S.c === 'US' ? 'on' : '') + '" data-act="country" data-v="US">US <span class="n">' + us.length + '</span></button>' +
        '<button class="' + (S.c === 'CA' ? 'on' : '') + '" data-act="country" data-v="CA">Canada <span class="n">' + ca.length + '</span></button>' +
        '<button class="' + (S.c === 'all' ? 'on' : '') + '" data-act="country" data-v="all">Both <span class="n">' + nm.length + '</span></button></div>' : '') +
      (S.r === 'apac' ? '<div class="note-amber"><b>Limited coverage.</b> APAC items come from global trade sources only.</div>' : ''));
    if (S.r === 'namer' && S.c === 'US') {
      var bySr = {}; us.forEach(function (i) { var k = i.usRegion || 'National'; bySr[k] = (bySr[k] || 0) + 1; });
      h += psec('US region', opt('All US', 'sub', 'all', S.sr === 'all', us.length) + '<div class="og2">' + US_REGIONS.map(function (r) { return opt(r, 'sub', r, S.sr === r, bySr[r] || 0); }).join('') + '</div>');
    }
    var forFacet = base({ anyFacet: true }), facet = S.m === 'comp' ? count(forFacet, 'competitor') : count(forFacet, 'signal');
    var keys = Object.keys(facet).sort(function (a, b) { return facet[b] - facet[a] || (a < b ? -1 : 1); });
    if (S.f !== 'all' && keys.indexOf(S.f) < 0) keys.unshift(S.f);
    var shown = FACET_ALL ? keys : keys.slice(0, 7);
    h += psec(S.m === 'comp' ? 'Competitor' : 'Signal type', opt('All', 'facet', 'all', S.f === 'all', forFacet.length) +
      shown.map(function (k) { return opt(facetName(k), 'facet', k, S.f === k, facet[k] || 0); }).join('') +
      (keys.length > 7 ? '<button class="morebtn" data-act="facet-more">' + (FACET_ALL ? 'Show fewer' : 'Show all ' + keys.length) + '</button>' : ''));
    var flagN = base({ anyFl: true }).filter(function (i) { return i.priority === 'flag'; }).length;
    h += psec('Focus', opt('Flags only', 'flags', '1', !!S.fl, flagN, ' chk') + opt('Saved only', 'saved', '1', !!S.saved, Object.keys(SAVED).length, ' chk'),
      isFiltered() ? '<button class="linkbtn" data-act="clear">Reset</button>' : '');
    return h;
  }

  function sheet(n) {
    if (!SHEET) return '';
    return '<div class="sheet-bg" data-act="sheet-close"></div><div class="sheet' + (SHEET_ANIM ? ' anim' : '') + '" role="dialog" aria-modal="true" aria-label="Filters">' +
      '<div class="sh-h"><b>Filters</b>' + (isFiltered() || S.r !== 'namer' ? '<button class="linkbtn" data-act="clear">Reset</button>' : '') + '<button class="ib" data-act="sheet-close" aria-label="Close filters">' + ICON.xl + '</button></div>' +
      '<div class="sh-b">' + panel() + '</div>' +
      '<div class="sh-f"><button class="btn-d" data-act="sheet-close">Show ' + n + ' ' + (n === 1 ? 'result' : 'results') + '</button></div></div>';
  }

  function issueFor() {
    var reg = S.r === 'dach' ? 'emea' : S.r === 'namer' ? 'us' : S.r === 'emea' ? 'emea' : null;
    if (!reg || S.m !== 'intel') return null;
    var cands = ISSUES.filter(function (x) { return x.region === reg && (S.t === 'week' ? weekStart(x.endDate) === weekStart(S.d) : S.t === 'month' ? monthKey(x.endDate) === monthKey(S.d) : false); });
    var latest = cands.sort(function (a, b) { return a.endDate < b.endDate ? 1 : -1; })[0] || null;
    // Month view: the monthly summary leads, with the latest weekly issue's trends. Week view: a curated issue wins; a week summary fills in until it publishes.
    var key = S.t === 'month' ? monthKey(S.d) : weekStart(S.d);
    var sm = SUMMARIES.filter(function (x) { return x.region === reg && x.scope === S.t && x.key === key; })[0];
    if (sm && (S.t === 'month' || !latest)) return { issue: sm.issue, oneBigIdea: sm.oneBigIdea, trending: latest ? latest.trending : [], summary: true };
    return latest;
  }

  function issuePanel(iss) {
    if (!iss || !iss.oneBigIdea || !iss.oneBigIdea.headline) return '';
    var h = '<section class="obi"><div class="k">' + ICON.target + ' One big idea <span class="src">' + esc(iss.issue) + (iss.summary ? '' : ' · curated') + '</span></div>' +
      '<h2>' + esc(iss.oneBigIdea.headline) + '</h2><p class="clamp' + (EXPANDED['obi'] ? ' full' : '') + '" data-act="expand" data-v="obi">' + esc(iss.oneBigIdea.body) + '</p>' +
      '<button class="linkbtn" data-act="expand" data-v="obi">' + (EXPANDED['obi'] ? 'Show less' : 'Read more') + '</button></section>';
    if (iss.trending && iss.trending.length) {
      h += '<section class="trends"><div class="tk">' + ICON.flame + ' Trending · ' + iss.trending.length + ' patterns</div>' +
        iss.trending.map(function (t, i) {
          var k = 'tr' + i, on = !!EXPANDED[k];
          return '<button class="tr" data-act="expand" data-v="' + k + '" aria-expanded="' + on + '"><span class="tr-h"><b>' + esc(t.topic) + '</b><span class="tr-w">' + (t.weeks || 1) + (t.weeks === 1 ? ' wk' : ' wks') + '</span></span>' +
            (on ? '<span class="tr-s">' + esc(t.summary) + '</span>' : '') + '</button>';
        }).join('') + '</section>';
    }
    return h;
  }

  function monthStats(list) {
    if (S.t === 'today' || list.length < 3) return '';
    var key = S.m === 'comp' ? 'competitor' : 'segment';
    var c = count(list, key), keys = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 6), max = c[keys[0]] || 1;
    var regionKey = S.r === 'namer' && S.c === 'US' && S.sr === 'all' ? count(list.map(function (i) { return { r: i.usRegion || 'National' }; }), 'r') : null;
    var h = '<section class="stats"><div class="stat-card"><div class="k">' + (S.m === 'comp' ? 'Most active competitors' : 'Activity by segment') + '</div>' +
      keys.map(function (k) {
        var label = S.m === 'comp' ? k : (SEG[k] ? SEG[k].name : k);
        return '<button class="bar" data-act="' + (S.m === 'comp' ? 'facet' : 'seg') + '" data-v="' + esc(k) + '"><span class="bl">' + esc(label) + '</span><span class="bt"><span style="width:' + Math.max(4, Math.round(c[k] / max * 100)) + '%"></span></span><span class="bn">' + c[k] + '</span></button>';
      }).join('') + '</div>';
    if (regionKey) {
      var rmax = Math.max.apply(null, US_REGIONS.map(function (r) { return regionKey[r] || 0; }).concat([1]));
      h += '<div class="stat-card"><div class="k">Activity by US region</div>' + US_REGIONS.map(function (r) {
        return '<button class="bar" data-act="sub" data-v="' + r + '"><span class="bl">' + r + '</span><span class="bt"><span style="width:' + Math.max(2, Math.round((regionKey[r] || 0) / rmax * 100)) + '%"></span></span><span class="bn">' + (regionKey[r] || 0) + '</span></button>';
      }).join('') + '<div class="foot">National: multi-state chains, national data and stories with no stated location.</div></div>';
    }
    return h + '</section>';
  }

  function locLabel(it) {
    var parts = [];
    if (it.city) parts.push(it.city + (it.state ? ', ' + it.state : ''));
    else if (it.state) parts.push(it.state);
    else if (it.country && it.country !== 'US' && it.country !== 'GLOBAL') parts.push(it.countryName || it.country);
    if (it.country === 'US' && it.usRegion) parts.push(it.usRegion);
    if (it.country === 'GLOBAL') parts.push('Global');
    return parts.join(' · ');
  }
  function priPill(it) {
    return it.priority === 'flag' ? '<span class="pill-flag">Flag</span>' : it.priority === 'watch' && it.kind === 'comp' ? '<span class="pill-watch">Watch</span>' : '';
  }

  function card(it, showSeg, fromList) {
    var saved = !!SAVED[it.id], open = !!OPEN[it.id], exp = !!EXPANDED[it.id] || fromList;
    var loc = locLabel(it), meta = [];
    if (it.kind === 'comp' && it.competitor) meta.push('<b class="cc">' + esc(it.competitor) + '</b>');
    meta.push('<span>' + esc(apDate(it.date)) + '</span>');
    if (showSeg && SEG[it.segment]) meta.push('<span>' + esc(SEG[it.segment].name) + '</span>');
    if (loc) meta.push('<span class="loc">' + esc(loc) + '</span>');
    var h = '<article class="card' + (it.kind === 'comp' ? ' comp' : '') + (it.priority === 'flag' ? ' flag' : '') + '" data-id="' + esc(it.id) + '">';
    h += '<div class="c-top"><div class="c-meta">' + priPill(it) + meta.join('<i class="dot"></i>') + '</div>' +
      (fromList ? '<button class="bm" data-act="row" data-v="' + esc(it.id) + '" aria-label="Collapse">' + ICON.up + '</button>' : '') +
      '<button class="bm' + (saved ? ' on' : '') + '" data-act="save" data-v="' + esc(it.id) + '" aria-label="' + (saved ? 'Remove from saved' : 'Save') + '">' + (saved ? ICON.bookOn : ICON.book) + '</button></div>';
    h += '<h4 class="c-h">' + esc(it.headline) + '</h4>';
    if (it.summary) h += '<p class="c-s' + (exp ? ' full' : '') + '" data-act="expand" data-v="' + esc(it.id) + '">' + esc(it.summary) + '</p>';
    if (open) {
      h += '<div class="rep">' + (it.soWhat ? '<div class="rep-k">So what for LF/HS</div><p>' + esc(it.soWhat) + '</p>' : '') +
        (it.talkTrack ? '<div class="rep-k">Say this</div><p class="q">' + esc(it.talkTrack) + '</p>' : '') + '</div>';
    }
    var src = [];
    if (it.sourceName) src.push('<span class="sn">' + esc(it.sourceName) + '</span>');
    if (it.origin === 'curated') src.push('<span class="cur">Curated</span>');
    if (it.confidence !== 'high') src.push('<span class="conf" title="' + esc(it.confidence) + ' confidence as recorded in the source note">Verify</span>');
    h += '<div class="c-foot"><div class="c-src">' + src.join('') + '</div><div class="c-act">' +
      ((it.soWhat || it.talkTrack) ? '<button class="lk red" data-act="open" data-v="' + esc(it.id) + '" aria-expanded="' + open + '">' + ICON.spark + (open ? ' Hide' : ' Rep insights') + '</button>' : '') +
      (it.sourceUrl ? '<a class="lk" href="' + esc(it.sourceUrl) + '" target="_blank" rel="noopener" data-act="article" data-v="' + esc(it.id) + '">Article ' + ICON.ext + '</a>' : '') + '</div></div>';
    return h + '</article>';
  }

  function rowItem(it, showSeg) {
    if (ROWOPEN[it.id]) return '<div class="row-open">' + card(it, showSeg, true) + '</div>';
    var saved = !!SAVED[it.id], loc = locLabel(it);
    return '<article class="ri' + (it.priority === 'flag' ? ' flag' : '') + '"><button class="ri-b" data-act="row" data-v="' + esc(it.id) + '" aria-expanded="false">' +
      '<span class="ri-m">' + priPill(it) + (it.kind === 'comp' && it.competitor ? '<b class="cc">' + esc(it.competitor) + '</b>' : '') +
      '<span>' + esc(apDate(it.date)) + '</span>' + (showSeg && SEG[it.segment] ? '<span>' + esc(SEG[it.segment].name) + '</span>' : '') + (loc ? '<span>' + esc(loc) + '</span>' : '') + '</span>' +
      '<span class="ri-h">' + esc(it.headline) + '</span></button>' +
      '<button class="bm' + (saved ? ' on' : '') + '" data-act="save" data-v="' + esc(it.id) + '" aria-label="' + (saved ? 'Remove from saved' : 'Save') + '">' + (saved ? ICON.bookOn : ICON.book) + '</button></article>';
  }

  function feedHead(list) {
    return '<div class="fhead" id="feed"><div class="fh-l"><b>' + list.length + ' ' + noun(list.length) + '</b></div>' +
      '<div class="dens" role="group" aria-label="Layout"><button class="' + (view() === 'cards' ? 'on' : '') + '" data-act="density" data-v="cards" aria-label="Card view">' + ICON.cards + '</button>' +
       '<button class="' + (view() === 'list' ? 'on' : '') + '" data-act="density" data-v="list" aria-label="Headline list">' + ICON.list + '</button></div></div>';
  }

  function feed(list) {
    if (!list.length) return empty();
    list.sort(rank);
    if (S.t === 'today' || !unfiltered()) return capped('flat', list, view() === 'list' ? 40 : 12, S.seg === 'all');
    var groups = {}; list.forEach(function (it) { (groups[it.segment] = groups[it.segment] || []).push(it); });
    return SEGMENTS.filter(function (sg) { return groups[sg.id]; }).map(function (sg) {
      var g = groups[sg.id];
      return '<section class="grp"><div class="gh"><h3>' + esc(sg.name) + '</h3><span class="gh-n">' + g.length + '</span><span class="rule"></span>' +
        '<button class="linkbtn" data-act="seg" data-v="' + sg.id + '">View all</button></div>' + capped(sg.id, g, view() === 'list' ? 5 : 4, false) + '</section>';
    }).join('');
  }
  function capped(key, list, n, showSeg) {
    var all = !!SHOWALL[key], shown = all ? list : list.slice(0, n);
    var body = view() === 'list' ? '<div class="lst">' + shown.map(function (it) { return rowItem(it, showSeg); }).join('') + '</div>'
      : '<div class="grid">' + shown.map(function (it) { return card(it, showSeg); }).join('') + '</div>';
    return body + (list.length > n ? '<button class="more" data-act="showall" data-v="' + esc(key) + '">' + (all ? 'Show fewer' : 'Show ' + (list.length - n) + ' more') + '</button>' : '');
  }

  function empty() {
    var other = base({ anyTime: true }).filter(function (i) { return i.date <= LATEST; });
    var hint = S.t === 'today' ? 'Nothing logged for this view on this day.' : 'Nothing matches this view.';
    var last = other.reduce(function (m, i) { return i.date > m ? i.date : m; }, '');
    return '<section class="empty"><h3>No items</h3><p>' + hint + (other.length ? ' ' + other.length + ' match across all dates.' : '') + '</p>' +
      '<div class="erow">' + (last ? '<button class="btn-d" data-act="jump" data-v="' + last + '">Jump to latest: ' + esc(apDate(last)) + '</button>' : '') + (S.t === 'today' ? '<button class="btn-d" data-act="time" data-v="week">Switch to week</button>' : S.t === 'week' ? '<button class="btn-d" data-act="time" data-v="month">Switch to month</button>' : '') +
      (isFiltered() ? '<button class="btn-o" data-act="clear">Clear filters</button>' : '') + '</div></section>';
  }

  function footer() {
    var m = DATA.meta || {};
    return '<footer class="foot-main"><p><b>Beta for first-round review.</b> ' + esc(m.sources || '') + '</p><p>' + esc(m.method || '') + '</p>' +
      '<p class="muted">Built ' + esc(m.built || '') + ' · ' + ITEMS.length + ' items · Questions or bad links: note the card headline and send it to the brief owner.</p></footer>';
  }

  // ---------------- render ----------------
  function render(keepFocus) {
    var list = base();
    var lane = S.m === 'intel' && S.t !== 'today' && S.r === 'namer' && LANES[S.seg] && S.f === 'all' && !S.fl && !S.q && !S.saved ? LANES[S.seg] : null;
    var top = lane ? issuePanel(lane) : (S.t !== 'today' && unfiltered()) ? issuePanel(issueFor()) : '';
    var stats = (S.t !== 'today' && unfiltered() && list.length >= 6) ? monthStats(list) : '';
    if (stats) stats = '<div class="gh"><h3>Breakdown</h3><span class="gh-n">tap a bar to filter</span><span class="rule"></span></div>' + stats;
    var keep = {};
    ['.rail', '.sh-b', '.sb2'].forEach(function (sel) { var el = APP.querySelector(sel); if (el) keep[sel] = [el.scrollTop, el.scrollLeft]; });
    var ae = ROOT.activeElement, focusQ = keepFocus && ae && ae.getAttribute && ae.getAttribute('data-q'), caret = focusQ ? ae.selectionStart : 0;
    APP.innerHTML = header() + '<div class="wrap">' + hero(list) + '<div class="layout"><aside class="rail" aria-label="Filters">' + panel() + '</aside>' +
      '<div class="main">' + stickyBar() + tokens() + '<div class="content">' + top + feedHead(list) + feed(list) + stats + '</div></div></div>' + footer() + '</div>' + sheet(list.length);
    Object.keys(keep).forEach(function (sel) { var el = APP.querySelector(sel); if (el) { el.scrollTop = keep[sel][0]; el.scrollLeft = keep[sel][1]; } });
    if (focusQ) { var el = APP.querySelector('input[data-q="' + focusQ + '"]'); if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch (e) { /* ignore */ } } }
    SHEET_ANIM = false;
    try { document.documentElement.style.overflow = SHEET ? 'hidden' : ''; } catch (e) { /* ignore */ }
    writeHash();
  }

  // ---------------- events ----------------
  function scrollToFeed() {
    var f = APP.querySelector('.main'), s = APP.querySelector('.sticky');
    if (!f || !s) return;
    var top = f.getBoundingClientRect().top;
    if (top < 0) window.scrollBy(0, top);
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t || t.disabled) return;
    var act = t.getAttribute('data-act'), v = t.getAttribute('data-v');
    if (act === 'q') return;
    if (act === 'article') { track('Article Click', { id: v, mode: S.m }); return; }
    var resetShow = true, jump = !SHEET;
    switch (act) {
      case 'region': S.r = v; S.c = v === 'namer' ? 'US' : 'all'; S.sr = 'all'; S.f = 'all'; break;
      case 'country': S.c = v; S.sr = 'all'; break;
      case 'sub': S.r = 'namer'; S.c = 'US'; S.sr = S.sr === v ? 'all' : v; break;
      case 'mode': if (S.m !== v) { S.m = v; S.f = 'all'; FACET_ALL = false; } break;
      case 'jump': S.d = v; if (S.t === 'today' && DAILY_DATES.indexOf(v) < 0) S.t = 'week'; break;
      case 'time': S.t = v; if (v === 'today' && DAILY_DATES.indexOf(S.d) < 0) S.d = LATEST; break;
      case 'prev': stepPeriod(-1); jump = false; break;
      case 'next': stepPeriod(1); jump = false; break;
      case 'seg': S.seg = S.seg === v && v !== 'all' ? 'all' : v; break;
      case 'facet': S.f = S.f === v && v !== 'all' ? 'all' : v; break;
      case 'flags': S.fl = S.fl ? 0 : 1; break;
      case 'saved': S.saved = S.saved ? 0 : 1; break;
      case 'rm': if (v === 'sr') S.sr = 'all'; else if (v === 'seg') S.seg = 'all'; else if (v === 'f') S.f = 'all'; else if (v === 'fl') S.fl = 0; else if (v === 'saved') S.saved = 0; else if (v === 'q') { S.q = ''; SEARCH = false; } break;
      case 'clear': S.seg = 'all'; S.f = 'all'; S.fl = 0; S.q = ''; S.saved = 0; S.sr = 'all'; if (SHEET) { S.r = 'namer'; S.c = 'US'; } break;
      case 'save': if (SAVED[v]) delete SAVED[v]; else SAVED[v] = 1; storeSaved(); resetShow = false; jump = false; track('Save', { id: v }); break;
      case 'open': OPEN[v] = !OPEN[v]; resetShow = false; jump = false; if (OPEN[v]) track('Rep Insights', { id: v, mode: S.m }); break;
      case 'expand': EXPANDED[v] = !EXPANDED[v]; resetShow = false; jump = false; break;
      case 'row': ROWOPEN[v] = !ROWOPEN[v]; resetShow = false; jump = false; break;
      case 'showall': SHOWALL[v] = !SHOWALL[v]; resetShow = false; jump = false; break;
      case 'density': S.v = v; resetShow = false; jump = false; break;
      case 'facet-more': FACET_ALL = !FACET_ALL; resetShow = false; jump = false; break;
      case 'sheet': SHEET = true; SHEET_ANIM = true; resetShow = false; jump = false; track('Filters Open', {}); break;
      case 'sheet-close': SHEET = false; resetShow = false; break;
      case 'search-open': SEARCH = true; resetShow = false; jump = false; break;
      case 'search-close': SEARCH = false; resetShow = false; jump = false; break;
      default: return;
    }
    if (resetShow) { SHOWALL = {}; track('Filter', { act: act, value: v, region: S.r, mode: S.m, time: S.t }); }
    render();
    if (act === 'search-open') { var q = APP.querySelector('input[data-q="m"]'); if (q) q.focus(); }
    if (jump) scrollToFeed();
  }
  var qTimer;
  function onInput(e) {
    var t = e.target; if (!t || t.getAttribute('data-act') !== 'q') return;
    clearTimeout(qTimer);
    qTimer = setTimeout(function () { S.q = t.value.trim(); SHOWALL = {}; render(true); if (S.q) track('Search', { q: S.q.slice(0, 40) }); }, 160);
  }
  function onChange(e) {
    var t = e.target; if (!t || t.getAttribute('data-act') !== 'segsel') return;
    S.seg = t.value; SHOWALL = {}; track('Filter', { act: 'seg', value: S.seg, region: S.r, mode: S.m, time: S.t });
    render(); scrollToFeed();
  }
  function onKey(e) {
    if (e.key === 'Escape' && (SHEET || SEARCH)) { SHEET = false; SEARCH = false; render(); }
    if (e.key === 'Enter' && e.target && e.target.getAttribute && e.target.getAttribute('data-q') === 'm') { e.target.blur(); }
  }

  // ---------------- styles ----------------
  var INK = C.ink, RED = C.red, LINE = C.line;
  var CSS = "@import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap');" +
    "@font-face{font-family:'Prohibition';src:url('" + BASE + "assets/prohibition.otf') format('opentype');font-weight:400;font-style:normal;font-display:swap}" +
    "*{box-sizing:border-box}" +
    ".app{font-family:'Montserrat',system-ui,-apple-system,sans-serif;color:" + INK + ";background:" + C.bg + ";background-image:radial-gradient(rgba(25,25,25,.05) 1px,transparent 1px);background-size:23px 23px;min-height:100vh;-webkit-font-smoothing:antialiased;font-size:15px;line-height:1.5}" +
    "button{font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}button:disabled{cursor:default;opacity:.3}" +
    "button:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid " + RED + ";outline-offset:2px}" +
    // header
    ".hdr{background:#000}.hdr-in{max-width:1240px;margin:0 auto;padding:16px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px}" +
    ".logo{height:34px;width:auto;display:block}.hdr-r{display:flex;align-items:center;gap:10px}" +
    ".hdr-k{color:#cfcfcf;font-size:10.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase}" +
    ".pill-o{display:inline-flex;align-items:center;gap:5px;color:#fff;border:1.5px solid #fff;border-radius:999px;padding:3px 10px;font-size:9.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}" +
    ".pill-beta{background:" + RED + ";color:#fff;border-radius:999px;padding:4px 10px;font-size:9.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase}" +
    ".hdr-bar{height:4px;background:linear-gradient(90deg," + RED + " 50%,#2a2a2a 50%)}" +
    ".wrap{max-width:1240px;margin:0 auto;padding:0 24px}" +
    // hero
    ".hero{padding:24px 0 18px}.eyebrow{display:flex;gap:8px;flex-wrap:wrap;font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:" + C.mute + "}.eyebrow b{color:" + RED + "}.eyebrow span:before{content:'\\00B7';margin-right:8px;color:" + C.muteSoft + "}" +
    ".hero-row{display:flex;align-items:center;gap:14px;margin-top:4px}" +
    "h1{flex:0 1 auto;min-width:0;font-family:'Prohibition','Montserrat',sans-serif;font-weight:400;font-size:44px;line-height:1;margin:0;text-transform:uppercase;letter-spacing:.005em}" +
    ".pn{display:flex;gap:6px;flex-shrink:0}.ib{width:36px;height:36px;border-radius:10px;border:1px solid " + LINE + ";background:#fff;display:inline-flex;align-items:center;justify-content:center;color:" + INK + ";flex-shrink:0;padding:0}" +
    ".hero-sub{margin-top:6px;font-size:12.5px;color:" + C.mute + ";font-weight:500}" +
    // layout
    ".layout{display:grid;grid-template-columns:284px minmax(0,1fr);gap:28px;align-items:start}.main{min-width:0}" +
    ".rail{position:sticky;top:12px;max-height:calc(100vh - 24px);overflow:auto;background:#fff;border:1px solid " + LINE + ";border-radius:16px;padding:4px 12px 8px;scrollbar-width:thin}" +
    ".psec{padding:12px 0;border-bottom:1px solid " + LINE + "}.psec:last-child{border-bottom:0}" +
    ".ph{display:flex;justify-content:space-between;align-items:center;font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:" + C.muteSoft + ";margin:0 0 8px 2px}" +
    ".segN{display:flex;border-radius:10px;background:" + C.surfaceAlt + ";padding:3px;gap:2px}.segN+.segN{margin-top:8px}" +
    ".segN button{flex:1;border:0;border-radius:7px;background:transparent;padding:7px 1px;font-size:9.5px;font-weight:800;letter-spacing:.03em;text-transform:uppercase;color:" + INK + ";white-space:nowrap}" +
    ".segN button.on{background:" + INK + ";color:#fff}.segN .n{opacity:.55;font-weight:700}.segN.sm button{padding:7px 2px}" +
    ".opt{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;border:0;background:none;padding:7px 10px;border-radius:8px;font-size:13px;font-weight:600;color:" + INK + ";text-align:left;min-height:36px}" +
    ".opt:hover{background:" + C.surfaceAlt + "}.opt.on{background:" + INK + ";color:#fff}.opt .n{font-size:11.5px;font-weight:700;opacity:.5}.opt.on .n{opacity:.8}.opt.dim{color:" + C.muteSoft + "}" +
    ".ol{display:flex;align-items:center;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".opt .box{width:17px;height:17px;border:1.5px solid " + INK + ";border-radius:5px;display:inline-flex;align-items:center;justify-content:center;margin-right:9px;flex-shrink:0;background:#fff;color:" + INK + "}.opt.chk.on{background:none;color:" + INK + "}.opt.chk.on .box{background:" + RED + ";border-color:" + RED + ";color:#fff}" +
    ".og2{display:grid;grid-template-columns:1fr 1fr;gap:2px 6px;margin-top:2px}.og2 .opt{padding:7px 10px}" +
    ".morebtn,.linkbtn{border:0;background:none;color:" + RED + ";font-weight:700;font-size:12px;padding:6px 10px;letter-spacing:0;text-transform:none}.linkbtn{padding:4px 6px;text-decoration:underline;text-underline-offset:2px}" +
    ".note-amber{background:" + C.amberWash + ";border:1px solid " + C.amberLine + ";color:" + C.amber + ";border-radius:10px;padding:9px 12px;font-size:12.5px;margin-top:8px}" +
    // sticky command bar
    ".sticky{position:sticky;top:0;z-index:6;background:rgba(233,234,234,.96);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);padding:10px 0;border-bottom:1px solid " + LINE + "}" +
    ".sb1{display:flex;align-items:center;gap:10px}.grow{flex:1;min-width:0}" +
    ".mode{display:flex;background:#fff;border:1px solid " + LINE + ";border-radius:11px;padding:3px;gap:2px;flex-shrink:0}" +
    ".mode button{border:0;background:transparent;border-radius:8px;padding:7px 14px;font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:" + INK + ";white-space:nowrap}" +
    ".mode button.on{background:" + INK + ";color:#fff}.mode button.on.comp{background:" + RED + "}" +
    ".seg3{display:flex;border:1px solid " + LINE + ";border-radius:11px;padding:3px;gap:2px;background:#fff;flex-shrink:0}" +
    ".seg3 button{border:0;border-radius:8px;background:transparent;padding:7px 12px;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:" + INK + "}.seg3 button.on{background:" + INK + ";color:#fff}" +
    ".search{flex:1;min-width:0;display:flex;align-items:center;gap:8px;background:#fff;border:1px solid " + LINE + ";border-radius:11px;padding:0 12px;height:40px;color:" + C.mute + "}" +
    ".search input{border:0;outline:0;font:inherit;font-size:16px;flex:1;min-width:0;background:transparent;color:" + INK + ";height:100%}" +
    ".sb2{display:none}" +
    ".chip{flex-shrink:0;display:inline-flex;align-items:center;gap:6px;height:34px;border:1px solid " + LINE + ";background:#fff;color:" + INK + ";border-radius:999px;padding:0 12px;font-size:10.5px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;white-space:nowrap}" +
    ".chip .n{font-weight:700;opacity:.5}.chip.on{background:" + INK + ";border-color:" + INK + ";color:#fff}.chip.on .n{opacity:.8}" +
    ".fbtn{flex-shrink:0;display:inline-flex;align-items:center;gap:7px;height:34px;border:1px solid " + LINE + ";background:#fff;color:" + INK + ";border-radius:999px;padding:0 12px;font-size:10.5px;font-weight:800;letter-spacing:.07em;text-transform:uppercase}.fbtn.has{border-color:" + RED + ";color:" + RED + "}" +
    ".badge{background:" + RED + ";color:#fff;border-radius:99px;font-size:10px;min-width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;padding:0 5px;letter-spacing:0}" +
    ".ib2{flex-shrink:0;width:34px;height:34px;border-radius:999px;border:1px solid " + LINE + ";background:#fff;color:" + INK + ";display:inline-flex;align-items:center;justify-content:center;padding:0}.ib2.on{border-color:" + RED + ";color:" + RED + "}" +
    ".vsep{flex-shrink:0;width:1.5px;height:22px;background:" + LINE + "}" +
    ".txtbtn{flex-shrink:0;border:0;background:none;font-weight:800;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:" + INK + ";padding:0 4px}" +
    ".selw{position:relative;display:inline-flex;align-items:center;gap:6px;height:34px;border:1px solid " + LINE + ";background:#fff;border-radius:999px;padding:0 30px 0 12px;flex-shrink:0;min-width:0;color:" + INK + "}" +
    ".sb1 .selw{height:40px;border-radius:11px}.selw.on{border-color:" + INK + "}" +
    ".sl{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:" + C.muteSoft + ";flex-shrink:0}" +
    ".selw select{appearance:none;-webkit-appearance:none;border:0;background:transparent;font:inherit;font-size:16px;font-weight:700;color:" + INK + ";padding:0;min-width:0;width:100%;cursor:pointer;outline:0;text-overflow:ellipsis}" +
    ".selw .chev{position:absolute;right:11px;top:50%;transform:translateY(-50%);pointer-events:none}" +
    ".tokens{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:10px 0 0}" +
    ".tok{display:inline-flex;align-items:center;gap:7px;background:" + INK + ";color:#fff;border:0;border-radius:999px;padding:6px 11px;font-size:11.5px;font-weight:700}" +
    // feed
    ".fhead{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:14px 0 10px;scroll-margin-top:120px}" +
    ".fh-l{display:flex;flex-direction:column;line-height:1.25}.fh-l b{font-size:14px;font-weight:800}.fh-l span{font-size:11.5px;color:" + C.muteSoft + ";font-weight:600}" +
    ".dens{display:flex;border:1px solid " + LINE + ";border-radius:10px;padding:2px;gap:2px;background:#fff;flex-shrink:0}.dens button{border:0;background:transparent;width:34px;height:28px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;color:" + C.mute + ";padding:0}.dens button.on{background:" + INK + ";color:#fff}" +
    ".grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr))}" +
    ".gh{display:flex;align-items:center;gap:10px;margin:24px 0 12px}.grp:first-child .gh{margin-top:4px}.gh h3{font-family:'Prohibition','Montserrat',sans-serif;font-weight:400;font-size:22px;margin:0;line-height:1;text-transform:uppercase}.gh h3.red{color:" + RED + "}" +
    ".gh-n{font-size:11px;font-weight:800;color:" + C.mute + "}.rule{flex:1;height:1.5px;background:" + INK + ";opacity:.85;min-width:16px}" +
    ".card{background:#fff;border:1px solid rgba(25,25,25,.2);border-radius:14px;padding:12px 14px 10px;display:flex;flex-direction:column;box-shadow:3px 4px 0 rgba(25,25,25,.05);transition:box-shadow .15s,transform .15s}" +
    "@media (hover:hover){.card:hover{box-shadow:6px 8px 0 rgba(25,25,25,.1);transform:translate(-1px,-1px)}}" +
    ".card.comp{border-top:3px solid " + INK + "}.card.flag{border-color:" + RED + ";border-top-color:" + RED + ";box-shadow:3px 4px 0 rgba(124,17,34,.18)}" +
    ".c-top{display:flex;gap:2px;align-items:flex-start}" +
    ".c-meta{flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:2px 0;font-size:11px;font-weight:600;color:" + C.mute + ";line-height:1.5;padding-top:2px}.c-meta .cc{color:" + RED + ";font-weight:800;letter-spacing:.06em;text-transform:uppercase;font-size:10.5px}.c-meta .loc{color:" + INK + "}" +
    ".c-meta .pill-flag,.c-meta .pill-watch{margin-right:8px}.dot{display:inline-block;width:3px;height:3px;border-radius:50%;background:" + C.muteSoft + ";margin:0 7px}" +
    ".pill-flag,.pill-watch{font-size:8.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;padding:2px 7px;border-radius:5px;color:#fff;font-style:normal}.pill-flag{background:" + RED + "}.pill-watch{background:" + INK + "}" +
    ".bm{border:0;background:none;color:" + C.mute + ";padding:2px 2px 2px 6px;flex-shrink:0;display:inline-flex}.bm.on{color:" + RED + "}" +
    ".c-h{font-size:15.5px;line-height:1.3;font-weight:700;margin:5px 0 4px}" +
    ".c-s{margin:0;color:" + C.body + ";font-size:13.5px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;cursor:pointer}.c-s.full{display:block}" +
    ".rep{margin-top:10px;background:" + C.surfaceAlt + ";border-radius:10px;padding:10px 12px}.rep-k{font-size:9.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:" + RED + ";margin-top:2px}.rep p{margin:3px 0 6px;font-size:13px}.rep .q{font-style:italic}" +
    ".c-foot{margin-top:auto;padding-top:8px;display:flex;align-items:center;justify-content:space-between;gap:8px}" +
    ".c-src{display:flex;align-items:center;gap:6px;min-width:0;font-size:11px;color:" + C.muteSoft + "}.sn{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:64px;flex:0 1 auto}" +
    ".cur,.conf{flex-shrink:0;font-size:8.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;padding:2px 6px;border-radius:5px}.cur{color:" + INK + ";background:" + C.surfaceAlt + "}.conf{background:" + C.amberWash + ";color:" + C.amber + "}" +
    ".c-act{display:flex;gap:4px;flex-shrink:0}" +
    ".lk{display:inline-flex;align-items:center;gap:5px;border:0;background:none;padding:6px 6px;font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:" + INK + ";text-decoration:none;white-space:nowrap;border-radius:7px}.lk:hover{background:" + C.surfaceAlt + "}.lk.red{color:" + RED + "}" +
    ".btn-o,.btn-d{display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:10px;padding:0 14px;font-size:10.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;text-decoration:none;min-height:36px;white-space:nowrap}" +
    ".btn-o{border:1px solid " + RED + ";background:#fff;color:" + RED + "}.btn-d{border:1.5px solid " + INK + ";background:" + INK + ";color:#fff}" +
    // headline list
    ".lst{background:#fff;border:1px solid rgba(25,25,25,.22);border-radius:14px;overflow:hidden}" +
    ".ri{display:flex;align-items:flex-start;border-bottom:1px solid " + LINE + "}.lst>:last-child{border-bottom:0}.ri.flag{box-shadow:inset 4px 0 0 " + RED + "}" +
    ".ri-b{flex:1;min-width:0;border:0;background:none;text-align:left;padding:9px 4px 9px 14px;color:" + INK + ";display:block}" +
    "@media (hover:hover){.ri-b:hover .ri-h{text-decoration:underline;text-underline-offset:2px}}" +
    ".ri-m{display:flex;flex-wrap:wrap;gap:3px 8px;align-items:center;font-size:10.5px;font-weight:700;color:" + C.mute + "}.ri-m .cc{color:" + RED + ";letter-spacing:.08em;text-transform:uppercase;font-size:10px}" +
    ".ri-h{display:block;font-size:14px;font-weight:700;line-height:1.3;margin-top:2px}.ri .bm{padding:9px 12px 9px 6px}" +
    ".row-open{padding:10px;border-bottom:1px solid " + LINE + ";background:" + C.surfaceAlt + "}.row-open .card{box-shadow:none}" +
    ".more{display:block;margin:14px auto 0;border:1px solid " + LINE + ";background:#fff;border-radius:999px;padding:10px 22px;font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:" + INK + "}" +
    // curated issue + stats
    ".obi{background:#fff;border:1px solid " + RED + ";border-left:6px solid " + RED + ";border-radius:16px;padding:16px 18px;margin:14px 0 12px}" +
    ".obi .k{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:" + RED + ";font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}.obi .src{color:" + C.muteSoft + ";font-weight:700}" +
    ".clamp{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;cursor:pointer}.clamp.full{display:block}.obi .linkbtn{padding:6px 0 0}" +
    ".trends{background:#fff;border:1px solid rgba(25,25,25,.22);border-radius:16px;padding:6px 6px;margin:0 0 6px}.tk{display:flex;align-items:center;gap:6px;color:" + RED + ";font-size:10.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;padding:8px 10px 4px}" +
    ".tr{display:block;width:100%;border:0;background:none;text-align:left;padding:9px 10px;border-radius:10px;color:" + INK + "}.tr+.tr{border-top:1px solid " + LINE + ";border-radius:0}" +
    ".tr-h{display:flex;justify-content:space-between;gap:10px;align-items:baseline}.tr-h b{font-size:14px;line-height:1.35}.tr-w{flex-shrink:0;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:" + RED + "}" +
    ".tr-s{display:block;margin-top:4px;font-size:13.5px;color:" + C.body + "}" +
    ".obi h2{font-family:'Prohibition','Montserrat',sans-serif;font-weight:400;font-size:22px;line-height:1.1;margin:8px 0;text-transform:uppercase}.obi p{margin:0;color:" + C.body + "}" +
    ".trend{background:#fff;border:1.5px solid " + RED + ";border-radius:16px;display:flex;flex-direction:column;padding-bottom:6px}" +
    ".trend-top{display:flex;gap:6px;flex-wrap:wrap;padding:14px 16px 0}.pill-red{display:inline-flex;align-items:center;gap:4px;background:" + RED + ";color:#fff;border-radius:999px;padding:3px 9px;font-size:9px;font-weight:800;letter-spacing:.1em;text-transform:uppercase}" +
    ".pill-s{font-size:9px;font-weight:800;letter-spacing:.1em;padding:3px 8px;border-radius:999px;border:1px solid " + LINE + ";color:" + C.mute + "}" +
    ".trend h4{margin:10px 16px 6px;font-size:15.5px;line-height:1.3}.trend p{margin:0 16px 10px;font-size:13.5px;color:" + C.body + "}" +
    ".stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:16px;margin:0 0 4px}.stat-card{background:#fff;border:1px solid rgba(25,25,25,.22);border-radius:16px;padding:14px 16px}" +
    ".stat-card .k{font-size:10.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:" + RED + ";margin-bottom:8px}.stat-card .foot{font-size:11.5px;color:" + C.mute + ";margin-top:6px}" +
    ".bar{display:grid;grid-template-columns:minmax(0,150px) 1fr 28px;align-items:center;gap:10px;width:100%;border:0;background:none;padding:5px 0;text-align:left;font-size:12.5px;color:" + INK + "}" +
    ".bar:hover .bl{text-decoration:underline}.bl{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bt{height:9px;background:" + C.surfaceAlt + ";border-radius:99px;overflow:hidden}.bt span{display:block;height:100%;background:" + INK + ";border-radius:99px}.bn{font-weight:800;text-align:right}" +
    ".empty{text-align:center;background:#fff;border:1.5px dashed " + INK + ";border-radius:16px;padding:32px 20px;margin:8px 0}.empty h3{font-family:'Prohibition','Montserrat',sans-serif;font-weight:400;font-size:26px;margin:0 0 6px;text-transform:uppercase}.empty p{color:" + C.mute + ";margin:0 0 14px}" +
    ".erow{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}.erow .btn-o,.erow .btn-d{flex:0 0 auto;padding:0 16px}" +
    ".foot-main{border-top:1.5px solid " + INK + ";margin:40px 0 0;padding:18px 0 40px;font-size:12.5px;color:" + C.body + "}.foot-main p{margin:0 0 6px}.muted{color:" + C.muteSoft + "}" +
    // filter sheet (mobile)
    ".sheet-bg{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:50}" +
    ".sheet{position:fixed;left:0;right:0;bottom:0;z-index:51;background:#fff;border-radius:20px 20px 0 0;max-height:88vh;display:flex;flex-direction:column;box-shadow:0 -12px 30px rgba(0,0,0,.25)}.sheet.anim{animation:mibUp .2s ease-out}" +
    "@keyframes mibUp{from{transform:translateY(40px);opacity:.5}to{transform:none;opacity:1}}" +
    ".sh-h{display:flex;align-items:center;gap:10px;padding:14px 16px 12px;border-bottom:1px solid " + LINE + "}.sh-h b{flex:1;font-size:13px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}" +
    ".sh-b{overflow:auto;padding:0 16px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}" +
    ".sh-f{padding:12px 16px calc(12px + env(safe-area-inset-bottom));border-top:1px solid " + LINE + "}.sh-f .btn-d{width:100%;min-height:48px;font-size:12px}" +
    // responsive
    "@media (min-width:1000px){.m-only{display:none!important}.sheet,.sheet-bg{display:none}}" +
    "@media (max-width:999px){.layout{display:block}.rail,.d-only{display:none!important}" +
    ".sticky{margin:0 -24px;padding:10px 24px}.sb2{display:flex;gap:8px;align-items:center;overflow-x:auto;scrollbar-width:none;margin:8px -24px 0;padding:0 24px 2px}.sb2::-webkit-scrollbar{display:none}" +
    ".sb1 .mode{flex:1}.mode button{flex:1}.sb2 .selw{flex:1}.sb2 .search{height:36px}}" +
    "@media (max-width:680px){.c-src .cur{display:none}.wrap{padding:0 14px}.hdr-in{padding:12px 14px}.logo{height:24px}.hdr-k,.pill-o{display:none}" +
    ".hero{padding:16px 0 10px}h1{font-size:30px}.hero-row{justify-content:space-between}.ib{width:34px;height:34px}.hero-sub{font-size:12px}" +
    ".sticky{margin:0 -14px;padding:8px 14px}.sb2{margin:8px -14px 0;padding:0 14px 2px}.sb1{gap:8px}" +
    ".mode button{padding:7px 6px;font-size:11px}.seg3 button{padding:9px 9px;font-size:10.5px}" +
    ".card{padding:12px 12px 8px}.c-h{font-size:15px}.obi{padding:14px}.obi h2{font-size:20px}.bar{grid-template-columns:minmax(0,120px) 1fr 26px}}" +
    "@media print{.sticky,.rail,.tokens,.dens,.bm,.c-act,.more,.pn{display:none!important}.layout{display:block}.app{background:#fff}.card{break-inside:avoid;box-shadow:none}}";

  // ---------------- boot ----------------
  var style = document.createElement('style'); style.textContent = CSS;
  var APP = document.createElement('div'); APP.className = 'app';
  MOUNT.innerHTML = '';
  (MOUNT.parentNode || MOUNT).insertBefore(style, MOUNT);
  MOUNT.appendChild(APP);
  APP.addEventListener('click', onClick);
  APP.addEventListener('input', onInput);
  APP.addEventListener('keydown', onKey);
  APP.addEventListener('change', onChange);
  render();
  track('Beta Loaded', { items: ITEMS.length });
})();
