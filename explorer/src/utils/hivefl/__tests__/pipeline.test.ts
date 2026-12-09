import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { decide, evaluateConfiguration, score, seedMetric } from '../engine';
import { limitRanges } from '../limitRanges';
import { ACTIVE_BOARDS } from '@/data/hiveflLabels';
import ClusterCard from '@/components/studio/ClusterCard';
import LimitsFields from '@/components/studio/LimitsFields';
import DecidePodium from '@/components/studio/DecidePodium';
import FeasibleSetPlot from '@/visualizations/FeasibleSetPlot';
import { INITIAL_REQUEST, commitRequest, getStudioState, resetRequest, resetStudioStore, setStudioRequest } from '@/state/studioStore';
import { W_MAX, W_MIN, modelAcceptsSampling, validateQuery } from '../../../../shared/agentQuery';
import { parseIntent } from '@/ai/parseRequest';
import type { SeedOutcome } from '@/types/hivefl';

// Components read the results file through useHiveflData (a fetch); the tests hand them the file from disk instead.
const holder = vi.hoisted(() => ({ payload: undefined as unknown }));
vi.mock('@/hooks/useHiveflData', () => ({ useHiveflData: () => ({ payload: holder.payload, error: undefined }) }));
import { activeLimitKj, paretoFrontier, recommendedIds } from '../frontier';
import { frontierSummary, paretoInsight, batchInsight } from '../insights';
import { buildFrontierLine } from '@/visualizations/frontierPath';
import type { ConfigEvaluation, DatasetId, HiveflPayload, ModelId, StudioRequest } from '@/types/hivefl';

const payload = JSON.parse(readFileSync(join(process.cwd(), 'public/data/hivefl-results.json'), 'utf8')) as HiveflPayload;
holder.payload = payload;
const DATASETS: DatasetId[] = ['isic', 'femnist'];
const MODELS: ModelId[] = ['deit_tiny', 'mobilevit_xs', 'mobilenetv2', 'efficientnet_b0'];
const req = (o: Partial<StudioRequest> & Pick<StudioRequest, 'dataset' | 'tau' | 'w'>): StudioRequest => ({ priority: 'energy', ...o });

/** Independent oracle: first round r whose accuracy is >= tau for w consecutive rows; time and energy at r. Written without the engine's helpers. */
function oracleStop(rounds: Array<[number, number, number, number]>, tau: number, w: number) {
  for (let i = 0; i + w <= rounds.length; i += 1) {
    let ok = true;
    for (let j = i; j < i + w; j += 1) if (!(rounds[j][1] >= tau)) { ok = false; break; }
    if (ok) return { round: rounds[i][0], timeS: rounds[i][2], energyJ: rounds[i][3] };
  }
  return null;
}
/** Independent oracle for the energy to target (kJ) of a configuration: mean over seeds, null unless every seed reaches r*. */
function oracleEnergy(configId: string, tau: number, w: number): number | null {
  const runs = payload.runs.filter((r) => r.configId === configId);
  // At the file's own (tau, w) the exporter's r* was computed on unrounded accuracy, so it is the reference; elsewhere recompute from rounds.
  const stops = runs.map((r) => (r.target && r.target.tau === tau && r.target.w === w
    ? (r.target.round === null ? null : { round: r.target.round, timeS: r.target.timeS as number, energyJ: r.target.energyJ as number })
    : oracleStop(r.rounds as never, tau, w)));
  if (runs.length === 0 || stops.some((s) => s === null)) return null;
  return stops.reduce((a, s) => a + s!.energyJ / 1000, 0) / stops.length;
}
const bruteFrontier = (rows: Array<{ id: string; e: number; a: number }>) =>
  rows.filter((p) => !rows.some((q) => q !== p && q.e <= p.e && q.a >= p.a && (q.e < p.e || q.a > p.a))).map((p) => p.id).sort();

describe('results file shape', () => {
  it('has 50 configurations and 150 runs, three seeds each', () => {
    expect(payload.configurations.length).toBe(50);
    expect(payload.runs.length).toBe(150);
    for (const c of payload.configurations) expect(payload.runs.filter((r) => r.configId === c.id).length).toBe(3);
  });
});

describe('r*(tau, w) and energy to target agree with an independent recomputation (all 50 configurations)', () => {
  const grid: Array<[DatasetId, number, number]> = [
    ['isic', 55, 5], ['femnist', 87, 5], ['isic', 67.5, 25], ['femnist', 90, 25], ['isic', 40, 1], ['femnist', 50, 1], ['isic', 60, 10], ['femnist', 80, 15],
  ];
  for (const [dataset, tau, w] of grid) it(`${dataset} tau=${tau}% w=${w}`, () => {
    for (const c of payload.configurations.filter((x) => x.dataset === dataset)) {
      const ev = evaluateConfiguration(payload, c, { tau, w });
      const want = oracleEnergy(c.id, tau, w);
      if (want === null) { expect(ev.reachedAll).toBe(false); expect(ev.energyKj).toBeUndefined(); expect(ev.timeMin).toBeUndefined(); }
      else { expect(ev.reachedAll).toBe(true); expect(Math.abs(ev.energyKj!.mean - want)).toBeLessThan(1e-6); }
    }
  });
});

