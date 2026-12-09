import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { HiveflPayload } from '@/types/hivefl';
import { boardTimes, evaluateDataset, fairnessAt, perHospital } from '../views';

const payload = JSON.parse(readFileSync(new URL('../../../../public/data/hivefl-results.json', import.meta.url), 'utf8')) as HiveflPayload;
const find = (ds: 'femnist' | 'isic', model: string, algo: string, b: number) =>
  evaluateDataset(payload, ds).find((e) => e.config.model === model && e.config.algorithm === algo && e.config.batch === b)!;

describe('paper numbers shown by the Explore views', () => {
  it('FEMNIST DeiT-Tiny energy to target falls about 2x from B = 16 to B = 64', () => {
    const kj = (a: string, b: number) => Math.round(find('femnist', 'deit_tiny', a, b).energyKj!.mean);
    expect([kj('fedavg', 16), kj('fedavg', 64)]).toEqual([162, 80]);
    expect([kj('fedprox', 16), kj('fedprox', 64)]).toEqual([183, 88]);
    expect([kj('fedyogi', 16), kj('fedyogi', 64)]).toEqual([161, 83]);
  });
  it('FEMNIST q-FedAvg reaches only 13.8% at B = 16 and 63.7% at B = 64, shown as not reached', () => {
    expect(find('femnist', 'deit_tiny', 'qfedavg', 16).accuracy.mean).toBeCloseTo(13.8, 1);
    expect(find('femnist', 'deit_tiny', 'qfedavg', 64).accuracy.mean).toBeCloseTo(63.7, 1);
    expect(find('femnist', 'deit_tiny', 'qfedavg', 16).reachedAll).toBe(false);
  });
  it('Fed-ISIC2019 FedAvg goes from 32 to 21 kJ and q-FedAvg from 86 to 59 kJ', () => {
    const kj = (a: string, b: number) => Math.round(find('isic', 'deit_tiny', a, b).energyKj!.mean);
    expect([kj('fedavg', 16), kj('fedavg', 64), kj('qfedavg', 16), kj('qfedavg', 64)]).toEqual([32, 21, 86, 59]);
  });
  it('the straggler is nano2 on FEMNIST (99 of 99) and agx1 on Fed-ISIC2019', () => {
    const fem = boardTimes(payload, 'femnist').filter((b) => b.stragglerRounds > 0);
    expect(fem.map((b) => [b.site, b.stragglerRounds])).toEqual([['nano2', 99]]);
    expect(boardTimes(payload, 'isic').filter((b) => b.stragglerRounds > 0).map((b) => b.site)).toEqual(['agx1']);
  });
  it('overhead = round time - max busy (identical across boards) and the straggler waits zero', () => {
    for (const ds of ['femnist', 'isic'] as const) {
      const bt = boardTimes(payload, ds);
      expect(new Set(bt.map((b) => b.overheadS.toFixed(6))).size).toBe(1);
      const slowest = bt.reduce((a, b) => (b.busyS > a.busyS ? b : a));
      expect(slowest.waitS).toBeCloseTo(0, 1);
      for (const b of bt) expect(b.busyS + b.waitS + b.overheadS).toBeCloseTo(b.roundS, 0);
    }
  });
  it('per-hospital strip has 6 hospitals and the weakest is 50.2% for q-FedAvg B = 64', () => {
    const strip = perHospital(payload, 'isic|deit_tiny|qfedavg|64');
    expect(strip).toHaveLength(6);
    expect(Math.min(...strip.map((s) => s.value))).toBeCloseTo(50.2, 1);
  });
  it('fairness snapshots come from the nearest client evaluation', () => {
    expect(fairnessAt(payload, 'isic|deit_tiny|fedprox|32', () => 100)!.worst).toBeCloseTo(39.6, 1);
  });
});
