import { useEffect, useMemo, useState } from 'react';
import SegmentedControl from '@/components/SegmentedControl';
import { useHiveflData } from '@/hooks/useHiveflData';
import { ALGORITHM_NAMES, DATASETS, DATASET_NAMES, MODELS, MODEL_NAMES } from '@/data/hiveflLabels';
import { evaluateDataset, fairnessAt, modelsWithRuns, perHospital } from '@/utils/hivefl/views';
import type { AlgorithmId, DatasetId, ModelId } from '@/types/hivefl';

type Snapshot = 'first' | 'target' | 'last';
const SNAP: Array<{ value: Snapshot; label: string }> = [{ value: 'first', label: 'Round 1' }, { value: 'target', label: 'r*(τ)' }, { value: 'last', label: 'Round 100' }];

/** FEMNIST: worst-decile accuracy and best-to-worst decile gap. Fed-ISIC2019: worst-hospital balanced accuracy and a strip of 6 hospitals. */
export default function FairnessView() {
  const { payload, error } = useHiveflData();
  const [dataset, setDataset] = useState<DatasetId>('isic');
  const [model, setModel] = useState<ModelId>('deit_tiny');
  const [snap, setSnap] = useState<Snapshot>('last');
  const [focus, setFocus] = useState<string>('isic|deit_tiny|qfedavg|64');
  const evals = useMemo(() => (payload ? evaluateDataset(payload, dataset).filter((e) => e.config.model === model) : []), [payload, dataset, model]);
  const models = payload ? modelsWithRuns(payload, dataset, MODELS) : [];
  useEffect(() => { if (models.length && !models.includes(model)) setModel(models[0]); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, dataset]);
  if (error) return <p role="alert" className="text-sm text-paper">Could not load hivefl-results.json: {error}</p>;
  if (!payload) return <p className="py-10 text-center font-mono text-xs uppercase tracking-widest text-mist">Loading…</p>;

  const sub = evals.filter((e) => e.config.batch === 32 || e.config.id === focus);
  const rows = sub.map((e) => {
    const target = (seed: number) => e.seeds.find((s) => s.seed === seed)?.round;
    const at = snap === 'first' ? fairnessAt(payload, e.config.id, () => 1) : snap === 'last' ? fairnessAt(payload, e.config.id, () => 100)
      : e.reachedAll ? fairnessAt(payload, e.config.id, target) : undefined;
    return { e, at };
  });
  const GAP_MAX = 50; // fixed 0-50 point scale shared by every bar
  const strip = perHospital(payload, focus);
  const focusEval = evals.find((e) => e.config.id === focus);
  const label = (e: (typeof evals)[number]) => `${ALGORITHM_NAMES[e.config.algorithm as AlgorithmId]}${e.config.batch !== 32 ? `, B = ${e.config.batch}` : ''}`;
  const worstLabel = dataset === 'isic' ? 'Worst-hospital balanced accuracy' : 'Worst-decile accuracy';

  return (
    <div data-testid="fairness-view">
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <SegmentedControl size="sm" label="Dataset" value={dataset} onChange={(d) => { setDataset(d); setFocus(d === 'isic' ? 'isic|deit_tiny|qfedavg|64' : 'femnist|deit_tiny|fedavg|32'); }} options={DATASETS.map((d) => ({ value: d, label: DATASET_NAMES[d] }))} />
        <SegmentedControl size="sm" label="Model" value={models.includes(model) ? model : (models[0] ?? model)} onChange={setModel} options={(models.length ? models : [model]).map((m) => ({ value: m, label: MODEL_NAMES[m] }))} />
        <SegmentedControl size="sm" label="Snapshot" value={snap} onChange={setSnap} options={SNAP} />
      </div>
      <p className="mb-2 text-xs text-mist" data-testid="fairness-subtitle">
        {dataset === 'isic'
          ? 'H0 to H5 are the 6 hospital silos of the cross-silo Fed-ISIC2019 dataset; each is one client, so a per-hospital bar is a real client.'
          : 'FEMNIST has 100 clients (each pooling 32–33 writers) with only 8 sampled per round, so per-client bars are not meaningful; it is summarised by the worst decile and the best-to-worst decile gap. Per-silo bars apply to Fed-ISIC2019 only.'}
      </p>
      <p className="mb-2 text-[11px] text-fog">Client evaluations run every 10 rounds, so each snapshot uses the nearest evaluation. Batch size 32 unless noted.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-mist" data-testid="fairness-table">
          <thead><tr className="border-b border-line text-[10px] uppercase tracking-wider text-fog">
            <th className="py-1.5 pr-3 font-medium">Configuration</th><th className="py-1.5 pr-3 font-medium">{worstLabel} (%)</th>
            <th className="py-1.5 pr-3 font-medium">{dataset === 'isic' ? 'Best-to-worst hospital gap' : 'Best-to-worst decile gap'} (points)</th><th className="w-44 whitespace-nowrap py-1.5 font-medium text-warn" data-testid="gap-scale-header">GAP SCALE (0–50 PTS)</th>
          </tr></thead>
          <tbody>
            {rows.map(({ e, at }) => (
              <tr key={e.config.id} className={`border-b border-line/60 last:border-0 ${dataset === 'isic' ? 'cursor-pointer hover:bg-ink-700' : ''}`} data-testid={`fairness-row-${e.config.algorithm}-${e.config.batch}`}
                onClick={() => dataset === 'isic' && setFocus(e.config.id)} aria-selected={e.config.id === focus}>
                <td className="py-1.5 pr-3 text-paper">{label(e)}{dataset === 'isic' && e.config.id === focus && <span className="ml-2 text-signal">●</span>}</td>
                <td className="py-1.5 pr-3 font-mono">{at ? at.worst.toFixed(1) : snap === 'target' ? 'not reached' : '–'}</td>
                <td className="py-1.5 pr-3 font-mono">{at ? at.gap.toFixed(1) : '–'}</td>
                <td className="w-40 py-1.5"><span className="block h-2.5 rounded-sm bg-ink-600" title="Best-to-worst gap on a fixed 0–50 point scale"><span className="block h-2.5 rounded-sm bg-warn" style={{ width: `${Math.min(100, ((at?.gap ?? 0) / GAP_MAX) * 100)}%` }} /></span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {dataset === 'isic' && strip.length > 0 && (
        <div className="mt-6 rounded-lg border border-line bg-ink-900/55 p-4" data-testid="hospital-strip">
          <div className="eyebrow text-fog">Per-hospital balanced accuracy · {focusEval ? label(focusEval) : ''} · final round</div>
          <div className="mt-3 grid grid-cols-6 gap-2">
            {strip.map((h) => (
              <div key={h.hospital} className="text-center" data-testid={`hospital-bar-${h.hospital}`}>
                <div className="font-mono text-[11px] text-mist">{h.value.toFixed(1)}</div>
                <div className="relative mx-auto mt-1 h-28 w-full rounded-sm bg-ink-600">
                  <span className={`absolute inset-x-0 bottom-0 block rounded-sm ${h.value === Math.min(...strip.map((x) => x.value)) ? 'bg-warn' : 'bg-signal'}`} style={{ height: `${h.value}%` }} />
                </div>
                <div className="mt-1 text-[11px] text-paper">H{h.hospital}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-mist">Overall mean {focusEval?.accuracy.mean.toFixed(1)}%; weakest hospital {Math.min(...strip.map((s) => s.value)).toFixed(1)}% (red). Mean of 3 seeds.</p>
        </div>
      )}
      <p className="mt-4 text-sm text-mist" data-testid="fairness-headline">
        {dataset === 'isic'
          ? 'DeiT-Tiny FedProx at B = 32 reaches 71.1% overall, but its weakest hospital is at 39.6%. q-FedAvg at B = 64 gets 70.8% overall and 50.2% for the weakest hospital.'
          : 'On FEMNIST the table reports worst-decile accuracy and the best-to-worst decile gap for each algorithm.'}
      </p>
    </div>
  );
}