describe('one pipeline: Explore and Configure see the same frontier, badges and counts', () => {
  const cases: StudioRequest[] = [
    ...DATASETS.flatMap((dataset) => MODELS.map((model) => req({ dataset, model, tau: payload.datasets[dataset].tau, w: 5 }))),
    req({ dataset: 'isic', tau: 55, w: 5 }), req({ dataset: 'femnist', tau: 87, w: 5 }),
    req({ dataset: 'isic', model: 'deit_tiny', tau: 55, w: 5, worstFloor: 45, energyLimitKj: 30 }),
    req({ dataset: 'isic', tau: 67.5, w: 25 }), req({ dataset: 'isic', tau: 40, w: 1 }),
    req({ dataset: 'femnist', algorithm: 'fedavg', batch: 32, tau: 87, w: 5 }),
  ];
  for (const r of cases) it(`${r.dataset} / ${r.model ?? 'all'} / ${r.algorithm ?? 'all'} / B${r.batch ?? 'all'} tau=${r.tau} w=${r.w} limits=${r.timeLimitMin ?? '-'}/${r.energyLimitKj ?? '-'}/${r.worstFloor ?? '-'}`, () => {
    const res = decide(payload, r);
    const rows = res.evaluations.filter((e) => e.reachedAll).map((e) => ({ id: e.config.id, e: oracleEnergy(e.config.id, r.tau, r.w)!, a: e.accuracy.mean }));
    expect(res.frontierPoints.map((e) => e.config.id).sort()).toEqual(bruteFrontier(rows));
    expect(res.evaluations.filter((e) => e.onFrontier).map((e) => e.config.id).sort()).toEqual(bruteFrontier(rows));
    expect(res.all.filter((e) => e.onFrontier).length).toBe(res.frontierPoints.length);
    for (const e of res.frontierPoints) expect(e.reachedAll && !!e.energyKj).toBe(true);
    const s = frontierSummary(res);
    expect(s.frontier).toBe(res.frontierPoints.length);
    expect(s.feasible).toBe(res.feasible.length);
    const reached = res.evaluations.filter((e) => e.reachedAll);
    const line = buildFrontierLine(reached.map((e) => ({ x: 50 + Math.log(e.energyKj!.mean) * 40, y: 300 - e.accuracy.mean * 2, energy: e.energyKj!.mean, acc: e.accuracy.mean, flagged: res.frontierPoints.includes(e) })));
    expect(line.used).toBe(res.frontierPoints.length);
    expect(line.path === '').toBe(res.frontierPoints.length < 2);
    expect(paretoInsight(res, r).join(' ')).toContain(`τ = ${r.tau}%`);
  });
  it('all 50 configurations are evaluated through the same function', () => {
    const viaDecide = [...decide(payload, req({ dataset: 'isic', tau: 55, w: 5 })).all, ...decide(payload, req({ dataset: 'femnist', tau: 87, w: 5 })).all];
    expect(viaDecide.length).toBe(50);
    for (const e of viaDecide) {
      const direct = evaluateConfiguration(payload, e.config, { tau: payload.datasets[e.config.dataset].tau, w: 5 });
      expect(direct.reachedAll).toBe(e.reachedAll);
      expect(direct.energyKj?.mean).toBe(e.energyKj?.mean);
    }
  });
});

describe('default paper case studies', () => {
  for (const [dataset, tau] of [['isic', 55], ['femnist', 87]] as const) for (const model of MODELS) it(`${dataset} ${model} tau=${tau}% w=5`, () => {
    const res = decide(payload, req({ dataset, model, tau, w: 5 }));
    expect(res.evaluations.length).toBeGreaterThan(0);
    const reached = res.evaluations.filter((e) => e.reachedAll);
    expect(res.frontierPoints.length).toBeGreaterThan(0);
    expect(res.frontierPoints.length).toBeLessThanOrEqual(reached.length);
    // Recomputing from the 2-decimal rounded rounds may land earlier than the exporter's r*, only when a rounded value sits on tau (e.g. 87.00).
    for (const c of res.evaluations) for (const run of payload.runs.filter((x) => x.configId === c.config.id)) {
      const stop = oracleStop(run.rounds as never, tau, 5);
      const stored = run.target?.round ?? null;
      if (stored === (stop?.round ?? null)) continue;
      expect(stop !== null && stored !== null && stored > stop.round).toBe(true);
      const row = (run.rounds as never as number[][]).find((r) => r[0] === stop!.round)!;
      expect(Math.abs(row[1] - tau)).toBeLessThan(0.005 + 1e-9);
    }
  });
});

describe('extreme targets and windows', () => {
  it('very high tau with a long window: most or all configurations are not reached and nothing is feasible', () => {
    const res = decide(payload, req({ dataset: 'isic', tau: 67.5, w: 25 }));
    const reached = res.evaluations.filter((e) => e.reachedAll).length;
    expect(reached).toBeLessThan(res.evaluations.length / 2);
    expect(res.feasible.length).toBe(reached); // no limits set: feasible = reached
    const limited = decide(payload, req({ dataset: 'isic', tau: 67.5, w: 25, energyLimitKj: 24, worstFloor: 83 }));
    expect(limited.feasible.length).toBe(0);
    expect(limited.frontierPoints.length).toBe(res.frontierPoints.length); // limits never change the frontier
    expect(res.frontierPoints.length).toBeLessThanOrEqual(reached);
    if (reached === 0) expect(paretoInsight(res, req({ dataset: 'isic', tau: 67.5, w: 25 }))[0]).toMatch(/^.*: 0 of \d+ configurations reach the target/);
  });
  it('low tau with w = 1: every configuration reaches the target', () => {
    for (const dataset of DATASETS) {
      const res = decide(payload, req({ dataset, tau: 1, w: 1 }));
      expect(res.evaluations.every((e) => e.reachedAll)).toBe(true);
      expect(res.frontierPoints.length).toBeGreaterThan(0);
    }
  });
  it('a configuration missing the window on any one seed is not reached and has no energy to target', () => {
    const res = decide(payload, req({ dataset: 'isic', tau: 55, w: 5 }));
    for (const e of res.all) {
      const hits = e.seeds.filter((s) => s.reached).length;
      expect(e.reachedAll).toBe(hits === e.seeds.length);
      if (hits !== e.seeds.length) { expect(e.energyKj).toBeUndefined(); expect(e.onFrontier).toBe(false); }
    }
  });
});

