import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { decide } from '@/utils/hivefl/engine';
import { buildFrontierLine, localFrontier } from '../frontierPath';
import { yDomain } from '../plotScale';
import FeasibleSetPlot from '../FeasibleSetPlot';
import { accuracyDecimals, paretoInsight } from '@/utils/hivefl/insights';
import type { DatasetId, HiveflPayload, ModelId, StudioRequest } from '@/types/hivefl';

const payload = JSON.parse(readFileSync(join(process.cwd(), 'public/data/hivefl-results.json'), 'utf8')) as HiveflPayload;
const MODELS: Array<ModelId | undefined> = [undefined, 'deit_tiny', 'mobilevit_xs', 'mobilenetv2', 'efficientnet_b0'];

describe('frontier line (Explore and Configure share buildFrontierLine)', () => {
  for (const dataset of ['isic', 'femnist'] as DatasetId[]) for (const model of MODELS) {
    it(`${dataset} / ${model ?? 'all'}: draws a finite step path through the frontier points only`, () => {
      const r = decide(payload, { dataset, model, tau: payload.datasets[dataset].tau, w: 5, priority: 'energy' });
      const reached = r.evaluations.filter((e) => e.energyKj);
      const line = buildFrontierLine(reached.map((e, i) => ({ x: 40 + e.energyKj!.mean * 3, y: 300 - e.accuracy.mean * 2, energy: e.energyKj!.mean, acc: e.accuracy.mean, flagged: e.onFrontier && i >= 0 })));
      expect(line.path).not.toContain('NaN');
      if (line.path !== '') { expect(line.path).toMatch(/^M/); expect(line.used).toBe(reached.filter((e) => e.onFrontier).length); }
    });
  }
});

