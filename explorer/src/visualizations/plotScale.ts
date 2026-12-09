/** Pure scale and layout helpers for FeasibleSetPlot, kept free of React so they can be unit-tested. */

export const MAX_NUDGE = 8;

const finite = (xs: readonly number[]) => xs.filter((v) => Number.isFinite(v));

/**
 * Y domain (final accuracy, %): the reached configurations plus tau, padded by 2 points.
 * Runs that never hold the target (the "not reached" band) can sit far below, for example 13.8% on FEMNIST, and must not set the scale;
 * the domain falls back to every configuration only when none is reached.
 */
export function yDomain(reachedAcc: readonly number[], allAcc: readonly number[], tau: number): { lo: number; hi: number } {
  const reached = finite(reachedAcc);
  const base = reached.length > 0 ? reached : finite(allAcc);
  const t = Number.isFinite(tau) ? [tau] : [];
  const vals = [...base, ...t];
  if (vals.length === 0) return { lo: 0, hi: 100 };
  const lo = Math.floor(Math.min(...vals) - 2);
  const hi = Math.ceil(Math.max(...vals) + 2);
  return { lo, hi: hi > lo ? hi : lo + 1 };
}

/** Log X domain (energy to target, kJ): hugs the cheapest run and always spans at least a factor of 1.5, so log(hi / lo) is never 0. */
export function xDomain(energies: readonly number[], limit?: number): { lo: number; hi: number } {
  const pos = finite(energies).filter((v) => v > 0);
  const lim = limit !== undefined && Number.isFinite(limit) && limit > 0 ? limit : undefined;
  const lo = Math.max(0.1, Math.min(...(pos.length ? pos : [1]), lim ?? Infinity) * 0.85);
  const hi = Math.max(lo * 1.5, ...pos, lim ?? 0) * 1.05;
  return { lo, hi };
}

/** Log scale from [lo, hi] onto [px0, px1]. Values are clamped into the domain, so the result is finite and never leaves the plot area. */
export function logScaleX(lo: number, hi: number, px0: number, px1: number): (v: number) => number {
  const span = Math.log(hi / lo);
  return (v) => {
    if (!(span > 0) || !Number.isFinite(span) || !Number.isFinite(v)) return px0;
    const t = Math.log(Math.max(v, lo) / lo) / span;
    return px0 + Math.min(1, Math.max(0, t)) * (px1 - px0);
  };
}

export interface Pin { y: number; side: 'below' | 'above' | null }

/**
 * Pixel rows for markers whose accuracy lies outside the plotted domain (only "not reached" runs can). They are pinned just inside the
 * bottom (or top) edge instead of drawing off the plot, stacked in accuracy order so several outliers do not overlap.
 * Markers inside the domain keep their true row and side = null.
 */
export function pinOutliers(
  items: ReadonlyArray<{ id: string; acc: number; r: number }>,
  domain: { lo: number; hi: number }, rows: { top: number; bottom: number }, toY: (v: number) => number,
): Map<string, Pin> {
  const out = new Map<string, Pin>();
  const below = items.filter((i) => Number.isFinite(i.acc) && i.acc < domain.lo).sort((a, b) => a.acc - b.acc);
  const above = items.filter((i) => Number.isFinite(i.acc) && i.acc > domain.hi).sort((a, b) => b.acc - a.acc);
  const step = (list: typeof below) => 2 * Math.max(6, ...list.map((i) => i.r)) + 10;
  const stack = (list: typeof below, side: 'below' | 'above') => {
    const s = step(list);
    list.forEach((it, k) => {
      const y = side === 'below' ? rows.bottom - it.r - 3 - k * s : rows.top + it.r + 3 + k * s;
      out.set(it.id, { y: Math.min(rows.bottom, Math.max(rows.top, y)), side });
    });
  };
  stack(below, 'below'); stack(above, 'above');
  for (const it of items) if (!out.has(it.id)) out.set(it.id, { y: Number.isFinite(it.acc) ? toY(it.acc) : rows.bottom, side: null });
  return out;
}

/**
 * Pushes overlapping markers apart by a few pixels (deterministic, at most MAX_NUDGE from the true position, optionally kept inside `bounds`);
 * the frontier line keeps the true positions. Coincident markers are separated along a fixed, index-derived angle.
 */
export function declutter(
  items: Array<{ id: string; x: number; y: number; r: number }>,
  bounds?: { x0: number; x1: number; y0: number; y1: number },
) {
  const pos = items.map((p) => ({ ...p, ox: p.x, oy: p.y }));
  for (let it = 0; it < 40; it += 1) {
    for (let i = 0; i < pos.length; i += 1) for (let j = i + 1; j < pos.length; j += 1) {
      const a = pos[i]; const b = pos[j];
      let dx = b.x - a.x; let dy = b.y - a.y; let d = Math.hypot(dx, dy);
      const min = (a.r + b.r) * 1.25 + 2;
      if (d >= min) continue;
      if (d < 0.01) { const ang = (i * 2.399963 + j) % (2 * Math.PI); dx = Math.cos(ang); dy = Math.sin(ang); d = 1; }
      const push = (min - d) / 2; const ux = dx / d; const uy = dy / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
    }
    for (const p of pos) {
      const dx = p.x - p.ox; const dy = p.y - p.oy; const d = Math.hypot(dx, dy);
      if (d > MAX_NUDGE) { p.x = p.ox + (dx / d) * MAX_NUDGE; p.y = p.oy + (dy / d) * MAX_NUDGE; }
      if (bounds) { p.x = Math.min(bounds.x1, Math.max(bounds.x0, p.x)); p.y = Math.min(bounds.y1, Math.max(bounds.y0, p.y)); }
    }
  }
  return new Map(pos.map((p) => [p.id, { x: p.x, y: p.y }]));
}
