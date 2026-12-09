import { useEffect, useState } from 'react';
import { ChipGroup } from '@/components/studio/Controls';
import SectionLabel from '@/components/studio/SectionLabel';
import ClusterCard from '@/components/studio/ClusterCard';
import LimitsFields from '@/components/studio/LimitsFields';
import LiveEnvelopePanel from '@/components/studio/LiveEnvelopePanel';
import DecidePodium from '@/components/studio/DecidePodium';
import AgentChat from '@/components/studio/AgentChat';
import CaseStudyCheck from '@/components/studio/CaseStudyCheck';
import { useHiveflData } from '@/hooks/useHiveflData';
import {
  resetRequest, setStudioRequest, useStudioState,
} from '@/state/studioStore';
import type { AlgorithmId, BatchSize, DatasetId, ModelId } from '@/types/hivefl';
import {
  ALGORITHMS, ALGORITHM_NAMES, BATCHES, DATASETS, DATASET_NAMES, MODELS, MODEL_NAMES, PRIORITY_NAMES,
} from '@/data/hiveflLabels';

export default function ExperimentStudioPage() {
  const studio = useStudioState();
  const { request } = studio;
  const [mode, setMode] = useState<'manual' | 'agent'>('manual');
  const { payload } = useHiveflData();

  // What the results file contains for the chosen dataset (the CNN runs arrive with the final file).
  const inDataset = payload?.configurations.filter((c) => c.dataset === request.dataset) ?? [];
  const hasModel = (m: ModelId) => inDataset.some((c) => c.model === m);
  const hasAlgorithm = (a: AlgorithmId) => inDataset.some((c) => c.algorithm === a && (!request.model || c.model === request.model));
  const hasBatch = (b: BatchSize) => inDataset.some((c) => c.batch === b && (!request.model || c.model === request.model) && (!request.algorithm || c.algorithm === request.algorithm));

  // Keep the filters inside what the dataset contains.
  useEffect(() => {
    if (!payload) return;
    setStudioRequest((r) => {
      const next = { ...r };
      if (next.model && !inDataset.some((c) => c.model === next.model)) next.model = undefined;
      if (next.algorithm && !inDataset.some((c) => c.algorithm === next.algorithm && (!next.model || c.model === next.model))) next.algorithm = undefined;
      if (next.batch && !inDataset.some((c) => c.batch === next.batch && (!next.model || c.model === next.model) && (!next.algorithm || c.algorithm === next.algorithm))) next.batch = undefined;
      return next.model === r.model && next.algorithm === r.algorithm && next.batch === r.batch ? r : next;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, request.dataset, request.model, request.algorithm]);

  const ds = payload?.datasets[request.dataset];
  const pickDataset = (dataset: DatasetId) => setStudioRequest((r) => ({
    ...r, dataset, tau: payload?.datasets[dataset].tau ?? r.tau, w: 5, worstFloor: undefined, timeLimitMin: undefined, energyLimitKj: undefined,
  }));

  const summaries: Record<2, string> = {
    2: `${request.model ? MODEL_NAMES[request.model] : 'All models'} · ${request.algorithm ? ALGORITHM_NAMES[request.algorithm] : 'All algorithms'} · ${request.batch ? `batch size ${request.batch}` : 'any batch size'}`,
  };

  return (
    <div id="studio" className="min-h-screen max-w-full overflow-x-clip px-4 pb-6 pt-16 sm:px-6 lg:px-8" data-testid="studio-page">
      <div className="mx-auto w-full min-w-0 max-w-[1760px]">
        <header className="pb-2 pt-2">
          <h1 className="font-display text-xl font-medium text-paper sm:text-2xl" data-testid="studio-title">Configure and Decide</h1>
          <p className="text-xs text-mist sm:text-sm">Which algorithm, model, and batch size meet my accuracy, time, energy, and fairness needs on this cluster?</p>
        </header>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,38fr)_minmax(0,62fr)]" data-testid="cockpit">
          {/* Left rail: design space constraints */}
          <aside id="studio-setup" className="flex min-w-0 max-w-full flex-col gap-2 lg:sticky lg:top-20 lg:self-start" data-testid="studio-setup" aria-label="Design space constraints">
            <SectionLabel title="Design Space Constraints" />
            <ModeToggle mode={mode} onChange={setMode} />
            {/* Both panes stay mounted so chat history and slider drafts survive a mode switch; they share one request in the Studio store. */}
            <div hidden={mode !== 'agent'} data-testid="agent-pane">
              <AgentChat tall highlighted />
              <p className="mt-2 text-[11px] text-mist"></p>
            </div>
            <div hidden={mode !== 'manual'} className={mode === 'manual' ? 'grid gap-2' : 'hidden'} data-testid="manual-pane">
            <div className="grid flex-none gap-2.5 rounded-xl border border-line bg-ink-900/55 p-3" data-testid="config-panel">
            <div>
              <ChipGroup label="Dataset" testId="dataset-chips" value={request.dataset}
                options={DATASETS.map((d) => ({ id: d, label: `${DATASET_NAMES[d]}${payload ? ` · ${payload.datasets[d].regime}` : ''}` }))}
                onChange={pickDataset} />
              {ds && (
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]" data-testid="dataset-chips-summary">
                  {[`${ds.clients} ${request.dataset === 'isic' ? 'hospitals' : 'clients'}`, request.dataset === 'isic' ? 'all every round' : `${ds.perRound} per round`, ds.metric, 'natural partition']
                    .map((c) => <span key={c} className="rounded-full border border-line px-2 py-0.5 text-mist">{c}</span>)}
                </div>
              )}
            </div>
            <details className="group rounded-lg border border-line bg-ink-800/70" data-testid="studio-step-2">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-1.5 px-3 py-2 text-xs" data-testid="step-header-2">
                <span className="eyebrow mr-1 text-fog">Model · algorithm · batch size</span>
                {[summaries[2]].map((c) => <span key={c} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-paper" data-testid="step-summary-2">{c}</span>)}
                <span className="ml-auto text-[11px] text-mist group-open:hidden">Change ▾</span><span className="ml-auto hidden text-[11px] text-mist group-open:inline">Hide ▴</span>
              </summary>
              <div className="grid gap-3 border-t border-line px-3 pb-3 pt-3 sm:grid-cols-[6rem_minmax(0,1fr)]">
                <div className="eyebrow pt-2 text-fog">Model</div>
                <ChipGroup label="Model" testId="model-chips" value={request.model ?? 'all'}
                  options={[{ id: 'all', label: 'All models' }, ...MODELS.map((id) => ({ id, label: MODEL_NAMES[id], disabled: !!payload && !hasModel(id), note: 'Awaiting final results' }))]}
                  onChange={(id) => setStudioRequest((r) => ({ ...r, model: id === 'all' ? undefined : (id as ModelId) }))} />
                <div className="eyebrow pt-2 text-fog">Algorithm</div>
                <ChipGroup label="Algorithm" testId="algorithm-chips" value={request.algorithm ?? 'all'}
                  options={[{ id: 'all', label: 'All algorithms' }, ...ALGORITHMS.map((id) => ({ id, label: ALGORITHM_NAMES[id], disabled: !!payload && !hasAlgorithm(id), note: id === 'oort_yogi' ? 'FEMNIST cross-device baseline only' : 'No runs here' }))]}
                  onChange={(id) => setStudioRequest((r) => ({ ...r, algorithm: id === 'all' ? undefined : (id as AlgorithmId) }))} />
                <div className="eyebrow pt-2 text-fog" title="32 is the default; 16 and 64 exist only for some configurations.">Batch size</div>
                <ChipGroup<'any' | BatchSize> label="Batch size" testId="batch-chips" value={request.batch ?? 'any'}
                  options={[{ id: 'any' as const, label: 'Any' }, ...BATCHES.map((b) => ({ id: b as BatchSize, label: String(b), disabled: !!payload && !hasBatch(b), note: 'No runs here' }))]}
                  onChange={(id) => setStudioRequest((r) => ({ ...r, batch: id === 'any' ? undefined : id }))} />
              </div>
            </details>
              <ClusterCard cluster={payload?.cluster} dataset={request.dataset} compact />
              <LimitsFields />
            <details className="group text-xs text-mist" data-testid="natural-partition">
              <summary className="cursor-pointer list-none text-[11px]">Natural partition: {request.dataset === 'isic' ? 'hospital sizes' : 'client sizes'} <span className="group-open:hidden">▾</span><span className="hidden group-open:inline">▴</span></summary>
              <p className="mt-1 leading-snug">
                {request.dataset === 'isic'
                  ? 'Each of the 6 hospitals is one client (9,930 / 3,163 / 2,691 / 1,807 / 655 / 351 images for H0 to H5).'
                  : 'Each client pools the handwriting of 32–33 writers (100 clients from 3,238 writers).'}
              </p>
            </details>
            </div>
            <RunBar />
            </div>
          </aside>

          {/* Right stage: operational envelope and optimal decision */}
          <section className="grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)] gap-4" data-testid="stage" aria-label="Operational envelope and optimal decision">
            <div id="studio-envelope" className="min-w-0 max-w-full" data-testid="envelope-panel">
              <SectionLabel title="Operational Envelope & Decision" />
              <div className="mt-2"><LiveEnvelopePanel /></div>
            </div>
            <div id="studio-ranking" className="grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)] gap-4" data-testid="ranking-panel">
              <DecidePodium />
              {new URLSearchParams(window.location.search).get('debug') === '1' && <CaseStudyCheck />}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function RunBar() {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-ink-800 p-3" data-testid="run-bar">
      <button type="button" onClick={resetRequest} data-testid="reset-request" className="rounded-md border border-line px-3.5 py-2 text-xs font-semibold text-mist transition hover:border-fog hover:text-paper">Reset to paper case study</button>
      <span className="text-xs text-mist" role="status" data-testid="run-status"></span>
    </div>
  );
}

function ModeToggle({ mode, onChange }: { mode: 'manual' | 'agent'; onChange: (m: 'manual' | 'agent') => void }) {
  const opts: Array<['manual' | 'agent', string]> = [['manual', 'Manual constraints'], ['agent', 'Agent chat']];
  return (
    <div role="tablist" aria-label="Control mode" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-ink-800 p-1" data-testid="mode-toggle">
      {opts.map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={mode === id} data-testid={`mode-${id}`} onClick={() => onChange(id)}
          className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${mode === id ? 'bg-signal-dim text-paper shadow-sm ring-1 ring-signal' : 'text-mist hover:text-paper'}`}>{label}</button>
      ))}
    </div>
  );
}
