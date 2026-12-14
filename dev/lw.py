import json,sys; import ev_ghilea as E
for fn in sys.argv[1:]:
    o=json.load(open(fn)); per=E.lec(o); r,err,_=E.ev(o)
    L=[]
    for p,dd in per.items():
        for z,Lz in dd.items():
            hs=sorted({h for h,*_ in Lz}); g=[b-a-1 for a,b in zip(hs,hs[1:]) if b-a>2]
            if g: L.append((p.split()[0],z,hs))
    print(fn,'2loc',sum(v[0] for v in r.values()),'ferestre',sum(v[1] for v in r.values()),'erori',len(err),'XI B mi',[x['disc'][:10] for h,x in sorted(o['XI B']['Miercuri'].items())][:2],'lungi',L)
