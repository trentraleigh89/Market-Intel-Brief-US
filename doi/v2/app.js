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
  var DEFAULT = { r: 'namer', c: 'US', sr: 'all', m: 'intel', t: 'today', d: LATEST, seg: 'all', f: 'all', q: '', saved: 0 };
  var S = readHash();
  var EXPANDED = {}; var OPEN = {}; var SHOWALL = {};
  var SAVED = loadSaved();

  function readHash() {
    var s = Object.assign({}, DEFAULT);
    try {
      var h = (location.hash || '').replace(/^#/, '');
      if (h.indexOf('mib=') === 0) {
        h.slice(4).split('|').forEach(function (kv) { var p = kv.split(':'); if (p.length === 2 && p[0] in s) s[p[0]] = decodeURIComponent(p[1]); });
      }
    } catch (e) { /* ignore */ }
    s.saved = +s.saved || 0;
    if (ALL_DATES.indexOf(s.d) < 0 && !/^\d{4}-\d{2}-\d{2}$/.test(s.d)) s.d = LATEST;
    return s;
  }
  function writeHash() {
    var parts = [];
    Object.keys(DEFAULT).forEach(function (k) { if (String(S[k]) !== String(DEFAULT[k])) parts.push(k + ':' + encodeURIComponent(S[k])); });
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
        if (S.f === 'flag') { if (it.priority !== 'flag') return false; }
        else if (S.m === 'comp') { if (it.competitor !== S.f) return false; }
        else if (it.signal !== S.f) return false;
      }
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
    flame: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-6 6-6 10-1-1-2-2-2-4-1 2-1 4-1 6 0 4 3 7 7 7z"/></svg>'
  };

  function chip(label, attrs, active, countN, extraCls) {
    return '<button class="chip' + (active ? ' on' : '') + (extraCls ? ' ' + extraCls : '') + '" ' + attrs + '>' + esc(label) +
      (countN != null ? '<span class="n">' + countN + '</span>' : '') + '</button>';
  }

  function header() {
    return '<header class="hdr"><div class="hdr-in">' +
      '<img class="logo" src="' + BASE + 'assets/lfhs-logo.webp" alt="Life Fitness and Hammer Strength">' +
      '<div class="hdr-r"><span class="hdr-k">US Segment Marketing</span><span class="pill-o">' + ICON.lock + ' Internal</span><span class="pill-beta">Beta</span></div>' +
      '</div><div class="hdr-bar"></div></header>';
  }

  function titleBlock(list) {
    var t = S.t === 'today' ? 'Daily' : S.t === 'week' ? 'Weekly' : 'Monthly';
    return '<section class="title"><div class="eyebrow"><b>As of ' + esc(apDate(LATEST, true)) + '</b><span>· ' + list.length + ' ' + (S.m === 'comp' ? 'competitive signals' : 'insights') + ' in view</span></div>' +
      '<h1>' + t + ' ' + (S.m === 'comp' ? 'Competitive' : 'Intelligence') + ' Brief</h1></section>';
  }

  function controls() {
    var h = '<section class="ctl">';
    // region tabs
    h += '<div class="row tabs" role="tablist" aria-label="Region">' + REGIONS.map(function (r) {
      return '<button role="tab" class="tab' + (S.r === r.id ? ' on' : '') + '" data-act="region" data-v="' + r.id + '">' + r.name + '</button>';
    }).join('') + '</div>';
    // NAMER country + US sub-region
    if (S.r === 'namer') {
      var nm = ITEMS.filter(function (it) { return it.kind === (S.m === 'comp' ? 'comp' : 'intel') && inRegion(it, 'namer') && inTime(it); });
      var us = nm.filter(function (i) { return i.country !== 'CA'; }), ca = nm.filter(function (i) { return i.country === 'CA'; });
      h += '<div class="row scroll">' + chip('All NAMER', 'data-act="country" data-v="all"', S.c === 'all', nm.length) +
        chip('United States', 'data-act="country" data-v="US"', S.c === 'US', us.length) + chip('Canada', 'data-act="country" data-v="CA"', S.c === 'CA', ca.length) + '</div>';
      if (S.c === 'US') {
        var bySr = count(us, 'usRegion');
        h += '<div class="row scroll sub"><span class="lbl">US region</span>' + chip('All US', 'data-act="sub" data-v="all"', S.sr === 'all', null) +
          US_REGIONS.map(function (r) { return chip(r, 'data-act="sub" data-v="' + r + '"', S.sr === r, bySr[r] || 0, (bySr[r] ? '' : 'dim')); }).join('') + '</div>';
      }
    }
    if (S.r === 'apac') h += '<div class="note-amber"><b>Limited coverage.</b> APAC items come from global trade sources only. Treat counts as directional.</div>';
    h += '</section>';
    return h;
  }

  function stickyBar() {
    var periods = periodsAvailable(), cur = currentPeriod(), idx = periods.indexOf(cur);
    var hasPrev = idx > 0 || (idx < 0 && periods.some(function (p) { return p < cur; }));
    var hasNext = (idx >= 0 && idx < periods.length - 1) || (idx < 0 && periods.some(function (p) { return p > cur; }));
    return '<div class="sticky"><div class="sticky-in">' +
      '<div class="mode" role="tablist" aria-label="Intel or competitive">' +
      '<button class="' + (S.m === 'intel' ? 'on' : '') + '" data-act="mode" data-v="intel">Intel</button>' +
      '<button class="' + (S.m === 'comp' ? 'on comp' : '') + '" data-act="mode" data-v="comp">Competitive</button></div>' +
      '<div class="when"><div class="seg3">' + ['today', 'week', 'month'].map(function (t) {
        return '<button class="' + (S.t === t ? 'on' : '') + '" data-act="time" data-v="' + t + '">' + (t === 'today' ? 'Day' : t === 'week' ? 'Week' : 'Month') + '</button>';
      }).join('') + '</div>' +
      '<div class="nav"><button class="ib" data-act="prev" ' + (hasPrev ? '' : 'disabled') + ' aria-label="Previous">' + ICON.left + '</button>' +
      '<span class="plabel"><span class="pl-l">' + esc(periodLabel()) + '</span><span class="pl-s">' + esc(periodShort()) + '</span></span>' +
      '<button class="ib" data-act="next" ' + (hasNext ? '' : 'disabled') + ' aria-label="Next">' + ICON.right + '</button></div></div>' +
      '</div></div>';
  }

  function filters() {
    var forSeg = base({ anySeg: true, anyFacet: true });
    var bySeg = count(forSeg, 'segment');
    var h = '<section class="filters">';
    h += '<div class="row scroll"><span class="lbl">Segment</span>' + chip('All', 'data-act="seg" data-v="all"', S.seg === 'all', forSeg.length) +
      SEGMENTS.map(function (s) { return bySeg[s.id] || S.seg === s.id ? chip(s.name, 'data-act="seg" data-v="' + s.id + '"', S.seg === s.id, bySeg[s.id] || 0) : ''; }).join('') + '</div>';
    var forFacet = base({ anyFacet: true });
    var flags = forFacet.filter(function (i) { return i.priority === 'flag'; }).length;
    var facet = S.m === 'comp' ? count(forFacet, 'competitor') : count(forFacet, 'signal');
    var keys = Object.keys(facet).sort(function (a, b) { return facet[b] - facet[a]; });
    if (S.f !== 'all' && S.f !== 'flag' && keys.indexOf(S.f) < 0) keys.unshift(S.f);
    h += '<div class="row scroll"><span class="lbl">' + (S.m === 'comp' ? 'Competitor' : 'Signal') + '</span>' + chip('All', 'data-act="facet" data-v="all"', S.f === 'all', null) +
      (flags || S.f === 'flag' ? chip('Flags', 'data-act="facet" data-v="flag"', S.f === 'flag', flags, 'red') : '') +
      keys.map(function (k) { return chip(S.m === 'comp' ? k : (SIGNALS[k] || k), 'data-act="facet" data-v="' + esc(k) + '"', S.f === k, facet[k] || 0); }).join('') + '</div>';
    h += '<div class="row tools"><label class="search">' + ICON.search + '<input type="search" placeholder="Search accounts, cities, competitors" value="' + esc(S.q) + '" data-act="q" aria-label="Search"></label>' +
      '<button class="chip' + (S.saved ? ' on' : '') + '" data-act="saved">' + ICON.book + ' Saved <span class="n">' + Object.keys(SAVED).length + '</span></button>' +
      (isFiltered() ? '<button class="linkbtn" data-act="clear">Clear filters</button>' : '') + '</div>';
    h += '</section>';
    return h;
  }
  function isFiltered() { return S.seg !== 'all' || S.f !== 'all' || S.q || S.saved || S.sr !== 'all'; }

  function issueFor() {
    // curated issue whose end date falls in the selected week or month, for the region
    var reg = S.r === 'dach' ? 'emea' : S.r === 'namer' ? 'us' : S.r === 'emea' ? 'emea' : null;
    if (!reg || S.m !== 'intel') return null;
    var cands = ISSUES.filter(function (x) { return x.region === reg && (S.t === 'week' ? weekStart(x.endDate) === weekStart(S.d) : S.t === 'month' ? monthKey(x.endDate) === monthKey(S.d) : false); });
    return cands.sort(function (a, b) { return a.endDate < b.endDate ? 1 : -1; })[0] || null;
  }

  function issuePanel(iss) {
    if (!iss || !iss.oneBigIdea || !iss.oneBigIdea.headline) return '';
    var h = '<section class="obi"><div class="k">' + ICON.target + ' One big idea <span class="src">' + esc(iss.issue) + ' · curated</span></div>' +
      '<h2>' + esc(iss.oneBigIdea.headline) + '</h2><p>' + esc(iss.oneBigIdea.body) + '</p></section>';
    if (iss.trending && iss.trending.length) {
      h += '<section class="sec"><div class="sec-h"><span class="sec-ico red">' + ICON.flame + '</span><h3 class="red">Trending</h3><span class="pill-c">' + iss.trending.length + ' patterns</span><span class="hint">Cross-segment patterns from the curated issue.</span></div><div class="grid g3">' +
        iss.trending.map(function (t) {
          return '<article class="trend"><div class="trend-top"><span class="pill-red">' + ICON.flame + ' ' + (t.weeks || 1) + ' wks running</span>' +
            (t.verticals || []).map(function (v) { return '<span class="pill-s">' + esc(SEG[v] ? SEG[v].abbr : v.slice(0, 2).toUpperCase()) + '</span>'; }).join('') + '</div>' +
            '<h4>' + esc(t.topic) + '</h4><p>' + esc(t.summary) + '</p><div class="trend-f"><span>' + (t.sourceCount || 0) + ' sources tracked</span><i>Context, not news</i></div></article>';
        }).join('') + '</div></section>';
    }
    return h;
  }

  function monthStats(list) {
    if (S.t === 'today' || list.length < 3) return '';
    var key = S.m === 'comp' ? 'competitor' : 'segment';
    var c = count(list, key), keys = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 8), max = c[keys[0]] || 1;
    var regionKey = S.r === 'namer' && S.c === 'US' ? count(list, 'usRegion') : null;
    var h = '<section class="stats"><div class="stat-card"><div class="k">' + (S.m === 'comp' ? 'Most active competitors' : 'Where the activity is') + ' · ' + esc(periodLabel()) + '</div>' +
      keys.map(function (k) {
        var label = S.m === 'comp' ? k : (SEG[k] ? SEG[k].name : k);
        return '<button class="bar" data-act="' + (S.m === 'comp' ? 'facet' : 'seg') + '" data-v="' + esc(k) + '"><span class="bl">' + esc(label) + '</span><span class="bt"><span style="width:' + Math.max(4, Math.round(c[k] / max * 100)) + '%"></span></span><span class="bn">' + c[k] + '</span></button>';
      }).join('') + '</div>';
    if (regionKey) {
      var rmax = Math.max.apply(null, US_REGIONS.map(function (r) { return regionKey[r] || 0; }).concat([1]));
      h += '<div class="stat-card"><div class="k">By US region</div>' + US_REGIONS.map(function (r) {
        return '<button class="bar" data-act="sub" data-v="' + r + '"><span class="bl">' + r + '</span><span class="bt"><span style="width:' + Math.max(2, Math.round((regionKey[r] || 0) / rmax * 100)) + '%"></span></span><span class="bn">' + (regionKey[r] || 0) + '</span></button>';
      }).join('') + '<div class="foot">National covers multi-state chains, national data and stories with no stated location.</div></div>';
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

  function card(it, showSeg) {
    var saved = !!SAVED[it.id], open = !!OPEN[it.id], exp = !!EXPANDED[it.id];
    var pri = it.priority === 'flag' ? '<span class="pill-flag">Flag</span>' : it.priority === 'watch' && it.kind === 'comp' ? '<span class="pill-watch">Watch</span>' : '';
    var tags = (it.tags || []).slice(0, 2).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('');
    var conf = it.confidence === 'high' ? '' : '<span class="conf ' + esc(it.confidence) + '" title="Confidence as recorded in the source note">' + (it.confidence === 'medium' ? 'Medium confidence, verify' : 'Low confidence, verify') + '</span>';
    var loc = locLabel(it);
    var h = '<article class="card' + (it.kind === 'comp' ? ' comp' : '') + (it.priority === 'flag' ? ' flag' : '') + '" data-id="' + esc(it.id) + '">';
    h += '<div class="c-top"><div class="c-tags">' + pri + tags + '</div><button class="bm' + (saved ? ' on' : '') + '" data-act="save" data-v="' + esc(it.id) + '" aria-label="' + (saved ? 'Remove from saved' : 'Save') + '">' + (saved ? ICON.bookOn : ICON.book) + '</button></div>';
    if (it.kind === 'comp' && it.competitor) h += '<div class="c-comp">' + esc(it.competitor) + '</div>';
    h += '<div class="c-meta"><span>' + esc(apDate(it.date)) + '</span>' + (showSeg && SEG[it.segment] ? '<span>' + esc(SEG[it.segment].name) + '</span>' : '') + (loc ? '<span class="loc">' + ICON.pin + ' ' + esc(loc) + '</span>' : '') + '</div>';
    h += '<h4 class="c-h">' + esc(it.headline) + '</h4>';
    if (it.summary) h += '<p class="c-s' + (exp ? ' full' : '') + '" data-act="expand" data-v="' + esc(it.id) + '">' + esc(it.summary) + '</p>';
    if (open) {
      h += '<div class="rep">' + (it.soWhat ? '<div class="rep-k">So what for LF/HS</div><p>' + esc(it.soWhat) + '</p>' : '') +
        (it.talkTrack ? '<div class="rep-k">Say this</div><p class="q">' + esc(it.talkTrack) + '</p>' : '') + '</div>';
    }
    h += '<div class="c-src">' + (it.sourceName ? '<i>' + esc(it.sourceName) + '</i>' : '') + (it.origin === 'curated' ? '<span class="cur">Curated issue</span>' : '') + conf + '</div>';
    h += '<div class="c-act">' + ((it.soWhat || it.talkTrack) ? '<button class="btn-o" data-act="open" data-v="' + esc(it.id) + '">' + ICON.spark + (open ? ' Hide rep insights' : ' Rep insights') + '</button>' : '') +
      (it.sourceUrl ? '<a class="btn-d" href="' + esc(it.sourceUrl) + '" target="_blank" rel="noopener" data-act="article" data-v="' + esc(it.id) + '">' + ICON.ext + ' Read article</a>' : '') + '</div>';
    return h + '</article>';
  }

  function feed(list) {
    if (!list.length) return empty();
    list.sort(rank);
    if (S.t === 'today' && S.seg === 'all' && S.f === 'all' && !S.q && !S.saved) {
      var key = 'today', all = !!SHOWALL[key], shown = all ? list : list.slice(0, 5);
      return '<section class="sec"><div class="sec-h"><h3>Top ' + (all ? list.length : Math.min(5, list.length)) + '</h3><span class="pill-c">' + list.length + ' today</span><span class="hint">Ranked by flag status, confidence and curation.</span></div>' +
        '<div class="grid g3">' + shown.map(function (it) { return card(it, true); }).join('') + '</div>' +
        (list.length > 5 ? '<button class="more" data-act="showall" data-v="' + key + '">' + (all ? 'Show top 5' : 'Show all ' + list.length) + '</button>' : '') + '</section>';
    }
    if (S.seg !== 'all' || S.q || S.saved || S.f !== 'all') {
      return '<section class="sec"><div class="sec-h"><h3>' + esc(S.seg !== 'all' ? SEG[S.seg].name : 'Results') + '</h3><span class="pill-c">' + list.length + ' items</span></div>' + capped('flat', list, 24, S.seg === 'all') + '</section>';
    }
    var groups = {}; list.forEach(function (it) { (groups[it.segment] = groups[it.segment] || []).push(it); });
    return SEGMENTS.filter(function (s) { return groups[s.id]; }).map(function (s) {
      var g = groups[s.id];
      return '<section class="sec"><div class="sec-h"><span class="sec-ico">' + s.abbr + '</span><h3>' + esc(s.name) + '</h3><span class="pill-c">' + g.length + (g.length === 1 ? ' item' : ' items') + '</span><span class="rule"></span></div>' + capped(s.id, g, 3, false) + '</section>';
    }).join('');
  }
  function capped(key, list, n, showSeg) {
    var all = !!SHOWALL[key], shown = all ? list : list.slice(0, n);
    return '<div class="grid g3">' + shown.map(function (it) { return card(it, showSeg); }).join('') + '</div>' +
      (list.length > n ? '<button class="more" data-act="showall" data-v="' + esc(key) + '">' + (all ? 'Show fewer' : 'Show ' + (list.length - n) + ' more') + '</button>' : '');
  }

  function empty() {
    var other = base({ anyTime: true }).filter(function (i) { return i.date <= LATEST; });
    var hint = S.t === 'today' ? 'Nothing logged for this view on this day. Try Week or Month.' : 'Nothing matches this view.';
    return '<section class="empty"><h3>No items</h3><p>' + hint + (other.length ? ' ' + other.length + ' items match these filters across all dates.' : '') + '</p>' +
      '<div class="row center">' + (S.t === 'today' ? '<button class="btn-d" data-act="time" data-v="week">Switch to Week</button>' : '') + (isFiltered() ? '<button class="btn-o" data-act="clear">Clear filters</button>' : '') + '</div></section>';
  }

  function footer() {
    var m = DATA.meta || {};
    return '<footer class="foot-main"><p><b>Beta for first-round review.</b> ' + esc(m.sources || '') + '</p><p>' + esc(m.method || '') + '</p>' +
      '<p class="muted">Built ' + esc(m.built || '') + ' · ' + ITEMS.length + ' items · Questions or bad links: note the card headline and send it to the brief owner.</p></footer>';
  }

  // ---------------- render ----------------
  function render(keepFocus) {
    var list = base();
    var iss = (S.t !== 'today') ? issueFor() : null;
    var html = header() + '<main class="wrap">' + titleBlock(list) + controls() + '</main>' + stickyBar() +
      '<main class="wrap">' + filters() + (S.seg === 'all' && !S.q && !S.saved && S.f === 'all' ? issuePanel(iss) + monthStats(list) : '') + feed(list) + footer() + '</main>';
    var focusSel = null, caret = null;
    var ae = ROOT.activeElement;
    if (keepFocus && ae && ae.getAttribute && ae.getAttribute('data-act') === 'q') { focusSel = 'input[data-act="q"]'; caret = ae.selectionStart; }
    APP.innerHTML = html;
    if (focusSel) { var el = APP.querySelector(focusSel); if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch (e) { /* ignore */ } } }
    writeHash();
  }

  // ---------------- events ----------------
  function scrollToFeed() {
    var el = APP.querySelector('.sticky'); if (!el) return;
    var top = el.getBoundingClientRect().top;
    if (top < 0) el.scrollIntoView({ block: 'start' });
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t || t.disabled) return;
    var act = t.getAttribute('data-act'), v = t.getAttribute('data-v');
    if (act === 'q') return;
    if (act === 'article') { track('Article Click', { id: v, mode: S.m }); return; }
    var resetShow = true;
    switch (act) {
      case 'region': S.r = v; S.c = v === 'namer' ? 'US' : 'all'; S.sr = 'all'; S.f = 'all'; break;
      case 'country': S.c = v; S.sr = 'all'; break;
      case 'sub': S.r = 'namer'; S.c = 'US'; S.sr = S.sr === v ? 'all' : v; break;
      case 'mode': if (S.m !== v) { S.m = v; S.f = 'all'; } break;
      case 'time': S.t = v; if (v === 'today' && DAILY_DATES.indexOf(S.d) < 0) S.d = LATEST; break;
      case 'prev': stepPeriod(-1); break;
      case 'next': stepPeriod(1); break;
      case 'seg': S.seg = S.seg === v ? 'all' : v; break;
      case 'facet': S.f = S.f === v ? 'all' : v; break;
      case 'saved': S.saved = S.saved ? 0 : 1; break;
      case 'clear': S.seg = 'all'; S.f = 'all'; S.q = ''; S.saved = 0; S.sr = 'all'; break;
      case 'save': if (SAVED[v]) delete SAVED[v]; else SAVED[v] = 1; storeSaved(); resetShow = false; track('Save', { id: v }); break;
      case 'open': OPEN[v] = !OPEN[v]; resetShow = false; if (OPEN[v]) track('Rep Insights', { id: v, mode: S.m }); break;
      case 'expand': EXPANDED[v] = !EXPANDED[v]; resetShow = false; break;
      case 'showall': SHOWALL[v] = !SHOWALL[v]; resetShow = false; break;
      default: return;
    }
    if (resetShow) { SHOWALL = {}; track('Filter', { act: act, value: v, region: S.r, mode: S.m, time: S.t }); }
    render();
    if (['seg', 'facet', 'sub', 'mode', 'time', 'prev', 'next', 'saved', 'clear'].indexOf(act) >= 0) scrollToFeed();
  }
  var qTimer;
  function onInput(e) {
    var t = e.target; if (!t || t.getAttribute('data-act') !== 'q') return;
    clearTimeout(qTimer);
    qTimer = setTimeout(function () { S.q = t.value.trim(); SHOWALL = {}; render(true); if (S.q) track('Search', { q: S.q.slice(0, 40) }); }, 160);
  }

  // ---------------- styles ----------------
  var CSS = "@import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap');" +
    "@font-face{font-family:'Prohibition';src:url('" + BASE + "assets/prohibition.otf') format('opentype');font-weight:400;font-style:normal;font-display:swap}" +
    "*{box-sizing:border-box}" +
    ".app{font-family:'Montserrat',system-ui,-apple-system,sans-serif;color:" + C.ink + ";background:" + C.bg + ";background-image:radial-gradient(rgba(25,25,25,.05) 1px,transparent 1px);background-size:23px 23px;min-height:100vh;-webkit-font-smoothing:antialiased;font-size:15px;line-height:1.5}" +
    "button{font-family:inherit;cursor:pointer}button:disabled{cursor:default;opacity:.35}" +
    ".hdr{background:#000}.hdr-in{max-width:1180px;margin:0 auto;padding:18px 20px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}" +
    ".logo{height:38px;width:auto;display:block}.hdr-r{display:flex;align-items:center;gap:10px}" +
    ".hdr-k{color:#cfcfcf;font-size:10.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase}" +
    ".pill-o{display:inline-flex;align-items:center;gap:5px;color:#fff;border:1.5px solid #fff;border-radius:999px;padding:3px 10px;font-size:9.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}" +
    ".pill-beta{background:" + C.red + ";color:#fff;border-radius:999px;padding:4px 10px;font-size:9.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase}" +
    ".hdr-bar{height:4px;background:linear-gradient(90deg," + C.red + " 50%,#2a2a2a 50%)}" +
    ".wrap{max-width:1180px;margin:0 auto;padding:0 20px}" +
    ".title{padding:28px 0 6px}.eyebrow{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:" + C.muteSoft + ";font-weight:700;display:flex;gap:6px;flex-wrap:wrap}.eyebrow b{color:" + C.red + "}" +
    "h1{font-family:'Prohibition','Montserrat',sans-serif;font-weight:400;font-size:44px;line-height:1.02;margin:6px 0 0;letter-spacing:.005em;text-transform:uppercase}" +
    ".ctl{padding:14px 0 4px}.row{display:flex;gap:8px;align-items:center;margin:8px 0}.row.scroll{overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding-bottom:2px}.row.scroll::-webkit-scrollbar{display:none}.row.center{justify-content:center}" +
    ".lbl{font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:" + C.muteSoft + ";flex-shrink:0;margin-right:2px}" +
    ".tabs{gap:0;border:1.5px solid " + C.ink + ";border-radius:12px;background:#fff;overflow:hidden;width:max-content;max-width:100%}" +
    ".tab{border:0;background:transparent;padding:10px 18px;font-size:12px;font-weight:800;letter-spacing:.1em;color:" + C.ink + ";border-right:1.5px solid " + C.ink + "}.tab:last-child{border-right:0}.tab.on{background:" + C.ink + ";color:#fff}" +
    ".chip{flex-shrink:0;display:inline-flex;align-items:center;gap:6px;border:1.5px solid " + C.ink + ";background:#fff;color:" + C.ink + ";border-radius:999px;padding:6px 12px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;white-space:nowrap}" +
    ".chip .n{font-size:10px;font-weight:800;opacity:.55}.chip.on{background:" + C.ink + ";color:#fff}.chip.on .n{opacity:.8}.chip.dim{opacity:.45}.chip.red{border-color:" + C.red + ";color:" + C.red + "}.chip.red.on{background:" + C.red + ";color:#fff}" +
    ".sub .chip{padding:5px 11px}" +
    ".note-amber{background:" + C.amberWash + ";border:1px solid " + C.amberLine + ";color:" + C.amber + ";border-radius:10px;padding:10px 14px;font-size:13px;margin:8px 0}" +
    ".sticky{position:sticky;top:0;z-index:5;background:rgba(233,234,234,.94);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border-bottom:1px solid " + C.line + "}" +
    ".sticky-in{max-width:1180px;margin:0 auto;padding:10px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}" +
    ".mode{display:flex;background:#fff;border:1.5px solid " + C.ink + ";border-radius:12px;padding:3px;gap:3px}" +
    ".mode button{border:0;background:transparent;border-radius:9px;padding:9px 18px;white-space:nowrap;font-size:12.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:" + C.ink + "}" +
    ".mode button.on{background:" + C.ink + ";color:#fff}.mode button.on.comp{background:" + C.red + "}" +
    ".when{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.seg3{display:flex;border:1.5px solid " + C.ink + ";border-radius:10px;overflow:hidden;background:#fff}" +
    ".seg3 button{border:0;background:transparent;padding:7px 13px;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;border-right:1.5px solid " + C.ink + "}.seg3 button:last-child{border-right:0}.seg3 button.on{background:" + C.ink + ";color:#fff}" +
    ".nav{display:flex;align-items:center;gap:6px}.ib{width:32px;height:32px;border-radius:9px;border:1.5px solid " + C.ink + ";background:#fff;display:inline-flex;align-items:center;justify-content:center;color:" + C.ink + "}" +
    ".plabel{font-size:12px;font-weight:700;min-width:150px;text-align:center}.pl-s{display:none}" +
    ".filters{padding:8px 0 2px}.tools{flex-wrap:wrap}.search{flex:1 1 260px;display:flex;align-items:center;gap:8px;background:#fff;border:1.5px solid " + C.ink + ";border-radius:999px;padding:7px 14px;color:" + C.mute + "}" +
    ".search input{border:0;outline:0;font:inherit;font-size:14px;flex:1;min-width:0;background:transparent;color:" + C.ink + "}" +
    ".linkbtn{border:0;background:none;color:" + C.red + ";font-weight:700;font-size:12px;text-decoration:underline}" +
    ".obi{background:#fff;border:1.5px solid " + C.red + ";border-left:8px solid " + C.red + ";border-radius:16px;padding:22px 26px;margin:18px 0;box-shadow:5px 6px 0 rgba(124,17,34,.28)}" +
    ".obi .k{display:flex;align-items:center;gap:8px;color:" + C.red + ";font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}.obi .src{color:" + C.muteSoft + ";font-weight:700}" +
    ".obi h2{font-family:'Prohibition','Montserrat',sans-serif;font-weight:400;font-size:26px;line-height:1.1;margin:10px 0;text-transform:uppercase}.obi p{margin:0;color:" + C.body + "}" +
    ".sec{margin:26px 0}.sec-h{display:flex;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap}" +
    ".sec-h h3{font-family:'Prohibition','Montserrat',sans-serif;font-weight:400;font-size:24px;margin:0;text-transform:uppercase;line-height:1}.sec-h h3.red{color:" + C.red + "}" +
    ".sec-ico{width:32px;height:32px;border-radius:9px;background:" + C.ink + ";color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;letter-spacing:.06em}.sec-ico.red{background:#fff;color:" + C.red + ";border:1.5px solid " + C.red + "}" +
    ".pill-c{font-size:10px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;padding:4px 10px;border-radius:999px;border:1.5px solid " + C.ink + "}" +
    ".hint{font-size:12.5px;font-style:italic;color:" + C.mute + "}.rule{flex:1;height:1.5px;background:" + C.ink + ";min-width:20px}" +
    ".grid{display:grid;gap:18px}.g3{grid-template-columns:repeat(3,minmax(0,1fr))}" +
    ".card{background:#fff;border:1.5px solid " + C.ink + ";border-radius:16px;padding:18px 18px 16px;display:flex;flex-direction:column;box-shadow:4px 5px 0 rgba(25,25,25,.07);transition:box-shadow .15s,transform .15s}" +
    ".card:hover{box-shadow:8px 11px 0 rgba(25,25,25,.13);transform:translate(-1px,-1px)}" +
    ".card.comp{border-top:6px solid " + C.ink + "}.card.flag{border-color:" + C.red + ";border-top-color:" + C.red + ";box-shadow:5px 6px 0 rgba(124,17,34,.28)}" +
    ".c-top{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}.c-tags{display:flex;gap:6px;flex-wrap:wrap}" +
    ".tag{font-size:9px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;padding:3px 9px;border-radius:999px;border:1px solid " + C.ink + "}" +
    ".pill-flag{font-size:9px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;padding:3px 9px;border-radius:999px;background:" + C.red + ";color:#fff}" +
    ".pill-watch{font-size:9px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;padding:3px 9px;border-radius:999px;background:" + C.ink + ";color:#fff}" +
    ".bm{border:0;background:none;color:" + C.ink + ";padding:2px}.bm.on{color:" + C.red + "}" +
    ".c-comp{margin-top:10px;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:" + C.red + "}" +
    ".c-meta{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:8px;font-size:11px;font-weight:600;color:" + C.mute + "}.c-meta .loc{display:inline-flex;align-items:center;gap:4px;color:" + C.ink + "}" +
    ".c-h{font-size:16.5px;line-height:1.3;font-weight:700;margin:8px 0 6px}" +
    ".c-s{margin:0;color:" + C.body + ";font-size:14px;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;cursor:pointer}.c-s.full{display:block}" +
    ".rep{margin-top:12px;background:" + C.surfaceAlt + ";border-radius:12px;padding:12px 14px}.rep-k{font-size:9.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:" + C.red + ";margin-top:4px}.rep p{margin:4px 0 8px;font-size:13.5px}.rep .q{font-style:italic}" +
    ".c-src{margin-top:auto;padding-top:12px;border-top:1px solid " + C.line + ";display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;font-size:11.5px;color:" + C.muteSoft + "}" +
    ".card .c-src{margin-top:14px}.cur{font-size:9px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:" + C.ink + ";background:" + C.surfaceAlt + ";padding:2px 7px;border-radius:6px}" +
    ".conf{font-size:9px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding:2px 7px;border-radius:6px;background:" + C.amberWash + ";color:" + C.amber + ";border:1px solid " + C.amberLine + "}" +
    ".c-act{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}" +
    ".btn-o,.btn-d{flex:1 1 auto;display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:10px;padding:9px 12px;font-size:10.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;text-decoration:none;min-height:40px}" +
    ".btn-o{border:1.5px solid " + C.red + ";background:#fff;color:" + C.red + "}.btn-d{border:1.5px solid " + C.ink + ";background:" + C.ink + ";color:#fff}" +
    ".more{display:block;margin:16px auto 0;border:1.5px solid " + C.ink + ";background:#fff;border-radius:999px;padding:10px 22px;font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase}" +
    ".trend{background:#fff;border:1.5px solid " + C.red + ";border-radius:16px;overflow:hidden;display:flex;flex-direction:column}" +
    ".trend-top{display:flex;gap:6px;flex-wrap:wrap;padding:16px 18px 0}.pill-red{display:inline-flex;align-items:center;gap:4px;background:" + C.red + ";color:#fff;border-radius:999px;padding:3px 9px;font-size:9px;font-weight:800;letter-spacing:.1em;text-transform:uppercase}" +
    ".pill-s{font-size:9px;font-weight:800;letter-spacing:.1em;padding:3px 8px;border-radius:999px;border:1px solid " + C.line + ";color:" + C.mute + "}" +
    ".trend h4{margin:10px 18px 6px;font-size:16px;line-height:1.3}.trend p{margin:0 18px 14px;font-size:13.5px;color:" + C.body + "}" +
    ".trend-f{margin-top:auto;background:" + C.red + ";color:#fff;display:flex;justify-content:space-between;padding:9px 18px;font-size:11.5px;font-weight:700}" +
    ".stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin:18px 0}.stat-card{background:#fff;border:1.5px solid " + C.ink + ";border-radius:16px;padding:16px 18px;box-shadow:4px 5px 0 rgba(25,25,25,.07)}" +
    ".stat-card .k{font-size:10.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:" + C.red + ";margin-bottom:10px}.stat-card .foot{font-size:11.5px;color:" + C.mute + ";margin-top:8px}" +
    ".bar{display:grid;grid-template-columns:190px 1fr 32px;align-items:center;gap:10px;width:100%;border:0;background:none;padding:5px 0;text-align:left;font-size:12.5px;color:" + C.ink + "}" +
    ".bar:hover .bl{text-decoration:underline}.bl{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bt{height:10px;background:" + C.surfaceAlt + ";border-radius:99px;overflow:hidden}.bt span{display:block;height:100%;background:" + C.ink + ";border-radius:99px}.bn{font-weight:800;text-align:right}" +
    ".empty{text-align:center;background:#fff;border:1.5px dashed " + C.ink + ";border-radius:16px;padding:36px 20px;margin:26px 0}.empty h3{font-family:'Prohibition','Montserrat',sans-serif;font-weight:400;font-size:26px;margin:0 0 6px;text-transform:uppercase}.empty p{color:" + C.mute + ";margin:0 0 14px}" +
    ".empty .btn-o,.empty .btn-d{flex:0 0 auto}" +
    ".foot-main{border-top:1.5px solid " + C.ink + ";margin:40px 0 0;padding:18px 0 40px;font-size:12.5px;color:" + C.body + "}.foot-main p{margin:0 0 6px}.muted{color:" + C.muteSoft + "}" +
    "@media (max-width:980px){.g3{grid-template-columns:repeat(2,minmax(0,1fr))}}" +
    "@media (max-width:680px){.wrap{padding:0 14px}.hdr-in{justify-content:center;padding:16px 14px}.logo{height:30px}.hdr-r{width:100%;justify-content:center}" +
    "h1{font-size:32px}.g3{grid-template-columns:1fr}.stats{grid-template-columns:1fr}.tabs{width:100%}.tab{flex:1;padding:10px 4px;font-size:11px}" +
    ".sticky-in{padding:8px 14px;gap:8px}.mode{width:100%}.mode button{flex:1;padding:8px 6px}.seg3 button{padding:7px 10px}.ib{width:30px;height:30px}.when{width:100%;justify-content:space-between;flex-wrap:nowrap;gap:6px}.plabel{min-width:0;font-size:11.5px;white-space:nowrap}.pl-l{display:none}.pl-s{display:inline}.nav{gap:4px}" +
    ".obi{padding:18px}.obi h2{font-size:22px}.bar{grid-template-columns:130px 1fr 28px}}" +
    "@media print{.sticky,.filters,.ctl,.bm,.c-act,.more{display:none!important}.app{background:#fff}.card{break-inside:avoid;box-shadow:none}}";

  // ---------------- boot ----------------
  var style = document.createElement('style'); style.textContent = CSS;
  var APP = document.createElement('div'); APP.className = 'app';
  MOUNT.innerHTML = '';
  (MOUNT.parentNode || MOUNT).insertBefore(style, MOUNT);
  MOUNT.appendChild(APP);
  APP.addEventListener('click', onClick);
  APP.addEventListener('input', onInput);
  render();
  track('Beta Loaded', { items: ITEMS.length });
})();
