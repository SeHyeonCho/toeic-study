#!/usr/bin/env python3
"""Bundle src/*.json into app/data/*.json for the TOEIC app."""
import json, glob, os
S='/mnt/project-files/toeic/src'; D='/mnt/project-files/toeic/app/data'
L=lambda f: json.load(open(os.path.join(S,f)))
def dump(name,obj):
    json.dump(obj,open(os.path.join(D,name),'w'),ensure_ascii=False,separators=(',',':'))
v=[]
for f in sorted(glob.glob(S+'/vocab-*.json')): v+=json.load(open(f))
v.sort(key=lambda x:(x['day'],x['w'].lower()))
for x in v: x['id']='v:'+x['id']
dump('vocab.json',v)
dump('p5.json',L('p5-00.json')+L('p5-01.json')+L('p5-02.json'))
dump('p6.json',L('p6.json')); dump('p7.json',L('p7.json'))
dump('lc.json',{'p1':L('lc1.json'),'p2':L('lc2.json'),'p3':L('lc3.json'),'p4':L('lc4.json')})
dump('cf.json',L('confusable.json'))
for m in ('mock1','mock2'):
    o={}; o.update(L(m+'-lc.json')); o.update(L(m+'-p56.json')); o.update(L(m+'-p7.json'))
    dump(m+'.json',o)
print('ok',len(v))
