import json, sys, copy, os
sys.path.insert(0,'/home/claude/orar/dev'); import ilp
S=json.load(open('/tmp/w/state.json')); GH=json.load(open('/tmp/w/ghilea.json'))
d=copy.deepcopy(S); o=d['orar']
fixcel=set()
# IX J iese din remedial
for z in ('Miercuri','Joi'):
    for h in ('6','7'): o['IX J'][z].pop(h,None)
for c in o:
    for z in o[c]:
        for h,x in o[c][z].items():
            if x.get('rem'): o[c][z][h]={'disc':'PREGĂTIRE REMEDIALĂ','prof':[],'rem':True}; fixcel.add((c,z,int(h)))
            ps=[p['p'] for p in x.get('prof') or []]
            if any(p.startswith('Grigoras') for p in ps) and z in ('Marți','Miercuri'): fixcel.add((c,z,int(h)))
            if any(p.startswith('Botezatu') for p in ps) and z in ('Joi','Vineri') and h=='1': fixcel.add((c,z,1))
fixcel |= {('IX J','Joi',4),('IX J','Joi',5)}
P={'Gh':'Gheorghiescu Dorin','Sa':'Salabina Magdalena','Op':'Oprita Elena','Te':'Teoanu Anamaria','Gr':'Gradinaru Violeta','Ci':'Ciocan Ramona Mariana'}
liberi=[]
for k in ('Gh','Sa','Op','Te'):
    for z in ('Miercuri','Joi'):
        for h in (6,7): liberi.append(([P[k]],z,h,1,'Șendriceni'))
for z,h in (('Miercuri',6),('Miercuri',7),('Joi',7)): liberi.append(([P['Gr']],z,h,1,'Șendriceni'))
for h in (6,7): liberi.append(([P['Ci']],'Miercuri',h,1,'Șendriceni'))
ban={(P['Gh'],'Joi',h) for h in range(2,8)} | {('Fedor Alina Gina','Luni',7)}
externe={p:[(z,h) for z,h,_ in L] for p,L in GH.items()}
banloc={('Scripcaru Simona Marcela',z,None,'Dorohoi') for z in ('Luni','Marți','Joi')} | {('Scripcaru Simona Marcela','Vineri',None,'Șendriceni'),(P['Op'],'Marți',None,'Șendriceni')}
plafon={('IX J',z):6 for z in S['zile']}
free=[x for x in os.environ.get('FREE','IX J').split(',') if x]
n=ilp.ruleaza(d, W_SCH=float(os.environ.get('WSCH','0.1')), timp=int(sys.argv[1]), ban=ban, externe=externe, fixcel=fixcel, liberi=liberi, banloc=banloc, plafon=plafon, inghet=('XI K',), gap=float(os.environ.get('GAP','0.0001')), zi_fixa=True, libere=free)
print('VIOL',ilp.VIOL[:5], file=sys.stderr)
if n: json.dump(n,open('/tmp/w/nou_%s.json'%sys.argv[2],'w'),ensure_ascii=False)
