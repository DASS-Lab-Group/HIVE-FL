import { useEffect, useMemo, useState } from 'react';
import SegmentedControl from '@/components/SegmentedControl';
import { useHiveflData } from '@/hooks/useHiveflData';
import { ALGORITHMS, ALGORITHM_NAMES, BATCHES, DATASETS, DATASET_NAMES, MODELS, MODEL_NAMES, ACCURACY_LABEL } from '@/data/hiveflLabels';
import { batchesWithRuns, evaluateDataset, modelsWithRuns } from '@/utils/hivefl/views';
import { batchInsight } from '@/utils/hivefl/insights';
import { DEFAULT_W } from '@/utils/hivefl/engine';
import { InsightReveal } from '@/components/InsightReveal';
import type { AlgorithmId, BatchSize, ConfigEvaluation, DatasetId, ModelId } from '@/types/hivefl';

const COLORS: Record<AlgorithmId, string> = { fedavg: '#3b73e0', fedprox: '#e0732a', fedyogi: '#1fa37a', qfedavg: '#a35ad8', oort_yogi: '#c28a14' };
type Metric = 'energy' | 'time' | 'accuracy';

const value = (e: ConfigEvaluation | undefined, m: Metric) => (!e ? undefined : m === 'accuracy' ? e.accuracy.mean : m === 'energy' ? e.energyKj?.mean : e.timeMin?.mean);
const fmt = (v: number | undefined, m: Metric) => (v === undefined ? 'not reached' : `${v.toFixed(1)}${m === 'accuracy' ? '%' : m === 'energy' ? ' kJ' : ' min'}`);

