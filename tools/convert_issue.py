#!/usr/bin/env python3
"""Turn a curated weekly _QA markdown file into the JSON shape build_v2.py reads, and prepend it.

Usage: python3 tools/convert_issue.py us|emea <file.md> [overrides.json]

- The "Competitive flags: internal only" section, curation metadata and QA notes are never read.
- Insights marked [REPEAT...] are dropped. [EXTENDED WINDOW] and [UPDATED] become tags.
- overrides.json: {"<headline prefix>": {"country": "US", "state": "NV", ...any insight field, "drop": true}},
  plus an optional "_issue" object merged into the issue. A prefix that matches nothing stops the run.
- Running it again for the same week replaces that week.
"""
import datetime, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SEG = {'HEALTH CLUBS': 'health-clubs', 'HOSPITALITY FITNESS': 'hospitality', 'MULTI-UNIT HOUSING': 'multi-unit',
       'CAMPUS RECREATION': 'campus-rec', 'SPORT SCIENCE / PERFORMANCE EDUCATION': 'campus-rec',
       'MILITARY / TACTICAL PERFORMANCE': 'military', 'PERFORMANCE / ATHLETICS': 'performance'}
VERT = {'health clubs': 'health-clubs', 'hospitality fitness': 'hospitality', 'multi-unit housing': 'multi-unit',
        'campus recreation': 'campus-rec', 'sport science / performance education': 'campus-rec',
        'military / tactical performance': 'military', 'performance / athletics': 'performance'}
COUNTRY = [('Northern Ireland', 'GB'), ('UK', 'GB'), ('Ireland', 'IE'), ('UAE', 'AE'), ('Saudi', 'SA'), ('Italy', 'IT'),
           ('Spain', 'ES'), ('Portugal', 'PT'), ('France', 'FR'), ('Germany', 'DE'), ('Austria', 'AT'),
           ('Switzerland', 'CH'), ('Netherlands', 'NL'), ('Belgium', 'BE'), ('Denmark', 'DK'), ('Sweden', 'SE'),
           ('Norway', 'NO'), ('Finland', 'FI'), ('Poland', 'PL')]


def field(block, name):
    m = re.search(r'^- (?:\*\*)?%s(?: \(([^)]*)\))?:(?:\*\*)? *(.+?)(?=^- |\Z)' % re.escape(name), block, re.M | re.S)
    m2 = m or re.search(r'^- \*\*%s \(([^)]*)\):\*\* *(.+?)(?=^- |\Z)' % re.escape(name), block, re.M | re.S)
    return (m2.group(1), ' '.join(m2.group(2).split())) if m2 else (None, None)


