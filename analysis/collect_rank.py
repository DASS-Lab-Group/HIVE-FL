#!/usr/bin/env python3
"""
collect_rank.py: per-run metrics, mean +/- SD over seeds, paired tests and
ties for the HiveFL testbed grids.

    python collect_rank.py --results ~/fl_results --out summary --filter femnist
    python collect_rank.py --results ~/fl_results --out summary_isic --filter isic

Per run (from rounds.csv / clients.csv / config.json):
  final_acc, final_bacc       global accuracy at the last round (mean of last 5 rounds also kept)
  worst10, jfi                worst-10% client accuracy and Jain index at the last client eval
  train_h                     sum of round times (training wall time, excludes server eval)
  round_s                     median round time (round 1 excluded: start-up)
  energy_kj                   board energy of all client tasks (raw rail energy)
  energy_net_kj               minus idle power x busy time (idle-subtracted)
  t_target_h, e_target_kj     time / energy until accuracy stays >= target for 5 rounds
  straggler split             per round, the client with the longest RTT: its compute and comm
Pairs: paired t-test over seeds (same seed = same init, selection and batch order),
Holm-corrected within each model and metric; a pair is a tie when the corrected
p >= 0.05 or the mean gap is below the larger seed SD.
"""
import argparse, csv, glob, json, math, os, re, statistics as st
from itertools import combinations

ALGOS = ["fedavg", "fedprox", "fedyogi", "qfedavg", "oort_yogi"]


