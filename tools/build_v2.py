#!/usr/bin/env python3
"""Build doi/v2/data.json for Market Intel Brief 2 (beta).

Inputs
  <extract_dir>/notes_*.jsonl        daily Intel notes extracted from the Drive Intel folder (one JSON per line)
  <extract_dir>/emea_briefs.json     curated EMEA weekly issues {"emea": [...]}
  <extract_dir>/us_new_briefs.json   curated US weekly issues newer than doi/us/data.json {"us": [...]}
  doi/us/data.json                   curated US issues already live (April to November 2026)

Rules
  - Nothing is inferred beyond what the source text states. State codes come from the note or from an
    explicit "City, State" mention in curated text. Unknown US location = National.
  - Items marked internal are held out of the public file (count reported in meta).
  - Duplicates merge on source URL, then on normalized headline within 10 days. Curated copy wins.

Usage: python3 tools/build_v2.py <extract_dir>
"""
import glob, json, os, re, sys, hashlib, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'inputs')
OUT = os.path.join(ROOT, 'doi', 'v2')

# ---------- geography ----------
US_REGION = {}
for r, sts in {
    'Northeast': 'CT ME MA NH RI VT NY NJ PA DE MD DC',
    'Southeast': 'VA WV KY TN NC SC GA FL AL MS AR LA',
    'Midwest': 'OH IN MI IL WI MN IA MO ND SD NE KS',
    'Southwest': 'AZ NM TX OK',
    'West': 'CO WY MT ID WA OR UT NV CA AK HI',
}.items():
    for s in sts.split():
        US_REGION[s] = r
STATE_NAMES = {
    'Alabama': 'AL', 'Alaska': 'AK', 'Arizona': 'AZ', 'Arkansas': 'AR', 'California': 'CA', 'Colorado': 'CO',
    'Connecticut': 'CT', 'Delaware': 'DE', 'Florida': 'FL', 'Georgia': 'GA', 'Hawaii': 'HI', 'Idaho': 'ID',
    'Illinois': 'IL', 'Indiana': 'IN', 'Iowa': 'IA', 'Kansas': 'KS', 'Kentucky': 'KY', 'Louisiana': 'LA',
    'Maine': 'ME', 'Maryland': 'MD', 'Massachusetts': 'MA', 'Michigan': 'MI', 'Minnesota': 'MN',
    'Mississippi': 'MS', 'Missouri': 'MO', 'Montana': 'MT', 'Nebraska': 'NE', 'Nevada': 'NV',
    'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC',
    'North Dakota': 'ND', 'Ohio': 'OH', 'Oklahoma': 'OK', 'Oregon': 'OR', 'Pennsylvania': 'PA',
    'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', 'Tennessee': 'TN', 'Texas': 'TX',
    'Utah': 'UT', 'Vermont': 'VT', 'Virginia': 'VA', 'Washington': 'WA', 'West Virginia': 'WV',
    'Wisconsin': 'WI', 'Wyoming': 'WY', 'D.C.': 'DC',
}
AP_ABBR = {'Ala.': 'AL', 'Ariz.': 'AZ', 'Ark.': 'AR', 'Calif.': 'CA', 'Colo.': 'CO', 'Conn.': 'CT', 'Del.': 'DE',
           'Fla.': 'FL', 'Ga.': 'GA', 'Ill.': 'IL', 'Ind.': 'IN', 'Kan.': 'KS', 'Ky.': 'KY', 'La.': 'LA', 'Md.': 'MD',
           'Mass.': 'MA', 'Mich.': 'MI', 'Minn.': 'MN', 'Miss.': 'MS', 'Mo.': 'MO', 'Mont.': 'MT', 'Neb.': 'NE',
           'Nev.': 'NV', 'N.H.': 'NH', 'N.J.': 'NJ', 'N.M.': 'NM', 'N.Y.': 'NY', 'N.C.': 'NC', 'N.D.': 'ND',
           'Okla.': 'OK', 'Ore.': 'OR', 'Pa.': 'PA', 'R.I.': 'RI', 'S.C.': 'SC', 'S.D.': 'SD', 'Tenn.': 'TN',
           'Vt.': 'VT', 'Va.': 'VA', 'Wash.': 'WA', 'W.Va.': 'WV', 'Wis.': 'WI', 'Wyo.': 'WY'}
CITY_STATE = re.compile(r"\b([A-Z][a-zA-Z.'\-]+(?: [A-Z][a-zA-Z.'\-]+){0,2}), (" + '|'.join(
    re.escape(k) for k in sorted(list(STATE_NAMES) + list(AP_ABBR), key=len, reverse=True)) + r")(?![a-z])")
