#!/usr/bin/env python3
"""
results_inventory.py: where are the HIVE-FL results, and what can go in the arXiv version?

Reads an export (hivefl-results.json) and prints:
  1. coverage: seeds finished per dataset x model x batch x algorithm
  2. duplicates resolved (tuned "...t" reruns kept over untuned runs of the same seed)
  3. which tables and figures are complete enough to add, with their key numbers
     (final accuracy, worst-client accuracy, energy to target, full-run energy)
It also writes a cleaned copy (one run per configuration and seed) for the figures.

Run on the RTX (WSL):
    cd ~/fl/hivefl
    python analysis/export_platform.py --results ~/fl_results --out hivefl-results.json
    python results_inventory.py hivefl-results.json            # writes hivefl-results-clean.json
"""
import json
import statistics as st
import sys
from collections import defaultdict

src = sys.argv[1] if len(sys.argv) > 1 else "hivefl-results.json"
out = src.replace(".json", "-clean.json")
d = json.load(open(src))
MODELS = ["deit_tiny", "mobilevit_xs", "mobilenetv2", "efficientnet_b0"]
ALGOS = {"femnist": ["fedavg", "fedprox", "fedyogi", "qfedavg", "oort_yogi"],
         "isic": ["fedavg", "fedprox", "fedyogi", "qfedavg"]}
SHORT = {"fedavg": "Avg", "fedprox": "Prox", "fedyogi": "Yogi", "qfedavg": "qAvg", "oort_yogi": "Oort"}

# ---- 2. one run per (configuration, seed): prefer the tuned rerun
groups = defaultdict(list)
for r in d["runs"]:
    groups[(r["configId"], r["seed"])].append(r)
keep, dropped = [], []
for k, rs in groups.items():
    rs.sort(key=lambda r: (not r["runId"].endswith("t"), r["runId"]))
    keep.append(rs[0]); dropped += [r["runId"] for r in rs[1:]]
runs = keep
print(f"export: {len(d['runs'])} runs -> {len(runs)} after keeping one run per configuration and seed")
if dropped:
    print(f"  dropped {len(dropped)} duplicates (untuned versions), e.g. {dropped[0]}")

by_cfg = defaultdict(list)
for r in runs:
    by_cfg[r["configId"]].append(r)

def m(v):
    v = [x for x in v if x is not None]
    return (st.mean(v), st.stdev(v) if len(v) > 1 else 0.0, len(v)) if v else (None, None, 0)

def tgt(r, key):
    return r["target"].get(key) if r.get("target") and r["target"].get("round") else None

# ---- 1. coverage
print("\n1. COVERAGE  (seeds finished; '.' = not run; 3 = complete)")
for ds in ("femnist", "isic"):
    print(f"\n  {ds.upper():8s}" + "".join(f"{SHORT[a]:>6s}" for a in ALGOS[ds]))
    for mdl in MODELS:
        for b in (16, 32, 64):
            row = [len(by_cfg.get(f"{ds}|{mdl}|{a}|{b}", [])) for a in ALGOS[ds]]
            if any(row) or b == 32:
                print(f"  {mdl:16s} B{b:<3d}" + "".join(f"{(str(n) if n else '.'):>6s}" for n in row))

# ---- 3. candidate tables
def table(ds, b, title, models=MODELS):
    print(f"\n  {title}")
    print(f"  {'model':16s} {'alg':5s} {'final acc':>11s} {'worst client':>13s} {'E->target kJ':>13s} "
          f"{'run kJ':>7s} {'seeds':>5s}")
    for mdl in models:
        for a in ALGOS[ds]:
            rs = by_cfg.get(f"{ds}|{mdl}|{a}|{b}", [])
            if not rs:
                continue
            acc, accsd, n = m([r["finalAccuracy"] for r in rs])
            wc, wcsd, _ = m([r["worstClient"] for r in rs])
            e, _, ne = m([tgt(r, "energyJ") for r in rs])
            tot, _, _ = m([r["totalEnergyJ"] for r in rs])
            es = f"{e/1e3:7.1f}" + ("" if ne == n else f" ({ne}/{n})") if e else "  not reached"
            print(f"  {mdl:16s} {SHORT[a]:5s} {acc:6.1f}±{accsd:3.1f} {wc:8.1f}±{wcsd:3.1f} {es:>13s} "
                  f"{tot/1e3:7.0f} {n:5d}")

print("\n3. CANDIDATE TABLES FOR THE ARXIV VERSION (mean ± SD over seeds)")
print("   worst client = worst-decile mean (FEMNIST, A_w10) or worst hospital balanced accuracy (Fed-ISIC2019)")
table("femnist", 32, "Table A: FEMNIST, B=32, all models (adds worst-decile accuracy and energy to Table III)")
table("isic", 32, "Table B: Fed-ISIC2019, B=32, all models (adds worst-hospital accuracy and energy)")
for ds in ("femnist", "isic"):
    complete = [mdl for mdl in MODELS
                if all(len(by_cfg.get(f"{ds}|{mdl}|{a}|{b}", [])) == 3 for a in ALGOS[ds] for b in (16, 64))]
    print(f"\n  Batch sweep complete (B=16 and 64, all algorithms, 3 seeds) on {ds}: {complete or 'none yet'}")
    for b in (16, 64):
        if complete:
            table(ds, b, f"Table C ({ds}, B={b}): batch-sweep models", complete)

# ---- Pareto frontier per dataset (configs that reach the target on every seed)
print("\n4. PARETO FRONTIER (energy to target vs final accuracy, configs reaching target on all seeds)")
for ds in ("femnist", "isic"):
    pts = []
    for cid, rs in by_cfg.items():
        if not cid.startswith(ds + "|"):
            continue
        es = [tgt(r, "energyJ") for r in rs]
        if len(rs) == 3 and all(es):
            pts.append((st.mean(es) / 1e3, st.mean(r["finalAccuracy"] for r in rs), cid))
    pts.sort(); best = -1; fr = []
    for e, a, c in pts:
        if round(a, 1) > best:          # compare at the 0.1-point precision the paper reports
            fr.append(f"{c} ({e:.1f} kJ, {a:.1f}%)"); best = round(a, 1)
    print(f"  {ds}: {len(pts)} configs reach the target; frontier:\n    " + "\n    ".join(fr))

d["runs"] = runs
json.dump(d, open(out, "w"))
print(f"\nwrote {out} ({len(runs)} runs). Send me this file for the arXiv figures and tables.")
