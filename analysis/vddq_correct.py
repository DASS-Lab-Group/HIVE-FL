"""Remove the double-counted VDDQ_VDD2_1V8AO rail from AGX energy (measured share per board, Dec 8)."""
import json, sys, statistics as st
SHARE={'agx1':.0787,'agx2':.0769,'agx3':.0724,'agx4':.0719}
src,dst=sys.argv[1],sys.argv[2]
d=json.load(open(src)); fs=[]
for r in d['runs']:
    tot=sum(b['taskEnergyJ'] for b in r['boards'])
    cut=sum(SHARE[b['site']]*b['taskEnergyJ'] for b in r['boards'] if b['site'] in SHARE)
    f=1-cut/tot; fs.append(f)
    for row in r['rounds']:
        if row[3] is not None: row[3]*=f
    if r.get('target') and r['target'].get('energyJ') is not None: r['target']['energyJ']*=f
    r['totalEnergyJ']*=f
    for b in r['boards']:
        if b['site'] in SHARE:
            for k in ('taskEnergyJ','trainEnergyJ','joulePerStep'):
                if b.get(k) is not None: b[k]*=1-SHARE[b['site']]
d['definitions']=d['definitions'].replace('sum of board task energy','sum of board task energy (AGX corrected for the VDDQ_VDD2_1V8AO overlap)') if isinstance(d.get('definitions'),str) else d.get('definitions')
json.dump(d,open(dst,'w'))
print(f"{len(fs)} runs; total-energy factor {min(fs):.3f}-{max(fs):.3f} (median {st.median(fs):.3f})")