def f(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return float("nan")


def run_metrics(d, target, metric):
    cfg = json.load(open(os.path.join(d, "config.json")))
    rounds = list(csv.DictReader(open(os.path.join(d, "rounds.csv"))))
    clients = list(csv.DictReader(open(os.path.join(d, "clients.csv"))))
    acc = [f(r.get(metric) or r["global_acc"]) for r in rounds]
    rs = [f(r["round_s"]) for r in rounds]
    en = [f(r["boards_energy_task_j"]) for r in rounds]
    last = [r for r in rounds if r.get("local_acc_worst10")]
    m = dict(
        job=os.path.basename(d), model=cfg["model"], algo=cfg["algorithm"], seed=cfg["seed_index"],
        rounds=len(rounds),
        final_acc=f(rounds[-1]["global_acc"]),
        final_bacc=f(rounds[-1].get("global_bacc")),
        last5_acc=st.mean(f(r["global_acc"]) for r in rounds[-5:]),
        worst10=f(last[-1]["local_acc_worst10"]) if last else float("nan"),
        p10=f(last[-1]["local_acc_p10"]) if last else float("nan"),
        jfi=f(last[-1]["local_acc_jfi"]) if last else float("nan"),
        train_h=sum(rs) / 3600,
        round_s=st.median(rs[1:]),
        energy_kj=sum(en) / 1000,
        failed=sum(int(f(r["n_failed"]) or 0) for r in rounds),
    )
    net = 0.0
    for c in clients:
        net += f(c["energy_task_j"]) - f(c["idle_w"]) * f(c["client_busy_s"])
    m["energy_net_kj"] = net / 1000
    # time / energy to a stable target: first round r with acc >= target for r..r+4
    m["t_target_h"] = m["e_target_kj"] = float("nan")
    for i in range(len(acc) - 4):
        if all(a >= target for a in acc[i:i + 5]):
            m["t_target_h"] = sum(rs[:i + 1]) / 3600
            m["e_target_kj"] = sum(en[:i + 1]) / 1000
            m["r_target"] = i + 1
            break
    # straggler split: per round, the client that arrived last
    by_round = {}
    for c in clients:
        by_round.setdefault(c["round"], []).append(c)
    comp, comm, agx, nano, slow_nano = [], [], [], [], 0
    for r, cs in by_round.items():
        if r == "1":
            continue
        s = max(cs, key=lambda c: f(c["rtt_s"]))
        comp.append(f(s["client_busy_s"]))
        comm.append(max(f(s["comm_s"]), 0.0))
        slow_nano += s["board_type"] == "nano"
        agx += [f(c["client_busy_s"]) for c in cs if c["board_type"] == "agx"]
        nano += [f(c["client_busy_s"]) for c in cs if c["board_type"] == "nano"]
    m["strag_compute_s"] = st.median(comp)
    m["strag_comm_s"] = st.median(comm)
    m["agg_s"] = st.median(f(r["agg_s"]) for r in rounds[1:])
    m["nano_agx_busy_ratio"] = st.mean(nano) / st.mean(agx)
    m["straggler_is_nano"] = slow_nano / max(len(comp), 1)
    m["cfg_check"] = dict(lr=cfg["lr"], mu=cfg["mu"], L=cfg.get("qfedavg_L"),
                          yogi=(cfg["yogi_lr"], cfg["yogi_tau"]), E=cfg["local_epochs"],
                          B=cfg["batch_size"], R=cfg["num_rounds"], K=cfg["clients_per_round"])
    return m


def ttest_paired(a, b):
    d = [x - y for x, y in zip(a, b)]
    n = len(d)
    if n < 2:
        return float("nan")
    md, sd = st.mean(d), st.stdev(d)
    if sd == 0:
        return 0.0 if md != 0 else 1.0
    t = md / (sd / math.sqrt(n))
    try:
        from scipy import stats
        return float(2 * stats.t.sf(abs(t), n - 1))
    except ImportError:          # df = 2 closed form
        if n == 3:
            return 1 - abs(t) / math.sqrt(2 + t * t)
        return float("nan")


def holm(ps):
    order = sorted(range(len(ps)), key=lambda i: ps[i])
    out, m, run = [0] * len(ps), len(ps), 0
    for k, i in enumerate(order):
        run = max(run, min(1.0, (m - k) * ps[i]))
        out[i] = run
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--results", required=True)
    ap.add_argument("--out", default="summary")
    ap.add_argument("--filter", default="", help="femnist (no dataset tag) or e.g. isic")
    ap.add_argument("--target", type=float, default=87.0, help="accuracy target (%)")
    ap.add_argument("--metric", default="global_acc", help="global_acc or global_bacc for the target")
    a = ap.parse_args()
    dirs = sorted(d for d in glob.glob(os.path.join(os.path.expanduser(a.results), "hivefl_*_r100_*"))
                  if os.path.exists(os.path.join(d, "rounds.csv")))
    if a.filter == "femnist":
        dirs = [d for d in dirs if not re.search(r"hivefl_[a-z]+_(deit|mobilevit)", os.path.basename(d))]
    elif a.filter:
        dirs = [d for d in dirs if f"_{a.filter}_" in os.path.basename(d)]
    runs = [run_metrics(d, a.target, a.metric) for d in dirs]
    runs = [r for r in runs if r["rounds"] == r["cfg_check"]["R"]]
    os.makedirs(a.out, exist_ok=True)
    keys = [k for k in runs[0] if k != "cfg_check"]
    with open(os.path.join(a.out, "runs.csv"), "w", newline="") as fh:
        w = csv.DictWriter(fh, keys + ["cfg_check"])
        w.writeheader()
        for r in runs:
            w.writerow({**r, "cfg_check": json.dumps(r["cfg_check"])})

    metrics = ["final_acc", "final_bacc", "worst10", "jfi", "train_h", "round_s", "energy_kj",
               "energy_net_kj", "t_target_h", "e_target_kj", "strag_compute_s", "strag_comm_s",
               "nano_agx_busy_ratio", "straggler_is_nano"]
    agg_rows, pair_rows = [], []
    for model in sorted({r["model"] for r in runs}):
        algos = [x for x in ALGOS if any(r["model"] == model and r["algo"] == x for r in runs)]
        get = {x: sorted([r for r in runs if r["model"] == model and r["algo"] == x], key=lambda r: r["seed"])
               for x in algos}
        for x in algos:
            row = {"model": model, "algo": x, "n": len(get[x])}
            for k in metrics:
                v = [r[k] for r in get[x] if not math.isnan(r[k])]
                row[k + "_mean"] = st.mean(v) if v else float("nan")
                row[k + "_sd"] = st.stdev(v) if len(v) > 1 else float("nan")
            agg_rows.append(row)
        for k in ["final_acc", "final_bacc", "worst10", "train_h", "energy_kj", "t_target_h", "e_target_kj"]:
            pairs, ps = [], []
            for x, y in combinations(algos, 2):
                sx = {r["seed"]: r[k] for r in get[x]}
                sy = {r["seed"]: r[k] for r in get[y]}
                common = sorted(set(sx) & set(sy))
                va, vb = [sx[s] for s in common], [sy[s] for s in common]
                if any(math.isnan(v) for v in va + vb) or len(common) < 2:
                    continue
                pairs.append((x, y, va, vb))
                ps.append(ttest_paired(va, vb))
            if not ps:
                continue
            for (x, y, va, vb), p, pc in zip(pairs, ps, holm(ps)):
                gap = st.mean(va) - st.mean(vb)
                sd = max(st.stdev(va), st.stdev(vb))
                pair_rows.append(dict(model=model, metric=k, a=x, b=y, mean_a=st.mean(va), mean_b=st.mean(vb),
                                      gap=gap, p=p, p_holm=pc, tie=(pc >= 0.05) or abs(gap) < sd, n=len(va)))
    for name, rows in (("by_algo.csv", agg_rows), ("pairs.csv", pair_rows)):
        with open(os.path.join(a.out, name), "w", newline="") as fh:
            w = csv.DictWriter(fh, list(rows[0]))
            w.writeheader()
            w.writerows(rows)
    print(f"{len(runs)} complete runs -> {a.out}/runs.csv, by_algo.csv, pairs.csv")


if __name__ == "__main__":
    main()
