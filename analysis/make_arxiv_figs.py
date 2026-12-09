"""Figures for the HIVE-FL arXiv version, from the VDDQ-corrected cleaned export.
python make_arxiv_figs.py corr.json   -> figs/*.pdf (+ .png previews)"""
import os; os.makedirs("figs", exist_ok=True)
import json, sys, statistics as st
from collections import defaultdict
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.patches import Patch

plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 8, "axes.titlesize": 8.5, "axes.labelsize": 8,
                     "xtick.labelsize": 7.2, "ytick.labelsize": 7.2, "axes.spines.top": False, "axes.spines.right": False,
                     "axes.labelweight": "bold", "pdf.fonttype": 42, "axes.grid": True, "grid.alpha": .25, "grid.linewidth": .5})
INK = "#1d2433"
ALG = {"fedavg": ("FedAvg", "#1d2433", "o"), "fedprox": ("FedProx", "#d1453b", "^"), "fedyogi": ("FedYogi", "#5b8a2a", "D"),
       "qfedavg": ("q-FedAvg", "#6b7280", "s"), "oort_yogi": ("Oort+Yogi", "#1b8aa6", "*")}
MOD = {"deit_tiny": ("DeiT-Tiny", "#1b8aa6"), "mobilevit_xs": ("MobileViT-XS", "#d6862a"),
       "mobilenetv2": ("MobileNetV2", "#d94f8a"), "efficientnet_b0": ("EfficientNet-B0", "#5b9a35")}
DS = {"femnist": ("FEMNIST", "Accuracy (%)", 87), "isic": ("Fed-ISIC2019", "Balanced accuracy (%)", 55)}
C_COMP, C_WAIT, C_OVER = "#1b8aa6", "#9eacbd", "#c0392b"

d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "corr.json"))
by = defaultdict(dict)
for r in d["runs"]:
    by[r["configId"]][r["seed"]] = r
RUNS = {k: list(v.values()) for k, v in by.items()}          # all seeds available
FULL = {k: v for k, v in RUNS.items() if len(v) == 3}
E_ = lambda r: r["target"]["energyJ"] / 1e3 if r.get("target") and r["target"].get("round") else None

def m(rs, f):
    v = [f(r) for r in rs]
    return (None, None) if any(x is None for x in v) else (st.mean(v), st.stdev(v) if len(v) > 1 else 0)

def save(fig, name):
    fig.savefig(f"figs/{name}.pdf", bbox_inches="tight", pad_inches=0.02)
    fig.savefig(f"figs/{name}.png", dpi=200, bbox_inches="tight", pad_inches=0.02)
    plt.close(fig)

# ---------- Fig. 2: convergence (DeiT, B=32) and energy to target (all models, B=32)
fig, ax = plt.subplots(2, 2, figsize=(7.16, 4.6), gridspec_kw=dict(wspace=.22, hspace=.42)); ax = ax.ravel()
for i, ds in enumerate(("femnist", "isic")):
    a = ax[i]; name, ylab, tau = DS[ds]
    for alg, (lab, col, _) in ALG.items():
        k = f"{ds}|deit_tiny|{alg}|32"
        if k not in FULL: continue
        R = FULL[k]; n = min(len(r["rounds"]) for r in R)
        acc = np.array([[r["rounds"][j][1] for j in range(n)] for r in R], dtype=float)
        x = [R[0]["rounds"][j][0] for j in range(n)]
        a.plot(x, acc.mean(0), color=col, lw=1.0, label=lab)
        a.fill_between(x, acc.min(0), acc.max(0), color=col, alpha=.15, lw=0)
    a.axhline(tau, color=INK, ls="--", lw=.7)
    a.set_ylim((75, 90) if ds == "femnist" else (25, 75)); a.set_xlim(0, 100)
    a.set_xlabel("Communication round"); a.set_ylabel(ylab); a.set_title(f"({'ab'[i]}) {name}", fontweight="bold")
