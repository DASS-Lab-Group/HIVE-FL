import { describe, expect, it } from 'vitest';
import { buildFrontierLine, frontierStepPath, localFrontier, nonDominated2D } from '../frontierPath';
import { MAX_NUDGE, declutter, logScaleX, pinOutliers, xDomain } from '../plotScale';

describe('frontierStepPath', () => {
  it('steps right then up and stops at the last frontier point', () => {
    expect(frontierStepPath([{ x: 50, y: 20 }, { x: 10, y: 40 }])).toBe('M10.0,40.0 H50.0 V20.0');
  });
  it('needs two points and drops NaN points', () => {
    expect(frontierStepPath([{ x: 10, y: 40 }])).toBe('');
    expect(frontierStepPath([{ x: NaN, y: 1 }])).toBe('');
  });
  it('keeps the non-dominated staircase', () => {
    const pts = [{ x: 1, y: 5 }, { x: 2, y: 4 }, { x: 3, y: 6 }];
    expect(nonDominated2D(pts).map((p) => p.x)).toEqual([1, 3]);
  });
});

describe('frontier line edge cases', () => {
  it('a lone frontier point gives no path and does not throw', () => {
    expect(buildFrontierLine([{ x: 10, y: 20, energy: 5, acc: 80, flagged: true }])).toMatchObject({ path: '', used: 1 });
    expect(buildFrontierLine([])).toMatchObject({ path: '', used: 0 });
  });
  it('clamps to the plot area and stops at the last point', () => {
    const b = { x0: 0, x1: 100, y0: 0, y1: 100 };
    expect(frontierStepPath([{ x: -5, y: 90 }, { x: 40, y: 50 }, { x: 400, y: 10 }], b)).toBe('M0.0,90.0 H40.0 V50.0 H100.0 V10.0');
  });
  it('localFrontier ignores runs without energy to target', () => {
    const mk = (id: string, kj: number | undefined, acc: number) => ({ config: { id }, energyKj: kj === undefined ? undefined : { mean: kj }, accuracy: { mean: acc } });
    expect([...localFrontier([mk('a', 10, 80), mk('b', 20, 90), mk('c', 30, 85), mk('x', undefined, 99)])].sort()).toEqual(['a', 'b']);
  });
});


describe('frontier line hardening', () => {
  const pt = (x: number, y: number, energy: number, acc: number, flagged = true) => ({ x, y, energy, acc, flagged });
  it('0 points: used 0, no path', () => { expect(buildFrontierLine([])).toEqual({ path: '', stage: 'none', used: 0 }); expect(buildFrontierLine([pt(1, 1, 5, 80, false)])).toMatchObject({ path: '', used: 0 }); });
  it('1 point: used 1, no path', () => { expect(buildFrontierLine([pt(1, 1, 5, 80)])).toEqual({ path: '', stage: 'none', used: 1 }); });
  it('coincident frontier points (same energy and accuracy) are both kept but draw no zero-length line', () => {
    const l = buildFrontierLine([pt(10, 20, 5, 80), pt(10, 20, 5, 80)]);
    expect(l.used).toBe(2); expect(l.path).toBe(''); expect(l.stage).toBe('none');
    const l3 = buildFrontierLine([pt(10, 20, 5, 80), pt(10, 20, 5, 80), pt(40, 5, 9, 90)]);
    expect(l3.path).toBe('M10.0,20.0 H10.0 V20.0 H40.0 V5.0'); expect(l3.used).toBe(3);
  });
  it('the path ends at the last frontier point: no overshoot in x or y, whatever the order of the input', () => {
    const pts = [pt(300, 40, 30, 95), pt(100, 200, 10, 80), pt(200, 120, 20, 90), pt(250, 250, 25, 70, false)];
    const { path, used } = buildFrontierLine(pts, { x0: 56, x1: 600, y0: 16, y1: 300 });
    expect(used).toBe(3); expect(path).toBe('M100.0,200.0 H200.0 V120.0 H300.0 V40.0');
    expect(path.trim().endsWith('H300.0 V40.0')).toBe(true);
  });
  it('NaN, Infinity and malformed bounds never reach the path', () => {
    const pts = [pt(10, 20, 5, 80), pt(40, 5, 9, 90), pt(Number.NaN, 1, 7, 85), pt(5, 5, Number.POSITIVE_INFINITY, 99)];
    for (const b of [undefined, { x0: Number.NaN, x1: 100, y0: 0, y1: 100 }, { x0: 100, x1: 0, y0: 100, y1: 0 }, { x0: 0, x1: Infinity, y0: 0, y1: 100 }]) {
      const { path } = buildFrontierLine(pts, b);
      expect(path).not.toMatch(/NaN|Infinity/); expect(path).toBe('M10.0,20.0 H40.0 V5.0');
    }
  });
});

