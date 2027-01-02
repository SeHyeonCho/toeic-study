#!/usr/bin/env python3
"""Check records for every item that goes into the app.

Every word, confusable pair, question (or passage) and grammar topic has a record in
src/verify/records.json: the hash of the content that was checked, and each check
(who, how, the blind answers for questions, the dictionary page for words).
build.py refuses to build when an item that ships has no record, when it changed after
its check, when a blind answer differs from the current key, or when it has fewer
independent checks than it needs (existing items 1, items added from 2027-01-02 on 2).
"""
import json, glob, os, hashlib

S = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src')
REC = S + '/verify/records.json'
MANIFEST = S + '/verify/manifest.json'
NEW_SINCE = '2027-01-02'


def h(obj):
    return hashlib.sha1(json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()).hexdigest()[:16]


def load(f, base=S):
    return json.load(open(os.path.join(base, f)))


def keys_of(kind, it):
    """qid -> answer key, for question items."""
    if kind == 'cf':
        return {it['id'] + '#%d' % (j + 1): q['ans'] for j, q in enumerate(it['qs'])}
    if kind in ('p5', 'l2'):
        return {it['id']: it['a']}
    if kind == 'l1':
        return {it['id']: it['a']}
    if 'qs' in it:
        return {it['id'] + '#%d' % (j + 1): q['a'] for j, q in enumerate(it['qs'])}
    return {}


def kind_of(f, sub=None):
    b = os.path.basename(f)
    if b.startswith('vocab-'): return 'v'
    if b == 'confusable.json': return 'cf'
    if b == 'grammar.json': return 'g'
    if b.startswith('p5-'): return 'p5'
    if b == 'p6.json' or b.startswith('p6-'): return 'p6'
    if b == 'p7.json' or b.startswith('p7-'): return 'p7'
    if b.startswith('lc'): return 'l' + b[2]
    if b.startswith('mock'):
        return {'p1': 'l1', 'p2': 'l2', 'p3': 'l3', 'p4': 'l4', 'p5': 'p5', 'p6': 'p6', 'p7': 'p7'}[sub]
    raise ValueError(f)


def items(files, base=S):
    """yield (file, kind, id, item) for the given source files."""
    for f in files:
        d = load(f, base)
        if isinstance(d, list):
            k = kind_of(f)
            for it in d: yield f, k, it['id'], it
        else:
            for sub, l in d.items():
                k = kind_of(f, sub)
                for it in l: yield f, k, it['id'], it


def snapshot(files, base=S):
    return {i: {'h': h(it), 'kind': k, 'keys': keys_of(k, it), 'file': f} for f, k, i, it in items(files, base)}


def check(files, records, strict_new=True):
    """return (problems, stats) for the files that ship."""
    probs, st = [], {'items': 0, 'checks_ok': 0, 'dict_done': 0, 'dict_pending': 0}
    for f, k, i, it in items(files):
        st['items'] += 1
        r = records.get(i)
        if not r: probs.append(f'{i}: no check record'); continue
        cur = h(it)
        good = [c for c in r.get('checks', []) if c.get('h') == cur and c.get('ok')]
        need = 1 if r.get('legacy') else 2
        if k != 'v' and k != 'g':
            keys = keys_of(k, it)
            for c in good:
                ans = c.get('answers') or {}
                bad = [q for q, a in keys.items() if ans.get(q) != a]
                if bad: probs.append(f'{i}: blind answer differs from the key at {bad} ({c.get("by")})')
        if len({c.get('by') for c in good}) < need:
            probs.append(f'{i}: {len(good)} valid check(s) on the current content, needs {need} independent')
            continue
        st['checks_ok'] += 1
        if k == 'v':
            if any(c.get('dict') for c in r.get('checks', []) if c.get('h') == cur or c.get('dict_any')):
                st['dict_done'] += 1
            elif r.get('legacy'):
                st['dict_pending'] += 1
            else:
                probs.append(f'{i}: new word without a dictionary check')
    return probs, st
