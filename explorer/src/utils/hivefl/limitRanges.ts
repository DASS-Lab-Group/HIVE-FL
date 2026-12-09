import type { DatasetId, HiveflConfig } from '@/types/hivefl';

const finiteOr0 = (v: number | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const roundUp5 = (v: number) => Math.ceil(v / 5) * 5;

/**
 * Slider ceilings for the energy (kJ) and time (min) limits of a dataset.
 * They follow the largest single-seed value (Stat.max), not the mean, so every seed's energy and time to target can be reached on the slider.
 */
export function limitRanges(configurations: readonly HiveflConfig[], dataset: DatasetId): { energy: number; time: number } {
  const cs = configurations.filter((c) => c.dataset === dataset);
  const maxE = Math.max(10, ...cs.map((c) => finiteOr0(c.energyToTargetJ?.max) / 1000));
  const maxT = Math.max(10, ...cs.map((c) => finiteOr0(c.timeToTargetS?.max) / 60));
  return { energy: roundUp5(maxE * 1.1), time: roundUp5(maxT * 1.1) };
}
