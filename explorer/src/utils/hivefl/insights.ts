import type { BatchSize, ConfigEvaluation, DatasetId, DecideResult, ModelId, StudioRequest } from '@/types/hivefl';
import { ACCURACY_LABEL, ALGORITHM_NAMES, DATASET_NAMES, MODEL_NAMES, WORST_CLIENT_LABEL } from '@/data/hiveflLabels';

/** Condition label that every dynamic insight quotes, e.g. "Fed-ISIC2019 · DeiT-Tiny · τ = 55% balanced accuracy, w = 5". */
export function sliceLabel(req: Pick<StudioRequest, 'dataset' | 'model' | 'algorithm' | 'batch' | 'tau' | 'w'>): string {
  const parts = [DATASET_NAMES[req.dataset], req.model ? MODEL_NAMES[req.model] : 'all models'];
  if (req.algorithm) parts.push(ALGORITHM_NAMES[req.algorithm]);
  if (req.batch) parts.push(`B = ${req.batch}`);
  return `${parts.join(' · ')} · τ = ${req.tau}% ${ACCURACY_LABEL[req.dataset]}, w = ${req.w}`;
}

const name = (e: ConfigEvaluation) => `${ALGORITHM_NAMES[e.config.algorithm]} · ${MODEL_NAMES[e.config.model]} · B${e.config.batch}`;
/**
 * Decimals for accuracies shown next to each other: 1, unless two of the points differ yet print the same at that precision
 * (89.107 and 89.110 are both 89.1, and both 89.11), in which case the fewest decimals that tell them apart, up to 3.
 */
export function accuracyDecimals(points: ReadonlyArray<{ accuracy: { mean: number } }>): number {
  for (let d = 1; d <= 3; d += 1) {
    const seen = new Map<string, number>();
    let clash = false;
    for (const p of points) {
      const v = p.accuracy.mean; if (!Number.isFinite(v)) continue;
      const t = v.toFixed(d); const prev = seen.get(t);
      if (prev !== undefined && Math.abs(prev - v) > 1e-9) { clash = true; break; }
      seen.set(t, v);
    }
    if (!clash) return d;
  }
  return 3;
}
const kj = (e: ConfigEvaluation, d = 1) => `${e.energyKj!.mean.toFixed(1)} kJ, ${e.accuracy.mean.toFixed(d)}%`;

export interface FrontierSummary { shown: number; reached: number; frontier: number; feasible: number; frontierFeasible: number; frontierFails: Record<'time' | 'energy' | 'floor', number> }

/** Counts for the legend and summary; every number comes from result.frontierPoints, the same array the rings and the line use. */
export function frontierSummary(result: DecideResult): FrontierSummary {
  const fails = { time: 0, energy: 0, floor: 0 };
  for (const e of result.frontierPoints) for (const f of e.failed) if (f !== 'target') fails[f] += 1;
  return {
    shown: result.evaluations.length, reached: result.evaluations.filter((e) => e.reachedAll).length,
    frontier: result.frontierPoints.length, feasible: result.feasible.length,
    frontierFeasible: result.frontierPoints.filter((e) => e.feasible).length, frontierFails: fails,
  };
}

/** Pareto callout: the active frontier and the energy spread among near-best-accuracy configurations, all computed from the current slice. */
export function paretoInsight(result: DecideResult, req: StudioRequest): string[] {
  const label = sliceLabel(req);
  const { shown, reached } = frontierSummary(result);
  if (shown === 0) return [`${label}: no configuration matches this selection.`];
  if (reached === 0) return [`${label}: 0 of ${shown} configurations reach the target on every seed, so there is no frontier.`];
  const f = result.frontierPoints;
  const dec = accuracyDecimals(f); // more decimals only when two frontier points would otherwise read as the same accuracy
  const first = `${label}: the frontier has ${f.length} of ${reached} reached configuration${reached === 1 ? '' : 's'} (${f.slice(0, 4).map((e) => `${name(e)} ${kj(e, dec)}`).join('; ')}${f.length > 4 ? `; +${f.length - 4} more` : ''}).`;
  const rs = result.evaluations.filter((e) => e.reachedAll);
  const best = Math.max(...rs.map((e) => e.accuracy.mean));
  const band = rs.filter((e) => e.accuracy.mean >= best - 1);
  if (band.length < 2) return [first];
  const lo = Math.min(...band.map((e) => e.energyKj!.mean)); const hi = Math.max(...band.map((e) => e.energyKj!.mean));
  return [first, `Within 1 point of the best accuracy (${best.toFixed(dec)}%), energy to target spans ${lo.toFixed(1)} to ${hi.toFixed(1)} kJ (${(hi / lo).toFixed(1)}×) across ${band.length} configurations.`];
}

/** Batch size callout for the stepper's active dataset and model: batch 16 to 64, per algorithm, at the stated τ and w. */
export function batchInsight(evals: ConfigEvaluation[], dataset: DatasetId, model: ModelId, tau: number, w: number): string[] {
  const label = sliceLabel({ dataset, model, tau, w });
  const rows = [...new Set(evals.filter((e) => e.config.model === model).map((e) => e.config.algorithm))].map((a) => {
    const mine = evals.filter((e) => e.config.model === model && e.config.algorithm === a).sort((x, y) => x.config.batch - y.config.batch);
    return { a, lo: mine[0], hi: mine[mine.length - 1] };
  }).filter((r) => r.lo && r.hi && r.lo !== r.hi);
  if (rows.length === 0) return [`${label}: only one batch size was measured.`];
  const b = (e: ConfigEvaluation) => (e.energyKj ? `${e.energyKj.mean.toFixed(1)} kJ` : 'not reached');
  const first = `${label}: energy to target from B = ${rows[0].lo.config.batch} to B = ${rows[0].hi.config.batch} is ${rows.map((r) => `${ALGORITHM_NAMES[r.a]} ${b(r.lo)} → ${b(r.hi)}`).join(', ')}.`;
  const both = rows.filter((r) => r.lo.energyKj && r.hi.energyKj);
  const cut = both.filter((r) => r.hi.energyKj!.mean < r.lo.energyKj!.mean).length;
  return [first, `The larger batch lowers energy for ${cut} of ${both.length} algorithms that reach the target at both sizes.`];
}

export const worstClientName = (d: DatasetId) => WORST_CLIENT_LABEL[d];
export type { BatchSize };
