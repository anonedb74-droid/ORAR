import json, subprocess, os, random, sys, collections
sys.path.insert(0,'/tmp/w'); import ev as E
S=E.S; loc={c['id']:c['locatie'] for c in S['clase']}
def scor(o):
    r,err,lib=E.ev(o); ch=0
    for c in S['orar']:
        for z in S['orar'][c]:
            for h in set(S['orar'][c][z])|set(o[c][z]):
                a=S['orar'][c][z].get(h); b=o[c][z].get(h)
                if a and a.get('rem'): continue
                if json.dumps(a,sort_keys=True)!=json.dumps(b,sort_keys=True): ch+=1
    t=sum(v[0] for v in r.values()); w=sum(v[1] for v in r.values())
    ok=not err and all(len(v)>=3 for v in lib.values())
    return 12*t+w+0.1*ch, t, w, ch, ok
best=sys.argv[1]; bo=json.load(open(best)); bs=scor(bo); print('start',bs,flush=True)
random.seed(int(sys.argv[3]))
for it in range(int(sys.argv[2])):
    r,_,_=E.ev(bo); per=E.lec(bo)
    bad=[(p,z) for p,dd in per.items() for z,L in dd.items() if len({l for _,l,_,_ in L if l!='Ghilea'})>1]
    random.shuffle(bad); cls=[]
    for p,z in bad:
        for h,l,c,_ in per[p][z]:
            if c!='G' and c not in cls: cls.append(c)
        if len(cls)>=7: break
    cls=cls[:8]
    env=dict(os.environ,INP=best,FREE=",".join(cls),PYTHONHASHSEED=str(it))
    subprocess.run(['python3','run.py','200','0.1','lns','scr'],env=env,capture_output=True,timeout=400)
    try: n=json.load(open('nou_lns.json'))
    except Exception: continue
    s=scor(n); print(it,cls,s,flush=True)
    if s[4] and s[0]<bs[0]-0.01:
        bo,bs=n,s; best='/tmp/w/lns_best.json'; json.dump(n,open(best,'w'),ensure_ascii=False)
print('final',bs)
