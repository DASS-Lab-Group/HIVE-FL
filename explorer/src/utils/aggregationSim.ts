import { mulberry32, normalSample } from '@/utils/rng';

/**
 * A tiny synthetic federated problem used to sanity-check an aggregation rule.
 * It is NOT the benchmark and says nothing about hardware time or energy: every client
 * pulls the model toward its own optimum c_k (heterogeneous clients), and the global
 * objective's optimum is the size-weighted mean of the c_k. The metric is the distance
 * from that optimum, round by round.
 */

export type ToySelection = 'all' | 'random' | 'fastest' | 'highloss';

export interface ToyOptions {
  clients: number;
  dimensions: number;
  rounds: number;
  /** Adds one client whose optimum is far from everyone else's. */
  outlier: boolean;
  seed: number;
  /** Local training: gradient steps per round and step size (defaults reproduce the original toy problem). */
  localSteps?: number;
  localLr?: number;
  /** Proximal pull toward the global model during local steps (FedProx-style); 0 = off. */
  proximalMu?: number;
  /** Fraction of clients that take part each round, and how they are chosen. */
  participation?: number;
  selection?: ToySelection;
}

export const DEFAULT_TOY: ToyOptions = { clients: 10, dimensions: 6, rounds: 30, outlier: false, seed: 7 };

export interface AggregationContext {
  round: number;
  globalWeights: number[];
  clientWeights: number[][];
  clientSizes: number[];
  clientLosses: number[];
  state: unknown;
}

export type Aggregator = (ctx: AggregationContext) => Promise<{ weights: number[]; state?: unknown }> | { weights: number[]; state?: unknown };

export interface ToyRun {
  distances: number[]; // index 0 = before round 1
  failedAtRound?: number;
  error?: string;
}

const LOCAL_LR = 0.1;
const LOCAL_STEPS = 5;

function chooseClients(options: ToyOptions, round: number, losses: number[], latencies: number[]): number[] {
  const count = losses.length;
  const fraction = options.participation ?? 1;
  const m = Math.max(1, Math.min(count, Math.round(fraction * count)));
  const mode = options.selection ?? 'all';
  const all = Array.from({ length: count }, (_, i) => i);
  if (mode === 'all' || m >= count) return all;
  if (mode === 'fastest') return [...all].sort((a, b) => latencies[a] - latencies[b]).slice(0, m).sort((a, b) => a - b);
  if (mode === 'highloss') return [...all].sort((a, b) => losses[b] - losses[a]).slice(0, m).sort((a, b) => a - b);
  const rand = mulberry32(options.seed * 1000 + round);
  const pool = all.slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, m).sort((a, b) => a - b);
}

export function fedAvgAggregator(ctx: AggregationContext) {
  const total = ctx.clientSizes.reduce((sum, n) => sum + n, 0);
  const weights = ctx.globalWeights.map((_, j) =>
    ctx.clientWeights.reduce((sum, w, k) => sum + (ctx.clientSizes[k] / total) * w[j], 0));
  return { weights };
}

export function buildToyProblem(options: ToyOptions) {
  const rand = mulberry32(options.seed);
  const optima: number[][] = [];
  const sizes: number[] = [];
  for (let k = 0; k < options.clients; k += 1) {
    optima.push(Array.from({ length: options.dimensions }, () => normalSample(rand, 0, 1)));
    sizes.push(Math.round(50 + rand() * 450));
  }
  if (options.outlier) {
    optima.push(Array.from({ length: options.dimensions }, () => 8 + normalSample(rand, 0, 0.5)));
    sizes.push(200);
  }
  const total = sizes.reduce((sum, n) => sum + n, 0);
  const target = Array.from({ length: options.dimensions }, (_, j) =>
    optima.reduce((sum, c, k) => sum + (sizes[k] / total) * c[j], 0));
  return { optima, sizes, target };
}

const distance = (a: number[], b: number[]) => Math.sqrt(a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0));

export async function runToy(aggregate: Aggregator, options: ToyOptions = DEFAULT_TOY): Promise<ToyRun> {
  const { optima, sizes, target } = buildToyProblem(options);
  const latencyRand = mulberry32(options.seed + 99);
  const latencies = optima.map(() => 0.5 + latencyRand());
  const steps = options.localSteps ?? LOCAL_STEPS;
  const lr = options.localLr ?? LOCAL_LR;
  const mu = options.proximalMu ?? 0;
  let weights: number[] = new Array(options.dimensions).fill(0);
  let state: unknown;
  const distances = [distance(weights, target)];

  for (let round = 1; round <= options.rounds; round += 1) {
    const clientLosses = optima.map((c) => 0.5 * c.reduce((sum, v, j) => sum + (weights[j] - v) ** 2, 0));
    const chosen = chooseClients(options, round, clientLosses, latencies);
    const clientWeights = chosen.map((k) => {
      const c = optima[k];
      let w = weights.slice();
      for (let step = 0; step < steps; step += 1) w = w.map((v, j) => v - lr * ((v - c[j]) + mu * (v - weights[j])));
      return w;
    });
    try {
      const out = await aggregate({
        round,
        globalWeights: weights.slice(),
        clientWeights,
        clientSizes: chosen.map((k) => sizes[k]),
        clientLosses: chosen.map((k) => clientLosses[k]),
        state,
      });
      if (!out || !Array.isArray(out.weights) || out.weights.length !== options.dimensions ||
        out.weights.some((v) => typeof v !== 'number' || !Number.isFinite(v))) {
        return { distances, failedAtRound: round, error: `Round ${round}: aggregate must return ${options.dimensions} finite numbers (as an array, or as { weights }).` };
      }
      weights = out.weights.slice();
      state = out.state;
      distances.push(distance(weights, target));
    } catch (error) {
      return { distances, failedAtRound: round, error: `Round ${round}: ${error instanceof Error ? error.message : String(error)}` };
    }
  }
  return { distances };
}

/** Maps a builder configuration onto the toy problem. Aggregation is run by the code itself; selection,
 *  epochs, step size and the proximal term are simulated here. Optimizer type and loss are not simulated. */
export function optionsFromBuilder(config: {
  selection: ToySelection;
  participation: number;
  localEpochs: number;
  learningRate: number;
  proximalMu: number;
}, base: ToyOptions = DEFAULT_TOY): ToyOptions {
  return {
    ...base,
    selection: config.selection,
    participation: config.selection === 'all' ? 1 : config.participation,
    localSteps: Math.max(1, Math.round(config.localEpochs)),
    localLr: Math.min(0.5, Math.max(0.01, config.learningRate * 10)),
    proximalMu: config.proximalMu,
  };
}

export interface DecayMetrics {
  initialDistance: number;
  finalDistance: number;
  /** First round at which the distance fell to 50% / 10% of its starting value, if it did. */
  roundsToHalf?: number;
  roundsToTenth?: number;
  /** Geometric-mean shrink factor per round (below 1 means converging). */
  decayPerRound: number;
}

export function decayMetrics(distances: number[]): DecayMetrics | undefined {
  if (distances.length < 2 || !(distances[0] > 0)) return undefined;
  const first = (fraction: number) => {
    const index = distances.findIndex((d, i) => i > 0 && d <= distances[0] * fraction);
    return index > 0 ? index : undefined;
  };
  const rounds = distances.length - 1;
  const last = Math.max(distances[rounds], 1e-12);
  return {
    initialDistance: distances[0],
    finalDistance: distances[rounds],
    roundsToHalf: first(0.5),
    roundsToTenth: first(0.1),
    decayPerRound: (last / distances[0]) ** (1 / rounds),
  };
}