describe('frontier cardinality and ties', () => {
  const mk = (id: string, kj: number | undefined, acc: number): ConfigEvaluation => ({ config: { id } as never, energyKj: kj === undefined ? undefined : { mean: kj, sd: 0 }, accuracy: { mean: acc, sd: 0 } } as unknown as ConfigEvaluation);
  it('0 reached points', () => { expect(paretoFrontier([mk('a', undefined, 90)])).toEqual([]); expect(paretoFrontier([])).toEqual([]); });
  it('1 frontier point gives no path and no throw', () => {
    const f = paretoFrontier([mk('a', 10, 90), mk('b', 20, 80)]);
    expect(f.map((e) => e.config.id)).toEqual(['a']);
    expect(buildFrontierLine([{ x: 1, y: 1, energy: 10, acc: 90, flagged: true }]).path).toBe('');
  });
  it('2+ frontier points are sorted by energy and the path stops at the last one', () => {
    const f = paretoFrontier([mk('c', 30, 95), mk('a', 10, 80), mk('b', 20, 90), mk('d', 25, 85)]);
    expect(f.map((e) => e.config.id)).toEqual(['a', 'b', 'c']);
    const line = buildFrontierLine(f.map((e, i) => ({ x: 10 + i * 20, y: 100 - i * 20, energy: e.energyKj!.mean, acc: e.accuracy.mean, flagged: true })));
    expect(line.path).toBe('M10.0,100.0 H30.0 V80.0 H50.0 V60.0');
  });
  it('identical energy and accuracy are both kept; equal energy with lower accuracy is dominated', () => {
    expect(paretoFrontier([mk('a', 10, 90), mk('b', 10, 90)]).map((e) => e.config.id).sort()).toEqual(['a', 'b']);
    expect(paretoFrontier([mk('a', 10, 90), mk('b', 10, 85)]).map((e) => e.config.id)).toEqual(['a']);
  });
});

describe('missing and null constraint states', () => {
  const base = req({ dataset: 'isic', model: 'deit_tiny', tau: 55, w: 5 });
  it('no energy limit draws no limit line', () => {
    expect(activeLimitKj({})).toBeUndefined(); expect(activeLimitKj({ energyLimitKj: undefined })).toBeUndefined();
    expect(activeLimitKj({ energyLimitKj: null })).toBeUndefined(); expect(activeLimitKj({ energyLimitKj: 0 })).toBeUndefined();
    expect(activeLimitKj({ energyLimitKj: 24 })).toBe(24);
  });
  it('null limits equal no limits', () => {
    const c = payload.configurations.find((x) => x.dataset === 'isic')!;
    const a = evaluateConfiguration(payload, c, { tau: 55, w: 5, timeLimit: null, energyLimit: null, fairnessFloor: null });
    const b = evaluateConfiguration(payload, c, { tau: 55, w: 5 });
    expect(a.failed).toEqual(b.failed);
    expect(a.feasible).toBe(b.feasible);
  });
  it('a 0% fairness floor never excludes anything; a tighter floor only removes configurations', () => {
    const none = decide(payload, base); const zero = decide(payload, { ...base, worstFloor: 0 }); const tight = decide(payload, { ...base, worstFloor: 83 });
    expect(zero.feasible.length).toBe(none.feasible.length);
    expect(tight.feasible.length).toBeLessThanOrEqual(none.feasible.length);
    expect(tight.frontierPoints.map((e) => e.config.id)).toEqual(none.frontierPoints.map((e) => e.config.id));
  });
  it('limits never change the frontier; they only change which frontier points are feasible', () => {
    const free = decide(payload, base); const limited = decide(payload, { ...base, energyLimitKj: 24, timeLimitMin: 5, worstFloor: 83 });
    expect(limited.frontierPoints.map((e) => e.config.id)).toEqual(free.frontierPoints.map((e) => e.config.id));
    const s = frontierSummary(limited);
    expect(s.frontierFeasible).toBeLessThanOrEqual(s.frontier);
  });
});

describe('dynamic insights follow the slice', () => {
  it('batch insight names the dataset, model, tau and w it was computed for', () => {
    for (const dataset of DATASETS) for (const model of MODELS) {
      const evals = decide(payload, req({ dataset, tau: payload.datasets[dataset].tau, w: 5 })).all;
      const text = batchInsight(evals, dataset, model, payload.datasets[dataset].tau, 5).join(' ');
      expect(text).toContain(`τ = ${payload.datasets[dataset].tau}%`);
      expect(text).toContain('w = 5');
    }
  });
});

