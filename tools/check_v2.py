#!/usr/bin/env python3
"""Check pass for doi/v2/data.json. Run after build_v2.py and before any commit.
Usage: python3 tools/check_v2.py [previous_data.json]
Exits 1 with a reason on any failure, so a scheduled run stops before publishing."""
import json, os, re, sys, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = json.load(open(os.path.join(ROOT, 'doi/v2/data.json'), encoding='utf-8'))
fail = []
items = d['items']
ids = [i['id'] for i in items]
if len(ids) != len(set(ids)):
    fail.append('duplicate item ids')
SEG = {'health-clubs', 'private-clubs', 'hospitality', 'multi-unit', 'performance', 'campus-rec', 'military', 'industry'}
for i in items:
    if i.get('internal'):
        fail.append('internal item published: %s' % i['id'])
    if i.get('segment') not in SEG:
        fail.append('bad segment %r on %s' % (i.get('segment'), i['id']))
    if not i.get('headline') or not i.get('date'):
        fail.append('missing headline or date on %s' % i['id'])
    if i.get('origin') == 'daily' and ('\u2014' in json.dumps(i, ensure_ascii=False)):
        fail.append('em dash in %s' % i['id'])
    if i.get('kind') == 'intel' and i.get('origin') == 'daily' and not i.get('sourceUrl'):
        fail.append('intel item without a source link: %s' % i['id'])
blob = json.dumps(d, ensure_ascii=False)
if 'nternal only' in json.dumps(d.get('summaries', [])):
    fail.append('internal-only text in a summary')
if re.search(r'\bsaliba\b', blob, re.I):
    fail.append('internal bot name in the public file')
if re.search(r'sportswear-branded|division six', blob, re.I):
    fail.append('Nike Strength or Dimension 6 described without its name')
# previous build: never lose items silently
prev_path = sys.argv[1] if len(sys.argv) > 1 else None
if not prev_path:
    try:
        prev = json.loads(subprocess.check_output(['git', 'show', 'origin/main:doi/v2/data.json'], cwd=ROOT))
    except Exception:
        prev = None
else:
    prev = json.load(open(prev_path, encoding='utf-8'))
if prev:
    lost = {i['id'] for i in prev['items']} - set(ids)
    if len(lost) > max(3, len(prev['items']) // 100):
        fail.append('%d items dropped versus the previous build' % len(lost))
    if max(i['date'] for i in items) < max(i['date'] for i in prev['items']):
        fail.append('newest date went backward')
if fail:
    print('CHECK FAILED'); [print(' -', f) for f in fail[:40]]; sys.exit(1)
print('CHECK PASSED: %d items, newest %s, %d summaries' % (len(items), max(i['date'] for i in items), len(d.get('summaries', []))))
