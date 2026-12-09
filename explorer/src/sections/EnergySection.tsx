import { useEffect, useState } from 'react';
import SectionIntro from '@/components/SectionIntro';
import { sectionNumber } from '@/data/sections';
import Panel from '@/components/Panel';
import SegmentedControl from '@/components/SegmentedControl';
import ConvergenceChart from '@/visualizations/ConvergenceChart';
import { Caption } from '@/components/InsightReveal';
import ExportableFigure from '@/components/ExportableFigure';
import { useHiveflData } from '@/hooks/useHiveflData';
import { DEFAULT_W } from '@/utils/hivefl/engine';
import type { BatchSize, DatasetId, ModelId } from '@/types/hivefl';
import { ALGORITHMS, ALGORITHM_NAMES, BATCHES, DATASETS, DATASET_NAMES, MODELS, MODEL_NAMES } from '@/data/hiveflLabels';
import { ALGORITHM_COLORS } from '@/visualizations/ConvergenceChart';

/** Convergence (07): accuracy over 100 rounds per algorithm, the stable target r*(τ), no smoothing and no hardware selector. */
export default function EnergySection() {
  const { payload, error } = useHiveflData();
  const [dataset, setDataset] = useState<DatasetId>('femnist');
  const [model, setModel] = useState<ModelId>('deit_tiny');
  const [batch, setBatch] = useState<BatchSize>(32);

  const configs = payload?.configurations.filter((c) => c.dataset === dataset) ?? [];
  const models = MODELS.filter((m) => configs.some((c) => c.model === m));
  const batches = BATCHES.filter((b) => configs.some((c) => c.model === model && c.batch === b));
  useEffect(() => {
    if (!payload) return;
    if (models.length && !models.includes(model)) setModel(models[0]);
    else if (batches.length && !batches.includes(batch)) setBatch(batches.includes(32) ? 32 : batches[0]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, dataset, model]);

  const tau = payload?.datasets[dataset].tau;
  return (
    <section id="convergence" className="section-shell py-24 sm:py-32 px-6 bg-ink-800/40">
      <div className="max-w-6xl mx-auto">
        <SectionIntro
          eyebrow="Convergence"
          index={sectionNumber('convergence')}
          title="Convergence is read at the stable target r*(τ)."
          dek={`Global accuracy over 100 rounds, one line per algorithm. r*(τ) is the first round where accuracy reaches the target τ and stays there for w = ${DEFAULT_W} rounds in a row.`}
        />
        <div className="mt-10">
          <Panel>
            <div className="mb-6 flex flex-wrap items-end gap-3">
              <SegmentedControl size="sm" label="Dataset" value={dataset} onChange={setDataset}
                options={DATASETS.map((d) => ({ value: d, label: DATASET_NAMES[d] }))} />
              <SegmentedControl size="sm" label="Model" value={models.includes(model) ? model : (models[0] ?? model)} onChange={setModel}
                options={(models.length ? models : [model]).map((m) => ({ value: m, label: MODEL_NAMES[m] }))} />
              <SegmentedControl size="sm" label="Batch size" value={String(batch) as '16'} onChange={(v) => setBatch(Number(v) as BatchSize)}
                options={(batches.length ? batches : [batch]).map((b) => ({ value: String(b) as '16', label: String(b) }))} />
            </div>
            <ul className="mb-4 flex flex-wrap gap-2" aria-label="Algorithms" data-testid="convergence-algorithms">
              {ALGORITHMS.map((a) => {
                const has = configs.some((c) => c.model === model && c.batch === batch && c.algorithm === a);
                const note = a === 'oort_yogi' ? 'FEMNIST cross-device baseline only' : 'No runs for this selection';
                return (
                  <li key={a} title={has ? undefined : note} aria-disabled={!has || undefined} data-testid={`convergence-algo-${a}`}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${has ? 'border-line text-paper' : 'cursor-not-allowed border-dashed border-line text-fog'}`}>
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: has ? ALGORITHM_COLORS[a] : 'transparent', border: `1.5px solid ${ALGORITHM_COLORS[a]}` }} />
                    {ALGORITHM_NAMES[a]}{!has && <span className="text-[10px]"> · {a === 'oort_yogi' ? 'FEMNIST only' : 'no runs'}</span>}
                  </li>
                );
              })}
            </ul>
            {error && <p role="alert" className="text-sm text-paper">Could not load hivefl-results.json: {error}</p>}
            {!payload && !error && <p className="py-10 text-center font-mono text-xs uppercase tracking-widest text-mist">Loading…</p>}
            {payload && (
              <ExportableFigure filename={`convergence-${dataset}-${model}-b${batch}`}>
                <ConvergenceChart payload={payload} dataset={dataset} model={model} batch={batch} />
              </ExportableFigure>
            )}
            <Caption>
              Global {dataset === 'isic' ? 'balanced accuracy' : 'accuracy'} over 100 rounds for {DATASET_NAMES[dataset]}, {MODEL_NAMES[model]}, batch size {batch}.
              Lines are the mean of 3 seeds; the light band spans the min to max. The dashed line is τ = {tau}%; circles mark r*(τ).
            </Caption>
          </Panel>
        </div>
      </div>
    </section>
  );
}
