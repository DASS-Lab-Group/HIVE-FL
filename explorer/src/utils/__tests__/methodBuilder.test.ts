import { describe, expect, it } from 'vitest';
import {
  BUILDER_PRESETS,
  DEFAULT_BUILDER,
  describeConfig,
  generatePython,
  generateSandboxJs,
  normalizeConfig,
} from '@/utils/methodBuilder';
import { runToy, fedAvgAggregator } from '@/utils/aggregationSim';

describe('method builder code generation', () => {
  it('reflects every choice in the generated Python', () => {
    const py = generatePython({ ...DEFAULT_BUILDER, aggregation: 'trimmed', trimFraction: 0.25, selection: 'fastest', participation: 0.3, optimizer: 'adam', learningRate: 0.002, loss: 'focal', focalGamma: 3, proximalMu: 0.02 });
    expect(py).toContain('np.sort(np.stack(client_weights)');
    expect(py).toContain('trim=0.25');
    expect(py).toContain('last_round_seconds');
    expect(py).toContain('fraction=0.3');
    expect(py).toContain('torch.optim.Adam(model.parameters(), lr=0.002)');
    expect(py).toContain('gamma=3');
    expect(py).toContain('FedProx term, mu = 0.02');
  });

  it('changes when a single pill changes, and omits irrelevant blocks', () => {
    const base = generatePython(DEFAULT_BUILDER);
    expect(generatePython({ ...DEFAULT_BUILDER, aggregation: 'median' })).not.toBe(base);
    expect(base).not.toContain('FedProx');
    expect(base).not.toContain('gamma');
    expect(base).toContain('torch.optim.SGD');
    expect(generatePython({ ...DEFAULT_BUILDER, optimizer: 'adam' })).not.toContain('momentum');
  });

  it('every preset generates code and a runnable sandbox aggregator that behaves on the toy problem', async () => {
    for (const preset of BUILDER_PRESETS) {
      expect(generatePython(preset.config)).toContain('def aggregate');
      const js = generateSandboxJs(preset.config);
      const aggregate = new Function(`${js}; return aggregate;`)();
      const run = await runToy(aggregate);
      expect(run.error).toBeUndefined();
      expect(run.distances.at(-1)!).toBeLessThan(run.distances[0]);
    }
  });

  it('the FedAvg sandbox port matches the reference FedAvg exactly', async () => {
    const js = generateSandboxJs({ ...DEFAULT_BUILDER, aggregation: 'fedavg' });
    const aggregate = new Function(`${js}; return aggregate;`)();
    expect((await runToy(aggregate)).distances).toEqual((await runToy(fedAvgAggregator)).distances);
  });

  it('clamps out-of-range values so generated code stays sensible', () => {
    const c = normalizeConfig({ ...DEFAULT_BUILDER, trimFraction: 9, participation: -2, learningRate: Number.NaN, localEpochs: 999, smoothing: 4 });
    expect(c).toMatchObject({ trimFraction: 0.4, participation: 0.1, localEpochs: 20, smoothing: 0.5 });
    expect(c.learningRate).toBeGreaterThan(0);
  });

  it('describes a configuration in one line', () => {
    expect(describeConfig(BUILDER_PRESETS[1].config)).toMatch(/Trimmed mean aggregation, highest loss \(60%\), SGD, cross-entropy \+ proximal term\./);
  });
});
