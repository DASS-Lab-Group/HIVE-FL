"""Extra held-out checks: single-seed and mean-of-two baselines, tight budgets, conflicts."""
import json, itertools, statistics as st, sys
sys.argv=[sys.argv[0]]+sys.argv[1:]
exec(open('heldout_validation.py').read().split('res=[]')[0])   # reuse loaders, at(), ok(), grid
def okmean(rs,tau,T,E,fl):
    xs=[at(r,tau) for r in rs]
    if any(x is None for x in xs): return False
    return st.mean(x[0] for x in xs)<=T and st.mean(x[1] for x in xs)<=E and st.mean((r['worstClient'] or 0) for r in rs)>=fl
out={}
for ds,g in grid.items():
    cs={k:v for k,v in cfgs.items() if k.startswith(ds+'|')}
    n=conf=conf_conf=tight=tight_ok=0; single={0:[0,0],1:[0,0]}; mean=[0,0]
    for tau,E,T,fl,prio in itertools.product(g['tau'],g['E'],g['T'],g['floor'],['energy','time']):
        idx=1 if prio=='energy' else 0
        feas=[k for k in cs if all(ok(cs[k][s],tau,T,E,fl) for s in (0,1))]
        if not feas:
            conf+=1
            if not any(ok(cs[k][2],tau,T,E,fl) for k in cs): conf_conf+=1
            continue
        n+=1
        pick=min(feas,key=lambda k:st.mean(at(cs[k][s],tau)[idx] for s in (0,1)))
        use=max(max(at(cs[pick][s],tau)[1]/E if E!=INF else 0, at(cs[pick][s],tau)[0]/T if T!=INF else 0) for s in (0,1))
        if use>=0.8:
            tight+=1; tight_ok+=ok(cs[pick][2],tau,T,E,fl)
        for s0 in (0,1):
            f1=[k for k in cs if ok(cs[k][s0],tau,T,E,fl)]
            if f1:
                p=min(f1,key=lambda k:at(cs[k][s0],tau)[idx]); single[s0][0]+=1; single[s0][1]+= not ok(cs[p][2],tau,T,E,fl)
        fm=[k for k in cs if okmean([cs[k][0],cs[k][1]],tau,T,E,fl)]
        if fm:
            p=min(fm,key=lambda k:st.mean(at(cs[k][s],tau)[idx] for s in (0,1))); mean[0]+=1; mean[1]+= not ok(cs[p][2],tau,T,E,fl)
    out[ds]=dict(queries=n,conflicts=conf,conflicts_confirmed=conf_conf,tight=tight,tight_ok=tight_ok,
                 single_seed0=f"{single[0][1]}/{single[0][0]}",single_seed1=f"{single[1][1]}/{single[1][0]}",mean_of_two=f"{mean[1]}/{mean[0]}")
for k,v in out.items(): print(k,v)