describe('paper headline claims hold at their stated conditions (all models, default tau, w = 5, mean of 3 seeds)', () => {
  for (const dataset of DATASETS) it(`${dataset}: equally accurate (within 1 point of the best) configurations differ by at least 2x in energy to target`, () => {
    const res = decide(payload, req({ dataset, tau: payload.datasets[dataset].tau, w: 5 }));
    const rs = res.evaluations.filter((e) => e.reachedAll);
    const best = Math.max(...rs.map((e) => e.accuracy.mean));
    const band = rs.filter((e) => e.accuracy.mean >= best - 1).map((e) => e.energyKj!.mean);
    expect(band.length).toBeGreaterThan(1);
    expect(Math.max(...band) / Math.min(...band)).toBeGreaterThan(2);
  });
  it('Fed-ISIC2019: at least one run has a best-to-worst hospital gap of 30 points or more', () => {
    expect(Math.max(...payload.runs.filter((r) => r.dataset === 'isic').map((r) => r.clientGap))).toBeGreaterThan(30);
  });
});

describe('plot modes', () => {
  it('explore gives no Recommended outlines; decide keeps the top feasible picks', () => {
    const res = decide(payload, req({ dataset: 'isic', model: 'mobilevit_xs', tau: 55, w: 5 }));
    expect(recommendedIds(res, 'explore').size).toBe(0);
    expect([...recommendedIds(res, 'decide')].sort()).toEqual([res.top!.config.id, ...res.tied.map((e) => e.config.id)].sort());
  });
  it('Fed-ISIC2019 + MobileViT-XS: only FedAvg is on the frontier; FedProx and FedYogi are not', () => {
    const res = decide(payload, req({ dataset: 'isic', model: 'mobilevit_xs', tau: 55, w: 5 }));
    const algos = new Set(res.frontierPoints.map((e) => e.config.algorithm));
    expect(algos.has('fedavg')).toBe(true);
    expect(algos.has('fedprox')).toBe(false);
    expect(algos.has('fedyogi')).toBe(false);
  });
});

describe('boundary sweep: every dataset x slice x tau x w x limit state (no NaN, no mismatch)', () => {
  const slices: Array<ModelId | undefined> = [undefined, ...MODELS];
  const taus = (d: DatasetId) => [30, payload.datasets[d].tau, 100];
  const limits: Array<Partial<StudioRequest>> = [
    {}, { timeLimitMin: undefined, energyLimitKj: undefined, worstFloor: 0 }, { energyLimitKj: 24, worstFloor: 83 }, { timeLimitMin: 1, energyLimitKj: 1, worstFloor: 99 },
  ];
  const seen = { zeroReached: 0, oneFrontier: 0, manyFrontier: 0, zeroFeasibleButReached: 0, tied: 0 };
  it('all combinations hold the invariants', () => {
    let n = 0;
    for (const dataset of DATASETS) for (const model of slices) for (const tau of taus(dataset)) for (const w of [1, 5, 30]) for (const lim of limits) {
      const r = req({ dataset, model, tau, w, ...lim });
      const res = decide(payload, r);
      n += 1;
      const reached = res.evaluations.filter((e) => e.reachedAll);
      const s = frontierSummary(res);
      // every number finite, frontier inside reached, counts consistent
      for (const e of res.all) { expect(Number.isFinite(e.accuracy.mean)).toBe(true); if (e.energyKj) expect(Number.isFinite(e.energyKj.mean)).toBe(true); }
      expect(res.frontierPoints.every((e) => e.reachedAll && !!e.energyKj)).toBe(true);
      expect(s.frontier).toBeLessThanOrEqual(s.reached);
      expect(s.reached).toBeLessThanOrEqual(s.shown);
      expect(res.feasible.every((e) => e.reachedAll)).toBe(true);
      expect(s.feasible).toBeLessThanOrEqual(s.reached);
      // plot: coordinates through one scale, bounded, no NaN, stop at the last frontier point
      const line = buildFrontierLine(reached.map((e) => ({ x: 56 + Math.log(Math.max(e.energyKj!.mean, 1e-9)) * 60, y: 300 - e.accuracy.mean * 2, energy: e.energyKj!.mean, acc: e.accuracy.mean, flagged: res.frontierPoints.includes(e) })), { x0: 56, x1: 600, y0: 16, y1: 300 });
      expect(line.used).toBe(s.frontier);
      expect(line.path === '').toBe(s.frontier < 2);
      expect(line.path).not.toContain('NaN');
      // modes and winners
      expect(recommendedIds(res, 'explore').size).toBe(0);
      for (const id of recommendedIds(res, 'decide')) expect(res.feasible.some((e) => e.config.id === id)).toBe(true);
      if (res.top) expect(res.top.feasible).toBe(true); else expect(res.feasible.length).toBe(0);
      // insight text names the active condition and never contradicts the counts
      const text = paretoInsight(res, r).join(' ');
      expect(text).toContain(`τ = ${tau}%`); expect(text).toContain(`w = ${w}`);
      if (s.shown > 0 && s.reached === 0) expect(text).toContain('0 of');
      if (s.reached > 0) expect(text).toContain(`${s.frontier} of ${s.reached}`);
      if (s.reached === 0) seen.zeroReached += 1; if (s.frontier === 1) seen.oneFrontier += 1; if (s.frontier >= 2) seen.manyFrontier += 1;
      if (s.reached > 0 && s.feasible === 0) seen.zeroFeasibleButReached += 1; if (res.tied.length) seen.tied += 1;
    }
    expect(n).toBe(2 * 5 * 3 * 3 * 4);
    // the edge cases were really exercised, not just allowed
    expect(seen.zeroReached).toBeGreaterThan(0); expect(seen.oneFrontier).toBeGreaterThan(0);
    expect(seen.manyFrontier).toBeGreaterThan(0); expect(seen.zeroFeasibleButReached).toBeGreaterThan(0);
  });
  it('tau = 100% reaches nothing; tau = 1% with w = 1 reaches everything; tau = 30% misses only runs whose peak accuracy is below 30%', () => {
    for (const dataset of DATASETS) {
      expect(decide(payload, req({ dataset, tau: 100, w: 1 })).evaluations.some((e) => e.reachedAll)).toBe(false);
      expect(decide(payload, req({ dataset, tau: 1, w: 1 })).evaluations.every((e) => e.reachedAll)).toBe(true);
      const res = decide(payload, req({ dataset, tau: 30, w: 1 }));
      const peak = (id: string) => Math.min(...payload.runs.filter((r) => r.configId === id).map((r) => Math.max(...(r.rounds as never as number[][]).map((row) => row[1]))));
      for (const e of res.evaluations) expect(e.reachedAll).toBe(peak(e.config.id) >= 30);
      // measured fact: only FEMNIST DeiT-Tiny q-FedAvg at B = 16 never gets to 30%
      expect(res.evaluations.filter((e) => !e.reachedAll).map((e) => e.config.id)).toEqual(dataset === 'femnist' ? ['femnist|deit_tiny|qfedavg|16'] : []);
    }
  });
  it('every one of the 50 configurations matches the independent oracle at the boundary settings', () => {
    let checked = 0;
    for (const dataset of DATASETS) for (const [tau, w] of [[30, 1], [30, 30], [100, 1], [100, 30], [payload.datasets[dataset].tau, 1], [payload.datasets[dataset].tau, 30]] as const)
      for (const c of payload.configurations.filter((x) => x.dataset === dataset)) {
        const ev = evaluateConfiguration(payload, c, { tau, w });
        const want = oracleEnergy(c.id, tau, w);
        expect(ev.reachedAll).toBe(want !== null);
        if (want !== null) expect(Math.abs(ev.energyKj!.mean - want)).toBeLessThan(1e-6);
        checked += 1;
      }
    expect(checked).toBe(50 * 6);
  });
});

