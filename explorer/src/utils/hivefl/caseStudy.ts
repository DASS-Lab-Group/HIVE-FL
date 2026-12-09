import type { HiveflPayload, StudioRequest } from '@/types/hivefl';
import { decide } from './engine';
import { ALGORITHM_NAMES } from '@/data/hiveflLabels';
import type { AlgorithmId } from '@/types/hivefl';

/**
 * Case study: Fed-ISIC2019 with DeiT-Tiny. The stable target is tau = 55% balanced accuracy held for w = 5 rounds, ranked by cluster energy.
 * Adding a 45% worst-hospital balanced accuracy floor moves the top pick to q-FedAvg at batch size 64.
 * Adding a 30 kJ cluster energy limit on top of that leaves the feasible set empty.
 */
export const CASE_STUDY_BASE: StudioRequest = { dataset: 'isic', model: 'deit_tiny', tau: 55, w: 5, priority: 'energy' };
export const CASE_STUDY_FLOOR_PCT = 45;
export const CASE_STUDY_ENERGY_LIMIT_KJ = 30;
export const CASE_STUDY_EXPECTED_TOP = { algorithm: 'qfedavg', batch: 64 } as const;

export type CaseStudyStatus = 'pass' | 'fail';
export interface CaseStudyCheck { id: 'baseline' | 'floor' | 'limit'; label: string; status: CaseStudyStatus; detail: string }
export interface CaseStudyReport { status: CaseStudyStatus; checks: CaseStudyCheck[] }

/** Readable name by default; the raw `algorithm B=batch` identifier only when debug is on. */
const pick = (e?: { config: { algorithm: string; batch: number } }, debug = false) => (e ? (debug ? `${e.config.algorithm} B=${e.config.batch}` : `${ALGORITHM_NAMES[e.config.algorithm as AlgorithmId] ?? e.config.algorithm}, batch size ${e.config.batch}`) : 'none');

/** Re-runs the three case-study requests against the loaded results and reports whether each expected outcome holds. */
export function verifyCaseStudy(payload: HiveflPayload, debug = false): CaseStudyReport {
  const baseline = decide(payload, CASE_STUDY_BASE);
  const floor = decide(payload, { ...CASE_STUDY_BASE, worstFloor: CASE_STUDY_FLOOR_PCT });
  const limit = decide(payload, { ...CASE_STUDY_BASE, worstFloor: CASE_STUDY_FLOOR_PCT, energyLimitKj: CASE_STUDY_ENERGY_LIMIT_KJ });

  const floorTop = floor.top;
  const moved = !!floorTop && floorTop.config.algorithm === CASE_STUDY_EXPECTED_TOP.algorithm && floorTop.config.batch === CASE_STUDY_EXPECTED_TOP.batch;
  const changed = !!baseline.top && !!floorTop && (baseline.top.config.algorithm !== floorTop.config.algorithm || baseline.top.config.batch !== floorTop.config.batch);

  const checks: CaseStudyCheck[] = [
    {
      id: 'baseline', label: 'Stable target alone',
      status: baseline.top ? 'pass' : 'fail',
      detail: `Recommended by cluster energy: ${pick(baseline.top, debug)}; ${baseline.feasible.length} configurations in the feasible set.`,
    },
    {
      id: 'floor', label: `${CASE_STUDY_FLOOR_PCT}% worst-hospital balanced accuracy floor`,
      status: moved && changed ? 'pass' : 'fail',
      detail: `Recommended moves to ${pick(floorTop, debug)}; expected ${debug ? `qfedavg B=${CASE_STUDY_EXPECTED_TOP.batch}` : `q-FedAvg, batch size ${CASE_STUDY_EXPECTED_TOP.batch}`}.`,
    },
    {
      id: 'limit', label: `${CASE_STUDY_ENERGY_LIMIT_KJ} kJ cluster energy limit added`,
      status: limit.feasible.length === 0 && !limit.top ? 'pass' : 'fail',
      detail: limit.feasible.length === 0 ? 'The feasible set is empty.' : `${limit.feasible.length} configurations remain; expected an empty feasible set.`,
    },
  ];
  return { status: checks.every((c) => c.status === 'pass') ? 'pass' : 'fail', checks };
}