top_guess = {"femnist": 300, "isic": 110}
for i, ds in enumerate(("femnist", "isic")):
    a = ax[2 + i]; algs = [x for x in ALG if ds == "femnist" or x != "oort_yogi"]
    w = .8 / len(algs); top = 0
    for j, mod in enumerate(MOD):
        for q, alg in enumerate(algs):
            k = f"{ds}|{mod}|{alg}|32"; x = j + (q - (len(algs) - 1) / 2) * w
            if k not in FULL: continue
            mu, sd = m(FULL[k], E_)
            if mu is None:
                a.bar(x, 4, w * .9, color="white", edgecolor="#8a94a6", hatch="////", lw=.5); continue
            a.bar(x, mu, w * .9, color=ALG[alg][1], yerr=sd, error_kw=dict(lw=.5, capsize=1), lw=0)
            a.text(x, mu + sd + top_guess[ds] * .015, f"{mu:.0f}", ha="center", va="bottom", rotation=90, fontsize=5.5)
            top = max(top, mu + sd)
    a.set_ylim(0, top * 1.25); a.set_xticks(range(4)); a.set_xticklabels([MOD[x][0] for x in MOD], rotation=20, ha="right")
    a.set_ylabel("Energy to target (kJ)"); a.set_title(f"({'cd'[i]}) {DS[ds][0]}", fontweight="bold"); a.grid(axis="x", visible=False)
h = [Line2D([], [], color=c, lw=1.4, label=l) for l, c, _ in ALG.values()] + [Patch(facecolor="white", edgecolor="#8a94a6", hatch="////", label="Not reached")]
fig.legend(handles=h, loc="upper center", ncol=6, frameon=False, bbox_to_anchor=(.5, 1.03), fontsize=7.5)
save(fig, "arxiv_fig2_convergence_energy")

# ---------- Fig. 3: Pareto, every configuration and batch size
fig, ax = plt.subplots(1, 1, figsize=(3.5, 3.35)); ax = [ax]
SZ = {16: 14, 32: 30, 64: 58}
for i, ds in enumerate(("isic",)):
    a = ax[0]; pts = []
    for k, R in FULL.items():
        if not k.startswith(ds + "|"): continue
        e, _ = m(R, E_)
        if e is None: continue
        acc = st.mean(r["finalAccuracy"] for r in R); _, mod, alg, b = k.split("|"); pts.append((e, acc, mod, alg, int(b), k))
    pts.sort(); best = -1; front = []
    for p in pts:
        if round(p[1], 1) > best: front.append(p); best = round(p[1], 1)
    fset = {p[5] for p in front}
    a.plot([p[0] for p in front], [p[1] for p in front], color="#5b8a2a", lw=1.3, zorder=2)
    for e, acc, mod, alg, b, k in pts:
        col = MOD[mod][1]; mk = ALG[alg][2]
        if k in fset:
            a.scatter(e, acc, s=SZ[b] * 1.3, marker=mk, color=col, edgecolor="none", zorder=4)
        else:
            a.scatter(e, acc, s=SZ[b] * .8, marker=mk, facecolor="none", edgecolor=col, lw=.9, alpha=.6, zorder=1)
    a.set_xscale("log"); ticks = [t for t in (20, 30, 50, 100, 200, 300) if pts[0][0] * .85 <= t <= pts[-1][0] * 1.15]
    a.set_xticks(ticks); a.set_xticklabels([str(t) for t in ticks]); a.minorticks_off()
    lo = min(p[1] for p in pts); a.set_ylim(lo - 1.5, max(p[1] for p in pts) + 1)
    a.set_xlabel("Energy to target (kJ, log scale)", fontsize=8.5); a.set_ylabel(DS[ds][1], fontsize=8.5); a.tick_params(labelsize=8)
