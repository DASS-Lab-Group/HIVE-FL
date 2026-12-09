import { useMemo, useState } from 'react';
import SegmentedControl from '@/components/SegmentedControl';
import FeasibleSetPlot from '@/visualizations/FeasibleSetPlot';
import { paretoInsight } from '@/utils/hivefl/insights';
import { useHiveflData } from '@/hooks/useHiveflData';
import { decide, DEFAULT_W } from '@/utils/hivefl/engine';
import { ALGORITHMS, ALGORITHM_NAMES, DATASETS, DATASET_NAMES, MODELS, MODEL_NAMES } from '@/data/hiveflLabels';
import type { DatasetId, ModelId } from '@/types/hivefl';

/** Explore Pareto plot: cluster energy to target against final accuracy. The frontier is local to the active slice (the chosen dataset and, if set, model) at the dataset's default tau and w = 5; counts by model and algorithm come from that same frontier array. */
export default function ParetoView() {
  const { payload, error } = useHiveflData();
  const [dataset, setDataset] = useState<DatasetId>('isic');
  const [model, setModel] = useState<ModelId | 'all'>('all');
  const request = useMemo(() => ({ dataset, model: model === 'all' ? undefined : model, tau: payload?.datasets[dataset].tau ?? 0, w: DEFAULT_W, priority: 'energy' as const }), [payload, dataset, model]);
  const result = useMemo(() => (payload ? decide(payload, request) : undefined), [payload, request]);
  if (error) return <p role="alert" className="text-sm text-paper">Could not load hivefl-results.json: {error}</p>;
  if (!result || !payload) return <p className="py-10 text-center font-mono text-xs uppercase tracking-widest text-mist">Loading…</p>;
  const present = MODELS.filter((m) => payload.configurations.some((c) => c.dataset === dataset && c.model === m));
  const frontier = result.frontierPoints; // the same array the plot rings and line read
  const insight = paretoInsight(result, request);
  const count = <K extends string>(keys: K[], pick: (e: (typeof frontier)[number]) => K) => keys.map((k) => [k, frontier.filter((e) => pick(e) === k).length] as const).filter(([, n]) => n > 0);
  return (
    <div data-testid="pareto-view">
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <SegmentedControl size="sm" label="Dataset" value={dataset} onChange={(d) => { setDataset(d); setModel('all'); }} options={DATASETS.map((d) => ({ value: d, label: DATASET_NAMES[d] }))} />
        <SegmentedControl size="sm" label="Model" value={model} onChange={setModel} options={[{ value: 'all', label: 'All models' }, ...present.map((m) => ({ value: m, label: MODEL_NAMES[m] }))]} />
      </div>
      <FeasibleSetPlot result={result} request={request} mode="explore" />
      <div className="mt-5 rounded-lg border border-line bg-ink-900/55 p-4" data-testid="frontier-reading">
        <div className="eyebrow text-fog">Reading the frontier · {DATASET_NAMES[dataset]}</div>
        <p className="mt-2 text-sm text-mist" data-testid="pareto-insight">{insight.join(' ')}</p>
        {frontier.length === 1 && <p className="mt-2 text-xs text-mist" data-testid="frontier-single-note">Only one configuration is on the frontier in this slice, so it has a ring but there is no frontier line to draw.</p>}
        <div className="mt-2 grid gap-1 text-xs text-mist sm:grid-cols-2">
          <p data-testid="frontier-by-model"><span className="text-paper">By model:</span> {count(MODELS, (e) => e.config.model).map(([k, n]) => `${MODEL_NAMES[k]} ${n}`).join(' · ') || 'none'}</p>
          <p data-testid="frontier-by-algorithm"><span className="text-paper">By algorithm:</span> {count(ALGORITHMS, (e) => e.config.algorithm).map(([k, n]) => `${ALGORITHM_NAMES[k]} ${n}`).join(' · ') || 'none'}</p>
        </div>
      </div>
    </div>
  );
}
