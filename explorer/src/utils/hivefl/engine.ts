import type {
  ConfigEvaluation, DecideResult, HiveflConfig, HiveflPayload, HiveflRun, SeedOutcome, StudioRequest,
} from '@/types/hivefl';
import { holm, meanSd, pairedTTestP } from './stats';
import { stableTarget, type StableStop } from './stableTarget';
import { paretoFrontier } from './frontier';

const runIndexCache = new WeakMap<HiveflPayload, Map<string, HiveflRun[]>>();
function runsByConfig(payload: HiveflPayload) {
  let index = runIndexCache.get(payload);
  if (!index) {
    index = new Map();
    for (const run of payload.runs) {
      const list = index.get(run.configId) ?? [];
      list.push(run);
      index.set(run.configId, list);
    }
    index.forEach((list) => list.sort((a, b) => a.seed - b.seed));
    runIndexCache.set(payload, index);
  }
  return index;
}

/** Default accuracy target tau for a dataset (87 FEMNIST, 55 balanced accuracy for Fed-ISIC2019). */
export const defaultTau = (payload: HiveflPayload, dataset: StudioRequest['dataset']) => payload.datasets[dataset].tau;
export const DEFAULT_W = 5;

/** Per-seed outcome: r*, time and energy are recomputed from runs[].rounds for the request's tau and w. */
export function seedOutcomes(payload: HiveflPayload, config: HiveflConfig, tau: number, w: number): SeedOutcome[] {
  return (runsByConfig(payload).get(config.id) ?? []).map((run) => {
    // hivefl-results.json stores accuracy rounded to 2 decimals, so a stored 87.00 can be a hair under 87.
    // At the file's own tau and w the exporter's r* is exact; elsewhere r* is recomputed from runs[].rounds.
    const own = run.target;
    const exact = own && own.tau === tau && own.w === Math.round(w);
    // A stored stop is used only when it is complete; a round without its time or energy is recomputed from runs[].rounds instead of becoming NaN downstream.
    const stored: StableStop | null | undefined = !exact ? undefined
      : own.round === null ? null
        : own.timeS !== null && own.energyJ !== null && Number.isFinite(own.timeS) && Number.isFinite(own.energyJ) ? { round: own.round, timeS: own.timeS, energyJ: own.energyJ } : undefined;
    const stop: StableStop | null = stored !== undefined ? stored : stableTarget(run.rounds, tau, w);
    return {
      seed: run.seed,
      reached: stop !== null,
      round: stop?.round, timeS: stop?.timeS, energyJ: stop?.energyJ,
      finalAccuracy: run.finalAccuracy,
      worstClient: run.worstClient,
    };
  });
}

type Constraint = 'target' | 'time' | 'energy' | 'floor';

/** Parameters of the single evaluation function; null or undefined means no limit (None). */
export interface EvaluationParams { tau: number; w: number; timeLimit?: number | null; energyLimit?: number | null; fairnessFloor?: number | null }

/**
 * The only place a configuration is judged: r*(tau, w) must hold on every seed before energy and time to target exist,
 * then the optional time, energy and fairness limits are checked. Explore and Configure both reach it through decide().
 */
export function evaluateConfiguration(payload: HiveflPayload, config: HiveflConfig, p: EvaluationParams): ConfigEvaluation {
  return evaluateConfig(payload, config, {
    dataset: config.dataset, tau: p.tau, w: p.w, priority: 'energy',
    timeLimitMin: p.timeLimit ?? undefined, energyLimitKj: p.energyLimit ?? undefined, worstFloor: p.fairnessFloor ?? undefined,
  });
}

