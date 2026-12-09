#!/usr/bin/env python3
"""
make_dataset_tiles.py
---------------------
Dataset tiles for the HIVE-FL overview figure (Fig. 1), made from our own
data so no outside images are needed.

  fedisic_tile_by_hospital.png   one random training image per hospital (2 x 3)
  fedisic_tile_by_class.png      one random image per class (2 x 4), backup
  femnist_tile_same_char.png     one character from 6 writer-grouped clients (2 x 3)
  femnist_tile_mixed.png         16 random characters (4 x 4), backup
  datasets_panel.png             FEMNIST and Fed-ISIC2019 tiles side by side, same
                                 2 x 3 shape and height, names underneath (use this)

Usage (RTX, any env with numpy and Pillow):
    python analysis/make_dataset_tiles.py \
        --isic ~/fl_data/fedisic --femnist $DATA/femnist_natural --out figs_tiles

Options: --char 13 (FEMNIST class: 0-9 digits, 10-35 A-Z, 36-61 a-z),
--seed 1 (change to redraw), --labels (print H0-H5 / C1-C8 on the tiles;
leave off to add labels in the figure tool instead), --white_ink.
Caption credit: Fed-ISIC2019 images from the ISIC 2019 challenge via FLamby;
FEMNIST from LEAF.
"""

import argparse
import json
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont

GUTTER_RGB = (205, 205, 205)   # light grey gaps so white-background tiles stay separate


def to_u8(a, transpose=False):
    a = np.asarray(a, dtype=np.float32)
    if transpose:
        a = a.T
    if a.max() <= 1.0:
        a = a * 255.0
    return np.clip(a, 0, 255).astype(np.uint8)


def font(size):
    try:
        return ImageFont.load_default(size=size)          # Pillow >= 10.1
    except TypeError:
        try:
            return ImageFont.truetype("DejaVuSans-Bold.ttf", size)
        except OSError:
            return ImageFont.load_default()


