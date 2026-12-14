import json,sys,ev_ghilea as E
S=E.S;o0=S['orar'];o=json.load(open(sys.argv[1]));per=E.lec(o)
g=lambda pn:[k for k in per if k.startswith(pn)][0]
def locs(pn,z): return sorted({l for h,l,c,_ in per[g(pn)][z]})
print('Scripcaru',[ (z,locs('Scripcaru',z)) for z in S['zile']])
print('Oprita marti',locs('Oprita','Marți'),'Asaftei mi',per[g('Asaftei')]['Miercuri'])
print('Fedor luni', sorted(h for h,*_ in per[g('Fedor')]['Luni']))
print('Botezatu', {z:min(h for h,*_ in per[g('Botezatu')][z]) for z in ('Joi','Vineri')})
print('Gheorghiescu joi', per[g('Gheorghiescu')]['Joi'])
print('XB mi5',o['X B']['Miercuri']['5'],'XF mi6',o['X F']['Miercuri']['6'])
print('IX J joi 4-5',o['IX J']['Joi']['4']['disc'],o['IX J']['Joi']['5']['disc'])
def f(x):
    if not x: return '—'
    if x.get('rem'): return 'REM'
    return x.get('disc','').title()[:16]+' ('+', '.join(p['p'].split()[0] for p in x['prof'])+')'
for c in o:
    for z in S['zile']:
        a=o0[c].get(z,{}); b=o[c].get(z,{})
        hs=sorted(set(a)|set(b),key=int)
        if any(json.dumps(a.get(h),sort_keys=True)!=json.dumps(b.get(h),sort_keys=True) for h in hs):
            print(f'\n{c} – {z}')
            for h in hs:
                if json.dumps(a.get(h),sort_keys=True)!=json.dumps(b.get(h),sort_keys=True): print(f'  {h}: {f(a.get(h))}  →  {f(b.get(h))}')
