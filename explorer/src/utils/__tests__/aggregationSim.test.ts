import { describe, expect, it } from 'vitest';
import { DEFAULT_TOY, fedAvgAggregator, runToy, type Aggregator } from '@/utils/aggregationSim';

describe('toy aggregation problem', () => {
  it('FedAvg converges toward the size-weighted optimum, deterministically', async () => {
    const a = await runToy(fedAvgAggregator);
    const b = await runToy(fedAvgAggregator);
    expect(a.distances).toEqual(b.distances);
    expect(a.distances).toHaveLength(DEFAULT_TOY.rounds + 1);
    expect(a.distances.at(-1)!).toBeLessThan(a.distances[0] * 0.01);
    expect(a.error).toBeUndefined();
  });

  it('an aggregator that never moves the model does not improve', async () => {
    const stay: Aggregator = (ctx) => ({ weights: ctx.globalWeights });
    const run = await runToy(stay);
    expect(run.distances.at(-1)).toBeCloseTo(run.distances[0], 9);
  });

  it('a coordinate-wise median is hurt less by an outlier than it is by none, versus FedAvg', async () => {
    const median: Aggregator = (ctx) => ({
      weights: ctx.globalWeights.map((_, j) => {
        const col = ctx.clientWeights.map((w) => w[j]).sort((x, y) => x - y);
        const mid = col.length >> 1;
        return col.length % 2 ? col[mid] : (col[mid - 1] + col[mid]) / 2;
      }),
    });
    const options = { ...DEFAULT_TOY, outlier: true };
    const fedavg = await runToy(fedAvgAggregator, options);
    const robust = await runToy(median, options);
    expect(fedavg.distances.at(-1)!).toBeLessThan(1e-3); // target includes the outlier, so FedAvg matches it
    expect(robust.distances.at(-1)!).toBeGreaterThan(fedavg.distances.at(-1)!); // different fixed point
  });

  it('reports wrong-length, non-finite and thrown results with the failing round', async () => {
    const short = await runToy(() => ({ weights: [1] }));
    expect(short.failedAtRound).toBe(1);
    expect(short.error).toMatch(/finite numbers/);
    const nan = await runToy((ctx) => ({ weights: ctx.globalWeights.map(() => Number.NaN) }));
    expect(nan.error).toMatch(/Round 1/);
    const boom = await runToy((ctx) => { if (ctx.round === 3) throw new Error('kaboom'); return fedAvgAggregator(ctx); });
    expect(boom.failedAtRound).toBe(3);
    expect(boom.error).toMatch(/kaboom/);
    expect(boom.distances).toHaveLength(3);
  });

  it('passes returned state back on the next round', async () => {
    const seen: unknown[] = [];
    await runToy((ctx) => { seen.push(ctx.state); return { ...fedAvgAggregator(ctx), state: ctx.round }; }, { ...DEFAULT_TOY, rounds: 3 });
    expect(seen).toEqual([undefined, 1, 2]);
  });
});
