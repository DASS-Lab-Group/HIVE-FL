"""Every number the arXiv text uses, from the VDDQ-corrected cleaned export (complete 3-seed configs only)."""
import json, sys, statistics as st
from collections import defaultdict
d=json.load(open(sys.argv[1] if len(sys.argv)>1 else 'corr.json'))
by=defaultdict(dict)
for r in d['runs']: by[r['configId']][r['seed']]=r
C={k:list(v.values()) for k,v in by.items() if set(v)=={0,1,2}}
inc={k:len(v) for k,v in by.items() if set(v)!={0,1,2}}
def mean(k,f):
    v=[f(r) for r in C[k]]; v=[x for x in v if x is not None]
    return st.mean(v) if len(v)==3 else None
E_=lambda r:(r['target']['energyJ']/1e3 if r['target'] and r['target'].get('round') else None)
T_=lambda r:(r['target']['timeS'] if r['target'] and r['target'].get('round') else None)
print('complete configs',len(C),'runs',3*len(C),' incomplete:',inc)
for ds in ('femnist','isic'):
    ks=[k for k in C if k.startswith(ds)]
    reach=[k for k in ks if mean(k,E_)]
    pts=sorted((mean(k,E_),mean(k,lambda r:r['finalAccuracy']),k) for k in reach)
    best=-1;fr=[]
    for e,a,k in pts:
        if round(a,1)>best: fr.append((round(e,1),round(a,1),k)); best=round(a,1)
    acc=sorted(((mean(k,lambda r:r['finalAccuracy']),k) for k in ks),reverse=True)
    print(f'\n{ds}: {len(ks)} configs, {len(reach)} reach target; frontier {fr}')
    print('  top acc:',[(round(a,2),k,round(mean(k,lambda r:r["worstClient"]),1)) for a,k in acc[:4]])
    # equal-accuracy energy spread: configs within 1 point of best accuracy that reach target
    top=acc[0][0]; near=[(mean(k,E_),k) for a,k in acc if a>=top-1.1 and mean(k,E_)]
    near.sort(); print(f'  within 1.1 pt of best: E range {near[0][0]:.1f} ({near[0][1]}) .. {near[-1][0]:.1f} ({near[-1][1]}) = {near[-1][0]/near[0][0]:.1f}x')
g=lambda k,f:round(mean(k,f),1)
for k in ['isic|deit_tiny|fedavg|64','isic|deit_tiny|fedavg|32','isic|deit_tiny|fedprox|32','isic|deit_tiny|qfedavg|64','isic|deit_tiny|qfedavg|32','isic|efficientnet_b0|fedavg|32','isic|efficientnet_b0|fedprox|16','femnist|efficientnet_b0|fedavg|32','femnist|deit_tiny|fedavg|32']:
    print(f'{k:34s} acc {g(k,lambda r:r["finalAccuracy"])} worst {g(k,lambda r:r["worstClient"])} E {g(k,E_)} kJ  T {g(k,T_)} s  runE {g(k,lambda r:r["totalEnergyJ"]/1e3)} kJ  r* {g(k,lambda r:r["target"].get("round") if r["target"] else None)}')
print('qFedAvg64/FedAvg64 ISIC E ratio', round(mean('isic|deit_tiny|qfedavg|64',E_)/mean('isic|deit_tiny|fedavg|64',E_),2))
# fairness floor 45% feasible on all seeds
fl=[k for k in C if k.startswith('isic') and all((r['worstClient'] or 0)>=45 and E_(r) for r in C[k])]
print('ISIC configs keeping worst >=45 on all seeds:',fl)
cnn=[k for k in C if k.startswith('isic') and k.split('|')[1] in('mobilenetv2','efficientnet_b0','mobilevit_xs')]
print('best non-DeiT worst-hospital mean:',max((round(mean(k,lambda r:r['worstClient']),1),k) for k in cnn))
# per-step tier energy/time ratio (DeiT FedAvg B32 FEMNIST)
rs=C['femnist|deit_tiny|fedavg|32']; tiers=defaultdict(lambda:[[],[]])
for r in rs:
    for b in r['boards']: tiers[b['tier']][0].append(b['secPerStep']); tiers[b['tier']][1].append(b['joulePerStep'])
a=tiers['agx_maxn']
for t,v in tiers.items(): print(f'tier {t}: time {st.mean(v[0])/st.mean(a[0]):.2f}x energy {st.mean(v[1])/st.mean(a[1]):.2f}x')
# batch: B32->64 full-run time/energy, DeiT FedAvg
for ds in ('femnist','isic'):
    k32,k64=f'{ds}|deit_tiny|fedavg|32',f'{ds}|deit_tiny|fedavg|64'
    print(ds,'B32->64 time',round(100*(mean(k64,lambda r:r['totalTimeS'])/mean(k32,lambda r:r['totalTimeS'])-1)),'% energy',round(100*(mean(k64,lambda r:r['totalEnergyJ'])/mean(k32,lambda r:r['totalEnergyJ'])-1)),'%')
print('FEMNIST B16->64 E-target halving:',{a:round(mean(f'femnist|deit_tiny|{a}|16',E_)/mean(f'femnist|deit_tiny|{a}|64',E_),2) for a in ('fedavg','fedprox','fedyogi')})
print('q-FedAvg full-run energy vs FedAvg FEMNIST B32 per model:',{m:round(100*(mean(f'femnist|{m}|qfedavg|32',lambda r:r['totalEnergyJ'])/mean(f'femnist|{m}|fedavg|32',lambda r:r['totalEnergyJ'])-1)) for m in ('deit_tiny','mobilevit_xs','mobilenetv2','efficientnet_b0')})
print('MViT/DeiT FEMNIST FedAvg time, energy:',round(mean('femnist|mobilevit_xs|fedavg|32',lambda r:r['totalTimeS'])/mean('femnist|deit_tiny|fedavg|32',lambda r:r['totalTimeS']),2),round(mean('femnist|mobilevit_xs|fedavg|32',lambda r:r['totalEnergyJ'])/mean('femnist|deit_tiny|fedavg|32',lambda r:r['totalEnergyJ']),2))
print('EffB0/DeiT FEMNIST FedAvg full-run energy:',round(mean('femnist|efficientnet_b0|fedavg|32',lambda r:r['totalEnergyJ'])/mean('femnist|deit_tiny|fedavg|32',lambda r:r['totalEnergyJ']),2))