CA_PROV = {'ON', 'QC', 'BC', 'AB', 'MB', 'SK', 'NS', 'NB', 'NL', 'PE', 'YT', 'NT', 'NU'}
DACH = {'DE', 'AT', 'CH'}
EMEA = DACH | set('GB IE FR ES PT IT NL BE LU DK SE NO FI IS PL CZ SK HU RO BG GR HR SI RS TR CY MT EE LV LT UA '
                  'AE SA QA KW BH OM IL EG ZA NG KE MA JO LB EU'.split())
APAC = set('AU NZ JP CN HK TW KR SG MY TH VN ID PH IN'.split())
NAMER = {'US', 'CA', 'MX'}
COUNTRY_NAMES = {'GB': 'United Kingdom', 'DE': 'Germany', 'AT': 'Austria', 'CH': 'Switzerland', 'FR': 'France',
                 'ES': 'Spain', 'IT': 'Italy', 'NL': 'Netherlands', 'IE': 'Ireland', 'AU': 'Australia',
                 'NZ': 'New Zealand', 'JP': 'Japan', 'SA': 'Saudi Arabia', 'AE': 'UAE', 'CA': 'Canada',
                 'SE': 'Sweden', 'DK': 'Denmark', 'NO': 'Norway', 'PL': 'Poland', 'BE': 'Belgium', 'IN': 'India',
                 'SG': 'Singapore', 'CN': 'China', 'KR': 'South Korea', 'MX': 'Mexico', 'PT': 'Portugal', 'FI': 'Finland'}
FOREIGN_HINTS = [('CA', r'\b(Canada|Canadian|Toronto|Ontario|Vancouver|Montreal|Calgary|Alberta|Quebec)\b'),
                 ('JP', r'\b(Japan|Tokyo|Yokosuka)\b'), ('GB', r'\b(London|United Kingdom|U\.K\.|England|Scotland)\b'),
                 ('AU', r'\b(Australia|Sydney|Melbourne)\b'), ('SA', r'\bSaudi\b'), ('AE', r'\b(Dubai|UAE|Abu Dhabi)\b')]


def regions_for(cc):
    if not cc or cc == 'GLOBAL':
        return ['global']
    if cc in DACH:
        return ['emea', 'dach']
    if cc in EMEA:
        return ['emea']
    if cc in APAC:
        return ['apac']
    if cc in NAMER:
        return ['namer']
    return ['global']


def norm(s):
    return re.sub(r'[^a-z0-9 ]', '', (s or '').lower()).strip()


# Internal bot names never reach the public file.
BOT = [(r'\bA Saliba (?:log )?note\b', 'An LF/HS daily note'), (r'\ba Saliba (?:log )?note\b', 'an LF/HS daily note'),
       (r'\bSaliba notes\b', 'LF/HS daily notes'), (r'\b([Aa]) Saliba sweep\b', r'\1 daily sweep'),
       (r'\bthe Saliba bot\b', 'an internal feed'), (r'\bSaliba outbox\b', 'LF/HS daily notes'),
       (r'\bSaliba log\b', 'LF/HS daily log'), (r'\bSaliba\b', 'LF/HS daily notes')]


def scrub(o):
    if isinstance(o, str):
        for pat, new in BOT:
            o = re.sub(pat, new, o)
        return o
    if isinstance(o, dict):
        return {k: scrub(v) for k, v in o.items()}
    return [scrub(v) for v in o] if isinstance(o, list) else o


def clean(s):
    if s is None:
        return None
    s = str(s).replace('—', ', ').replace(' , ', ', ').replace(',,', ',').strip()
    return s or None


def good_url(u):
    if not u or not isinstance(u, str):
        return None
    u = u.strip()
    if not u.startswith('http') or 'drive.google.com' in u or 'docs.google.com' in u:
        return None
    return u


MONTHS = {m: i + 1 for i, m in enumerate(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
                                          'September', 'October', 'November', 'December'])}


def end_date(week_range):
    m = re.search(r'([A-Z][a-z]+) (\d{1,2}), (\d{4})\s*$', week_range or '')
    if not m:
        return None
    return '%s-%02d-%02d' % (m.group(3), MONTHS[m.group(1)], int(m.group(2)))


def first_sentence(t):
    m = re.match(r'(.+?[.!?])(\s|$)', t or '')
    return (m.group(1) if m else t or '').strip()


# Owner rule, Dec. 28, 2026: news on these brands is public. An internal tag on a note never holds it back
# when the note has a public source link.
PUBLIC_BRANDS = re.compile(r'dimension (?:6|six)|(?:nike|jordan) strength|precor|peloton', re.I)