describe('log X scale', () => {
  it('domains and positions stay finite and inside the plot for degenerate inputs', () => {
    const cases: Array<[number[], number | undefined]> = [[[], undefined], [[10], undefined], [[10, 10, 10], undefined], [[1e-9, 5e6], 24], [[Number.NaN, 20], Number.NaN], [[20, 30], 1e9], [[20, 30], -5]];
    for (const [e, limit] of cases) {
      const { lo, hi } = xDomain(e, limit);
      expect(Number.isFinite(lo) && Number.isFinite(hi)).toBe(true); expect(hi / lo).toBeGreaterThanOrEqual(1.5);
      const X = logScaleX(lo, hi, 56, 560);
      for (const v of [...e, limit ?? 1, 0, -1, 1e-12, 1e12, Number.NaN]) { const x = X(v); expect(Number.isFinite(x)).toBe(true); expect(x).toBeGreaterThanOrEqual(56); expect(x).toBeLessThanOrEqual(560); }
      expect(X(lo)).toBe(56); expect(X(hi)).toBeCloseTo(560, 9);
    }
    expect(logScaleX(5, 5, 0, 100)(7)).toBe(0); // zero span: no division by zero
  });
  it('is monotone', () => { const X = logScaleX(10, 100, 0, 100); expect(X(10) < X(20) && X(20) < X(50) && X(50) < X(100)).toBe(true); expect(X(31.6227766)).toBeCloseTo(50, 3); });
});

describe('declutter and pinned outliers', () => {
  const items = (n: number, x = 100, y = 100) => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, x, y, r: 6 }));
  it('empty and single inputs are returned unchanged', () => { expect(declutter([]).size).toBe(0); expect(declutter(items(1)).get('m0')).toEqual({ x: 100, y: 100 }); });
  it('coincident markers are separated, finite, deterministic and never more than MAX_NUDGE from the true position', () => {
    const run = () => declutter(items(6));
    const a = run(); const b = run();
    expect([...a]).toEqual([...b]);
    for (const [, p] of a) { expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true); expect(Math.hypot(p.x - 100, p.y - 100)).toBeLessThanOrEqual(MAX_NUDGE + 1e-9); }
    expect(new Set([...a.values()].map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)).size).toBe(6);
  });
  it('stays inside the plot bounds when asked', () => {
    const box = { x0: 56, x1: 600, y0: 16, y1: 300 };
    for (const [, p] of declutter(items(8, 58, 298), box)) { expect(p.x).toBeGreaterThanOrEqual(56); expect(p.y).toBeLessThanOrEqual(300); }
  });
  it('pinOutliers: out-of-range runs go to the bottom edge in accuracy order; in-range runs keep their row', () => {
    const toY = (v: number) => 300 - (v - 84) * 30;
    const pins = pinOutliers([{ id: 'low', acc: 13.84, r: 7.5 }, { id: 'mid', acc: 63.68, r: 7.5 }, { id: 'in', acc: 88, r: 6 }, { id: 'hi', acc: 99, r: 6 }], { lo: 84, hi: 92 }, { top: 16, bottom: 300 }, toY);
    expect(pins.get('in')).toEqual({ y: toY(88), side: null });
    expect(pins.get('low')!.side).toBe('below'); expect(pins.get('mid')!.side).toBe('below'); expect(pins.get('hi')!.side).toBe('above');
    expect(pins.get('low')!.y).toBeGreaterThan(pins.get('mid')!.y); // lowest accuracy sits lowest
    expect(pins.get('low')!.y).toBeLessThanOrEqual(300); expect(pins.get('hi')!.y).toBeGreaterThanOrEqual(16);
    expect(pinOutliers([{ id: 'n', acc: Number.NaN, r: 6 }], { lo: 0, hi: 1 }, { top: 0, bottom: 10 }, toY).get('n')!.y).toBe(10);
  });
});
