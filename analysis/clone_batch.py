#!/usr/bin/env python3
"""
clone_batch.py (v2): copy finished B=32 jobs to other batch sizes with every other
setting unchanged (code, lr, mu, Yogi and q-FedAvg settings, data roots, boards),
and write a queue file in seed-major order.

New in v2
- --dataset femnist|isic picks the workload correctly (FEMNIST job names have no
  dataset tag, so v1 could also match Fed-ISIC2019 jobs).
- When a tuned rerun exists (job name ending in "t", e.g. ..._wired100t), only the
  tuned version is cloned, never both.
- Several models and algorithms in one call.

Examples (run in ~/fl/hivefl/flare):
    python clone_batch.py --dataset femnist --models mobilevit_xs --batches 16,64 --out queue_mvit_femnist.txt
    python clone_batch.py --dataset isic --models efficientnet_b0,mobilenetv2 --batches 16,64 --out queue_cnn_isic.txt
    python clone_batch.py ... --dry_run          # list what would be created, change nothing

Only the job name, job_tag and batch_size change. Existing target jobs are skipped,
so it is safe to rerun.
"""

import argparse
import glob
import json
import os
import re
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
ALGOS = {"femnist": "fedavg,fedprox,fedyogi,qfedavg,oort_yogi", "isic": "fedavg,fedprox,fedyogi,qfedavg"}


def find_sources(jobs_dir, dataset, model, algo, from_batch):
    out = []
    for p in glob.glob(os.path.join(jobs_dir, f"hivefl_*{model}*_ft_{algo}_s*_b{from_batch}_*")):
        name = os.path.basename(p.rstrip("/"))
        if not os.path.isdir(p) or name.endswith("_partial"):
            continue
        is_isic = name.startswith("hivefl_isic_")
        if (dataset == "isic") != is_isic:
            continue
        out.append(name)
    # keep the tuned rerun ("...t") when both versions exist for a seed
    by_seed = {}
    for n in out:
        seed = int(re.search(r"_s(\d+)_", n).group(1))
        by_seed.setdefault(seed, []).append(n)
    chosen = []
    for seed, names in sorted(by_seed.items()):
        tuned = [n for n in names if n.endswith("t")]
        chosen.append(sorted(tuned or names)[0])
    return chosen


def clone(jobs_dir, old, new, batch):
    src, dst = os.path.join(jobs_dir, old), os.path.join(jobs_dir, new)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    cfg = os.path.join(dst, "app", "config")
    sp = os.path.join(cfg, "config_fed_server.json")
    s = json.load(open(sp))
    args = s["workflows"][0]["args"]
    args["job_tag"], args["batch_size"] = new, int(batch)
    json.dump(s, open(sp, "w"), indent=2)
    cp = os.path.join(cfg, "config_fed_client.json")
    c = json.load(open(cp))
    c["executors"][0]["executor"]["args"]["job_tag"] = new
    json.dump(c, open(cp, "w"), indent=2)
    mp = os.path.join(dst, "meta.json")
    m = json.load(open(mp))
    m["name"] = new
    json.dump(m, open(mp, "w"), indent=2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--jobs_dir", default=os.path.join(HERE, "jobs"))
    ap.add_argument("--dataset", required=True, choices=["femnist", "isic"])
    ap.add_argument("--models", required=True, help="comma list: deit_tiny,mobilevit_xs,mobilenetv2,efficientnet_b0")
    ap.add_argument("--algos", default=None, help="comma list (default: all algorithms for the dataset)")
    ap.add_argument("--batches", default="16,64")
    ap.add_argument("--from_batch", default="32")
    ap.add_argument("--out", default=os.path.join(HERE, "queue_bs2.txt"))
    ap.add_argument("--dry_run", action="store_true")
    a = ap.parse_args()

    algos = (a.algos or ALGOS[a.dataset]).split(",")
    jobs, missing = [], []
    for model in a.models.split(","):
        for algo in algos:
            srcs = find_sources(a.jobs_dir, a.dataset, model, algo, a.from_batch)
            if len(srcs) < 3:
                missing.append(f"{model} {algo}: found {len(srcs)} B={a.from_batch} seeds")
            for old in srcs:
                for b in a.batches.split(","):
                    new = re.sub(rf"_b{a.from_batch}_", f"_b{b}_", old)
                    dst = os.path.join(a.jobs_dir, new)
                    if os.path.exists(dst):
                        print("exists, kept:", new)
                    elif a.dry_run:
                        print("would create:", new)
                    else:
                        clone(a.jobs_dir, old, new, b)
                        print("created:", new)
                    seed = int(re.search(r"_s(\d+)_", new).group(1))
                    jobs.append((seed, model, int(b), algo, dst))

    if missing:
        print("\nWARNING, fewer than 3 seeds found for:\n  " + "\n  ".join(missing))
    jobs.sort(key=lambda j: (j[0], j[1], j[2], j[3]))
    if a.dry_run:
        print(f"\n{len(jobs)} jobs would be queued (dry run, nothing written)")
        return
    with open(a.out, "w") as f:
        f.write("\n".join(f"submit_job {os.path.abspath(d)}" for *_, d in jobs) + "\n")
    print(f"\n{len(jobs)} jobs written to {a.out}")


if __name__ == "__main__":
    main()
