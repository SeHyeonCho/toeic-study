#!/usr/bin/env python3
"""Bundle src/*.json into app/data/*.json for the TOEIC app.

Only files listed under "ship" in src/verify/manifest.json go into the app, and the build stops if any item in
them has no passing check on its current content (see tools/verify.py). New content needs two independent checks."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
S = os.path.join(HERE, 'src'); D = os.path.join(HERE, 'app/data')
sys.path.insert(0, os.path.join(HERE, 'tools'))
import verify

ship = json.load(open(os.path.join(S, 'verify/manifest.json')))['ship']
probs, st = verify.check(ship, json.load(open(os.path.join(S, 'verify/records.json'))))
if probs:
    print('build stopped: %d item(s) fail the content check' % len(probs))
    for p in probs[:40]: print('  ' + p)
    sys.exit(1)
print('checked', st)

L = lambda f: json.load(open(os.path.join(S, f)))
has = lambda pre: sorted(f for f in ship if f.startswith(pre))
def dump(name, obj):
    json.dump(obj, open(os.path.join(D, name), 'w'), ensure_ascii=False, separators=(',', ':'))
def cat(files):
    out = []
    for f in files: out += L(f)
    return out

# Words sort by Day, so new Days (41~) only add sets after the old ones and old sets keep their words.
v = cat(has('vocab-'))
v.sort(key=lambda x: (x['day'], x['w'].lower()))
for x in v: x['id'] = 'v:' + x['id']
dump('vocab.json', v)
p5 = cat(has('p5-')); dump('p5.json', p5)
dump('p6.json', cat(['p6.json'] + has('p6-')))
dump('p7.json', cat(['p7.json'] + has('p7-')))
lc = {'p%d' % n: cat(sorted(f for f in ship if f == 'lc%d.json' % n or f.startswith('lc%d-' % n))) for n in (1, 2, 3, 4)}
dump('lc.json', lc)
dump('cf.json', L('confusable.json'))
if 'grammar.json' in ship: dump('grammar.json', L('grammar.json'))
for m in ('mock1', 'mock2'):
    o = {}; o.update(L(m + '-lc.json')); o.update(L(m + '-p56.json')); o.update(L(m + '-p7.json'))
    dump(m + '.json', o)
ids = [x['id'] for x in v] + [u['id'] for f in ('p5', 'p6', 'p7') for u in json.load(open(os.path.join(D, f + '.json')))]
ids += [u['id'] for k in lc for u in lc[k]]
assert len(ids) == len(set(ids)), 'duplicate ids'
print('ok words', len(v), 'days', max(x['day'] for x in v), 'p5', len(p5), 'lc', {k: len(x) for k, x in lc.items()})