function evaluateConfig(payload: HiveflPayload, config: HiveflConfig, req: StudioRequest): ConfigEvaluation {
  const seeds = seedOutcomes(payload, config, req.tau, req.w);
  const reachedAll = seeds.length > 0 && seeds.every((s) => s.reached);
  const failed: Constraint[] = [];
  const reasons: string[] = [];
  const unit = payload.datasets[config.dataset].metric === 'balanced accuracy' ? 'balanced accuracy' : 'accuracy';
  const clientName = config.dataset === 'isic' ? 'worst hospital' : 'worst decile';

  if (!reachedAll) {
    failed.push('target');
    const hit = seeds.filter((s) => s.reached).length;
    reasons.push(`Not reached: ${hit} of ${seeds.length} seeds hold ${req.tau}% ${unit} for ${req.w} rounds.`);
  }
  if (req.timeLimitMin !== undefined && reachedAll && seeds.some((s) => (s.timeS as number) / 60 > req.timeLimitMin!)) {
    failed.push('time'); reasons.push(`time ${Math.max(...seeds.map((s) => (s.timeS as number) / 60)).toFixed(1)} min > limit ${req.timeLimitMin} min`);
  }
  if (req.energyLimitKj !== undefined && reachedAll && seeds.some((s) => (s.energyJ as number) / 1000 > req.energyLimitKj!)) {
    failed.push('energy'); reasons.push(`energy ${Math.max(...seeds.map((s) => (s.energyJ as number) / 1000)).toFixed(1)} kJ > limit ${req.energyLimitKj} kJ`);
  }
  if (req.worstFloor !== undefined && seeds.some((s) => s.worstClient < req.worstFloor!)) {
    failed.push('floor'); reasons.push(`${clientName} ${Math.min(...seeds.map((s) => s.worstClient)).toFixed(1)}% < floor ${req.worstFloor}%`);
  }
  const all = (pick: (s: SeedOutcome) => number | undefined) => seeds.map(pick).filter((v): v is number => v !== undefined);
  return {
    config, seeds, reachedAll,
    round: reachedAll ? meanSd(all((s) => s.round)) : undefined,
    timeMin: reachedAll ? meanSd(all((s) => (s.timeS === undefined ? undefined : s.timeS / 60))) : undefined,
    energyKj: reachedAll ? meanSd(all((s) => (s.energyJ === undefined ? undefined : s.energyJ / 1000))) : undefined,
    accuracy: meanSd(all((s) => s.finalAccuracy)),
    worstClient: meanSd(all((s) => s.worstClient)),
    feasible: failed.length === 0,
    failed, reasons,
    onFrontier: false,
  };
}

/**
 * Metric a priority ranks by (lower is better), per seed. A seed without the value (no time or energy to target, or a non-finite number)
 * ranks as +Infinity, the worst possible, so calling this directly never yields NaN.
 */
export function seedMetric(priority: StudioRequest['priority'], s: SeedOutcome): number {
  const v = priority === 'time' ? (s.timeS === undefined ? undefined : s.timeS / 60)
    : priority === 'energy' ? (s.energyJ === undefined ? undefined : s.energyJ / 1000)
      : priority === 'accuracy' ? -s.finalAccuracy : -s.worstClient;
  return v !== undefined && Number.isFinite(v) ? v : Number.POSITIVE_INFINITY;
}
/** Mean of seedMetric over the seeds; a configuration with no seeds scores +Infinity (never NaN from 0 / 0). */
export const score = (priority: StudioRequest['priority'], e: Pick<ConfigEvaluation, 'seeds'>): number =>
  e.seeds.length === 0 ? Number.POSITIVE_INFINITY : e.seeds.reduce((a, s) => a + seedMetric(priority, s), 0) / e.seeds.length;
/** Sort comparator on score that is also safe when both scores are Infinity (Infinity - Infinity is NaN). */
const byScore = (priority: StudioRequest['priority']) => (a: ConfigEvaluation, b: ConfigEvaluation) => {
  const x = score(priority, a); const y = score(priority, b);
  return x === y ? 0 : x < y ? -1 : 1;
};

