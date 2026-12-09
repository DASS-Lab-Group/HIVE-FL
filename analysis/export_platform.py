#!/usr/bin/env python3
"""
export_platform.py
------------------
Turns HIVE-FL run folders into ONE file for the interactive platform:
hivefl-results.json (schemaVersion 2). Replaces the old
data/operational-results.json (SVHN / CIFAR-10, single-tier study).

Usage (RTX, any env with Python 3; numpy/scipy not needed):
    python analysis/export_platform.py --results ~/fl_results --out hivefl-results.json
    # several result folders at once:
    python analysis/export_platform.py --results ~/fl_results ~/fl_results_isic_b16 --out hivefl-results.json

Reads, per run folder hivefl_*_r100_*:  config.json, rounds.csv, clients.csv, client_eval.csv
Keeps only runs that finished all rounds. Board-side logs are not needed.

Definitions (match the paper):
  accuracy      FEMNIST: global top-1 accuracy;  Fed-ISIC2019: global balanced accuracy
  stable target r* = first round r with accuracy >= tau for rounds r..r+w-1 (w = 5)
  time to target    sum of round times up to r*      (seconds)
  energy to target  sum of board task energy up to r* (joules)
  worst client  FEMNIST: worst-decile mean accuracy; Fed-ISIC2019: worst-hospital balanced accuracy
  gap           FEMNIST: best-decile minus worst-decile mean accuracy;
                Fed-ISIC2019: best minus worst hospital balanced accuracy
"""
import argparse, csv, glob, json, math, os, re, statistics as st

ALGOS = ["fedavg", "fedprox", "fedyogi", "qfedavg", "oort_yogi"]
ALGO_NAME = {"fedavg": "FedAvg", "fedprox": "FedProx", "fedyogi": "FedYogi",
             "qfedavg": "q-FedAvg", "oort_yogi": "Oort+Yogi"}
MODELS = {"deit_tiny": ("DeiT-Tiny", "transformer"), "mobilevit_xs": ("MobileViT-XS", "transformer"),
          "mobilenetv2": ("MobileNetV2", "cnn"), "efficientnet_b0": ("EfficientNet-B0", "cnn")}
DATASETS = {"femnist": dict(name="FEMNIST", regime="cross-device", metric="accuracy", tau=87.0,
                            clients=100, perRound=8),
            "isic": dict(name="Fed-ISIC2019", regime="cross-silo", metric="balanced accuracy", tau=55.0,
                         clients=6, perRound=6)}
BOARDS = [  # site, board type, compute tier (measured clock limits)
    ("agx1", "AGX Orin", "agx_maxn"), ("agx2", "AGX Orin", "agx_maxn"),
    ("agx3", "AGX Orin", "agx_maxn"), ("agx4", "AGX Orin", "agx_maxn"),
    ("nano1", "Orin Nano 8GB", "nano_maxn_super"), ("nano2", "Orin Nano 8GB", "nano_15w"),
    ("nano3", "Orin Nano 8GB", "nano_maxn_super"), ("nano4", "Orin Nano 8GB", "nano_maxn_super")]
TIERS = {"agx_maxn": "AGX Orin (MAXN)",
         "nano_maxn_super": "Orin Nano (MAXN SUPER clock limits, GPU 1020 MHz)",
         "nano_15w": "Orin Nano (15 W clock limits, GPU 612 MHz)"}
W = 5


def f(x):
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except (TypeError, ValueError):
        return None


def r2(x, n=2):
    return None if x is None else round(x, n)


def model_key(name):
    for k in MODELS:
        if k in name:
            return k
    return None


def dataset_key(cfg, name):
    """config.json stores the dataset as a string ('isic') or as a dict ({'name': 'fedisic2019', ...});
    the run folder name carries '_isic_' for Fed-ISIC2019 runs."""
    ds = cfg.get("dataset")
    label = ds.get("name", "") if isinstance(ds, dict) else str(ds or "")
    if "isic" in label.lower() or "_isic_" in name:
        return "isic"
    return "femnist"


def deciles(vals):
    v = sorted(vals)
    k = max(1, round(len(v) * 0.1))
    return st.mean(v[:k]), st.mean(v[-k:])