# ---------- load daily notes ----------
items, held_internal, skipped = [], 0, 0
for path in sorted(glob.glob(os.path.join(EXT, 'notes_*.jsonl'))):
    for line in open(path, encoding='utf-8'):
        line = line.strip()
        if not line:
            continue
        try:
            n = json.loads(line)
        except Exception:
            skipped += 1
            continue
        tagged = str(n.get('internal')).lower() in ('yes', 'true')
        if tagged and not (PUBLIC_BRANDS.search(line) and good_url(n.get('sourceUrl'))):
            held_internal += 1
            continue
        cc = (n.get('country') or '').upper() or None
        st = (n.get('state') or '').upper() or None
        if st and cc in (None, 'US') and st in US_REGION:
            cc = 'US'
        if st and st in CA_PROV:
            cc = 'CA'
        it = {
            'id': n.get('id'), 'date': n.get('date'), 'kind': 'comp' if n.get('kind') == 'comp' else 'intel',
            'competitor': clean(n.get('competitor')) if n.get('kind') == 'comp' else None,
            'company': clean(n.get('company')), 'headline': clean(n.get('headline')), 'summary': clean(n.get('summary')),
            'soWhat': clean(n.get('soWhat')), 'talkTrack': clean(n.get('talkTrack')),
            'segment': n.get('segment') if n.get('segment') in ('health-clubs', 'hospitality', 'multi-unit', 'performance', 'campus-rec', 'military', 'industry', 'private-clubs') else 'industry',
            'signal': n.get('signal') or 'trend', 'priority': n.get('priority') if n.get('priority') in ('flag', 'watch', 'info') else 'info',
            'country': cc, 'state': st if (cc in ('US', 'CA')) else None, 'city': clean(n.get('city')),
            'sourceName': clean(n.get('sourceName')), 'sourceUrl': good_url(n.get('sourceUrl')),
            'confidence': (n.get('confidence') or 'medium').lower(), 'tags': [t.upper() for t in (n.get('tags') or [])][:3],
            'origin': 'daily',
        }
        if not it['sourceUrl'] and it['confidence'] == 'high' and it['signal'] != 'promo':
            it['confidence'] = 'medium'
        if it['id'] and it['date'] and it['headline']:
            items.append(it)

# ---------- load curated issues ----------
issues, curated = [], []


def curated_geo(text, default_cc):
    m = CITY_STATE.search(text or '')
    if m:
        st = STATE_NAMES.get(m.group(2)) or AP_ABBR.get(m.group(2))
        return 'US', st, m.group(1).split(',')[0]
    if default_cc == 'US':
        for cc, pat in FOREIGN_HINTS:
            if re.search(pat, text or ''):
                return cc, None, None
    return default_cc, None, None


def add_issue(b, region):
    ed = end_date(b.get('weekRange'))
    if not ed:
        return
    issues.append({'id': b['id'], 'region': region, 'issue': b.get('issue'), 'weekRange': b.get('weekRange'),
                   'endDate': ed, 'oneBigIdea': b.get('oneBigIdea') or {}, 'trending': b.get('trending') or []})
    default_cc = 'US' if region == 'us' else None
    for seg, cards in (b.get('verticals') or {}).items():
        for i, c in enumerate(cards):
            text = ' '.join([c.get('headline') or '', c.get('context') or ''])
            cc = (c.get('country') or '').upper() or None
            st = (c.get('state') or '').upper() or None
            city = None
            if not cc and not st:
                cc, st, city = curated_geo(text, default_cc)
            if region == 'emea' and not cc:
                cc = 'GLOBAL'
            curated.append({
                'id': 'c-%s-%s-%d' % (b['id'], seg, i), 'date': ed, 'kind': 'intel', 'competitor': None,
                'company': None, 'headline': clean(c.get('headline')), 'summary': clean(c.get('context')),
                'soWhat': clean(c.get('implication')), 'talkTrack': clean(c.get('conversation')), 'segment': seg,
                'signal': 'trend', 'priority': 'info', 'country': cc, 'state': st if cc in ('US', 'CA') else None,
                'city': city, 'sourceName': clean(c.get('source')), 'sourceUrl': good_url(c.get('sourceUrl')),
                'confidence': 'high', 'tags': [t.upper() for t in (c.get('tags') or [])][:3], 'origin': 'curated',
                'issue': b.get('issue'),
            })
    for i, f in enumerate(b.get('flags') or []):
        note = f.get('note') or ''
        urls = re.findall(r'https?://[^\s\)\],;]+', note)
        note = re.sub(r'\[Sources?:[^\]]*\]', '', note)
        note = re.sub(r'\(?\s*https?://[^\s\)\]]+\s*\)?', '', note)
        note = re.sub(r'\s{2,}', ' ', note).replace(' .', '.').replace(' ,', ',').strip()
        parts = re.split(r'\s*Counter-position:\s*', note, maxsplit=1)
        head = first_sentence(parts[0])
        curated.append({
            'id': 'f-%s-%d' % (b['id'], i), 'date': ed, 'kind': 'comp', 'competitor': clean(f.get('competitor')),
            'company': clean(f.get('competitor')), 'headline': clean(head), 'summary': clean(parts[0][len(head):].strip()) or None,
            'soWhat': clean(parts[1]) if len(parts) > 1 else None, 'talkTrack': None, 'segment': 'industry',
            'signal': 'trend', 'priority': 'flag' if (f.get('priority') or '').lower() == 'high' else 'watch',
            'country': 'US' if region == 'us' else 'GLOBAL', 'state': None, 'city': None,
            'sourceName': 'Curated competitive flag', 'sourceUrl': good_url(urls[0].rstrip('.')) if urls else None, 'confidence': 'high', 'tags': [],
            'origin': 'curated', 'issue': b.get('issue'),
        })


