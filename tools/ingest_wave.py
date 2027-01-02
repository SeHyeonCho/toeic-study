#!/usr/bin/env python3
"""Record a check wave and apply its patches.

usage: ingest_wave.py <wave name> [--apply]
Reads src/verify/waves/<wave>-hashes.json (hashes of the content the checkers saw) and every
report src/verify/waves/<wave>-*.json. Each item a report covered gets a check record on the
snapshot hash: ok unless the report has an "error" for it, with the checker's blind answers
and dictionary page. With --apply, patches are then written into the source files; an item
whose content changes no longer matches its checks and needs a new one.
Vocabulary reports name their words in src/verify/waves/<wave>-vocab-N.txt (r2-vN) or cover
whole files; question reports cover every item in their "files"."""
import json, glob, sys, os
sys.path.insert(0, '/mnt/project-files/toeic/tools')
from verify import *

wave = sys.argv[1]; apply = '--apply' in sys.argv
W = S + '/verify/waves/'
snap = json.load(open(W + wave + '-hashes.json'))
recs = json.load(open(REC)) if os.path.exists(REC) else {}
patches = []
for f in sorted(glob.glob(W + wave + '-*.json')):
    if f.endswith('-hashes.json'): continue
    d = json.load(open(f)); by = d['by']
    m = __import__('re').match(r'r2-v(\d)$', by)
    if d.get('ids'):
        ids = d['ids']
    elif m:
        ids = open(W + f'{wave}-vocab-{m.group(1)}.txt').read().split()
    else:
        fs = [os.path.basename(x) for x in d.get('files', [])]
        ids = [i for i, s in snap.items() if s['file'] in fs]
    nc = set(d.get('not_checked', []))
    err = {p['id'].split('#')[0] for p in d.get('problems', []) if p['sev'] == 'error'}
    ans = d.get('answers', {})
    dic = d.get('dict', {})
    for i in ids:
        if i in nc or i not in snap: continue
        s = snap[i]
        c = {'by': by, 'wave': wave, 'h': s['h'], 'ok': i not in err,
             'how': 'dictionary + field review' if s['kind'] == 'v' else ('formula + blind solve' if s['kind'] == 'g' else 'blind solve')}
        if s['keys']: c['answers'] = {q: ans.get(q) for q in s['keys']}
        if s['kind'] == 'g': c['answers_g'] = {q: a for q, a in ans.items() if q.split('#')[0] == i}
        if i in dic: c['dict'] = dic[i]
        r = recs.setdefault(i, {'legacy': False, 'checks': []})
        r['checks'] = [x for x in r['checks'] if not (x.get('by') == by and x.get('wave') == wave)] + [c]
    for p in d.get('problems', []):
        if p.get('patch'): patches.append((by, p))
json.dump(recs, open(REC, 'w'), ensure_ascii=False, indent=1)
print('recorded', wave, 'patches', len(patches))

if apply:
    files = sorted(set(s['file'] for s in snap.values()))
    data = {f: load(f) for f in files}
    where = {}
    for f, d in data.items():
        conts = [d] if isinstance(d, list) else list(d.values())
        for cont in conts:
            for k, it in enumerate(cont): where[it['id']] = (f, cont, k)
    changed = set()
    for by, p in patches:
        pt = p['patch']
        if 'item' in pt:
            iid = pt['item']['id']; f, cont, k = where[iid]; cont[k] = pt['item']
        else:
            iid = p['id']; f, cont, k = where[iid]
            for key, v in pt.items():
                assert key not in ('id', 'day', 'w'); cont[k][key] = v
        changed.add(f); print('  patched', iid, 'from', by)
    for f in changed: json.dump(data[f], open(os.path.join(S, f), 'w'), ensure_ascii=False, indent=1)
