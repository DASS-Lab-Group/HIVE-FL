"""Held-out-seed validation of HIVE-FL constraint-aware selection.
Select on seeds 0,1 (feasible on BOTH, rank by mean), test the pick on seed 2.
Baseline: accuracy-first = highest mean final accuracy on seeds 0,1 (no constraints)."""
import json, itertools, statistics as st, sys
d=json.load(open(sys.argv[1] if len(sys.argv)>1 else 'hivefl-results.json'))
W=5
runs={}
for r in d['runs']:
    runs.setdefault(r['configId'],{})[r['seed']]=r
# skip incomplete families (FEMNIST CNNs pending)
cfgs={k:v for k,v in runs.items() if set(v)=={0,1,2}}
def at(r,tau):
    acc=[p[1] for p in r['rounds']]
    for i in range(len(acc)-W+1):
        if all(a is not None and a>=tau for a in acc[i:i+W]):
            return r['rounds'][i][2], r['rounds'][i][3]   # time s, energy J
    return None
def ok(r,tau,T,E,floor):
    x=at(r,tau)
    if x is None: return False
    return x[0]<=T and x[1]<=E and (r['worstClient'] or 0)>=floor
INF=float('inf')
grid={'femnist':dict(tau=[85,86,87,88],E=[INF,100e3,150e3,200e3],T=[INF,3600,5400],floor=[0,85,86]),
      'isic':dict(tau=[50,55,60,65],E=[INF,30e3,50e3,80e3],T=[INF,1800,3600],floor=[0,40,45])}
res=[]
for ds,g in grid.items():
    cs={k:v for k,v in cfgs.items() if k.startswith(ds+'|')}
    # accuracy-first baseline: highest mean final acc on seeds 0,1
    base=max(cs,key=lambda k:st.mean(cs[k][s]['finalAccuracy'] for s in (0,1)))
    for tau,E,T,fl,prio in itertools.product(g['tau'],g['E'],g['T'],g['floor'],['energy','time']):
        feas=[k for k in cs if all(ok(cs[k][s],tau,T,E,fl) for s in (0,1))]
        if not feas: continue
        idx=1 if prio=='energy' else 0
        pick=min(feas,key=lambda k:st.mean(at(cs[k][s],tau)[idx] for s in (0,1)))
        held=ok(cs[pick][2],tau,T,E,fl)
        bh=ok(cs[base][2],tau,T,E,fl)
        p2=at(cs[pick][2],tau); b2=at(cs[base][2],tau)
        sav=None
        if p2 and b2: sav=(1-p2[1]/b2[1], 1-p2[0]/b2[0])
        res.append(dict(ds=ds,tau=tau,E=E,T=T,fl=fl,prio=prio,pick=pick,base=base,held=held,base_held=bh,sav=sav))
for ds in ['femnist','isic','all']:
    R=[r for r in res if ds=='all' or r['ds']==ds]
    n=len(R); h=sum(r['held'] for r in R); bh=sum(r['base_held'] for r in R)
    se=[r['sav'][0] for r in R if r['sav']]; stt=[r['sav'][1] for r in R if r['sav']]
    print(f"{ds:8s} queries={n:3d} pick feasible on seed2: {h}/{n} ({100*h/n:.0f}%)  accuracy-first feasible: {bh}/{n} ({100*bh/n:.0f}%)  "
          f"median energy saved {100*st.median(se):.0f}%  time saved {100*st.median(stt):.0f}%  (n={len(se)})")
print('baselines:',{r['ds']:r['base'] for r in res})
fails=[r for r in res if not r['held']]
from collections import Counter
print('failures by pick:',Counter(r['pick'] for r in fails).most_common(8))
print('picks:',Counter(r['pick'] for r in res).most_common(10))
json.dump(res,open('heldout_results.json','w'),default=str)

# ---- refinements ----
print('\n--- refined ---')
default={'femnist':'femnist|deit_tiny|fedavg|32','isic':'isic|deit_tiny|fedavg|32'}
for ds in ['femnist','isic']:
    cs={k:v for k,v in cfgs.items() if k.startswith(ds+'|')}
    R=[r for r in res if r['ds']==ds]
    # queries where constraints bind: some config reaches tau on seeds 0,1 but is excluded by T/E/floor
    bind=[]
    for r in R:
        reach=[k for k in cs if all(at(cs[k][s],r['tau']) for s in (0,1))]
        feas=[k for k in cs if all(ok(cs[k][s],r['tau'],r['T'],r['E'],r['fl']) for s in (0,1))]
        if len(feas)<len(reach): bind.append(r)
    hb=sum(r['held'] for r in bind)
    print(f"{ds}: binding queries {len(bind)}/{len(R)}, pick feasible on seed 2 in {hb}/{len(bind)}; accuracy-first feasible in {sum(r['base_held'] for r in bind)}/{len(bind)}")
    # savings vs accuracy-first, only where both feasible on seed 2 and picks differ
    both=[r for r in R if r['held'] and r['base_held'] and r['pick']!=r['base'] and r['sav']]
    if both:
        print(f"   vs accuracy-first (both feasible, different pick, n={len(both)}): median energy saved {100*st.median(x['sav'][0] for x in both):.0f}%, time {100*st.median(x['sav'][1] for x in both):.0f}%")
    # savings vs default (DeiT FedAvg B32) on seed 2, where both reach tau
    sv=[]
    for r in R:
        p=at(cs[r['pick']][2],r['tau']); q=at(cs[default[ds]][2],r['tau'])
        if p and q: sv.append((1-p[1]/q[1],1-p[0]/q[0]))
    print(f"   vs default {default[ds]} (n={len(sv)}): median energy saved {100*st.median(x[0] for x in sv):.0f}%, time {100*st.median(x[1] for x in sv):.0f}%")
    # margin: how close the pick's seed-2 energy is to its budget where E binds
    m=[ (r['E']-at(cs[r['pick']][2],r['tau'])[1])/r['E'] for r in R if r['E']!=INF]
    print(f"   energy-budget margin on seed 2: min {100*min(m):.0f}%, median {100*st.median(m):.0f}%")