hm = [Line2D([], [], marker="o", ls="", color=c, label=l, markersize=4.5) for l, c in MOD.values()]
ha = [Line2D([], [], marker=mk, ls="", markerfacecolor="none", markeredgecolor=INK, label=l, markersize=4.5) for k_, (l, _, mk) in ALG.items() if k_ != "oort_yogi"]
hb = [Line2D([], [], marker="o", ls="", markerfacecolor="none", markeredgecolor=INK, markersize=np.sqrt(SZ[b]) * .75, label=f"B={b}") for b in sorted(SZ)]
rows = [hm, ha, hb + [Line2D([], [], color="#5b8a2a", lw=1.3, label="Frontier")]]
fig.legend(handles=[r[c] for c in range(4) for r in rows], loc="lower center", ncol=4, frameon=False, bbox_to_anchor=(.5, .9), fontsize=7.6, columnspacing=.9, handletextpad=.25, labelspacing=.45)
save(fig, "arxiv_fig3_pareto")

# ---------- New figure: batch size x architecture on Fed-ISIC2019 (FedAvg)
fig, ax = plt.subplots(1, 3, figsize=(7.16, 2.6), gridspec_kw=dict(wspace=.42))
metrics = [("finalAccuracy", "Balanced accuracy (%)", lambda r: r["finalAccuracy"]),
           ("worstClient", "Worst hospital (%)", lambda r: r["worstClient"]),
           ("E", "Energy to target (kJ)", E_)]
for i, (key, lab, f) in enumerate(metrics):
    a = ax[i]
    for mod, (name, col) in MOD.items():
        xs, ys, es, part = [], [], [], False
        for b in (16, 32, 64):
            R = RUNS.get(f"isic|{mod}|fedavg|{b}", [])
            v = [f(r) for r in R]
            if not v or any(x is None for x in v): continue   # n.r. on some seed: omit, as in Table V
            xs.append(b); ys.append(st.mean(v)); es.append(st.stdev(v) if len(v) > 1 else 0); part |= len(v) < 3
        a.errorbar(xs, ys, yerr=es, color=col, marker="o", ms=3, lw=1.1, capsize=1.5, elinewidth=.5,
                   ls="-", label=name)
    a.set_xscale("log", base=2); a.set_xticks([16, 32, 64]); a.set_xticklabels(["16", "32", "64"]); a.minorticks_off()
    a.set_xlabel("Batch size B"); a.set_ylabel(lab); a.set_title(f"({'abc'[i]})", fontweight="bold")
h, l = ax[0].get_legend_handles_labels(); fig.legend(h, l, loc="upper center", ncol=4, frameon=False, bbox_to_anchor=(.5, 1.1), fontsize=7.2)
save(fig, "arxiv_fig_batch_arch_isic")

# ---------- Fig. 4: hardware (DeiT-Tiny FedAvg)
fig, ax = plt.subplots(2, 2, figsize=(7.16, 4.3), gridspec_kw=dict(wspace=.3, hspace=.45)); ax = ax.ravel()
for i, ds in enumerate(("femnist", "isic")):
    a = ax[i]; R = FULL[f"{ds}|deit_tiny|fedavg|32"]
    rnd = st.median(r["medianRoundS"] for r in R); busy = defaultdict(list)
    for r in R:
        for b in r["boards"]: busy[b["site"]].append(b["medianBusyS"])
    busy = {k: st.median(v) for k, v in busy.items()}
    sites = sorted(busy, key=lambda s: (s[0] != "a", s)); mx = max(busy.values()); ov = rnd - mx
    y = np.arange(len(sites))
    for j, s in enumerate(sites):
        b = busy[s]
        a.barh(j, b, color=C_COMP, height=.7); a.barh(j, mx - b, left=b, color=C_WAIT, height=.7); a.barh(j, ov, left=mx, color=C_OVER, height=.7)
        if b / rnd > .14: a.text(b / 2, j, f"{b:.0f}", color="white", ha="center", va="center", fontsize=6)
        if (mx - b) / rnd > .14: a.text(b + (mx - b) / 2, j, f"{mx-b:.0f}", color=INK, ha="center", va="center", fontsize=6)
    a.text(rnd + .5, 0, f"{ov:.1f}", fontsize=6, va="center", color=C_OVER)
    a.set_yticks(y); a.set_yticklabels(sites); a.invert_yaxis(); a.set_xlim(0, rnd * 1.12)
    a.set_xlabel("Seconds per round"); a.set_title(f"({'ab'[i]}) {DS[ds][0]}", fontweight="bold"); a.text(.99, 1.0, f"round {rnd:.1f} s", transform=a.transAxes, ha="right", va="bottom", fontsize=6.2, color=INK); a.grid(axis="y", visible=False)