live = json.load(open(os.path.join(ROOT, 'doi', 'us', 'data.json')))
us_briefs = list(live['briefs']['us'])
if live.get('septUpdate'):
    us_briefs.append(live['septUpdate'])
p = os.path.join(EXT, 'us_new_briefs.json')
if os.path.exists(p):
    known = {b['id'] for b in us_briefs}
    us_briefs = [b for b in json.load(open(p)).get('us', []) if b['id'] not in known] + us_briefs
for b in us_briefs:
    add_issue(b, 'us')
p = os.path.join(EXT, 'emea_briefs.json')
if os.path.exists(p):
    for b in json.load(open(p)).get('emea', []):
        add_issue(b, 'emea')

# ---------- dedupe (curated wins, then higher confidence, then earliest date) ----------
pool = curated + items
rank_conf = {'high': 0, 'medium': 1, 'low': 2}
pool.sort(key=lambda x: (0 if x['origin'] == 'curated' else 1, rank_conf.get(x['confidence'], 3), x['date']))
by_url, by_head, out, merged = {}, {}, [], 0


def days(a, b):
    return abs((datetime.date.fromisoformat(a) - datetime.date.fromisoformat(b)).days)


for it in pool:
    u = it['sourceUrl']
    key = re.sub(r'[?#].*$', '', u).rstrip('/').lower() if u else ''
    path = re.sub(r'^https?://[^/]+', '', key).strip('/')
    if key and '?' in u and re.search(r'\.(cfm|php|aspx?)$', path):
        key = u.split('#')[0].lower()  # story id lives in the query, e.g. news.cfm?codeid=
    elif key and (not path or re.search(r'(^|[-/])(news|blog|press)$', path)):
        key = ''  # home or news index pages are shared by many stories, so never merge on them
    if key:
        if key in by_url and days(by_url[key]['date'], it['date']) <= 45:
            keep = by_url[key]
            for f in ('state', 'city', 'company', 'competitor'):
                if not keep.get(f) and it.get(f):
                    keep[f] = it[f]
            merged += 1
            continue
        by_url[key] = it
    h = norm(it['headline'])[:70]
    if h in by_head and days(by_head[h]['date'], it['date']) <= 10:
        merged += 1
        continue
    by_head[h] = it
    out.append(it)

# ---------- private clubs lane (hand-curated from the Drive private clubs research, see tools/private_clubs.json) ----------
PC = json.load(open(os.path.join(ROOT, 'tools', 'private_clubs.json'), encoding='utf-8'))
for it in PC['items']:
    it = dict(it, kind='intel', origin='curated', segment='private-clubs')
    it.setdefault('state', None); it.setdefault('city', None)
    out.append(it)
lanes = [PC['lane']]

