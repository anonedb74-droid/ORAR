import json,sys,collections
sys.argv_=sys.argv; import ev_ghilea as E
S=E.S; o0=S['orar']; loc=E.loc
NEED={'Gheorghiescu':[('Miercuri',6),('Miercuri',7),('Joi',6),('Joi',7)],'Salabina':[('Miercuri',6),('Miercuri',7),('Joi',6),('Joi',7)],
'Oprita':[('Miercuri',6),('Miercuri',7),('Joi',6),('Joi',7)],'Teoanu':[('Miercuri',6),('Miercuri',7),('Joi',6),('Joi',7)],
'Gradinaru':[('Miercuri',6),('Miercuri',7),('Joi',7)],'Ciocan':[('Miercuri',6),('Miercuri',7)]}
def liber(o,per,pn,z,h):
    p=[k for k in per if k.startswith(pn)][0]; s0,e0=E.tm('Șendriceni',z,h)
    for hh,l,c,_ in per[p][z]:
        if l=='Șendriceni' and hh==h and not o[c][z][str(hh)].get('rem'): return False
        if l!='Șendriceni':
            s,e=E.tm(l,z,hh); prag=5 if l=='Ghilea' else 15
            if not (e+prag<=s0 or e0+prag<=s): return False
    return True
def f(x): 
    if not x: return '—'
    if x.get('rem'): return 'PREGĂTIRE REMEDIALĂ'
    return x.get('disc','')+' ('+', '.join(p['p'].split()[0] for p in x['prof'])+')'
def run(fn):
    o=json.load(open(fn)); r,err,_=E.ev(o); per=E.lec(o)
    print(fn,'2loc',sum(v[0] for v in r.values()),'ferestre',sum(v[1] for v in r.values()),'erori',err[:3])
    bad=[(pn,z,h) for pn,L in NEED.items() for z,h in L if not liber(o,per,pn,z,h)]; print(' remedial neliberi:',bad)
    print(' IX J ore/zi',[len(o['IX J'][z]) for z in S['zile']], 'rem IX J', any(x.get('rem') for z in o['IX J'] for x in o['IX J'][z].values()))
    for c in o:
        for z in S['zile']:
            n=collections.Counter(E.__dict__.get('x',0) or (o[c][z][h].get('disc','').upper().replace('Ă','A')[:9]) for h in o[c][z])
            if n.get('ED. FIZIC',0)>1: print(' R24!',c,z)
    ch=[]
    for c in o:
        for z in S['zile']:
            for h in sorted(set(o0[c].get(z,{}))|set(o[c].get(z,{})),key=int):
                a=o0[c].get(z,{}).get(h); b=o[c].get(z,{}).get(h)
                if json.dumps(a,sort_keys=True)!=json.dumps(b,sort_keys=True): ch.append((c,z,h,f(a),f(b)))
    print(' modificari',len(ch),'clase',sorted({x[0] for x in ch}))
    pr=collections.Counter(); 
    for p,(t,w) in r.items(): 
        if t: pr[p.split()[0]]=t
    print(' 2loc pe prof',dict(pr))
    return ch
if __name__=='__main__':
    for fn in sys.argv[1:]:
        ch=run(fn)
        if '-v' in sys.argv_: 
            for x in ch: print('   ',x)