describe('labels and one-source wiring (source-level checks)', () => {
  const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
  it('required labels exist and are not truncated', () => {
    expect(src('src/visualizations/RoundVsTime.tsx')).toContain('WALL-CLOCK TIMELINE · T =');
    expect(src('src/visualizations/FairnessView.tsx')).toContain('GAP SCALE (0–50 PTS)');
    expect(src('src/components/studio/DecidePodium.tsx')).toContain("'Worst hospital'");
    expect(src('src/components/studio/DecidePodium.tsx')).toContain("'Balanced accuracy'");
    expect(src('src/components/studio/DecidePodium.tsx')).toContain("'Worst decile'");
    for (const f of ['src/components/studio/DecidePodium.tsx', 'src/components/studio/DecideCards.tsx', 'src/visualizations/FairnessView.tsx']) expect(src(f)).not.toMatch(/truncate|text-ellipsis|line-clamp/);
  });
  it('charts read evaluations from the shared selectors, not private copies of r*', () => {
    for (const f of ['src/visualizations/BatchStepper.tsx', 'src/visualizations/FairnessView.tsx', 'src/visualizations/StableTargetExplorer.tsx']) expect(src(f)).toContain('evaluateDataset');
    expect(src('src/visualizations/ParetoView.tsx')).toContain('decide(');
    expect(src('src/visualizations/ConvergenceChart.tsx')).toContain('seedOutcomes');
    for (const f of ['src/visualizations/FeasibleSetPlot.tsx', 'src/visualizations/ParetoView.tsx', 'src/components/studio/LiveEnvelopePanel.tsx']) expect(src(f)).not.toContain('stableTarget(');
  });
  it('Explore passes mode="explore"; Configure passes mode="decide"', () => {
    expect(src('src/visualizations/ParetoView.tsx')).toContain('mode="explore"');
    expect(src('src/components/studio/LiveEnvelopePanel.tsx')).toContain('mode="decide"');
  });
});


// ---------------------------------------------------------------------------------------------------------------------------------
// Configure and Decide regression tests (rendered with react-dom/server; no browser needed)
// ---------------------------------------------------------------------------------------------------------------------------------
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const attrs = (tag: string) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const tagWith = (markup: string, testId: string) => { const m = markup.match(new RegExp(`<[a-z]+[^>]*data-testid="${testId}"[^>]*>`)); expect(m, `no element with data-testid=${testId}`).not.toBeNull(); return attrs(m![0]); };
const chips = (markup: string) => [...markup.matchAll(/data-testid="cluster-chip">([^<]*)</g)].map((m) => m[1]);
const tierCount = (markup: string, tier: string) => Number(markup.match(new RegExp(`data-testid="cluster-tier-count-${tier}">([^<]*)<`))![1]);
afterEach(() => { resetStudioStore(); holder.payload = payload; });

