import { useCallback, useEffect, useRef, useState } from 'react';
import { applyIntent, parseIntent } from '@/ai/parseRequest';
import { agentExplain, agentIsLive, agentParse } from '@/ai/agentApi';
import { useHiveflData } from '@/hooks/useHiveflData';
import { commitRequest, getStudioState, INITIAL_REQUEST } from '@/state/studioStore';
import { decide } from '@/utils/hivefl/engine';
import { ACCURACY_LABEL, ALGORITHM_NAMES, MODEL_NAMES, WORST_CLIENT_LABEL } from '@/data/hiveflLabels';
import type { ConfigEvaluation, DecideResult, HiveflPayload, StudioRequest } from '@/types/hivefl';

export interface Turn { id: number; role: 'user' | 'agent'; text: string; chips?: string[]; source?: 'llm' | 'rules' }
const WELCOME: Turn = { id: 0, role: 'agent', text: 'Type constraints (τ, rounds w, energy or time limits, worst-client floor, priority).' };

const r1 = (v: number) => Math.round(v * 10) / 10;
const stat = (m?: { mean: number; sd: number }) => (m ? { mean: r1(m.mean), sd: r1(m.sd) } : null);
const row = (e: ConfigEvaluation) => ({
  algorithm: ALGORITHM_NAMES[e.config.algorithm], model: MODEL_NAMES[e.config.model], batch_size: e.config.batch,
  stable_round: stat(e.round), time_min: stat(e.timeMin), energy_kj: stat(e.energyKj), accuracy_pct: stat(e.accuracy), worst_client_pct: stat(e.worstClient), on_frontier: e.onFrontier,
});

/** The only thing the language model ever sees when explaining: the result from the feasibility engine, one decimal as displayed. */
export function explainPayload(req: StudioRequest, r: DecideResult) {
  return {
    request: { dataset: req.dataset, tau_pct: req.tau, w_rounds: req.w, time_limit_min: req.timeLimitMin ?? null, energy_limit_kj: req.energyLimitKj ?? null, worst_floor_pct: req.worstFloor ?? null, priority: req.priority, accuracy_metric: ACCURACY_LABEL[req.dataset], worst_client_metric: WORST_CLIENT_LABEL[req.dataset] },
    seeds: r.top?.seeds.length ?? 3,
    feasible_count: r.feasible.length,
    top: r.top ? row(r.top) : null,
    tied_with_top: r.tied.slice(0, 3).map(row),
    runners_up: r.runnersUp.slice(0, 2).map(row),
    conflict: r.top ? null : r.conflict ?? 'No configuration meets all constraints.',
  };
}

/** Deterministic summary used when no model is live or the model's text fails the grounding check. */
function summarize(req: StudioRequest, r: DecideResult): string {
  if (!r.top) return r.conflict ?? 'No configuration meets all constraints.';
  const t = r.top; const f = (m?: { mean: number; sd: number }) => (m ? `${m.mean.toFixed(1)} ± ${m.sd.toFixed(1)}` : 'n/a');
  const tie = r.tied.length ? ` ${r.tied.length} more are statistically indistinguishable.` : '';
  return `Recommended: ${ALGORITHM_NAMES[t.config.algorithm]}, ${MODEL_NAMES[t.config.model]}, batch size ${t.config.batch}. ${f(t.energyKj)} kJ and ${f(t.timeMin)} min to target, ${ACCURACY_LABEL[req.dataset]} ${f(t.accuracy)}%, ${WORST_CLIENT_LABEL[req.dataset]} ${f(t.worstClient)}%.${tie}`;
}

/** Chat logic: parse (server model, rules as fallback), commit to the Studio store, answer from the engine's result. */
export function useAgentChat(autoPrompt?: string) {
  const { payload } = useHiveflData();
  const [turns, setTurns] = useState<Turn[]>([WELCOME]);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const next = useRef(1);
  useEffect(() => { let on = true; void agentIsLive().then((v) => { if (on) setLive(v); }); return () => { on = false; }; }, []);
  const push = (role: Turn['role'], text: string, chips?: string[], source?: 'llm' | 'rules') => setTurns((t) => [...t, { id: next.current++, role, text, chips, source }]);

  const send = useCallback(async (raw: string) => {
    const msg = raw.trim();
    if (!msg || !payload || busy) return;
    setBusy(true); push('user', msg);
    const viaServer = live ? await agentParse(msg) : null;
    const intent = viaServer?.intent ?? parseIntent(msg);
    if (viaServer?.clarify) push('agent', viaServer.clarify);
    else if (intent.understood.length === 0) push('agent', 'I could not find a constraint in that. Try "55% for 5 rounds", "under 30 kJ", "worst hospital floor 45%" or "lowest energy".');
    else {
      const req = applyIntent(getStudioState().request, intent, (d) => (payload as HiveflPayload).datasets[d].tau);
      commitRequest(req);
      const result = decide(payload, req);
      const text = (live ? await agentExplain(explainPayload(req, result)) : null) ?? summarize(req, result);
      push('agent', text, intent.understood, viaServer?.source ?? 'rules');
    }
    setBusy(false);
  }, [payload, busy, live]);

  const fired = useRef(false);
  useEffect(() => { if (autoPrompt && payload && !fired.current) { fired.current = true; void send(autoPrompt); } }, [autoPrompt, payload, send]);

  const reset = useCallback(() => { commitRequest(INITIAL_REQUEST); setTurns([WELCOME]); }, []);
  return { turns, busy, ready: !!payload, send, reset, live };
}