def grid(tiles, cols, size, gap, labels=None):
    rows = (len(tiles) + cols - 1) // cols
    g = Image.new("RGB", (cols * size + (cols + 1) * gap, rows * size + (rows + 1) * gap), GUTTER_RGB)
    d = ImageDraw.Draw(g)
    f = font(max(10, size // 7))
    for i, t in enumerate(tiles):
        x = gap + (i % cols) * (size + gap)
        y = gap + (i // cols) * (size + gap)
        g.paste(t.resize((size, size), Image.LANCZOS), (x, y))
        if labels:
            box = d.textbbox((0, 0), labels[i], font=f)
            w, h = box[2] - box[0], box[3] - box[1]
            d.rectangle([x + 3, y + 3, x + w + 9, y + h + 9], fill="white")
            d.text((x + 6 - box[0], y + 6 - box[1]), labels[i], fill="black", font=f)
    return g


def isic_tiles(root, out, rng, size, gap, labels):
    root = os.path.expanduser(root)
    meta = json.load(open(os.path.join(root, "meta.json")))
    n_h, n_c = int(meta["n_clients"]), int(meta["num_classes"])
    X = {k: np.load(os.path.join(root, f"client_{k}", "train_images.npy"), mmap_mode="r") for k in range(n_h)}
    Y = {k: np.load(os.path.join(root, f"client_{k}", "train_labels.npy")) for k in range(n_h)}

    by_h = [Image.fromarray(np.asarray(X[k][rng.integers(len(Y[k]))])) for k in range(n_h)]
    gh = grid(by_h, 3, size, gap, [f"H{k}" for k in range(n_h)] if labels else None)
    gh.save(os.path.join(out, "fedisic_tile_by_hospital.png"), dpi=(600, 600))

    by_c = []
    for c in range(n_c):
        k = max(range(n_h), key=lambda h: int((Y[h] == c).sum()))
        idx = np.flatnonzero(Y[k] == c)
        if len(idx):
            by_c.append(Image.fromarray(np.asarray(X[k][rng.choice(idx)])))
    grid(by_c, 4, size, gap).save(os.path.join(out, "fedisic_tile_by_class.png"), dpi=(600, 600))
    print(f"Fed-ISIC2019: {n_h} hospitals, {len(by_c)} classes; class names: {meta.get('class_names')}")
    return gh


def panel(left, right, names, out, size, gap):
    """Both tiles side by side at the same height, a name centred under each."""
    h = max(left.height, right.height)
    left = left.resize((round(left.width * h / left.height), h), Image.LANCZOS)
    right = right.resize((round(right.width * h / right.height), h), Image.LANCZOS)
    sep, fs = size // 4, max(14, size // 5)
    f = font(fs)
    W = left.width + sep + right.width
    p = Image.new("RGB", (W, h + fs + 2 * gap + 6), "white")
    p.paste(left, (0, 0))
    p.paste(right, (left.width + sep, 0))
    d = ImageDraw.Draw(p)
    for x0, w, name in ((0, left.width, names[0]), (left.width + sep, right.width, names[1])):
        b = d.textbbox((0, 0), name, font=f)
        d.text((x0 + (w - (b[2] - b[0])) / 2 - b[0], h + gap + 3 - b[1]), name, fill="black", font=f)
    p.save(os.path.join(out, "datasets_panel.png"), dpi=(600, 600))


def femnist_tiles(root, out, rng, size, gap, labels, char, n_clients, transpose, white_ink, cols=4):
    root = os.path.expanduser(root)
    X = {k: np.load(os.path.join(root, f"client_{k}", "train_images.npy"), mmap_mode="r") for k in range(n_clients)}
    Y = {k: np.load(os.path.join(root, f"client_{k}", "train_labels.npy")) for k in range(n_clients)}

    def tile(a):
        u = to_u8(a, transpose)
        return Image.fromarray(255 - u if white_ink else u).convert("RGB")

    same, used = [], []
    for k in range(n_clients):
        idx = np.flatnonzero(Y[k] == char)
        if len(idx):
            same.append(tile(X[k][rng.choice(idx)]))
            used.append(k)
    g = grid(same, cols, size, gap, [f"C{k + 1}" for k in used] if labels else None)
    g.save(os.path.join(out, "femnist_tile_same_char.png"), dpi=(600, 600))

    mixed = [tile(X[i % n_clients][rng.integers(len(Y[i % n_clients]))]) for i in range(16)]
    grid(mixed, 4, size, gap).save(os.path.join(out, "femnist_tile_mixed.png"), dpi=(600, 600))
    print(f"FEMNIST: class {char} found in {len(same)} of {n_clients} clients")
    return g


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--isic", default=None, help="Fed-ISIC2019 shard folder (has meta.json)")
    ap.add_argument("--femnist", default=None, help="femnist_natural folder")
    ap.add_argument("--out", default="figs_tiles")
    ap.add_argument("--char", type=int, default=13, help="FEMNIST class for the same-character tile (13 = 'D')")
    ap.add_argument("--femnist_clients", type=int, default=6,
                    help="clients in the same-character tile (6 = same 2 x 3 shape as Fed-ISIC2019)")
    ap.add_argument("--femnist_cols", type=int, default=3)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--size", type=int, default=128, help="pixels per tile")
    ap.add_argument("--gap", type=int, default=4)
    ap.add_argument("--labels", action="store_true", help="print H0-H5 / C1-C8 on the tiles")
    ap.add_argument("--transpose", action="store_true", help="if FEMNIST characters look mirrored and rotated")
    ap.add_argument("--white_ink", action="store_true", help="white characters on black")
    a = ap.parse_args()
    if not (a.isic or a.femnist):
        ap.error("give --isic and/or --femnist")
    os.makedirs(a.out, exist_ok=True)
    gi = gf = None
    if a.isic:
        gi = isic_tiles(a.isic, a.out, np.random.default_rng(a.seed), a.size, a.gap, a.labels)
    if a.femnist:
        gf = femnist_tiles(a.femnist, a.out, np.random.default_rng(a.seed), a.size, a.gap, a.labels,
                           a.char, a.femnist_clients, a.transpose, a.white_ink, a.femnist_cols)
    if gi is not None and gf is not None:
        panel(gf, gi, ("FEMNIST", "Fed-ISIC2019"), a.out, a.size, a.gap)
    print(f"written to {os.path.abspath(a.out)}")


if __name__ == "__main__":
    main()
