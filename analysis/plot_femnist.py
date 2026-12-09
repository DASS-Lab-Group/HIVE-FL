#!/usr/bin/env python3
"""Figures for the FEMNIST ViT testbed grid.  python plot_femnist.py <fl_results> <out_dir>"""
import csv, glob, json, os, sys, statistics as st
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.backends.backend_pdf import PdfPages

RES, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
ALGOS = ["fedavg", "fedprox", "fedyogi", "qfedavg", "oort_yogi"]
NAME = {"fedavg": "FedAvg", "fedprox": "FedProx", "fedyogi": "FedYogi", "qfedavg": "q-FedAvg", "oort_yogi": "Oort+Yogi"}
COL = dict(zip(ALGOS, ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4"]))
MRK = dict(zip(ALGOS, ["o", "s", "^", "D", "v"]))
MODELS = {"deit_tiny": "DeiT-Tiny", "mobilevit_xs": "MobileViT-XS"}
DEV = {"agx": "#2a78d6", "nano": "#eb6834"}
INK, MUTED, GRID = "#1f2328", "#57606a", "#e6e8eb"
plt.rcParams.update({"font.size": 9, "axes.edgecolor": MUTED, "axes.labelcolor": INK, "xtick.color": MUTED,
                     "ytick.color": MUTED, "axes.spines.top": False, "axes.spines.right": False,
                     "axes.grid": True, "grid.color": GRID, "grid.linewidth": 0.6, "legend.frameon": False,
                     "savefig.dpi": 200, "savefig.bbox": "tight"})


def load():
    runs = {}
    for d in sorted(glob.glob(os.path.join(RES, "hivefl_*_r100_*"))):
        b = os.path.basename(d)
        if "isic" in b:
            continue
        cfg = json.load(open(os.path.join(d, "config.json")))
        R = list(csv.DictReader(open(os.path.join(d, "rounds.csv"))))
        C = list(csv.DictReader(open(os.path.join(d, "clients.csv"))))
        runs[(cfg["model"], cfg["algorithm"], cfg["seed_index"])] = (R, C)
    return runs


runs = load()
figs = []


def curves(model, algo, key):
    out = []
    for s in range(3):
        R, _ = runs[(model, algo, s)]
        acc = np.array([float(r["global_acc"]) for r in R])
        t = np.cumsum([float(r["round_s"]) for r in R]) / 3600
        e = np.cumsum([float(r["boards_energy_task_j"]) for r in R]) / 1000
        out.append((acc, t, e))
    return out


# ---------- Fig 0: convergence vs round ----------
fig, axs = plt.subplots(1, 2, figsize=(7.2, 2.8), sharey=True)
for ax, (m, mn) in zip(axs, MODELS.items()):
    for a in ALGOS:
        c = curves(m, a, "t")
        accs = np.array([x[0] for x in c]); r = np.arange(1, accs.shape[1] + 1)
        ax.fill_between(r, accs.min(0), accs.max(0), color=COL[a], alpha=0.15, lw=0)
        ax.plot(r, accs.mean(0), color=COL[a], lw=1.6, label=NAME[a])
    ax.set_ylim(0, 100); ax.set_xlim(0, 100); ax.set_title(mn, color=INK, fontsize=10, loc="left")
    ax.set_xlabel("Communication round")
axs[0].set_ylabel("Global accuracy (%)")
axs[1].legend(loc="lower right", fontsize=8)
fig.suptitle("Convergence by round (mean, band = min-max of 3 seeds). After round 1: FedAvg, FedProx, q-FedAvg 66-74%; FedYogi, Oort+Yogi far lower",
             x=0.0, ha="left", fontsize=9, color=MUTED, y=1.02)
fig.savefig(f"{OUT}/fig0_convergence_rounds.png"); figs.append(fig)

# ---------- Fig 1: convergence vs wall time ----------
fig, axs = plt.subplots(1, 2, figsize=(7.2, 2.8), sharey=True)
for ax, (m, mn) in zip(axs, MODELS.items()):
    for a in ALGOS:
        c = curves(m, a, "t")
        acc = np.mean([x[0] for x in c], 0)
        lo = np.min([x[0] for x in c], 0); hi = np.max([x[0] for x in c], 0)
        t = np.mean([x[1] for x in c], 0)
        ax.fill_between(t, lo, hi, color=COL[a], alpha=0.15, lw=0)
        ax.plot(t, acc, color=COL[a], lw=1.6, label=NAME[a])
    ax.set_ylim(80, 89.5); ax.set_title(mn, color=INK, fontsize=10, loc="left")
    ax.set_xlabel("Wall time on testbed (h)")
axs[0].set_ylabel("Global accuracy (%)")
axs[1].legend(loc="lower right", fontsize=8)
fig.suptitle("All algorithms end within 0.7 points; FedYogi and Oort+Yogi climb more slowly (mean, band = min-max of 3 seeds)",
             x=0.0, ha="left", fontsize=9, color=MUTED, y=1.02)
fig.savefig(f"{OUT}/fig1_convergence_time.png"); figs.append(fig)

# ---------- Fig 2: time and energy to target vs target level ----------
targets = np.arange(80, 88.6, 0.5)
fig, axs = plt.subplots(2, 2, figsize=(7.2, 4.8), sharex=True)
for j, (m, mn) in enumerate(MODELS.items()):
    for a in ALGOS:
        c = curves(m, a, "t")
        T, E = [], []
        for tg in targets:
            ts, es = [], []
            for acc, t, e in c:
                hit = next((i for i in range(len(acc) - 4) if (acc[i:i + 5] >= tg).all()), None)
                if hit is None:
                    ts.append(np.nan); es.append(np.nan)
                else:
                    ts.append(t[hit]); es.append(e[hit])
            T.append(np.mean(ts) if not np.isnan(ts).any() else np.nan)
            E.append(np.mean(es) if not np.isnan(es).any() else np.nan)
        axs[0, j].plot(targets, T, color=COL[a], lw=1.6, marker=MRK[a], ms=3.5, label=NAME[a])
        axs[1, j].plot(targets, E, color=COL[a], lw=1.6, marker=MRK[a], ms=3.5, label=NAME[a])
    axs[0, j].set_title(mn, color=INK, fontsize=10, loc="left")
    axs[1, j].set_xlabel("Accuracy target (%), held for 5 rounds")
axs[0, 0].set_ylabel("Time to target (h)"); axs[1, 0].set_ylabel("Board energy to target (kJ)")
axs[0, 1].legend(fontsize=8, loc="upper left")
fig.suptitle("FedAvg is cheapest at every target; FedYogi and Oort+Yogi pay a start-up cost. Line ends = target not held by all 3 seeds",
             x=0.0, ha="left", fontsize=9, color=MUTED, y=1.01)
fig.savefig(f"{OUT}/fig2_cost_to_target.png"); figs.append(fig)

# ---------- Fig 3: round timeline (Gantt) ----------
fig, axs = plt.subplots(1, 2, figsize=(7.2, 2.9), sharey=True)
for ax, (m, mn) in zip(axs, MODELS.items()):
    R, C = runs[(m, "fedavg", 0)]
    r = "50"
    rs = float(next(x for x in R if x["round"] == r)["round_s"])
    cs = sorted([c for c in C if c["round"] == r], key=lambda c: c["site"])
    slow = max(cs, key=lambda c: float(c["client_busy_s"]))
    for i, c in enumerate(cs):
        b = float(c["client_busy_s"]); y = len(cs) - 1 - i
        ax.barh(y, b, color=DEV[c["board_type"]], height=0.6, edgecolor="white", linewidth=1)
        if c is slow:
            ax.barh(y, rs - b, left=b, color="#8c959f", height=0.6, edgecolor="white", linewidth=1)
        else:
            ax.barh(y, rs - b, left=b, color="#d0d7de", height=0.6, edgecolor="white", linewidth=1, hatch="///")
    ax.set_yticks(range(len(cs))); ax.set_yticklabels([c["site"] for c in reversed(cs)])
    ax.set_xlabel("Time in round 50 (s)"); ax.set_title(f"{mn}  (round {rs:.0f} s)", color=INK, fontsize=10, loc="left")
    ax.grid(axis="y", visible=False)
from matplotlib.patches import Patch
axs[1].legend(handles=[Patch(color=DEV["agx"], label="Compute (AGX Orin)"), Patch(color=DEV["nano"], label="Compute (Orin Nano)"),
                       Patch(color="#8c959f", label="Overhead (straggler)"),
                       Patch(facecolor="#d0d7de", hatch="///", label="Waiting (incl. own transfer)")],
              fontsize=7.5, loc="upper center", bbox_to_anchor=(-0.1, -0.22), ncol=4)
fig.suptitle("The slowest Orin Nano sets every round; AGX boards wait about half the round (FedAvg, seed 0)",
             x=0.0, ha="left", fontsize=9, color=MUTED, y=1.02)
fig.savefig(f"{OUT}/fig3_round_timeline.png"); figs.append(fig)

# ---------- Fig 4: device profile ----------
prof = {}
for (m, a, s), (R, C) in runs.items():
    if a != "fedavg":
        continue
    for c in C:
        if c["round"] == "1" or float(c["steps"]) == 0:
            continue
        k = (m, c["board_type"]); prof.setdefault(k, {"ms": [], "j": [], "w": []})
        n = float(c["steps"])
        prof[k]["ms"].append(1000 * float(c["train_s"]) / n)
        prof[k]["j"].append(float(c["energy_train_j"]) / n)
        prof[k]["w"].append(float(c["avg_power_train_w"]))
fig, axs = plt.subplots(1, 3, figsize=(7.2, 2.5))
for ax, key, lab in zip(axs, ["ms", "j", "w"], ["Time per step (ms)", "Energy per step (J)", "Power while training (W)"]):
    x = np.arange(len(MODELS))
    for k, (dv, off) in enumerate([("agx", -0.18), ("nano", 0.18)]):
        v = [st.median(prof[(m, dv)][key]) for m in MODELS]
        bars = ax.bar(x + off, v, width=0.34, color=DEV[dv], edgecolor="white", linewidth=1,
                      label="AGX Orin" if dv == "agx" else "Orin Nano")
        for xb, vb in zip(x + off, v):
            ax.text(xb, vb, f"{vb:.0f}" if key != "j" else f"{vb:.2f}", ha="center", va="bottom", fontsize=7.5, color=INK)
    ax.set_xticks(x); ax.set_xticklabels(MODELS.values()); ax.set_title(lab, color=INK, fontsize=9, loc="left")
    ax.grid(axis="x", visible=False)
axs[0].legend(fontsize=7.5, loc="upper left")
fig.suptitle("Device profile (batch 32, median over FedAvg tasks): the Nano is ~1.9x slower but uses 23-32% less energy per step",
             x=0.0, ha="left", fontsize=9, color=MUTED, y=1.04)
fig.savefig(f"{OUT}/fig4_device_profile.png"); figs.append(fig)

# ---------- Fig 5: accuracy vs energy, every run ----------
fig, axs = plt.subplots(1, 2, figsize=(7.2, 2.9))
for ax, (m, mn) in zip(axs, MODELS.items()):
    for a in ALGOS:
        E = [sum(float(r["boards_energy_task_j"]) for r in runs[(m, a, s)][0]) / 1000 for s in range(3)]
        A = [float(runs[(m, a, s)][0][-1]["global_acc"]) for s in range(3)]
        ax.scatter(E, A, color=COL[a], marker=MRK[a], s=36, edgecolor="white", linewidth=1, label=NAME[a], zorder=3)
    ax.set_ylim(50, 92); ax.set_title(mn, color=INK, fontsize=10, loc="left"); ax.set_xlabel("Board energy for 100 rounds (kJ)")
axs[0].set_ylabel("Final accuracy (%)")
axs[1].legend(fontsize=7.5, loc="lower right")
fig.suptitle("Each point is one run: accuracy is nearly identical, energy separates q-FedAvg (and FedProx on DeiT)",
             x=0.0, ha="left", fontsize=9, color=MUTED, y=1.02)
fig.savefig(f"{OUT}/fig5_accuracy_energy.png"); figs.append(fig)

# ---------- Table: A, Aw10, dAbw (same metrics as the earlier paper), mean +/- SD ----------
rows = []
for m, mn in MODELS.items():
    for a in ALGOS:
        G, W, D = [], [], []
        for sd in range(3):
            d = next(x for x in glob.glob(os.path.join(RES, f"hivefl_{m}*_{a}_s{sd}_*")) if "isic" not in x)
            R = list(csv.DictReader(open(os.path.join(d, "rounds.csv"))))
            ce = [r for r in csv.DictReader(open(os.path.join(d, "client_eval.csv"))) if r["round"] == R[-1]["round"]]
            acc = np.sort([float(r["accuracy"]) for r in ce]); k = max(1, len(acc) // 10)
            G.append(float(R[-1]["global_acc"])); W.append(acc[:k].mean()); D.append(acc[-k:].mean() - acc[:k].mean())
        f2 = lambda v: f"{np.mean(v):.2f} \u00b1 {np.std(v, ddof=1):.2f}"
        rows.append([mn, NAME[a], f2(G), f2(W), f2(D)])
HDR = ["Model", "Algorithm", "A (%) \u2191", "A$_{w10}$ (%) \u2191", "\u0394A$_{bw}$ (pp) \u2193"]
with open(f"{OUT}/table_accuracy.csv", "w", newline="") as fh:
    w = csv.writer(fh); w.writerow(["Model", "Algorithm", "A (%)", "Aw10 (%)", "dAbw (pp)"]); w.writerows(rows)
fig, ax = plt.subplots(figsize=(7.2, 3.4)); ax.axis("off")
tb = ax.table(cellText=rows, colLabels=HDR, loc="center", cellLoc="center", colLoc="center")
tb.auto_set_font_size(False); tb.set_fontsize(8.5); tb.scale(1, 1.35)
for (i, j), c in tb.get_celld().items():
    c.set_edgecolor(GRID)
    if i == 0:
        c.set_text_props(weight="bold", color=INK); c.set_facecolor("#f6f8fa")
ax.set_title("FEMNIST (writer-grouped), round 100, mean \u00b1 SD over 3 seeds. A: global accuracy; A$_{w10}$: worst-decile clients;\n"
             "\u0394A$_{bw}$: best-worst decile gap. No pair differs significantly in A or A$_{w10}$ (paired t-test, Holm).",
             fontsize=8, color=MUTED, loc="left")
fig.savefig(f"{OUT}/table_accuracy.png"); figs.insert(0, fig)

# ---------- Hardware breakdown: table + stacked energy bars ----------
hw = {}
for m in MODELS:
    for a in ALGOS:
        acc = {k: [] for k in ["T", "ca", "cn", "ea", "en", "wa", "wn"]}
        for sd in range(3):
            R, C = runs[(m, a, sd)]
            rs = {r["round"]: float(r["round_s"]) for r in R}
            acc["T"].append(sum(rs.values()) / 3600)
            for bt, ck, ek, wk in (("agx", "ca", "ea", "wa"), ("nano", "cn", "en", "wn")):
                cs = [c for c in C if c["board_type"] == bt]
                acc[ck].append(np.mean([float(c["client_busy_s"]) for c in cs if c["round"] != "1"]))
                acc[ek].append(sum(float(c["energy_task_j"]) for c in cs) / 1000)
                acc[wk].append(sum(float(c["idle_w"]) * max(rs[c["round"]] - float(c["client_busy_s"]), 0) for c in cs) / 1000)
        hw[(m, a)] = {k: np.mean(v) for k, v in acc.items()}
rows = []
for m, mn in MODELS.items():
    for a in ALGOS:
        h = hw[(m, a)]
        rows.append([mn, NAME[a], f"{h['T']:.2f}", f"{h['ca']:.1f}", f"{h['cn']:.1f}", f"{h['ea']:.0f}", f"{h['en']:.0f}",
                     f"{h['wa']:.0f}", f"{h['wn']:.0f}", f"{h['ea'] + h['en'] + h['wa'] + h['wn']:.0f}"])
HW_HDR = ["Model", "Algorithm", "T (h)", "Compute\nAGX (s/rd)", "Compute\nNano (s/rd)", "E task\nAGX (kJ)", "E task\nNano (kJ)",
          "E waiting*\nAGX (kJ)", "E waiting*\nNano (kJ)", "E testbed*\n(kJ)"]
with open(f"{OUT}/table_hardware.csv", "w", newline="") as fh:
    w = csv.writer(fh); w.writerow([h.replace("\n", " ") for h in HW_HDR]); w.writerows(rows)
fig, ax = plt.subplots(figsize=(8.2, 3.6)); ax.axis("off")
tb = ax.table(cellText=rows, colLabels=HW_HDR, loc="center", cellLoc="center", colLoc="center",
              colWidths=[0.13, 0.1, 0.07, 0.095, 0.095, 0.085, 0.085, 0.095, 0.095, 0.09])
tb.auto_set_font_size(False); tb.set_fontsize(7.8); tb.scale(1, 1.3)
for (i, j), c in tb.get_celld().items():
    c.set_edgecolor(GRID)
    if i == 0:
        c.set_text_props(weight="bold", color=INK); c.set_facecolor("#f6f8fa"); c.set_height(c.get_height() * 1.8)
ax.set_title("Per board type, mean of 3 seeds. 4 AGX Orin + 4 Orin Nano in every round. Compute: mean per board per round. E task: energy while a board trains.\n"
             "*Waiting: estimated as idle power x time a board waits for the straggler; E testbed = task + waiting (all 8 boards).",
             fontsize=7.8, color=MUTED, loc="left")
fig.savefig(f"{OUT}/table_hardware.png"); figs.insert(1, fig)

fig, axs = plt.subplots(1, 2, figsize=(7.2, 3.0), sharey=False)
parts = [("ea", "AGX training", DEV["agx"], None), ("wa", "AGX waiting (est.)", "#9ec2ef", "///"),
         ("en", "Nano training", DEV["nano"], None), ("wn", "Nano waiting (est.)", "#f5b59b", "///")]
for ax, (m, mn) in zip(axs, MODELS.items()):
    x = np.arange(len(ALGOS)); bottom = np.zeros(len(ALGOS))
    for key, lab, colr, hatch in parts:
        v = np.array([hw[(m, a)][key] for a in ALGOS])
        ax.bar(x, v, bottom=bottom, color=colr, hatch=hatch, edgecolor="white", linewidth=1.2, width=0.62, label=lab)
        bottom += v
    for xi, b in zip(x, bottom):
        ax.text(xi, b, f"{b:.0f}", ha="center", va="bottom", fontsize=7.5, color=INK)
    ax.set_xticks(x); ax.set_xticklabels([NAME[a] for a in ALGOS], rotation=20, ha="right")
    ax.set_title(mn, color=INK, fontsize=10, loc="left"); ax.grid(axis="x", visible=False)
axs[0].set_ylabel("Energy for 100 rounds (kJ)")
axs[1].legend(fontsize=7.5, loc="upper center", bbox_to_anchor=(-0.1, -0.3), ncol=4)
fig.suptitle("Testbed energy by board type: the Nanos set the time, the AGX boards use most energy, about half of it waiting",
             x=0.0, ha="left", fontsize=9, color=MUTED, y=1.02)
fig.savefig(f"{OUT}/fig6_energy_by_board.png"); figs.append(fig)

# ---------- Next steps page: Fed-ISIC2019 ----------
fig = plt.figure(figsize=(7.6, 5.6))
fig.text(0.0, 0.97, "Next: Fed-ISIC2019, a dataset with natural heterogeneity", fontsize=12, weight="bold", color=INK)
desc = ("Dermoscopy images of skin lesions, 8 diagnosis classes, about 23k images (FLamby benchmark, NeurIPS 2022).\n"
        "Each client is a real hospital, so the heterogeneity is natural: different cameras, patient populations,\n"
        "class mixes and data volumes. Cross-silo protocol: all 6 hospitals train in every round.\n"
        "Metric: balanced accuracy (classes are imbalanced). RGB input, ImageNet-pretrained DeiT-Tiny and MobileViT-XS.")
fig.text(0.0, 0.925, desc, fontsize=8.8, color=INK, va="top", linespacing=1.5)
ax = fig.add_axes([0.0, 0.42, 1.0, 0.28]); ax.axis("off")
hosp = [["0", "agx1", "9,930", "2,483"], ["1", "agx2", "3,163", "791"], ["2", "agx3", "2,691", "672"],
        ["3", "nano1", "1,807", "452"], ["4", "nano2", "655", "164"], ["5", "nano3", "351", "88"]]
tb = ax.table(cellText=hosp, colLabels=["Hospital (client)", "Board", "Train images", "Test images"],
              loc="center", cellLoc="center", colLoc="center", colWidths=[0.2, 0.15, 0.17, 0.17])
tb.auto_set_font_size(False); tb.set_fontsize(8.5); tb.scale(1, 1.25)
for (i, j), c in tb.get_celld().items():
    c.set_edgecolor(GRID)
    if i == 0:
        c.set_text_props(weight="bold", color=INK); c.set_facecolor("#f6f8fa")
    elif j == 1:
        c.set_facecolor("#e8f1fb" if hosp[i - 1][1].startswith("agx") else "#fdeee7")
setup = ("Boards: 6 of the 8 (agx1-3 and nano1-3), one hospital per board; the largest hospitals go to the AGX boards.\n"
         "Heterogeneity: 28x gap between the largest and smallest hospital; 3 to 8 classes per hospital; mean JS distance 0.29.\n"
         "Algorithms: FedAvg, FedProx, FedYogi, q-FedAvg (Oort+Yogi has no clients to select when all 6 take part).\n"
         "Settings: 100 rounds, 2 local epochs, batch 32, 3 seeds; lr 0.003 (DeiT) and 0.01 (MobileViT), chosen by balanced accuracy.\n"
         "Status: 24 runs started Nov 4 at about 19:50 (34 s per DeiT round, 53 s per MobileViT round); expected to finish Fri Nov 6.")
fig.text(0.0, 0.37, setup, fontsize=8.6, color=INK, va="top", linespacing=1.55)
fig.text(0.0, 0.12, "After that", fontsize=10, weight="bold", color=INK)
fig.text(0.0, 0.09, "1. Batch 64 and 16 for both datasets (FEMNIST and Fed-ISIC2019), both ViTs.\n"
                    "2. Waiting energy measured from the board power traces.",
         fontsize=8.6, color=INK, va="top", linespacing=1.55)
fig.savefig(f"{OUT}/next_steps_fedisic.png"); figs.append(fig)

with PdfPages(f"{OUT}/hivefl_femnist_figures.pdf") as pdf:
    for f in figs:
        pdf.savefig(f)
print("done")
