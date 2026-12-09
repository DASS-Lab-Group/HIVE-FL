import { useMemo } from 'react';
import { EmptyFeasible, FeasibleStatus, OutsideFeasible, otherFeasible } from '@/components/studio/DecideCards';
import { useHiveflData } from '@/hooks/useHiveflData';
import { useStudioState } from '@/state/studioStore';
import { decide } from '@/utils/hivefl/engine';
import type { ConfigEvaluation, MeanSd, StudioRequest } from '@/types/hivefl';
import { ACTIVE_BOARDS, ACCURACY_LABEL, ALGORITHM_NAMES, MODEL_NAMES, PRIORITY_RATIONALE, WORST_CLIENT_LABEL, WORST_CLIENT_TITLE } from '@/data/hiveflLabels';

const pm = (v: MeanSd | undefined, d = 1) => (v ? `${v.mean.toFixed(d)} ± ${v.sd.toFixed(d)}` : 'not reached');
const TIE_NOTE = 'Gap smaller than seed-to-seed SD or not significant after Holm correction.';

const WORST_SHORT: Record<StudioRequest['dataset'], string> = { femnist: 'Worst decile', isic: 'Worst hospital' };
const ACC_SHORT: Record<StudioRequest['dataset'], string> = { femnist: 'Accuracy', isic: 'Balanced accuracy' };

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return <div className="min-w-0" title={hint}><dt className="text-[10px] leading-tight text-mist">{label}</dt><dd className="break-words font-mono text-[13px] text-paper">{value}</dd></div>;
}

/** The recommended configuration, always visible beside the list of the others. */
function Recommended({ e, req }: { e: ConfigEvaluation; req: StudioRequest }) {
  const d = req.dataset;
  return (
    <article className="w-full min-w-0 max-w-full break-words rounded-xl border-2 border-signal bg-signal-dim/40 p-3 md:col-span-2" data-testid="recommendation-card" data-tier="recommended" data-tied="false">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="eyebrow text-signal">Recommended</span>
      </div>
      <h4 className="mt-1 font-display text-xl leading-tight text-paper">{ALGORITHM_NAMES[e.config.algorithm]}, batch size {e.config.batch}</h4>
      <p className="text-xs text-paper" data-testid="rationale">{PRIORITY_RATIONALE[req.priority]}</p>
      <p className="text-xs text-mist">{MODEL_NAMES[e.config.model]}</p>
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Stable round r*(τ)" value={pm(e.round)} hint="First round where accuracy holds at or above τ for w consecutive rounds." />
        <Stat label="Time to target (min)" value={pm(e.timeMin)} />
        <Stat label="Energy to target (kJ)" value={pm(e.energyKj)} hint={`Task energy of the ${ACTIVE_BOARDS[d]} summed up to r*; server excluded.`} />
        <Stat label={`${ACC_SHORT[d]} (%)`} value={pm(e.accuracy)} hint={`Final ${ACCURACY_LABEL[d]} at the last round.`} />
        <Stat label={`${WORST_SHORT[d]} (%)`} value={pm(e.worstClient)} hint={WORST_CLIENT_TITLE[d]} />
      </dl>
      <p className="mt-2 text-[10px] text-fog">Mean ± SD across {e.seeds.length} seeds.</p>
    </article>
  );
}

/** Compact card for a tied or feasible configuration: name on one line, four stats in a two-line grid so the worst-client value never orphans. */
function Row({ e, req, tied }: { e: ConfigEvaluation; req: StudioRequest; tied?: boolean }) {
  const stats: Array<[string, string]> = [['Energy', `${pm(e.energyKj)} kJ`], ['Time', `${pm(e.timeMin)} min`], ['Accuracy', `${pm(e.accuracy)}%`], [WORST_SHORT[req.dataset], `${pm(e.worstClient)}%`]];
  return (
    <li className="min-w-0 max-w-full break-words rounded-lg border border-line bg-ink-900/55 px-3 py-2 text-xs md:only:col-span-2" data-testid="recommendation-card" data-tier={tied ? 'tied' : 'feasible'} data-tied={tied ? 'true' : 'false'}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-mono text-[10px] uppercase tracking-wider text-mist" data-testid={tied ? 'tied-badge' : undefined}>{tied ? 'tied' : 'feasible'}</span>
        <span className="font-semibold text-paper">{ALGORITHM_NAMES[e.config.algorithm]}, {MODEL_NAMES[e.config.model]}, B{e.config.batch}</span>
      </div>
      <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[11px]" title={WORST_CLIENT_LABEL[req.dataset]}>
        {stats.map(([k, v]) => <div key={k} className="min-w-0"><dt className="font-sans text-[10px] text-mist">{k}</dt><dd className="text-paper">{v}</dd></div>)}
      </dl>
    </li>
  );
}

/** Decide: full-width recommendation, then tied and feasible cards in a two-column grid; the infeasible rest sit in a collapsed full-width list. */
export default function DecidePodium() {
  const { request: req } = useStudioState();
  const { payload, error } = useHiveflData();
  const result = useMemo(() => (payload ? decide(payload, req) : undefined), [payload, req]);

  if (error) return <p role="alert" className="text-sm text-paper">Could not load hivefl-results.json: {error}</p>;
  if (!result) return <p className="py-6 text-center font-mono text-xs uppercase tracking-widest text-mist">Loading…</p>;
  const excluded = result.evaluations.filter((e) => !e.feasible);
  const others = otherFeasible(result);

  return (
    <div className="grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)] gap-3" data-testid="decide-panel">
      <FeasibleStatus result={result} />
      {!result.top ? <EmptyFeasible conflict={result.conflict} /> : (
        <div className="grid min-w-0 grid-cols-1 items-start gap-3 md:grid-cols-2" data-testid="results-grid">
          <Recommended e={result.top} req={req} />
          {result.tied.length > 0 && (
            <div data-testid="tied-group" className="min-w-0 rounded-xl border border-line bg-ink-900/55 p-2 md:col-span-2">
              <p className="mb-2 text-[11px] text-mist">{TIE_NOTE}</p>
              <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">{result.tied.map((e) => <Row key={e.config.id} e={e} req={req} tied />)}</ul>
            </div>
          )}
          {others.length > 0 && <ul className="grid min-w-0 grid-cols-1 gap-3 md:col-span-2 md:grid-cols-2">{others.map((e) => <Row key={e.config.id} e={e} req={req} />)}</ul>}
        </div>
      )}
      <div className="w-full min-w-0"><OutsideFeasible items={excluded} /></div>
    </div>
  );
}
