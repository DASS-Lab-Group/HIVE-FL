"""After vddq_correct.py: rebuild every configuration summary from its (deduplicated, corrected) runs,
so the demo's numbers match the paper. Also updates the network text."""
import json, sys, statistics as st
from collections import defaultdict
src, dst = sys.argv[1], sys.argv[2]
d = json.load(open(src))
by = defaultdict(list)
for r in d['runs']: by[r['configId']].append(r)
def agg(v):
    v = [x for x in v if x is not None]
    if not v: return None
    return dict(mean=round(st.mean(v), 2), sd=round(st.stdev(v), 2) if len(v) > 1 else 0.0,
                min=round(min(v), 2), max=round(max(v), 2), n=len(v))
reached = lambda r: bool(r.get('target') and r['target'].get('round'))
for c in d['configurations']:
    R = sorted(by[c['id']], key=lambda r: r['seed'])
    c['seeds'] = [r['seed'] for r in R]; c['runIds'] = [r['runId'] for r in R]
    k = sum(reached(r) for r in R)
    c['reachedTargetSeeds'] = k; c['reachedTargetAllSeeds'] = k == len(R)
    for f in ('finalAccuracy', 'worstClient', 'clientGap', 'totalTimeS', 'totalEnergyJ'):
        c[f] = agg([r[f] for r in R])
    c['targetRound'] = agg([r['target']['round'] for r in R if reached(r)])
    c['timeToTargetS'] = agg([r['target']['timeS'] for r in R if reached(r)])
    c['energyToTargetJ'] = agg([r['target']['energyJ'] for r in R if reached(r)])
d['cluster']['network'] = 'wired 1 Gbps network (about 940 Mbit/s measured)'
json.dump(d, open(dst, 'w'))
print('configurations rebuilt:', len(d['configurations']), ' runs:', len(d['runs']))