def convert(md, region):
    md = re.sub(r'\\([\[\]_*&#+~`>|.()\-!])', r'\1', md.replace('\r', ''))
    md = re.sub(r'[ \t]+\n', '\n', md)
    body = re.split(r'^COMPETITIVE FLAGS', md, flags=re.M)[0]
    a, z = re.search(r'Week of (\d{4}-\d\d-\d\d) to (\d{4}-\d\d-\d\d)', body).groups()
    a, z = datetime.date.fromisoformat(a), datetime.date.fromisoformat(z)
    year, week, _ = z.isocalendar()
    obi = re.search(r'^ONE BIG IDEA\n+\*\*(.+?)\*\*\n+(.+?)\n+---', body, re.M | re.S)
    issue = {'id': '%sw%d-%d' % ('emea-' if region == 'emea' else '', year, week),
             'issue': 'Issue №%d / %d' % (week, year),
             'weekRange': '%s %d – %s %d, %d' % (a.strftime('%B'), a.day, z.strftime('%B'), z.day, z.year),
             'weekShort': '%s %d–%s %d' % (a.strftime('%b'), a.day, z.strftime('%b'), z.day),
             'oneBigIdea': {'headline': obi.group(1).strip(), 'body': ' '.join(obi.group(2).split())},
             'trending': [], 'verticals': {}}
    trend = re.search(r'^TRENDING\n(.+?)\n---', body, re.M | re.S).group(1)
    for t in re.finditer(r'^\*\*\d+\. (.+?)\*\*\n(.+?)(?=^\*\*\d+\. |\Z)', trend, re.M | re.S):
        topic, block = t.group(1), t.group(2)
        weeks = re.findall(r'\d+', field(block, 'Weeks active')[1])
        verts = [VERT[v.strip().lower()] for v in field(block, 'Verticals involved')[1].split(',')]
        issue['trending'].append({'threadId': re.sub(r'[^a-z0-9]+', '-', topic.lower()).strip('-')[:60], 'topic': topic,
                                  'weeks': len(weeks), 'verticals': list(dict.fromkeys(verts)),
                                  'sourceCount': int(re.match(r'\d+', field(block, 'Source count')[1]).group()),
                                  'summary': field(block, 'Summary')[1]})
    heads = list(re.finditer(r'^(%s)$' % '|'.join(re.escape(s) for s in SEG), body, re.M))
    for i, h in enumerate(heads):
        part = body[h.end():heads[i + 1].start() if i + 1 < len(heads) else len(body)]
        for c in re.finditer(r'^\*\*(.+?)\*\*\n+(- .+?)(?=^\*\*|^---|\Z)', part, re.M | re.S):
            head, block = c.group(1), c.group(2)
            marks = re.findall(r'\[([^\]]+)\]', head)
            if any(k.startswith('REPEAT') for k in marks):
                continue
            place, context = field(block, 'Context')
            source = field(block, 'Source')[1]
            m = re.match(r'(.+?), (\d{4}-\d\d-\d\d), (https?://[^\s;]+)', source)
            tags = [x.strip(' `') for x in re.split(r'[,·]', field(block, 'Tags')[1])]
            tags += [k for k in marks if k in ('EXTENDED WINDOW', 'UPDATED')]
            country = next((cc for n, cc in COUNTRY if n in (place or '')), None) if region == 'emea' else None
            issue['verticals'].setdefault(SEG[h.group(1)], []).append({
                'headline': re.sub(r'\[[^\]]+\]\s*', '', head).strip().rstrip('.'), 'tags': tags, 'context': context,
                'implication': field(block, 'Competitive Implication')[1],
                'conversation': field(block, 'Rep Conversation Starter')[1].strip('"“”'),
                'source': m.group(1), 'sourceUrl': m.group(3), 'country': country, 'state': None})
    cards = [c for v in issue['verticals'].values() for c in v]
    missing = [c['headline'] for c in cards if not all((c['context'], c['implication'], c['conversation'], c['sourceUrl']))]
    if missing or len(cards) < 5 or not issue['trending']:
        sys.exit('CONVERT FAILED: %d insights, missing fields on %s' % (len(cards), missing))
    return issue


def main():
    region, path = sys.argv[1], sys.argv[2]
    over = json.load(open(sys.argv[3], encoding='utf-8')) if len(sys.argv) > 3 else {}
    issue = convert(open(path, encoding='utf-8').read(), region)
    issue.update(over.pop('_issue', {}))
    for prefix, change in over.items():
        hit = [(s, c) for s, v in issue['verticals'].items() for c in v if c['headline'].startswith(prefix)]
        if len(hit) != 1:
            sys.exit('CONVERT FAILED: override %r matched %d insights' % (prefix, len(hit)))
        seg, card = hit[0]
        if change.get('drop'):
            issue['verticals'][seg].remove(card)
        else:
            card.update(change)
    out = os.path.join(HERE, 'inputs', 'us_new_briefs.json' if region == 'us' else 'emea_briefs.json')
    data = json.load(open(out, encoding='utf-8'))
    data[region] = [issue] + [b for b in data[region] if b['id'] != issue['id']]
    data[region].sort(key=lambda b: int(b['id'].split('-')[-1]) + 100 * int(re.search(r'w(\d{4})', b['id']).group(1)), reverse=True)
    json.dump(data, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(issue['id'], {k: len(v) for k, v in issue['verticals'].items()}, 'trends', len(issue['trending']))
    for v in issue['verticals'].values():
        for c in v:
            print('  %s %s  %s' % (c['country'], c['state'], c['headline'][:90]))


if __name__ == '__main__':
    main()