/** Ties with the top pick: seed-paired t-test, Holm-corrected within dataset x model; tied when corrected p >= 0.05 or the mean gap is under the larger seed SD. */
function markTies(top: ConfigEvaluation, all: ConfigEvaluation[], priority: StudioRequest['priority']) {
  // A configuration whose metric is missing on some seed cannot be compared with the top pick, so it is never tied.
  const comparable = (e: ConfigEvaluation) => Number.isFinite(score(priority, e));
  all.forEach((o) => { o.tiedWithTop = false; });
  if (!comparable(top)) return;
  const others = all.filter(comparable);
  const sdOf = (e: ConfigEvaluation) => {
    const m = e.seeds.map((s) => seedMetric(priority, s)); if (m.length === 0) return 0;
    const mu = m.reduce((a, b) => a + b, 0) / m.length;
    return Math.sqrt(m.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, m.length - 1));
  };
  const topBySeed = new Map(top.seeds.map((s) => [s.seed, seedMetric(priority, s)]));
  const rows = others.map((o) => {
    const shared = o.seeds.filter((s) => topBySeed.has(s.seed));
    const a = shared.map((s) => topBySeed.get(s.seed) as number);
    const b = shared.map((s) => seedMetric(priority, s));
    return { o, p: pairedTTestP(a, b), gap: Math.abs(score(priority, top) - score(priority, o)) };
  });
  const byModel = new Map<string, typeof rows>();
  rows.forEach((r) => byModel.set(r.o.config.model, [...(byModel.get(r.o.config.model) ?? []), r]));
  byModel.forEach((group) => {
    const adjusted = holm(group.map((g) => g.p));
    group.forEach((g, i) => {
      g.o.tiedWithTop = adjusted[i] >= 0.05 || g.gap < Math.max(sdOf(top), sdOf(g.o));
    });
  });
}

function conflictMessage(evals: ConfigEvaluation[], req: StudioRequest): string | undefined {
  const active: Constraint[] = ['target'];
  if (req.timeLimitMin !== undefined) active.push('time');
  if (req.energyLimitKj !== undefined) active.push('energy');
  if (req.worstFloor !== undefined) active.push('floor');
  const names: Record<Constraint, string> = {
    target: `the ${req.tau}% target held for ${req.w} rounds`,
    time: `the ${req.timeLimitMin}-minute time limit`,
    energy: `the ${req.energyLimitKj}-kJ energy limit`,
    floor: `the ${req.worstFloor}% worst-${req.dataset === 'isic' ? 'hospital' : 'decile'} floor`,
  };
  if (!evals.length) return 'No configuration matches the selected model, algorithm and batch size.';
  const freed = active.filter((c) => evals.some((e) => e.failed.every((f) => f === c)));
  if (freed.length === 0) return `No configuration meets all constraints. Several constraints fail together; relax one.`;
  const list = freed.map((c) => names[c]);
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  return `No configuration meets all constraints. ${list.length === 1 ? `The binding constraint is ${list[0]}; relax it.` : `${cap(list.slice(0, -1).join(', '))} and ${list[list.length - 1]} cannot ${list.length === 2 ? 'both' : 'all'} be met; relax one.`}`;
}

/** Evaluate every configuration for the request and rank the feasible ones. */
export function decide(payload: HiveflPayload, req: StudioRequest): DecideResult {
  const all = payload.configurations.filter((c) => c.dataset === req.dataset);
  const evaluated = all.map((c) => evaluateConfiguration(payload, c, { tau: req.tau, w: req.w, timeLimit: req.timeLimitMin, energyLimit: req.energyLimitKj, fairnessFloor: req.worstFloor }));
  const selected = evaluated.filter((e) => (!req.model || e.config.model === req.model)
    && (!req.algorithm || e.config.algorithm === req.algorithm) && (!req.batch || e.config.batch === req.batch));
  // One frontier for the active slice: reached configurations only (energy to target needs every seed at r*); every consumer reads this array.
  const frontierPoints = paretoFrontier(selected.filter((e) => e.reachedAll));
  evaluated.forEach((e) => { e.onFrontier = false; });
  frontierPoints.forEach((e) => { e.onFrontier = true; });
  const feasible = selected.filter((e) => e.feasible).sort(byScore(req.priority));
  feasible.forEach((e, i) => { e.rank = i + 1; });
  const top = feasible[0];
  if (top) markTies(top, feasible.slice(1), req.priority);
  const tied = feasible.slice(1).filter((e) => e.tiedWithTop);
  const runnersUp = feasible.slice(1).filter((e) => !e.tiedWithTop).slice(0, 2);
  return {
    all: evaluated, evaluations: selected, frontierPoints, feasible, ranked: feasible, top, tied, runnersUp,
    conflict: top ? undefined : conflictMessage(selected, req),
  };
}