def one_run(d):
    cfg = json.load(open(os.path.join(d, "config.json")))
    rounds = list(csv.DictReader(open(os.path.join(d, "rounds.csv"))))
    if len(rounds) < int(cfg["num_rounds"]):
        return None
    clients = list(csv.DictReader(open(os.path.join(d, "clients.csv"))))
    ce_path = os.path.join(d, "client_eval.csv")
    ceval = list(csv.DictReader(open(ce_path))) if os.path.exists(ce_path) else []
    ds = dataset_key(cfg, os.path.basename(d))
    col = "global_bacc" if ds == "isic" else "global_acc"
    tau = DATASETS[ds]["tau"]
    mk = model_key(cfg["model"])

    acc = [f(r[col]) for r in rounds]
    rs = [f(r["round_s"]) or 0.0 for r in rounds]
    en = [f(r["boards_energy_task_j"]) or 0.0 for r in rounds]
    t_cum, e_cum, tt, ee = [], [], 0.0, 0.0
    for a, b in zip(rs, en):
        tt += a; ee += b
        t_cum.append(round(tt, 2)); e_cum.append(round(ee, 1))

    rstar = None
    for i in range(len(acc) - W + 1):
        if all(a is not None and a >= tau for a in acc[i:i + W]):
            rstar = i + 1
            break

    # client-level fairness per evaluated round
    by_r = {}
    for c in ceval:
        by_r.setdefault(int(c["round"]), []).append(c)
    fair = []
    for rr in sorted(by_r):
        cs = by_r[rr]
        if ds == "isic":
            v = [f(c["bacc"]) for c in cs if f(c["bacc"]) is not None]
            if not v:
                continue
            fair.append(dict(round=rr, worst=r2(min(v)), best=r2(max(v)), gap=r2(max(v) - min(v)),
                             perClient={str(c["client_id"]): r2(f(c["bacc"])) for c in cs}))
        else:
            v = [f(c["accuracy"]) for c in cs if f(c["accuracy"]) is not None]
            if not v:
                continue
            w10, b10 = deciles(v)
            fair.append(dict(round=rr, worst=r2(w10), best=r2(b10), gap=r2(b10 - w10)))
    last = fair[-1] if fair else {}

    # per-board decomposition (round 1 excluded: start-up), medians per round
    per_round = {}
    for c in clients:
        per_round.setdefault(int(c["round"]), []).append(c)
    rs_by = {int(r["round"]): f(r["round_s"]) for r in rounds}
    board = {}
    strag = {}
    for rr, cs in per_round.items():
        if rr == 1:
            continue
        slow = max(cs, key=lambda c: f(c["rtt_s"]) or 0)
        strag[slow["site"]] = strag.get(slow["site"], 0) + 1
        for c in cs:
            b = board.setdefault(c["site"], dict(train=[], busy=[], wait=[], steps=[], e_train=[], e_task=[], n=0))
            busy = f(c["client_busy_s"]) or 0.0
            b["train"].append(f(c["train_s"]) or 0.0)
            b["busy"].append(busy)
            b["wait"].append(max((rs_by.get(rr) or 0.0) - busy, 0.0))
            b["steps"].append(f(c["steps"]) or 0.0)
            b["e_train"].append(f(c["energy_train_j"]) or 0.0)
            b["e_task"].append(f(c["energy_task_j"]) or 0.0)
            b["n"] += 1
    nr = max(len(per_round) - 1, 1)
    boards = []
    tier_of = {s: t for s, _, t in BOARDS}
    for site, b in sorted(board.items()):
        steps = sum(b["steps"])
        boards.append(dict(
            site=site, tier=tier_of.get(site), roundsSelected=b["n"],
            medianTrainS=r2(st.median(b["train"])), medianBusyS=r2(st.median(b["busy"])),
            medianWaitS=r2(st.median(b["wait"])),
            secPerStep=r2(sum(b["train"]) / steps, 4) if steps else None,
            joulePerStep=r2(sum(b["e_train"]) / steps, 3) if steps else None,
            trainEnergyJ=r2(sum(b["e_train"]), 1), taskEnergyJ=r2(sum(b["e_task"]), 1),
            stragglerRounds=strag.get(site, 0)))

    seed = int(cfg["seed_index"])
    B = int(cfg["batch_size"])
    algo = cfg["algorithm"]
    return dict(
        runId=os.path.basename(d), dataset=ds, model=mk, algorithm=algo, batch=B, seed=seed,
        configId=f"{ds}|{mk}|{algo}|{B}",
        finalAccuracy=r2(acc[-1]), last5Accuracy=r2(st.mean(a for a in acc[-5:] if a is not None)),
        totalTimeS=t_cum[-1], totalEnergyJ=e_cum[-1],
        medianRoundS=r2(st.median(rs[1:])), medianOverheadS=r2(st.median(
            (f(r["agg_s"]) or 0) + (f(r["eval_s"]) or 0) for r in rounds[1:])),
        target=dict(tau=tau, w=W, round=rstar,
                    timeS=t_cum[rstar - 1] if rstar else None,
                    energyJ=e_cum[rstar - 1] if rstar else None),
        worstClient=last.get("worst"), bestClient=last.get("best"), clientGap=last.get("gap"),
        perClientFinal=last.get("perClient"),
        fairnessByRound=[{k: v for k, v in x.items() if k != "perClient"} for x in fair],
        rounds=[[i + 1, r2(a), t, e] for i, (a, t, e) in enumerate(zip(acc, t_cum, e_cum))],
        boards=boards,
        hyper=dict(lr=cfg.get("lr"), mu=cfg.get("mu"), qfedavg_L=cfg.get("qfedavg_L"),
                   yogi_lr=cfg.get("yogi_lr"), yogi_tau=cfg.get("yogi_tau"),
                   localEpochs=cfg.get("local_epochs"), rounds=cfg.get("num_rounds")))