# ---------- competitor names: one canonical label per company ----------
def canon_comp(name):
    if not name:
        return None
    n = name.lower()
    if any(sep in name for sep in (' / ', ' and ', ',')) and not n.startswith(('precor', 'vision', 'egym and ifit', 'core health')):
        return 'Multiple competitors'
    if 'roster' in n or ' at ' in n:
        return 'Multiple competitors'
    for key, label in (('precor', 'Precor (Peloton)'), ('peloton', 'Precor (Peloton)'), ('matrix', 'Matrix (Johnson Health Tech)'),
                       ('johnson health', 'Matrix (Johnson Health Tech)'), ('vision fitness', 'Matrix (Johnson Health Tech)'),
                       ('bowflex', 'Matrix (Johnson Health Tech)'), ('egym', 'EGYM'), ('rogue', 'Rogue'), ('technogym', 'Technogym'),
                       ('nautilus', 'Core Health & Fitness'), ('star trac', 'Core Health & Fitness'), ('stairmaster', 'Core Health & Fitness'),
                       ('wexer', 'Core Health & Fitness'), ('core health', 'Core Health & Fitness'), ('freemotion', 'iFIT / Freemotion'),
                       ('ifit', 'iFIT / Freemotion'), ('nike', 'Nike Strength'), ('sorinex', 'Sorinex'), ('eleiko', 'Eleiko'),
                       ('keiser', 'Keiser'), ('assault', 'Assault Fitness'), ('power lift', 'Power Lift')):
        if key in n:
            return label
    return name


OPERATORS = {'virgin active', 'eos fitness', 'crunch fitness', 'planet fitness', 'life time', 'equinox', 'puregym', 'basic-fit'}
for it in out:
    if it['kind'] == 'comp':
        it['competitor'] = canon_comp(it.get('competitor') or it.get('company')) or 'Other'
        if it['competitor'].lower() in OPERATORS:  # an operator flag, not an equipment rival
            it['kind'], it['company'] = 'intel', it['competitor']
            it.pop('competitor')
            if it['segment'] == 'industry':
                it['segment'] = 'health-clubs'

# ---------- finalize ----------
for it in out:
    it['regions'] = regions_for(it['country'])
    if it['country'] == 'US':
        it['usRegion'] = US_REGION.get(it['state'] or '', 'National')
    elif it['country'] in (None, 'GLOBAL'):
        it['usRegion'] = 'National'
    if it['country'] in COUNTRY_NAMES:
        it['countryName'] = COUNTRY_NAMES[it['country']]
    for k in [k for k, v in it.items() if v is None or v == []]:
        del it[k]
out.sort(key=lambda x: x['date'], reverse=True)

daily = [i for i in out if i['origin'] == 'daily']
first_daily = min(i['date'] for i in daily) if daily else ''
last_daily = max(i['date'] for i in daily) if daily else ''


def ap(d):
    dt = datetime.date.fromisoformat(d)
    m = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'][dt.month - 1]
    return '%s %d, %d' % (m, dt.day, dt.year)


emea_weeks = [int(i['id'].split('-')[-1]) for i in issues if i['region'] == 'emea']
meta = {
    'built': ap(datetime.date.today().isoformat()),
    'sources': 'Daily LF/HS Intel notes and competitor digests from %s to %s, curated US issues (April to December 2026) and curated EMEA issues (Weeks %d to %d).' % (ap(first_daily), ap(last_daily), min(emea_weeks), max(emea_weeks)) if daily else '',
    'method': '%d items after merging %d duplicates. %d internal-only %s held out of this beta. Locations come only from the source text; US stories with no stated state sit under National.' % (len(out), merged, held_internal, 'item is' if held_internal == 1 else 'items are'),
    'counts': {'items': len(out), 'daily': len(daily), 'curated': len(out) - len(daily), 'merged': merged, 'internalHeld': held_internal, 'badLines': skipped},
}
SUM = json.load(open(os.path.join(ROOT, 'tools', 'summaries.json'), encoding='utf-8'))['summaries']
for sm in SUM:
    assert sm['scope'] in ('week', 'month') and sm['region'] in ('us', 'emea') and sm['oneBigIdea']['headline'], sm['id']
    assert '\u2014' not in json.dumps(sm, ensure_ascii=False) and 'nternal only' not in json.dumps(sm), sm['id']
data = {'meta': meta, 'items': out, 'issues': sorted(issues, key=lambda x: x['endDate'], reverse=True), 'lanes': lanes, 'summaries': SUM}
data = scrub(data)
os.makedirs(OUT, exist_ok=True)
raw = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
open(os.path.join(OUT, 'data.json'), 'w', encoding='utf-8').write(raw)
v = hashlib.sha1(raw.encode('utf-8') + open(os.path.join(OUT, 'app.js'), 'rb').read()).hexdigest()[:12]
json.dump({'v': v, 'newest': last_daily, 'asOf': ap(last_daily) if last_daily else '', 'react': [], 'headLinks': []},
          open(os.path.join(OUT, 'version.json'), 'w'))
print(json.dumps(meta['counts']), 'issues', len(issues), 'bytes', len(raw))