describe('ClusterCard follows the dataset', () => {
  const card = (dataset: DatasetId | undefined, compact = false) => html(createElement(ClusterCard, { cluster: payload.cluster, dataset, compact }));
  it('Fed-ISIC2019: 6 boards, 3x AGX Orin, 3x Orin Nano (agx1-3, nano1-3), in the header chips and the tier table', () => {
    const m = card('isic');
    expect(chips(m)).toEqual(['6 boards', '3× AGX Orin', '3× Orin Nano', 'RTX 5070 Ti server']);
    expect(m).toContain('Cluster · 6 boards');
    expect([tierCount(m, 'agx_maxn'), tierCount(m, 'nano_maxn_super'), tierCount(m, 'nano_15w')]).toEqual([3, 2, 1]);
    expect(payload.cluster.isicHospitalSite).toEqual({ 0: 'agx1', 1: 'agx2', 2: 'agx3', 3: 'nano1', 4: 'nano2', 5: 'nano3' });
  });
  it('FEMNIST: 8 boards, 4x AGX Orin, 4x Orin Nano', () => {
    const m = card('femnist');
    expect(chips(m)).toEqual(['8 boards', '4× AGX Orin', '4× Orin Nano', 'RTX 5070 Ti server']);
    expect(m).toContain('Cluster · 8 boards');
    expect([tierCount(m, 'agx_maxn'), tierCount(m, 'nano_maxn_super'), tierCount(m, 'nano_15w')]).toEqual([4, 3, 1]);
  });
  it('the compact header (as used in Configure) shows the same counts and no table', () => {
    expect(chips(card('isic', true))[0]).toBe('6 boards');
    expect(chips(card('femnist', true))[0]).toBe('8 boards');
    expect(card('isic', true)).not.toContain('cluster-tier-');
  });
  it('without a dataset (the Explore testbed card) the whole 8-board cluster is shown, as before', () => {
    expect(chips(card(undefined))).toEqual(['8 boards', '4× AGX Orin', '4× Orin Nano', 'RTX 5070 Ti server']);
  });
  it('before the results file loads the chips still match the dataset, and the table shows dashes', () => {
    const m = html(createElement(ClusterCard, { cluster: undefined, dataset: 'isic' }));
    expect(chips(m).slice(0, 3)).toEqual(['6 boards', '3× AGX Orin', '3× Orin Nano']);
    expect(m).toContain('data-testid="cluster-tier-count-agx_maxn">–<');
  });
  it('agrees with ACTIVE_BOARDS in hiveflLabels', () => {
    for (const d of DATASETS) expect(ACTIVE_BOARDS[d].startsWith(chips(html(createElement(ClusterCard, { cluster: payload.cluster, dataset: d })))[0])).toBe(true);
  });
  it('the Studio page passes the request dataset to the compact card', () => {
    expect(readFileSync(join(process.cwd(), 'src/pages/ExperimentStudioPage.tsx'), 'utf8')).toMatch(/<ClusterCard cluster=\{payload\?\.cluster\} dataset=\{request\.dataset\} compact \/>/);
  });
});

