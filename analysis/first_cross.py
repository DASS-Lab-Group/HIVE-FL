import json,statistics as st,sys
from collections import defaultdict
d=json.load(open(sys.argv[1]))
TAU={'femnist':87.0,'isic':55.0}
by=defaultdict(list)
for r in d['runs']: by[r['configId']].append(r)
full={k:v for k,v in by.items() if len(v)==3}
def first(r,tau):
    for rd in r['rounds']:
        if rd[1]>=tau: return rd
def stable(r): return r['target'] if r['target'] and r['target'].get('round') else None
n=dict(runs=0,diff=0,false_reach=0); ratios=[]; ex=[]
perds=defaultdict(lambda: dict(runs=0,diff=0,false=0,r=[]))
for k,R in full.items():
    for r in R:
        ds=r['dataset']; tau=TAU[ds]; f=first(r,tau); s=stable(r)
        if f is None: continue
        p=perds[ds]; p['runs']+=1
        if s is None: p['false']+=1; continue
        if s['round']!=f[0]:
            p['diff']+=1; ratio=s['energyJ']/f[3]; p['r'].append(ratio); ex.append((ratio,r['runId'],f[0],s['round'],f[3]/1e3,s['energyJ']/1e3))
for ds,p in perds.items():
    rr=p['r']
    print(ds,'runs crossing tau:',p['runs'],'stable round later:',p['diff'],'never stable:',p['false'],
          'energy ratio stable/first median %.2f max %.2f'%(st.median(rr),max(rr)) if rr else '')
ex.sort(reverse=True)
for e in ex[:6]: print('%.2fx'%e[0],e[1],'first r%d stable r%d  %.1f vs %.1f kJ'%e[2:])
# config level: does ranking change? frontier min-energy config under first-crossing vs stable
for ds in ('femnist','isic'):
    rows=[]
    for k,R in full.items():
        if not k.startswith(ds): continue
        F=[first(r,TAU[ds]) for r in R]; S=[stable(r) for r in R]
        if any(x is None for x in F): continue
        ef=st.mean(x[3] for x in F)/1e3
        es=st.mean(x['energyJ'] for x in S)/1e3 if all(S) else None
        rows.append((ef,es,k))
    rows.sort()
    print(ds,'cheapest by first-crossing:',[(round(a,1),None if b is None else round(b,1),k) for a,b,k in rows[:4]])
    rs=sorted([r for r in rows if r[1] is not None],key=lambda x:x[1])
    print(ds,'cheapest by stable:',[(round(b,1),k) for a,b,k in rs[:3]])
    print(ds,'configs reach first-crossing on all seeds but not stable on all:',sum(1 for r in rows if r[1] is None), len(rows))
