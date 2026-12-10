import json, collections, sys
S=json.load(open('/tmp/w/state.json')); GH=json.load(open('/tmp/w/ghilea.json'))
loc={c['id']:c['locatie'] for c in S['clase']}; clop=S['clopot']
REM=['Gheorghiescu Dorin','Salabina Magdalena','Teoanu Anamaria','Ciocan Ramona Mariana','Oprita Elena','Gradinaru Violeta']
mn=lambda t:int(t[:2])*60+int(t[3:5])
def tm(l,z,h):
    if l=='Ghilea': s=8*60+(h-1)*60; return s,s+50
    t=clop[l][z][str(h)]; return mn(t[:5]),mn(t[6:])
def lec(o):
    per=collections.defaultdict(lambda: collections.defaultdict(list))
    for c,zz in o.items():
        for z,hh in zz.items():
            for h,x in hh.items():
                for p in (x.get('prof') or []): per[p['p']][z].append((int(h),loc[c],c,p['per']))
    for p,L in GH.items():
        for z,h,_ in L: per[p][z].append((h,'Ghilea','G','T'))
    return per
def ev(o, arata=False):
    per=lec(o); r={}; err=[]
    for p,dd in per.items():
        t=0;w=0
        for z,L in dd.items():
            ls={l for _,l,_,_ in L if l!='Ghilea'}
            if len(ls)>1: t+=1
            hs={h for h,_,_,_ in L if True}
            # ferestre pe ore (aprox., Ghilea pe aceeași grilă)
            w+=max(hs)-min(hs)+1-len(hs)
            for i,a in enumerate(L):
                for b in L[i+1:]:
                    if a[1]==b[1] and a[0]==b[0] and not ({a[3],b[3]}=={'P1','P2'}): err.append((p,z,a,b,'suprapunere'))
                    if a[1]!=b[1]:
                        s1,e1=tm(a[1],z,a[0]); s2,e2=tm(b[1],z,b[0])
                        prag=5 if {a[1],b[1]}=={'Ghilea','Șendriceni'} else 15
                        if s1<s2 and s2-e1<prag or s2<=s1 and s1-e2<prag: err.append((p,z,a[:3],b[:3],'drum'))
        r[p]=(t,w)
    lib={}
    for z in ('Miercuri','Joi'):
        for h in (6,7):
            s0,e0=tm('Șendriceni',z,h); L=[]
            for p in REM:
                if z=='Joi' and p.startswith('Gheorghiescu'): continue
                ok=True
                for hh,l,c,_ in per[p][z]:
                    if hh==h and l!='Ghilea' and l=='Șendriceni' and not o[c][z][str(hh)].get('rem'): ok=False
                    if l!='Șendriceni':
                        s,e=tm(l,z,hh); prag=5 if l=='Ghilea' else 15
                        if not (e+prag<=s0 or e0+prag<=s): ok=False
                if ok: L.append(p.split()[0])
            lib[z,h]=L
    return r,err,lib
if __name__=='__main__':
    o=json.load(open(sys.argv[1])) if len(sys.argv)>1 else S['orar']
    r,err,lib=ev(o)
    print('2loc',sum(v[0] for v in r.values()),'ferestre',sum(v[1] for v in r.values()),'erori',len(err))
    for e in err[:20]: print(' ',e)
    for k,v in lib.items(): print(k,len(v),v)
    print({p.split()[0]:v for p,v in r.items() if v[0]})