describe('LimitsFields slider ceilings and out-of-range limits', () => {
  const sliderMax = (markup: string, id: string) => Number(markup.match(new RegExp(`<input[^>]*data-testid="${id}-slider"`))![0].match(/\bmax="([\d.]+)"/)![1]);
  const maxSeed = (d: DatasetId) => {
    const runs = payload.runs.filter((r) => r.dataset === d && r.target && r.target.round !== null);
    return { kj: Math.max(...runs.map((r) => r.target!.energyJ! / 1000)), min: Math.max(...runs.map((r) => r.target!.timeS! / 60)) };
  };
  const femnistForm = (patch: Partial<StudioRequest> = {}) => {
    setStudioRequest((r) => ({ ...r, dataset: 'femnist', tau: 87, worstFloor: undefined, ...patch }));
    return html(createElement(LimitsFields));
  };

  it('FEMNIST: the energy and time sliders reach the largest per-seed value (about 324 kJ and 59 min)', () => {
    const top = maxSeed('femnist');
    expect(top.kj).toBeGreaterThan(323); expect(top.min).toBeGreaterThan(58.5);
    const m = femnistForm();
    expect(sliderMax(m, 'energy-limit-input')).toBeGreaterThanOrEqual(324);
    expect(sliderMax(m, 'energy-limit-input')).toBeGreaterThanOrEqual(top.kj);
    expect(sliderMax(m, 'time-limit-input')).toBeGreaterThanOrEqual(59);
    expect(sliderMax(m, 'time-limit-input')).toBeGreaterThanOrEqual(top.min);
  });
  it('both datasets: the ceilings cover every seed, not only every mean', () => {
    for (const d of DATASETS) {
      const r = limitRanges(payload.configurations, d); const top = maxSeed(d);
      expect(r.energy).toBeGreaterThanOrEqual(top.kj); expect(r.time).toBeGreaterThanOrEqual(top.min);
    }
    const asMean = Math.max(...payload.configurations.filter((c) => c.dataset === 'femnist').map((c) => (c.energyToTargetJ?.mean ?? 0) / 1000));
    expect(asMean).toBeLessThan(324); // the old, mean-based ceiling would have stopped below the worst seed's 324 kJ
  });
  it('a high-variance configuration (mean 100 kJ / 40 min, worst seed 200 kJ / 80 min) still fits on the slider', () => {
    // On the shipped file the 10% headroom happens to clear the worst seed by under 1 kJ even with means; this case does not rely on that luck.
    const stat = (mean: number, max: number) => ({ mean, sd: 0, min: mean, max, n: 3 });
    const c = { ...payload.configurations.find((x) => x.dataset === 'femnist')!, energyToTargetJ: stat(100_000, 200_000), timeToTargetS: stat(2_400, 4_800) };
    const r = limitRanges([c], 'femnist');
    expect(r.energy).toBeGreaterThanOrEqual(200); expect(r.time).toBeGreaterThanOrEqual(80);
    expect(limitRanges([{ ...c, energyToTargetJ: null, timeToTargetS: undefined }], 'femnist')).toEqual({ energy: 15, time: 15 }); // runs that never reach the target add nothing
  });
  it('no data gives a usable default range', () => { expect(limitRanges([], 'isic')).toEqual({ energy: 15, time: 15 }); });
  it('w slider uses the shared 1 to 30 domain', () => {
    const m = femnistForm();
    const slider = m.match(/<input[^>]*data-testid="w-input-slider"[^>]*>/)![0];
    expect(slider).toContain(`min="${W_MIN}"`); expect(slider).toContain(`max="${W_MAX}"`);
  });
  it('a typed limit above the slider max is not shown as "no limit"', () => {
    const base = femnistForm();
    expect(tagWith(base, 'energy-limit-input-row')['data-out-of-range']).toBe('false');
    expect(base).toMatch(/data-testid="energy-limit-input-range-note">no limit ≥ \d+</);
    const m = femnistForm({ energyLimitKj: 9999, timeLimitMin: 5000 });
    expect(tagWith(m, 'energy-limit-input-row')['data-out-of-range']).toBe('true');
    expect(tagWith(m, 'time-limit-input-row')['data-out-of-range']).toBe('true');
    expect(m).toContain('data-testid="energy-limit-input-range-note">set to 9999, outside the slider range<');
    expect(m).not.toMatch(/energy-limit-input-range-note">no limit/);
    expect(tagWith(m, 'energy-limit-input-slider')['aria-valuetext']).toContain('outside the slider range');
    expect(tagWith(m, 'energy-limit-input')['value']).toBe('9999'); // the typed value is kept in the field
  });
  it('a limit inside the range reads as a normal limit', () => {
    const m = femnistForm({ energyLimitKj: 200 });
    expect(tagWith(m, 'energy-limit-input-row')['data-out-of-range']).toBe('false');
    expect(m).toMatch(/data-testid="energy-limit-input-range-note">no limit ≥ \d+</);
  });
});

describe('resetRequest', () => {
  it('resets both the draft and the committed request to INITIAL_REQUEST', () => {
    resetStudioStore();
    commitRequest({ ...INITIAL_REQUEST, dataset: 'femnist', tau: 80, w: 9, priority: 'time', energyLimitKj: 50 });
    setStudioRequest((r) => ({ ...r, tau: 70, worstFloor: 10 }));
    expect(getStudioState().request).not.toEqual(INITIAL_REQUEST);
    expect(getStudioState().applied).not.toEqual(INITIAL_REQUEST);
    const rev = getStudioState().plotRevision;
    resetRequest();
    expect(getStudioState().request).toEqual(INITIAL_REQUEST);
    expect(getStudioState().applied).toEqual(INITIAL_REQUEST);
    expect(getStudioState().plotRevision).toBe(rev + 1);
  });
});

describe('agent query bounds for w', () => {
  const text = (w: number) => `Fed-ISIC2019 55% held for ${w} rounds`;
  it('validateQuery keeps w from 1 to 30 and rejects w above 30 or below 1', () => {
    for (const w of [1, 5, 30]) expect(validateQuery({ tau: 55, w }, text(w))).toEqual({ query: { tau: 55, w } });
    for (const w of [31, 100, 0, -1, 2.5]) expect(validateQuery({ tau: 55, w }, text(w))).toEqual({ query: { tau: 55 } });
    expect('error' in validateQuery({ w: 31 }, text(31))).toBe(true);
    expect('error' in validateQuery({ w: 0 }, text(0))).toBe(true);
  });
  it('the rule-based fallback uses the same domain', () => {
    expect(parseIntent(text(30)).patch.w).toBe(30);
    expect(parseIntent(text(31)).patch.w).toBeUndefined();
    expect(parseIntent(text(0)).patch.w).toBeUndefined();
  });
  it('sampling parameters are sent only to models that accept them', () => {
    for (const m of ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-2', 'claude-haiku-5-5']) expect(modelAcceptsSampling(m)).toBe(false);
    for (const m of ['claude-sonnet-4-6', 'claude-sonnet-4-5', 'claude-haiku-4-5']) expect(modelAcceptsSampling(m)).toBe(true);
  });
});

describe('engine helpers never return NaN', () => {
  const seed = (o: Partial<SeedOutcome> = {}): SeedOutcome => ({ seed: 0, reached: false, finalAccuracy: 60, worstClient: 40, ...o });
  it('seedMetric ranks a seed without time or energy as the worst, not NaN', () => {
    expect(seedMetric('time', seed())).toBe(Infinity);
    expect(seedMetric('energy', seed())).toBe(Infinity);
    expect(seedMetric('energy', seed({ energyJ: Number.NaN }))).toBe(Infinity);
    expect(seedMetric('time', seed({ timeS: 120 }))).toBe(2);
    expect(seedMetric('energy', seed({ energyJ: 5000 }))).toBe(5);
    expect(seedMetric('accuracy', seed())).toBe(-60);
    expect(seedMetric('worstClient', seed())).toBe(-40);
  });
  it('score of an empty or incomplete seed list is Infinity, not NaN', () => {
    for (const p of ['time', 'energy', 'accuracy', 'worstClient'] as const) expect(Number.isNaN(score(p, { seeds: [] }))).toBe(false);
    expect(score('energy', { seeds: [] })).toBe(Infinity);
    expect(score('time', { seeds: [seed({ timeS: 60 }), seed()] })).toBe(Infinity);
    expect(score('energy', { seeds: [seed({ energyJ: 1000 }), seed({ energyJ: 3000 })] })).toBe(2);
  });
  it('real data is unchanged: every feasible score is finite', () => {
    for (const priority of ['time', 'energy', 'accuracy', 'worstClient'] as const) {
      for (const e of decide(payload, req({ dataset: 'isic', tau: 55, w: 5, priority })).feasible) expect(Number.isFinite(score(priority, e))).toBe(true);
    }
  });
});

describe('default case study: ISIC, DeiT-Tiny, worst-hospital floor 45%', () => {
  const r = INITIAL_REQUEST;
  const res = () => decide(payload, r);
  const id = (algo: string, b: number) => `isic|deit_tiny|${algo}|${b}`;

  it('is the paper default', () => { expect(r).toMatchObject({ dataset: 'isic', model: 'deit_tiny', tau: 55, w: 5, worstFloor: 45, priority: 'energy' }); });
  it('q-FedAvg B64 is recommended, B32 is tied, and they are the only 2 feasible of 8', () => {
    const d = res();
    expect(d.evaluations.length).toBe(8);
    expect(d.feasible.map((e) => e.config.id).sort()).toEqual([id('qfedavg', 32), id('qfedavg', 64)]);
    expect(d.top!.config.id).toBe(id('qfedavg', 64));
    expect(d.tied.map((e) => e.config.id)).toEqual([id('qfedavg', 32)]);
  });
  it('q-FedAvg B16 reaches the target but fails the floor on seed 1 (44.94% < 45%)', () => {
    const b16 = res().evaluations.find((e) => e.config.id === id('qfedavg', 16))!;
    expect(b16.reachedAll).toBe(true);
    expect(b16.feasible).toBe(false);
    expect(b16.failed).toEqual(['floor']);
    expect(b16.seeds.find((s) => s.seed === 1)!.worstClient).toBeCloseTo(44.94, 2);
    expect(b16.seeds.filter((s) => s.worstClient < 45).map((s) => s.seed)).toEqual([1]);
  });
  it('FeasibleSetPlot marks B16 "fails a constraint" and only B32 and B64 as winners', () => {
    const m = html(createElement(FeasibleSetPlot, { result: res(), request: r }));
    const pts = [...m.matchAll(/<g [^>]*data-testid="envelope-point"[^>]*>/g)].map((x) => attrs(x[0]));
    const byId = new Map(pts.map((p) => [p['data-config-id'], p]));
    expect(pts.length).toBe(8);
    expect(byId.get(id('qfedavg', 16))!['data-status']).toBe('fails a constraint');
    expect(byId.get(id('qfedavg', 16))!['data-feasible']).toBe('false');
    expect(byId.get(id('qfedavg', 64))!['data-status']).toBe('recommended');
    expect(byId.get(id('qfedavg', 32))!['data-status']).toBe('recommended'); // the plot outlines the top pick and its ties alike
    expect(pts.filter((p) => p['data-feasible'] === 'true').map((p) => p['data-config-id']).sort()).toEqual([id('qfedavg', 32), id('qfedavg', 64)]);
    expect(pts.filter((p) => p['data-status'] === 'feasible').length).toBe(0);
    expect(m).toContain('2 of 8 meet all constraints');
  });
  it('the "fails a constraint" marker is hollow with a dashed outline, and the legend says so', () => {
    const m = html(createElement(FeasibleSetPlot, { result: res(), request: r }));
    const hollow = m.match(/data-status="fails a constraint"[^>]*>.*?<\/g><\/g>/s)![0];
    expect(hollow).toContain('stroke-dasharray="3 2"');
    expect(m).toMatch(/data-testid="fails-legend">Fails a constraint \(hollow, dashed outline in the model color\)</);
    expect(m).toContain('data-testid="plot-legend"');
    expect(m).toContain('data-testid="toggle-dominated"');
  });
  it('DecidePodium shows B64 as recommended, B32 as tied, and B16 outside the feasible set with its reason', () => {
    resetStudioStore();
    const m = html(createElement(DecidePodium));
    expect(m).toContain('Feasible set · 2 of 8 configurations meet all constraints');
    expect(m).toMatch(/data-tier="recommended"[^>]*>.*?q-FedAvg, batch size 64/s);
    expect(m).toMatch(/data-tier="tied"[^>]*>.*?q-FedAvg, DeiT-Tiny, B32/s);
    const excluded = m.match(/<details[^>]*data-testid="excluded-list".*?<\/details>/s)![0];
    expect(excluded).toContain('6 configurations outside the feasible set');
    expect(excluded).toMatch(/q-FedAvg, DeiT-Tiny, batch size 16<\/span> · worst hospital 44\.9% &lt; floor 45%/);
    expect(excluded).not.toMatch(/q-FedAvg, DeiT-Tiny, batch size (32|64)/); // the two feasible configurations are not listed as excluded
  });
});