# per-step tier
a = ax[2]; R = FULL["femnist|deit_tiny|fedavg|32"]; T = defaultdict(lambda: [[], []])
for r in R:
    for b in r["boards"]: T[b["tier"]][0].append(b["secPerStep"]); T[b["tier"]][1].append(b["joulePerStep"])
order = [("agx_maxn", "AGX\nOrin"), ("nano_maxn_super", "Nano\nSUPER"), ("nano_15w", "Nano\n15 W")]
base = [st.mean(T["agx_maxn"][0]), st.mean(T["agx_maxn"][1])]
for j, (t, lab) in enumerate(order):
    tv, ev = st.mean(T[t][0]) / base[0], st.mean(T[t][1]) / base[1]
    a.bar(j - .18, tv, .34, color=C_COMP); a.bar(j + .18, ev, .34, color="#d6862a")
    if j: a.text(j - .18, tv + .05, f"{tv:.1f}", ha="center", fontsize=6); a.text(j + .18, ev + .05, f"{ev:.2f}", ha="center", fontsize=6)
a.set_xticks(range(3)); a.set_xticklabels([l for _, l in order]); a.set_ylabel("Per step vs AGX (×)"); a.set_title("(c) Per-step cost", fontweight="bold")
a.legend(handles=[Patch(color=C_COMP, label="Time"), Patch(color="#d6862a", label="Energy")], fontsize=6.5, frameon=False, loc="upper left")
# batch
a = ax[3]
for ds, ls in (("femnist", "-"), ("isic", "--")):
    t32 = st.mean(r["totalTimeS"] for r in FULL[f"{ds}|deit_tiny|fedavg|32"]); e32 = st.mean(r["totalEnergyJ"] for r in FULL[f"{ds}|deit_tiny|fedavg|32"])
    tb = [st.mean(r["totalTimeS"] for r in FULL[f"{ds}|deit_tiny|fedavg|{b}"]) / t32 for b in (16, 32, 64)]
    eb = [st.mean(r["totalEnergyJ"] for r in FULL[f"{ds}|deit_tiny|fedavg|{b}"]) / e32 for b in (16, 32, 64)]
    a.plot([16, 32, 64], tb, ls=ls, marker="o", ms=2.5, color=C_COMP, lw=1); a.plot([16, 32, 64], eb, ls=ls, marker="s", ms=2.5, color="#d6862a", lw=1)
a.set_xscale("log", base=2); a.set_xticks([16, 32, 64]); a.set_xticklabels(["16", "32", "64"]); a.minorticks_off()
a.set_xlabel("Batch size B"); a.set_ylabel("Full run vs B=32 (×)"); a.set_title("(d) Batch size", fontweight="bold")
a.legend(handles=[Line2D([], [], color=INK, ls="-", label="FEMNIST"), Line2D([], [], color=INK, ls="--", label="Fed-ISIC2019")], fontsize=6.5, frameon=False)
fig.legend(handles=[Patch(color=C_COMP, label="Compute"), Patch(color=C_WAIT, label="Waiting"), Patch(color=C_OVER, label="Overhead")],
           loc="upper center", ncol=3, frameon=False, bbox_to_anchor=(.5, 1.03), fontsize=7.5)
save(fig, "arxiv_fig4_hardware")
print("figures written to figs/")
