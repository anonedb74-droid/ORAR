import json, sys, copy
sys.path.insert(0,'/home/claude/ORAR/dev'); import ilp
S=json.load(open('/tmp/w/state.json')); GH=json.load(open('/tmp/w/ghilea.json'))
d=copy.deepcopy(S)
if __import__('os').environ.get('INP'): d['orar']=json.load(open(__import__('os').environ['INP']))
o=d['orar']
fixcel=set()
for c in o:
    for z in o[c]:
        for h,x in o[c][z].items():
            if x.get('rem'):
                o[c][z][h]={'disc':'PREGĂTIRE REMEDIALĂ','prof':[],'rem':True}; fixcel.add((c,z,int(h)))
            if any(p['p'].startswith('Grigoras') for p in x.get('prof') or []) and z=='Marți': fixcel.add((c,z,int(h)))
REM=['Gheorghiescu Dorin','Salabina Magdalena','Teoanu Anamaria','Ciocan Ramona Mariana','Oprita Elena','Gradinaru Violeta']
liberi=[(REM,'Miercuri',6,3,'Șendriceni'),(REM,'Miercuri',7,3,'Șendriceni'),(REM[1:],'Joi',6,3,'Șendriceni'),(REM[1:],'Joi',7,3,'Șendriceni')]
ban={('Gheorghiescu Dorin','Joi',h) for h in range(2,8)}
externe={p:[(z,h) for z,h,_ in L] for p,L in GH.items()}
defix={('XII I','Joi'):2,('IX I','Miercuri'):0,('XI K','Miercuri'):6} if 'scr' in sys.argv else {}
wsch=float(sys.argv[2]) if len(sys.argv)>2 else 0.1
banloc=set()
if 'scr' in sys.argv: banloc={('Scripcaru Simona Marcela',z_,None,'Dorohoi') for z_ in ('Luni','Marți','Joi')}
if 'nolib' in sys.argv: liberi=[]
if 'noban' in sys.argv: ban=set()
if "baza" in sys.argv: liberi=[]; ban=set()
n=ilp.ruleaza(d, W_SCH=wsch, timp=int(sys.argv[1]), ban=ban, externe=externe, fixcel=fixcel, liberi=liberi, defixate=defix, banloc=banloc, gap=float(__import__("os").environ.get("GAP","0.0001")), zi_fixa=True, libere=[x for x in __import__("os").environ.get("FREE","").split(",") if x])
json.dump(n,open('/tmp/w/nou_%s.json'%sys.argv[3],'w'),ensure_ascii=False)