/** Steps through batch size 16, 32, 64 and shows accuracy, time to target and energy to target for each algorithm. */
export default function BatchStepper({ insightVisible = false }: { insightVisible?: boolean }) {
  const { payload, error } = useHiveflData();
  const [dataset, setDataset] = useState<DatasetId>('femnist');
  const [model, setModel] = useState<ModelId>('deit_tiny');
  const [metric, setMetric] = useState<Metric>('energy');
  const [batch, setBatch] = useState<BatchSize>(32);

  const evals = useMemo(() => (payload ? evaluateDataset(payload, dataset) : []), [payload, dataset]);
  const models = payload ? modelsWithRuns(payload, dataset, MODELS) : [];
  const batches = payload ? batchesWithRuns(payload, dataset, model, BATCHES) : [];
  useEffect(() => {
    if (!payload) return;
    if (models.length && !models.includes(model)) setModel(models[0]);
    else if (batches.length && !batches.includes(batch)) setBatch(batches[0]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, dataset, model]);
  if (error) return <p role="alert" className="text-sm text-paper">Could not load hivefl-results.json: {error}</p>;

  const algos = ALGORITHMS.filter((a) => evals.some((e) => e.config.model === model && e.config.algorithm === a));
  const get = (a: AlgorithmId, b: BatchSize) => evals.find((e) => e.config.model === model && e.config.algorithm === a && e.config.batch === b);
  const shown = (batches.length ? batches : [16, 32, 64]) as BatchSize[];
  const ys = algos.flatMap((a) => shown.map((b) => value(get(a, b), metric)).filter((v): v is number => v !== undefined));
  const w = 560; const h = 250; const m = { l: 60, r: 28, t: 14, b: 38 };
  const yMax = Math.max(1, ...ys) * 1.1; const yMin = metric === 'accuracy' ? Math.min(...ys, 100) - 3 : 0;
  const X = (b: BatchSize) => m.l + (shown.indexOf(b) / Math.max(1, shown.length - 1)) * (w - m.l - m.r);
  const Y = (v: number) => h - m.b - ((v - yMin) / (yMax - yMin || 1)) * (h - m.t - m.b);
  const yLabel = metric === 'accuracy' ? `Final ${ACCURACY_LABEL[dataset]} (%)` : metric === 'energy' ? 'Cluster energy to target (kJ)' : 'Time to target (min)';

  return (
    <div data-testid="batch-stepper">
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <SegmentedControl size="sm" label="Dataset" value={dataset} onChange={setDataset} options={DATASETS.map((d) => ({ value: d, label: DATASET_NAMES[d] }))} />
        <SegmentedControl size="sm" label="Model" value={models.includes(model) ? model : (models[0] ?? model)} onChange={setModel} options={(models.length ? models : [model]).map((id) => ({ value: id, label: MODEL_NAMES[id] }))} />
        <SegmentedControl size="sm" label="Show" value={metric} onChange={setMetric}
          options={[{ value: 'energy', label: 'Energy to target' }, { value: 'time', label: 'Time to target' }, { value: 'accuracy', label: 'Accuracy' }]} />
        <SegmentedControl size="sm" label="Step batch size" value={String(batch) as '16'} onChange={(v) => setBatch(Number(v) as BatchSize)} options={shown.map((b) => ({ value: String(b) as '16', label: `B = ${b}` }))} />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full rounded-lg border border-line bg-ink-800" role="img" aria-label={`${yLabel} by batch size`}>
        {[0, 1, 2, 3, 4].map((i) => { const v = yMin + ((yMax - yMin) / 4) * i; return (
          <g key={i}><line x1={m.l} x2={w - m.r} y1={Y(v)} y2={Y(v)} stroke="rgb(var(--chart-grid))" /><text x={m.l - 6} y={Y(v) + 4} textAnchor="end" fontSize={10} fill="rgb(var(--chart-label))">{v.toFixed(0)}</text></g>
        ); })}
        {(() => { const half = shown.length > 1 ? (w - m.l - m.r) / (shown.length - 1) / 2 : 40; const x0 = Math.max(m.l - 8, X(batch) - half * 0.6); const x1 = Math.min(w - m.r + 8, X(batch) + half * 0.6);
          return <rect data-testid="batch-highlight" x={x0} y={m.t} width={x1 - x0} height={h - m.t - m.b} rx={4} fill="rgb(var(--signal))" opacity={0.14} />; })()}
        {shown.map((b) => <g key={b}><line x1={X(b)} x2={X(b)} y1={m.t} y2={h - m.b} stroke={b === batch ? 'rgb(var(--signal))' : 'rgb(var(--chart-grid))'} strokeWidth={b === batch ? 2 : 1} /><text x={X(b)} y={h - m.b + 16} textAnchor="middle" fontSize={11} fontWeight={b === batch ? 700 : 400} fill="rgb(var(--paper))" style={{ cursor: 'pointer' }} onClick={() => setBatch(b)}>B = {b}</text></g>)}
        <text transform={`translate(12 ${(h - m.b + m.t) / 2}) rotate(-90)`} textAnchor="middle" fontSize={10} fill="rgb(var(--chart-label))">{yLabel}</text>
        {algos.map((a) => {
          const pts = shown.map((b) => ({ b, v: value(get(a, b), metric) })).filter((p): p is { b: BatchSize; v: number } => p.v !== undefined);
          return (
            <g key={a} data-testid={`batch-line-${a}`}>
              <path d={pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.b)},${Y(p.v)}`).join(' ')} fill="none" stroke={COLORS[a]} strokeWidth={2} />
              {pts.map((p) => <circle key={p.b} cx={X(p.b)} cy={Y(p.v)} r={p.b === batch ? 5 : 3} fill={COLORS[a]} />)}
            </g>
          );
        })}
      </svg>
      <div className="rounded-lg border border-line bg-ink-900/55 p-3 lg:sticky lg:top-20" data-testid="batch-summary">
      <table className="w-full text-left text-xs text-mist" data-testid="batch-table">
        <caption className="mb-1 text-left text-[11px] text-fog">Batch size {batch}, {MODEL_NAMES[model]}, mean of 3 seeds.</caption>
        <thead><tr className="border-b border-line text-[10px] uppercase tracking-wider text-fog">
          <th className="py-1.5 pr-3 font-medium">Algorithm</th><th className="py-1.5 pr-3 font-medium">Final {ACCURACY_LABEL[dataset]}</th>
          <th className="py-1.5 pr-3 font-medium">Time to target</th><th className="py-1.5 font-medium">Energy to target</th></tr></thead>
        <tbody>
          {algos.map((a) => { const e = get(a, batch); return (
            <tr key={a} className="border-b border-line/60 last:border-0" data-testid={`batch-row-${a}`}>
              <td className="py-1.5 pr-3 text-paper"><span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: COLORS[a] }} />{ALGORITHM_NAMES[a]}</td>
              <td className="py-1.5 pr-3">{e ? `${e.accuracy.mean.toFixed(1)}%` : '–'}</td>
              <td className="py-1.5 pr-3">{e ? fmt(e.timeMin?.mean, 'time') : '–'}</td>
              <td className="py-1.5">{e ? fmt(e.energyKj?.mean, 'energy') : '–'}</td>
            </tr>); })}
        </tbody>
      </table>
      </div>
      </div>
      <InsightReveal visible={insightVisible}>
        <span data-testid="batch-insight">{payload ? batchInsight(evals, dataset, model, payload.datasets[dataset].tau, DEFAULT_W).join(' ') : ''}</span>
      </InsightReveal>
    </div>
  );
}
