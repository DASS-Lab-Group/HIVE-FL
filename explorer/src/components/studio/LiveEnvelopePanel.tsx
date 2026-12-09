import { useMemo } from 'react';
import FeasibleSetPlot from '@/visualizations/FeasibleSetPlot';
import { useHiveflData } from '@/hooks/useHiveflData';
import { useStudioState } from '@/state/studioStore';
import { fmtNum } from '@/utils/format';
import { decide } from '@/utils/hivefl/engine';
import { ACCURACY_LABEL, DATASET_NAMES, MODEL_NAMES, ACTIVE_BOARDS } from '@/data/hiveflLabels';

/** The feasible-set envelope. It reads the draft request that Configure edits, so every input moves it live. */
export default function LiveEnvelopePanel() {
  const { request } = useStudioState();
  const { payload, error } = useHiveflData();
  const result = useMemo(() => (payload ? decide(payload, request) : undefined), [payload, request]);
  return (
    <div className="min-w-0 max-w-full rounded-xl border border-line bg-ink-800 p-3 sm:p-4" data-testid="live-envelope">
      <div className="eyebrow text-signal">Live operational envelope</div>
      <h3 className="font-display text-base text-paper sm:text-lg" data-testid="envelope-heading">
        {DATASET_NAMES[request.dataset]}{request.model ? `, ${MODEL_NAMES[request.model]}` : ''} on the heterogeneous edge cluster
      </h3>
      {error && <p role="alert" className="mt-3 text-sm text-paper">Could not load hivefl-results.json: {error}</p>}
      {!result && !error && <p className="py-10 text-center font-mono text-xs uppercase tracking-widest text-mist">Loading configurations…</p>}
      {result && (
        <>
          <p className="mt-0.5 text-sm text-mist" data-testid="envelope-counts">
            {result.evaluations.length} measured configurations · {result.feasible.length} in the feasible set · τ = {fmtNum(request.tau)}% {ACCURACY_LABEL[request.dataset]} for w = {fmtNum(request.w, 0)} rounds
          </p>
          <details className="mt-2 text-xs text-mist" data-testid="metric-definitions">
            <summary className="cursor-pointer text-paper">Definitions</summary>
            <ul className="mt-1 grid gap-1 leading-snug">
              <li><span className="text-paper">Stable target r*(τ):</span> first round where accuracy is at least τ for w consecutive rounds.</li>
              <li><span className="text-paper">Time / energy to target:</span> summed up to r*; energy is the sum of task energy over the active boards: {ACTIVE_BOARDS[request.dataset]} (server excluded).</li>
              <li><span className="text-paper">Feasible (Eq. 2):</span> every seed (n = 3) reaches r*, stays within the limits and meets the worst-client floor.</li>
              <li><span className="text-paper">Frontier:</span> not dominated on energy to target and final accuracy among the configurations shown.</li>
            </ul>
          </details>
          {result.evaluations.length === 0
            ? <p className="mt-4 rounded-lg border border-dashed border-line p-6 text-center text-sm text-mist" data-testid="envelope-empty">No measured runs match these settings yet.</p>
            : <div className="mt-3"><FeasibleSetPlot result={result} request={request} maxHeight={380} mode="decide" /></div>}
        </>
      )}
    </div>
  );
}