describe('active frontier follows every filter (dataset x model x algorithm x batch)', () => {
  for (const dataset of ['isic', 'femnist'] as DatasetId[]) for (const model of MODELS) for (const batch of [undefined, 16, 32, 64] as const) {
    it(`${dataset} / ${model ?? 'all'} / B${batch ?? 'all'}: line uses exactly the visible frontier and exists whenever it has two points`, () => {
      const r = decide(payload, { dataset, model, batch, tau: payload.datasets[dataset].tau, w: 5, priority: 'energy' });
      const ids = localFrontier(r.evaluations);
      const reached = r.evaluations.filter((e) => e.energyKj);
      const bounds = { x0: 56, x1: 600, y0: 16, y1: 300 };
      const line = buildFrontierLine(reached.map((e) => ({ x: 56 + e.energyKj!.mean * 2, y: 300 - e.accuracy.mean * 2, energy: e.energyKj!.mean, acc: e.accuracy.mean, flagged: ids.has(e.config.id) })), bounds);
      expect(line.used).toBe(ids.size);
      expect(line.path === '').toBe(ids.size < 2);
      expect(line.path).not.toContain('NaN');
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Explore -> Pareto
// ---------------------------------------------------------------------------------------------------------------------------------
const exploreReq = (dataset: DatasetId, model?: ModelId): StudioRequest => ({ dataset, model, tau: payload.datasets[dataset].tau, w: 5, priority: 'energy' });
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const attrs = (tag: string) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const points = (markup: string) => [...markup.matchAll(/<g transform="translate\(([-\d.]+) ([-\d.]+)\)"[^>]*data-testid="envelope-point"[^>]*>/g)].map((m): Record<string, any> => ({ ...attrs(m[0]), x: Number(m[1]), y: Number(m[2]) }));

describe('frontier cardinality for every dataset x model slice (default tau, w = 5)', () => {
  const expected: Record<DatasetId, Record<string, number>> = {
    isic: { all: 3, deit_tiny: 3, mobilevit_xs: 1, mobilenetv2: 2, efficientnet_b0: 1 },
    femnist: { all: 2, deit_tiny: 1, mobilevit_xs: 1, mobilenetv2: 2, efficientnet_b0: 2 },
  };
  for (const dataset of ['isic', 'femnist'] as DatasetId[]) for (const [key, n] of Object.entries(expected[dataset])) {
    it(`${dataset} / ${key}: ${n} frontier point${n === 1 ? '' : 's'}`, () => {
      const r = decide(payload, exploreReq(dataset, key === 'all' ? undefined : (key as ModelId)));
      expect(r.frontierPoints.length).toBe(n);
      expect(html(createElement(FeasibleSetPlot, { result: r, request: exploreReq(dataset, key === 'all' ? undefined : (key as ModelId)), mode: 'explore' })).match(/data-testid="frontier-ring"/g)?.length ?? 0).toBe(n);
    });
  }
});

describe('y axis is set by the reached configurations, not by "not reached" runs', () => {
  const ys = (dataset: DatasetId, model?: ModelId) => {
    const r = decide(payload, exploreReq(dataset, model));
    return { reached: r.evaluations.filter((e) => e.energyKj).map((e) => e.accuracy.mean), all: r.evaluations.map((e) => e.accuracy.mean), tau: payload.datasets[dataset].tau };
  };
  it('FEMNIST: deit_tiny|qfedavg|16 (13.8%) no longer drags the axis down to 11%', () => {
    for (const model of [undefined, 'deit_tiny'] as const) {
      const { reached, all, tau } = ys('femnist', model);
      expect(Math.floor(Math.min(...all, tau) - 2)).toBe(11); // what the old formula gave
      const d = yDomain(reached, all, tau);
      expect(d.lo).toBeGreaterThanOrEqual(84); expect(d.hi).toBeLessThanOrEqual(92);
    }
    expect(yDomain(ys('femnist').reached, ys('femnist').all, 87)).toEqual({ lo: 84, hi: 92 });
  });
  it('falls back to every configuration only when none is reached, and always returns hi > lo', () => {
    expect(yDomain([], [40, 60], 87)).toEqual({ lo: 38, hi: 89 });
    expect(yDomain([], [], 55)).toEqual({ lo: 53, hi: 57 });
    expect(yDomain([], [], Number.NaN)).toEqual({ lo: 0, hi: 100 });
    const d = yDomain([50, 50], [], 50); expect(d.hi).toBeGreaterThan(d.lo);
  });
  it('FEMNIST (all models): the 28 reached markers spread across the plot instead of the top ~3%, and every marker stays inside it', () => {
    const r = decide(payload, exploreReq('femnist'));
    const m = html(createElement(FeasibleSetPlot, { result: r, request: exploreReq('femnist'), mode: 'explore' }));
    const pts = points(m);
    const reached = pts.filter((p) => p['data-status'] !== 'target not sustained');
    expect(pts.length).toBe(30); expect(reached.length).toBe(28);
    const plotH = 371 - 16 - 44; // default 640 px width: height 371, margins top 16 / bottom 44
    const spread = Math.max(...reached.map((p) => p.y)) - Math.min(...reached.map((p) => p.y));
    expect(spread).toBeGreaterThan(0.2 * plotH); // was about 0.03 * plotH
    for (const p of pts) { expect(p.y).toBeGreaterThanOrEqual(16); expect(p.y).toBeLessThanOrEqual(371 - 44); expect(Number.isFinite(p.x)).toBe(true); }
    expect(m).not.toContain('NaN');
  });
  it('FEMNIST: "not reached" runs below the range are pinned to the bottom with their true accuracy', () => {
    const r = decide(payload, exploreReq('femnist'));
    const m = html(createElement(FeasibleSetPlot, { result: r, request: exploreReq('femnist'), mode: 'explore' }));
    const pinned = points(m).filter((p) => p['data-y-clamped'] === 'below');
    expect(pinned.map((p) => p['data-config-id']).sort()).toEqual(['femnist|deit_tiny|qfedavg|16', 'femnist|deit_tiny|qfedavg|64']);
    expect(pinned[0].y).not.toBe(pinned[1].y); // stacked, not overlapping
    expect([...m.matchAll(/data-testid="clamped-label">([^<]*)</g)].map((x) => x[1].replace(/\s+/g, ' ')).sort()).toEqual(['↓ 13.8%', '↓ 63.7%']);
    expect(m).toContain('true final accuracy 13.8%');
    expect(m).toContain('pinned to the bottom edge');
  });
  it('Fed-ISIC2019 (all models): the 48.8% not-reached run no longer stretches the axis either', () => {
    const { reached, all, tau } = ys('isic');
    expect(yDomain(reached, all, tau).lo).toBeGreaterThan(Math.floor(Math.min(...all, tau) - 2));
  });
  it('slices without outliers are unchanged: nothing is pinned', () => {
    for (const [d, m] of [['isic', 'deit_tiny'], ['femnist', 'mobilevit_xs']] as const) {
      const r = decide(payload, exploreReq(d, m));
      expect(html(createElement(FeasibleSetPlot, { result: r, request: exploreReq(d, m), mode: 'explore' }))).not.toContain('data-y-clamped');
    }
  });
});

describe('accuracy ties on the frontier are told apart', () => {
  it('FEMNIST (all models): EfficientNet-B0 FedAvg 89.107% and q-FedAvg 89.110% are not both printed as 89.1%', () => {
    const r = decide(payload, exploreReq('femnist'));
    const [a, b] = r.frontierPoints;
    expect([a.config.algorithm, b.config.algorithm]).toEqual(['fedavg', 'qfedavg']);
    expect(a.accuracy.mean.toFixed(1)).toBe(b.accuracy.mean.toFixed(1)); // the problem
    expect(a.accuracy.mean.toFixed(2)).toBe(b.accuracy.mean.toFixed(2)); // 2 decimals (89.11) still would not separate them
    expect(accuracyDecimals(r.frontierPoints)).toBe(3);
    const text = paretoInsight(r, exploreReq('femnist')).join(' ');
    expect(text).toContain('EfficientNet-B0 58.5 kJ, 89.107%'.replace('EfficientNet-B0 ', ''));
    expect(text).toContain('78.4 kJ, 89.110%');
    expect(text).not.toContain('89.1%');
  });
  it('the readout precision follows the frontier: slices without a tie keep 1 decimal', () => {
    for (const [d, m] of [['isic', undefined], ['isic', 'deit_tiny'], ['femnist', 'deit_tiny'], ['femnist', 'mobilenetv2']] as const) {
      const r = decide(payload, exploreReq(d, m));
      expect(accuracyDecimals(r.frontierPoints)).toBe(1);
      expect(paretoInsight(r, exploreReq(d, m)).join(' ')).toMatch(/\d+\.\d kJ, \d+\.\d%/);
    }
  });
  it('exactly equal accuracies are not a tie to resolve, and non-finite values are ignored', () => {
    const a = (v: number) => ({ accuracy: { mean: v } });
    expect(accuracyDecimals([a(80), a(80)])).toBe(1);
    expect(accuracyDecimals([a(80.04), a(80.01)])).toBe(2);
    expect(accuracyDecimals([a(80.001), a(80.004)])).toBe(3);
    expect(accuracyDecimals([a(Number.NaN), a(80)])).toBe(1);
    expect(accuracyDecimals([])).toBe(1);
  });
});

describe('legend by mode', () => {
  const legend = (mode: 'explore' | 'decide') => {
    const req: StudioRequest = { ...exploreReq('isic', 'deit_tiny'), ...(mode === 'decide' ? { worstFloor: 45 } : {}) };
    const m = html(createElement(FeasibleSetPlot, { result: decide(payload, req), request: req, mode }));
    return { m, legend: m.match(/<dl[^>]*data-testid="plot-legend".*?<\/dl>/s)![0] };
  };
  it('Explore says "Reached target", has no Feasible or Recommended, and marks nothing as recommended', () => {
    const { m, legend: l } = legend('explore');
    expect(l).toContain('Reached target'); expect(l).not.toContain('Feasible'); expect(l).not.toContain('Recommended'); expect(l).toContain('Pareto frontier');
    expect(l).not.toContain('Fails a constraint');
    expect(points(m).filter((p) => p['data-status'] === 'recommended').length).toBe(0);
    expect(m).not.toMatch(/recommended/i);
  });
  it('Decide keeps "Feasible", "Recommended" and "Fails a constraint"', () => {
    const { m, legend: l } = legend('decide');
    expect(l).toContain('Feasible'); expect(l).toContain('Recommended'); expect(l).toContain('Fails a constraint'); expect(l).not.toContain('Reached target');
    expect(points(m).filter((p) => p['data-status'] === 'recommended').length).toBeGreaterThan(0);
  });
});