def agg(vals):
    v = [x for x in vals if x is not None]
    if not v:
        return None
    return dict(mean=r2(st.mean(v)), sd=r2(st.stdev(v)) if len(v) > 1 else 0.0,
                min=r2(min(v)), max=r2(max(v)), n=len(v))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--results", nargs="+", required=True)
    ap.add_argument("--out", default="hivefl-results.json")
    a = ap.parse_args()
    dirs = []
    for root in a.results:
        dirs += glob.glob(os.path.join(os.path.expanduser(root), "**", "hivefl_*_r100_*"), recursive=True)
    dirs = sorted({d for d in dirs if os.path.exists(os.path.join(d, "rounds.csv"))})
    runs, seen = [], set()
    for d in dirs:
        try:
            r = one_run(d)
        except Exception as e:                       # noqa: BLE001
            print(f"skip {os.path.basename(d)}: {e}")
            continue
        if r is None or r["model"] is None or r["runId"] in seen:
            continue
        seen.add(r["runId"])
        runs.append(r)

    configs = {}
    for r in runs:
        configs.setdefault(r["configId"], []).append(r)
    out_cfg = []
    for cid, rr in sorted(configs.items()):
        rr = sorted(rr, key=lambda x: x["seed"])
        x = rr[0]
        reached = [s["target"]["round"] is not None for s in rr]
        out_cfg.append(dict(
            id=cid, dataset=x["dataset"], model=x["model"], algorithm=x["algorithm"], batch=x["batch"],
            seeds=[s["seed"] for s in rr], runIds=[s["runId"] for s in rr],
            reachedTargetAllSeeds=all(reached), reachedTargetSeeds=sum(reached),
            finalAccuracy=agg([s["finalAccuracy"] for s in rr]),
            worstClient=agg([s["worstClient"] for s in rr]),
            clientGap=agg([s["clientGap"] for s in rr]),
            targetRound=agg([s["target"]["round"] for s in rr]),
            timeToTargetS=agg([s["target"]["timeS"] for s in rr]),
            energyToTargetJ=agg([s["target"]["energyJ"] for s in rr]),
            totalTimeS=agg([s["totalTimeS"] for s in rr]),
            totalEnergyJ=agg([s["totalEnergyJ"] for s in rr])))

    doc = dict(
        schemaVersion=2,
        study="HIVE-FL",
        units=dict(accuracy="percent", time="seconds", energy="joules"),
        roundsColumns=["round", "accuracy", "cumulativeTimeS", "cumulativeEnergyJ"],
        definitions=__doc__.split("Definitions (match the paper):")[1].strip(),
        cluster=dict(
            boards=[dict(site=s, board=b, tier=t) for s, b, t in BOARDS],
            tiers=TIERS, server="RTX 5070 Ti workstation (aggregation and test-set evaluation)",
            network="wired 100 Mbps switch", framework="NVIDIA FLARE 2.4.2",
            power="on-board INA3221 monitors sampled at 10 Hz",
            isicHospitalSite={"0": "agx1", "1": "agx2", "2": "agx3", "3": "nano1", "4": "nano2", "5": "nano3"}),
        datasets=DATASETS,
        models={k: dict(name=v[0], family=v[1]) for k, v in MODELS.items()},
        algorithms=ALGO_NAME,
        configurations=out_cfg,
        runs=runs)
    with open(a.out, "w") as fh:
        json.dump(doc, fh, separators=(",", ":"))
    for c in out_cfg:
        if len(c["seeds"]) != len(set(c["seeds"])):
            print(f"WARNING {c['id']}: repeated seeds {c['seeds']} (duplicate run folders?)")
    by = {}
    for c in out_cfg:
        by[(c["dataset"], c["model"])] = by.get((c["dataset"], c["model"]), 0) + 1
    print(f"{len(runs)} runs, {len(out_cfg)} configurations -> {a.out} ({os.path.getsize(a.out) / 1e6:.1f} MB)")
    for k, v in sorted(by.items()):
        print(f"  {k[0]:8s} {k[1]:16s} {v} configs")
    print("configuration                          seeds  reached  final  worst  E_target(kJ)")
    for c in out_cfg:
        e = c["energyToTargetJ"]
        print(f"  {c['id']:36s} {len(c['seeds'])}      {c['reachedTargetSeeds']}/{len(c['seeds'])}    "
              f"{c['finalAccuracy']['mean']:5.1f}  {(c['worstClient'] or {}).get('mean', float('nan')):5.1f}  "
              f"{e['mean'] / 1000 if e else float('nan'):8.1f}")


if __name__ == "__main__":
    main()
