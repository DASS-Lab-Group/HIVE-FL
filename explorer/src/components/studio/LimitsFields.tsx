import { useMemo } from 'react';
import NumberField from '@/components/studio/NumberField';
import { useHiveflData } from '@/hooks/useHiveflData';
import { setStudioRequest, useStudioState } from '@/state/studioStore';
import type { DecidePriority, StudioRequest } from '@/types/hivefl';
import { ACCURACY_LABEL, PRIORITY_NAMES, WORST_CLIENT_TITLE } from '@/data/hiveflLabels';
import { limitRanges } from '@/utils/hivefl/limitRanges';
import { W_MAX, W_MIN } from '../../../shared/agentQuery';

const PRIORITIES: DecidePriority[] = ['time', 'energy', 'accuracy', 'worstClient'];

interface RowProps {
  label: string; testId: string; value: number | undefined; min: number; max: number; step: number;
  optional?: boolean; integer?: boolean; unit: string;
  /** For limits, the slider's far right means "no limit"; for the floor, the far left means "no floor". */
  offAt?: 'min' | 'max';
  onChange: (v: number | undefined) => void;
}

/** Number field and slider bound to the same value. */
function SliderRow({ label, testId, value, min, max, step, optional, integer, unit, offAt, onChange }: RowProps) {
  const pos = value === undefined ? (offAt === 'min' ? min : max) : Math.min(max, Math.max(min, value));
  // A typed value beyond the slider's ends still counts: the thumb parks at the end, so say that the value is set rather than reading as "no limit".
  const outside = value !== undefined && (value > max || value < min);
  const commit = (v: number) => onChange(optional && ((offAt === 'max' && v >= max) || (offAt === 'min' && v <= min)) ? undefined : v);
  return (
    <div className="min-w-0" data-testid={`${testId}-row`} data-out-of-range={outside}>
      <NumberField label={label} value={value} min={integer ? min : 0.1} max={optional ? undefined : max} integer={integer} optional={optional} placeholder="None" testId={testId} onCommit={onChange} />
      <label className="mt-1 block">
        <span className="flex justify-between text-[9px] text-fog"><span>{min}{unit}</span><span data-testid={`${testId}-range-note`}>{outside ? `set to ${value}${unit}, outside the slider range` : offAt === 'max' ? `no limit ≥ ${max}${unit}` : offAt === 'min' ? `off at ${min}${unit}` : `${max}${unit}`}</span></span>
        <input type="range" className="h-1.5 w-full cursor-pointer accent-[rgb(var(--signal))]" min={min} max={max} step={step} value={pos} aria-label={`${label} slider`} aria-valuetext={outside ? `${value}${unit}, outside the slider range` : undefined} data-testid={`${testId}-slider`}
          onChange={(e) => commit(Number(e.target.value))} />
      </label>
    </div>
  );
}

/** Envelope inputs: τ, w, time limit, energy limit and worst-client floor as slider rows, plus the priority. */
export default function LimitsFields() {
  const { request } = useStudioState();
  const { payload } = useHiveflData();
  const set = (patch: Partial<StudioRequest>) => setStudioRequest((r) => ({ ...r, ...patch }));
  // Ceilings follow the largest single-seed value (Stat.max), so every seed's energy and time to target is reachable on the slider.
  const ranges = useMemo(() => limitRanges(payload?.configurations ?? [], request.dataset), [payload, request.dataset]);

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5" data-testid="limits-fields">
      <SliderRow label={`Target τ (% ${ACCURACY_LABEL[request.dataset]})`} testId="tau-input" value={request.tau} min={30} max={100} step={0.5} unit="%" onChange={(v) => v !== undefined && set({ tau: v })} />
      <SliderRow label="Consecutive rounds w" testId="w-input" value={request.w} min={W_MIN} max={W_MAX} step={1} integer unit="" onChange={(v) => v !== undefined && set({ w: v })} />
      <SliderRow label="Time limit (min)" testId="time-limit-input" value={request.timeLimitMin} min={1} max={ranges.time} step={1} optional offAt="max" unit="" onChange={(v) => set({ timeLimitMin: v })} />
      <SliderRow label="Energy limit (kJ)" testId="energy-limit-input" value={request.energyLimitKj} min={1} max={ranges.energy} step={1} optional offAt="max" unit="" onChange={(v) => set({ energyLimitKj: v })} />
      <SliderRow label={`${WORST_CLIENT_TITLE[request.dataset]} floor (%)`} testId="floor-input" value={request.worstFloor} min={0} max={100} step={0.5} optional offAt="min" unit="%" onChange={(v) => set({ worstFloor: v })} />
      <label className="block min-w-0 text-xs text-mist">
        <span className="mb-1 block">Decide priority</span>
        <select className="control" value={request.priority} data-testid="priority-select" onChange={(e) => set({ priority: e.target.value as DecidePriority })}>
          {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_NAMES[p]}</option>)}
        </select>
      </label>
      <p className="col-span-2 text-[10px] leading-snug text-mist">Feasible (Eq. 2): every seed reaches r*(τ) and stays within the limits and the floor.</p>
    </div>
  );
}
