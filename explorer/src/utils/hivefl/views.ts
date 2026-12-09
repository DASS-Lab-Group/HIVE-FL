import type { BatchSize, ConfigEvaluation, DatasetId, HiveflPayload, ModelId } from '@/types/hivefl';
import { decide, DEFAULT_W } from './engine';

/** Every configuration of a dataset evaluated at the default stable target (tau by dataset, w = 5). No filters, no constraints. */
export function evaluateDataset(payload: HiveflPayload, dataset: DatasetId): ConfigEvaluation[] {
  return decide(payload, { dataset, tau: payload.datasets[dataset].tau, w: DEFAULT_W, priority: 'energy' }).all;
}

/** Models that have runs for the dataset, in display order. */
export function modelsWithRuns(payload: HiveflPayload, dataset: DatasetId, order: ModelId[]): ModelId[] {
  return order.filter((m) => payload.configurations.some((c) => c.dataset === dataset && c.model === m));
}
export function batchesWithRuns(payload: HiveflPayload, dataset: DatasetId, model: ModelId, order: readonly BatchSize[]): BatchSize[] {
  return order.filter((b) => payload.configurations.some((c) => c.dataset === dataset && c.model === model && c.batch === b));
}

/** Mean across seeds of a per-run number. */
export const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** The reference configuration for the round decomposition (DeiT-Tiny, FedAvg, batch size 32). */
export const REFERENCE = { model: 'deit_tiny', algorithm: 'fedavg', batch: 32 } as const;

export interface BoardTimes {
  site: string; tier: string; trainS: number; busyS: number; overheadS: number; waitS: number; roundS: number; stragglerRounds: number; roundsSelected: number; secPerStep: number;
}
/**
 * Per-board time per round, mean over seeds. overhead = round time - max(busy time across boards), shared by every board;
 * waiting = round time - board busy time - overhead, so the straggler waits zero.
 */
export function boardTimes(payload: HiveflPayload, dataset: DatasetId): BoardTimes[] {
  const runs = payload.runs.filter((r) => r.dataset === dataset && r.model === REFERENCE.model && r.algorithm === REFERENCE.algorithm && r.batch === REFERENCE.batch);
  if (!runs.length) return [];
  const maxBusy = runs.map((r) => Math.max(...r.boards.map((b) => b.medianBusyS)));
  const overhead = avg(runs.map((r, i) => Math.max(0, r.medianRoundS - maxBusy[i])));
  const roundS = avg(runs.map((r) => r.medianRoundS));
  return runs[0].boards.map((b0) => {
    const site = b0.site;
    const rows = runs.map((r) => r.boards.find((b) => b.site === site));
    const present = rows.filter((b): b is NonNullable<typeof b> => !!b);
    const busy = avg(present.map((b) => b.medianBusyS));
    const wait = avg(runs.map((r, i) => { const b = rows[i]; return b ? Math.max(0, r.medianRoundS - b.medianBusyS - Math.max(0, r.medianRoundS - maxBusy[i])) : 0; }));
    return {
      site, tier: present[0].tier, trainS: avg(present.map((b) => b.medianTrainS)), busyS: busy, overheadS: overhead, waitS: wait, roundS,
      stragglerRounds: Math.round(avg(present.map((b) => b.stragglerRounds))), roundsSelected: Math.round(avg(present.map((b) => b.roundsSelected))),
      secPerStep: avg(present.map((b) => b.secPerStep)),
    };
  });
}

/** Fairness snapshot (worst, best, gap) at the client evaluation nearest a round, mean over seeds. */
export function fairnessAt(payload: HiveflPayload, configId: string, round: (seed: number) => number | undefined) {
  const runs = payload.runs.filter((r) => r.configId === configId);
  const vals = runs.map((run) => {
    const target = round(run.seed);
    if (target === undefined) return undefined;
    // Client evaluations happen every 10 rounds, so take the evaluation closest to the requested round.
    return [...run.fairnessByRound].sort((a, b) => Math.abs(a.round - target) - Math.abs(b.round - target))[0];
  }).filter((v): v is NonNullable<typeof v> => !!v);
  if (!vals.length) return undefined;
  return { worst: avg(vals.map((v) => v.worst)), best: avg(vals.map((v) => v.best)), gap: avg(vals.map((v) => v.gap)), n: vals.length };
}
/** Mean per-hospital balanced accuracy across seeds (Fed-ISIC2019 only). */
export function perHospital(payload: HiveflPayload, configId: string): Array<{ hospital: string; value: number }> {
  const runs = payload.runs.filter((r) => r.configId === configId && r.perClientFinal);
  if (!runs.length) return [];
  return Object.keys(runs[0].perClientFinal as Record<string, number>).sort().map((h) => ({ hospital: h, value: avg(runs.map((r) => (r.perClientFinal as Record<string, number>)[h])) }));
}
