/** Minimal shape the frontier needs; ConfigEvaluation satisfies it. */
export interface FrontierCandidate { config: { id: string }; energyKj?: { mean: number }; accuracy: { mean: number } }

/**
 * The one 2-objective Pareto frontier (minimize energy to target, maximize final accuracy) over the configurations that reach the target.
 * Runs without energy to target are ignored; exact ties are all kept; the result is sorted by energy, lowest first.
 */
export function paretoFrontier<T extends FrontierCandidate>(evals: readonly T[]): T[] {
  const pts = evals.filter((e) => e.energyKj && Number.isFinite(e.energyKj.mean) && Number.isFinite(e.accuracy.mean));
  return pts
    .filter((e) => !pts.some((o) => o !== e && o.energyKj!.mean <= e.energyKj!.mean && o.accuracy.mean >= e.accuracy.mean
      && (o.energyKj!.mean < e.energyKj!.mean || o.accuracy.mean > e.accuracy.mean)))
    .sort((a, b) => a.energyKj!.mean - b.energyKj!.mean || b.accuracy.mean - a.accuracy.mean);
}

/** The energy limit line is drawn only for a finite limit above zero; None (undefined or null) draws nothing. */
export const activeLimitKj = (req: { energyLimitKj?: number | null }): number | undefined =>
  typeof req.energyLimitKj === 'number' && Number.isFinite(req.energyLimitKj) && req.energyLimitKj > 0 ? req.energyLimitKj : undefined;

export type PlotMode = 'explore' | 'decide';

/** Ids of the Recommended winners: the top pick and the picks statistically tied with it in Configure & Decide; none in Explore, which shows the Pareto frontier only. */
export function recommendedIds(result: { top?: { config: { id: string } }; tied: ReadonlyArray<{ config: { id: string } }> }, mode: PlotMode): Set<string> {
  if (mode !== 'decide' || !result.top) return new Set();
  return new Set([result.top.config.id, ...result.tied.map((e) => e.config.id)]);
}
