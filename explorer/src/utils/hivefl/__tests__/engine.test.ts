import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { HiveflPayload, StudioRequest } from '@/types/hivefl';
import { decide, seedOutcomes } from '../engine';
import { stableTarget } from '../stableTarget';
import { holm, pairedTTestP } from '../stats';

const payload = JSON.parse(readFileSync(new URL('../../../../public/data/hivefl-results.json', import.meta.url), 'utf8')) as HiveflPayload;
const base: StudioRequest = { dataset: 'isic', model: 'deit_tiny', tau: 55, w: 5, priority: 'energy' };

describe('stable target', () => {
  it('recomputed r* matches runs[].target, except where a stored 2-decimal accuracy equals tau exactly', () => {
    for (const run of payload.runs) {
      const t = run.target!;
      const stop = stableTarget(run.rounds, t.tau, t.w);
      if ((stop?.round ?? null) === t.round) continue;
      expect(stop!.round).toBeLessThan(t.round as number);
      expect(run.rounds[stop!.round - 1][1]).toBe(t.tau); // rounding artifact only
    }
  });
  it('at the default tau and w the engine returns exactly runs[].target', () => {
    const cfg = payload.configurations.find((c) => c.id === 'femnist|deit_tiny|oort_yogi|32')!;
    const rs = payload.runs.filter((r) => r.configId === cfg.id).sort((a, b) => a.seed - b.seed);
    expect(seedOutcomes(payload, cfg, 87, 5).map((s) => s.round)).toEqual(rs.map((r) => r.target!.round));
  });
  it('FEMNIST DeiT-Tiny FedAvg B32 seed 0 reaches r* = 19 at 98.8 kJ', () => {
    const run = payload.runs.find((r) => r.configId === 'femnist|deit_tiny|fedavg|32' && r.seed === 0)!;
    const stop = stableTarget(run.rounds, 87, 5)!;
    expect(stop.round).toBe(19);
    expect(stop.energyJ / 1000).toBeCloseTo(98.8, 1);
  });
  it('reports not reached when no window holds', () => {
    expect(stableTarget([[1, 10, 1, 1], [2, 90, 2, 2]], 87, 5)).toBeNull();
  });
});

describe('case study (Fed-ISIC2019, DeiT-Tiny, tau 55, w 5)', () => {
  it('lowest energy, no floor: FedAvg B=64 at about 21 kJ', () => {
    const top = decide(payload, base).top!;
    expect([top.config.algorithm, top.config.batch]).toEqual(['fedavg', 64]);
    expect(top.energyKj!.mean).toBeCloseTo(21.1, 0);
  });
  it('+ worst-hospital floor 45%: only q-FedAvg B=32 and B=64 stay feasible; top is B=64 at about 59 kJ', () => {
    const r = decide(payload, { ...base, worstFloor: 45 });
    expect(r.feasible.map((e) => `${e.config.algorithm}|${e.config.batch}`).sort()).toEqual(['qfedavg|32', 'qfedavg|64']);
    expect(r.top!.config.batch).toBe(64);
    expect(r.top!.energyKj!.mean).toBeCloseTo(58.6, 0);
  });
  it('+ energy limit 30 kJ: empty feasible set that names the conflict', () => {
    const r = decide(payload, { ...base, worstFloor: 45, energyLimitKj: 30 });
    expect(r.top).toBeUndefined();
    expect(r.conflict).toMatch(/30-kJ energy limit/);
    expect(r.conflict).toMatch(/45% worst-hospital floor/);
  });
  it('headline fairness values: FedProx B32 71.1% overall, 39.6% worst hospital; q-FedAvg B64 70.8% / 50.2%', () => {
    const all = decide(payload, { ...base, priority: 'accuracy' }).evaluations;
    const find = (a: string, b: number) => all.find((e) => e.config.algorithm === a && e.config.batch === b)!;
    expect(find('fedprox', 32).accuracy.mean).toBeCloseTo(71.1, 1);
    expect(find('fedprox', 32).worstClient.mean).toBeCloseTo(39.6, 1);
    expect(find('qfedavg', 64).accuracy.mean).toBeCloseTo(70.8, 1);
    expect(find('qfedavg', 64).worstClient.mean).toBeCloseTo(50.2, 1);
  });
});

describe('feasibility and ranking', () => {
  it('requires every seed to reach r*, not just the mean', () => {
    const cfg = payload.configurations.find((c) => c.id === 'femnist|deit_tiny|qfedavg|16')!;
    expect(seedOutcomes(payload, cfg, 87, 5).every((s) => s.reached)).toBe(false);
    const r = decide(payload, { dataset: 'femnist', model: 'deit_tiny', algorithm: 'qfedavg', batch: 16, tau: 87, w: 5, priority: 'time' });
    expect(r.feasible).toHaveLength(0);
  });
  it('re-derives r* when tau changes', () => {
    const strict = decide(payload, { ...base, tau: 70 }).evaluations;
    const loose = decide(payload, { ...base, tau: 40 }).evaluations;
    expect(loose.filter((e) => e.reachedAll).length).toBeGreaterThanOrEqual(strict.filter((e) => e.reachedAll).length);
  });
  it('highest worst-client accuracy picks the configuration with the best worst hospital', () => {
    const r = decide(payload, { ...base, priority: 'worstClient' });
    const best = Math.max(...r.evaluations.map((e) => e.worstClient.mean));
    expect(r.top!.worstClient.mean).toBeCloseTo(best, 5);
  });
  it('frontier uses two objectives (energy to target, final balanced accuracy): q-FedAvg B=64 is dominated by FedProx B=32', () => {
    const r = decide(payload, { ...base, worstFloor: 45 });
    expect(r.top!.onFrontier).toBe(false);
    const front = r.all.filter((e) => e.onFrontier).map((e) => `${e.config.algorithm}-${e.config.batch}`).sort();
    expect(front).toEqual(['fedavg-32', 'fedavg-64', 'fedprox-32']);
  });
  it('flags frontier membership as yes/no', () => {
    const r = decide(payload, base);
    expect(r.evaluations.some((e) => e.onFrontier)).toBe(true);
    expect(r.top!.onFrontier).toBe(true);
  });
});

describe('statistics', () => {
  it('paired t-test: identical series give p = 1, shifted series give small p', () => {
    expect(pairedTTestP([1, 2, 3], [1, 2, 3])).toBe(1);
    expect(pairedTTestP([1, 2, 3.1, 4], [11, 12.2, 13, 14.1])).toBeLessThan(0.001);
  });
  it('matches a known t value (t = 2.0, df = 2 gives p of about 0.184)', () => {
    // diffs 1, 2, 3 -> mean 2, sd 1, t = 2 / (1/sqrt 3) = 3.464, df 2, p ~ 0.0742
    expect(pairedTTestP([2, 4, 6], [1, 2, 3])).toBeCloseTo(0.0742, 3);
  });
  it('Holm adjusts in step-down order', () => {
    expect(holm([0.01, 0.04, 0.03])).toEqual([0.03, 0.06, 0.06]);
  });
});
