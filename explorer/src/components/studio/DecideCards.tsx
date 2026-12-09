import { useMemo } from 'react';
import { useHiveflData } from '@/hooks/useHiveflData';
import { useStudioState } from '@/state/studioStore';
import { decide } from '@/utils/hivefl/engine';
import type { ConfigEvaluation, DecideResult, MeanSd, StudioRequest } from '@/types/hivefl';
import { ALGORITHM_NAMES, DATASET_NAMES, MODEL_NAMES, PRIORITY_NAMES, PRIORITY_RATIONALE } from '@/data/hiveflLabels';

const pm = (v: MeanSd | undefined, digits = 1) => (v ? `${v.mean.toFixed(digits)} ± ${v.sd.toFixed(digits)}` : 'not reached');

const TIE_NOTE = 'Gap smaller than seed-to-seed SD or not significant after Holm correction.';
const TIER_CLS = 'font-mono text-[10px] uppercase tracking-wider';

/** Status line: feasible / measured, from the live query. */
export function FeasibleStatus({ result }: { result: DecideResult }) {
  return (
    <p className="eyebrow text-signal" data-testid="feasible-status">
      Feasible set · {result.feasible.length} of {result.evaluations.length} configurations meet all constraints
    </p>
  );
}

/** Empty feasible set: headline plus the specific conflicting constraints. */
export function EmptyFeasible({ conflict }: { conflict?: string }) {
  const head = 'No configuration meets all constraints';
  const msg = conflict ?? head;
  const detail = msg.startsWith(head) ? msg.slice(head.length).replace(/^\.\s*/, '') : msg;
  return (
    <div role="alert" data-testid="empty-feasible" className="rounded-lg border border-warn/60 bg-warn/10 p-4 text-sm text-paper">
      <p className="font-semibold">{msg.startsWith(head) ? head : 'No configuration to show'}</p>
      {detail && <p className="mt-1 text-xs text-mist">{detail}</p>}
    </div>
  );
}

/** Collapsed list of configurations outside the feasible set, each with its own failure reason. */
export function OutsideFeasible({ items }: { items: ConfigEvaluation[] }) {
  if (!items.length) return null;
  return (
    <details className="mt-4 text-xs text-mist" data-testid="excluded-list">
      <summary className="cursor-pointer text-paper">{items.length} configurations outside the feasible set</summary>
      <ul className="mt-2 grid gap-1">
        {items.map((e) => (
          <li key={e.config.id}>
            <span className="text-paper">{ALGORITHM_NAMES[e.config.algorithm]}, {MODEL_NAMES[e.config.model]}, batch size {e.config.batch}</span>
            {' · '}{e.reasons.join('; ')}
          </li>
        ))}
      </ul>
    </details>
  );
}

type Tier = 'recommended' | 'tied' | 'feasible';

function Card({ e, request, tier }: { e: ConfigEvaluation; request: StudioRequest; tier: Tier }) {
  const d = request.dataset;
  const rec = tier === 'recommended';
  return (
    <article className={`min-w-0 max-w-full break-words rounded-xl p-4 ${rec ? 'border-2 border-signal bg-signal-dim/40' : 'border border-line bg-ink-900/55'}`} data-testid="recommendation-card" data-tier={tier} data-tied={tier === 'tied' ? 'true' : 'false'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`${TIER_CLS} ${rec ? 'text-signal' : 'text-mist'}`} data-testid={tier === 'tied' ? 'tied-badge' : undefined}>{tier}</span>
      </div>
      <h4 className="mt-1 font-display text-lg text-paper">{ALGORITHM_NAMES[e.config.algorithm]}, batch size {e.config.batch}</h4>
      {rec && <p className="text-xs text-paper" data-testid="rationale">{PRIORITY_RATIONALE[request.priority]}</p>}
      <p className="text-xs text-mist">{MODEL_NAMES[e.config.model]} · {DATASET_NAMES[d]}</p>
      <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-x-4 gap-y-2 text-xs">
        <Stat label="Stable round r*(τ)" value={pm(e.round)} />
        <Stat label={`${d === 'isic' ? 'Balanced accuracy' : 'Accuracy'} (%)`} value={pm(e.accuracy)} />
        <Stat label="Time to target (min)" value={pm(e.timeMin)} />
        <Stat label="Energy to target (kJ)" value={pm(e.energyKj)} />
        <Stat label={`${d === 'isic' ? 'Worst hospital' : 'Worst decile'} (%)`} value={pm(e.worstClient)} />
      </dl>
      <p className="mt-2 text-[10px] text-fog">Mean ± SD across {e.seeds.length} seeds.</p>
    </article>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-mist">{label}</dt><dd className="break-words font-mono text-sm text-paper">{value}</dd></div>;
}

/** Feasible configurations that are neither the recommendation nor tied with it, in priority order, unnumbered. */
export const otherFeasible = (r: DecideResult) => r.feasible.slice(1).filter((e) => !e.tiedWithTop);

/** Decide: recommendation, tied and other feasible cards for the committed (Run) request. */
export default function DecideCards() {
  const { applied: request, runCount } = useStudioState();
  const { payload, error } = useHiveflData();
  const result = useMemo(() => (payload ? decide(payload, request) : undefined), [payload, request]);
  const excluded = result?.evaluations.filter((e) => !e.feasible) ?? [];
  return (
    <div className="rounded-xl border border-line bg-ink-800 p-4 sm:p-5" data-testid="decide-panel">
      <div className="eyebrow text-signal">Decide · priority: {PRIORITY_NAMES[request.priority].toLowerCase()}</div>
      <h3 className="mt-1 font-display text-xl text-paper">{DATASET_NAMES[request.dataset]}{request.model ? `, ${MODEL_NAMES[request.model]}` : ''}</h3>
      {runCount === 0 && <p className="mt-1 text-xs text-mist">Showing the default case study.</p>}
      {error && <p role="alert" className="mt-3 text-sm text-paper">Could not load hivefl-results.json: {error}</p>}
      {!result && !error && <p className="py-8 text-center font-mono text-xs uppercase tracking-widest text-mist">Loading…</p>}
      {result && <div className="mt-3"><FeasibleStatus result={result} /></div>}
      {result && !result.top && <div className="mt-3"><EmptyFeasible conflict={result.conflict} /></div>}
      {result?.top && (
        <div className="mt-4 grid gap-4">
          <Card e={result.top} request={request} tier="recommended" />
          {result.tied.length > 0 && (
            <div data-testid="tied-group" className="ml-3 grid gap-3 border-l-2 border-line pl-4">
              <p className="text-xs text-mist">{TIE_NOTE}</p>
              {result.tied.map((e) => <Card key={e.config.id} e={e} request={request} tier="tied" />)}
            </div>
          )}
          {otherFeasible(result).map((e) => <Card key={e.config.id} e={e} request={request} tier="feasible" />)}
        </div>
      )}
      <OutsideFeasible items={excluded} />
    </div>
  );
}
