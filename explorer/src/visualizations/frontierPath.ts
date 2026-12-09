import { paretoFrontier } from '@/utils/hivefl/frontier';

/** Non-dominated subset in the plot plane (lower x, higher y), sorted by x. */
export function nonDominated2D<T extends { x: number; y: number }>(pts: T[]): T[] {
  return pts.filter((e) => !pts.some((o) => o !== e && o.x <= e.x && o.y >= e.y && (o.x < e.x || o.y > e.y))).sort((a, b) => a.x - b.x);
}

/** SVG step path through the frontier points only (right, then up); it ends at the last point and needs at least two points. */
export interface PlotBounds { x0: number; x1: number; y0: number; y1: number }
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const validBounds = (b?: PlotBounds): b is PlotBounds => !!b && [b.x0, b.x1, b.y0, b.y1].every(Number.isFinite) && b.x0 <= b.x1 && b.y0 <= b.y1;

/** Number of distinct pixel positions (to the 0.1 px the path prints); coincident frontier points count once. */
const distinct = (pts: Array<{ x: number; y: number }>) => new Set(pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)).size;

export function frontierStepPath(pts: Array<{ x: number; y: number }>, bounds?: PlotBounds): string {
  const box = validBounds(bounds) ? bounds : undefined; // a malformed box is ignored rather than producing NaN
  const ok = pts.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .map((p) => (box ? { x: clamp(p.x, box.x0, box.x1), y: clamp(p.y, box.y0, box.y1) } : p))
    .sort((a, b) => a.x - b.x);
  // Coincident points (equal energy and accuracy are all kept on the frontier) would draw a zero-length segment: that is no line.
  if (ok.length < 2 || distinct(ok) < 2) return '';
  return ok.map((p, i) => (i === 0 ? `M${p.x.toFixed(1)},${p.y.toFixed(1)}` : `H${p.x.toFixed(1)} V${p.y.toFixed(1)}`)).join(' ');
}

export interface LinePoint {
  /** Pixel position of the marker. */
  x: number;
  y: number;
  /** Data values used for dominance: lower energy is better, higher accuracy is better. */
  energy: number;
  acc: number;
  /** True for the dataset's two-objective Pareto frontier. */
  flagged: boolean;
}
export type LineStage = 'strict' | 'none';

const dominated = (p: LinePoint, all: LinePoint[]) => all.some((o) => o !== p && o.energy <= p.energy && o.acc >= p.acc && (o.energy < p.energy || o.acc > p.acc));

/** Frontier line: only flagged points that are non-dominated in energy and accuracy, stopping at the last one. Dominance uses data values, never pixel rows. */
export function buildFrontierLine(points: LinePoint[], bounds?: PlotBounds): { path: string; stage: LineStage; used: number } {
  const flagged = points.filter((p) => [p.x, p.y, p.energy, p.acc].every(Number.isFinite) && p.flagged);
  const pts = flagged.filter((p) => !dominated(p, flagged)).sort((a, b) => a.energy - b.energy);
  const path = frontierStepPath(pts, bounds); // fewer than two distinct finite points gives '' (a lone frontier point keeps its ring, no path)
  return path ? { path, stage: 'strict', used: pts.length } : { path: '', stage: 'none', used: pts.length };
}

/** Ids of the active 2-objective frontier; delegates to the shared selector in utils/hivefl/frontier.ts. */
export function localFrontier(evals: Array<{ config: { id: string }; energyKj?: { mean: number }; accuracy: { mean: number } }>): Set<string> {
  return new Set(paretoFrontier(evals).map((e) => e.config.id));
}
