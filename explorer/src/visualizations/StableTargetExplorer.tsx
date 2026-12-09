import { useMemo, useState } from 'react';
import SegmentedControl from '@/components/SegmentedControl';
import { useHiveflData } from '@/hooks/useHiveflData';
import { ALGORITHMS, ALGORITHM_NAMES, DATASETS, DATASET_NAMES, ACCURACY_LABEL } from '@/data/hiveflLabels';
import { avg, evaluateDataset } from '@/utils/hivefl/views';
import { sd as sampleSd } from '@/utils/hivefl/stats';
import type { AlgorithmId, DatasetId, HiveflPayload } from '@/types/hivefl';

type Rule = 'final' | 'target';
type Metric = 'time' | 'energy';
const COLORS: Record<AlgorithmId, string> = { fedavg: '#3b73e0', fedprox: '#e0732a', fedyogi: '#1fa37a', qfedavg: '#a35ad8', oort_yogi: '#c28a14' };

interface Row { algorithm: AlgorithmId; value?: number; sd?: number; reached: number; seeds: number }

function rowsFor(payload: HiveflPayload, dataset: DatasetId, rule: Rule, metric: Metric): Row[] {
  const evals = evaluateDataset(payload, dataset).filter((e) => e.config.model === 'deit_tiny' && e.config.batch === 32);
  return ALGORITHMS.flatMap((algorithm) => {
    const e = evals.find((x) => x.config.algorithm === algorithm);
    if (!e) return [];
    const seeds = e.seeds.length;
    if (rule === 'final') {
      const runs = payload.runs.filter((r) => r.configId === e.config.id);
      const vals = runs.map((r) => (metric === 'time' ? r.totalTimeS / 60 : r.totalEnergyJ / 1000));
      return [{ algorithm, value: avg(vals), sd: sampleSd(vals), reached: seeds, seeds }];
    }
    const st = metric === 'time' ? e.timeMin : e.energyKj;
    return [{ algorithm, value: e.reachedAll ? st!.mean : undefined, sd: e.reachedAll ? st!.sd : undefined, reached: e.seeds.filter((s) => s.reached).length, seeds }];
  });
}

/** The real experiment panel: the same runs read under "After 100 rounds" or the stable target. Runs that never hold the target are shown as not reached. */
export default function StableTargetExplorer() {
  const { payload, error } = useHiveflData();
  const [dataset, setDataset] = useState<DatasetId>('femnist');
  const [rule, setRule] = useState<Rule>('target');
  const [metric, setMetric] = useState<Metric>('energy');
  const rows = useMemo(() => (payload ? rowsFor(payload, dataset, rule, metric) : []), [payload, dataset, rule, metric]);
  if (error) return <p role="alert" className="text-sm text-paper">Could not load hivefl-results.json: {error}</p>;
  const dataMax = Math.max(1, ...rows.map((r) => (r.value ?? 0) + (r.sd ?? 0)));
  const step = metric === 'time' ? 10 : 50;
  const axisMax = Math.ceil(dataMax / step) * step; // fixed zero-origin scale, rounded up to the next tick
  const ticks = Array.from({ length: axisMax / step + 1 }, (_, i) => i * step);
  const unit = metric === 'time' ? 'min' : 'kJ';
  const tau = payload?.datasets[dataset].tau;
  return (
    <div data-testid="stable-target-explorer">
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <SegmentedControl size="sm" label="Dataset" value={dataset} onChange={setDataset} options={DATASETS.map((d) => ({ value: d, label: DATASET_NAMES[d] }))} />
        <SegmentedControl size="sm" label="Stopping rule" value={rule} onChange={setRule}
          options={[{ value: 'final', label: 'After 100 rounds' }, { value: 'target', label: 'Stable target' }]} />
        <SegmentedControl size="sm" label="Show" value={metric} onChange={setMetric}
          options={[{ value: 'time', label: 'Time' }, { value: 'energy', label: 'Cluster energy' }]} />
      </div>
      <p className="mb-3 text-xs text-mist" data-testid="rule-note">
        {rule === 'final'
          ? 'After 100 rounds: final values, summed over all 100 rounds.'
          : `Stable target: the first round r*(τ) where ${ACCURACY_LABEL[dataset]} reaches τ = ${tau}% and stays there for w = 5 rounds in a row. ${metric === 'time' ? 'Time' : 'Energy'} to target is summed up to r*(τ).`}
      </p>
      <div className="grid grid-cols-[6.5rem_1fr_9.5rem] gap-3 text-[10px] text-fog tabular-nums" aria-hidden="true" data-testid="rule-axis">
        <span />
        <span className="relative block h-4">
          {ticks.map((t) => <span key={t} className="absolute -translate-x-1/2 font-medium text-mist" style={{ left: `${(t / axisMax) * 100}%` }}>{t}{t === axisMax ? ` ${unit}` : ''}</span>)}
        </span>
        <span />
      </div>
      <ul className="grid gap-2" aria-label="Algorithms">
        {rows.map((r) => (
          <li key={r.algorithm} className="grid grid-cols-[6.5rem_1fr_9.5rem] items-center gap-3 text-sm" data-testid={`rule-row-${r.algorithm}`}>
            <span className="text-paper">{ALGORITHM_NAMES[r.algorithm]}</span>
            <span className="relative block h-4 w-full overflow-hidden rounded-sm bg-ink-600">
              {ticks.map((t) => <span key={t} className="absolute inset-y-0 w-px bg-[rgb(var(--chart-grid))]" style={{ left: `${(t / axisMax) * 100}%` }} />)}
              {r.value !== undefined && <span className="absolute inset-y-0 left-0 rounded-sm" style={{ width: `${(r.value / axisMax) * 100}%`, background: COLORS[r.algorithm] }} />}
            </span>
            <span className="font-mono text-xs text-mist" data-testid="rule-value">
              {r.value !== undefined ? `${r.value.toFixed(1)} ± ${(r.sd ?? 0).toFixed(1)} ${unit}` : `not reached (${r.reached}/${r.seeds} seeds)`}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] text-fog">DeiT-Tiny, batch size 32, mean ± SD of 3 seeds, zero-origin axis, on the heterogeneous edge cluster.</p>
    </div>
  );
}
