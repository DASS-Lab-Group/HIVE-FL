import { useEffect, useRef, useState } from 'react';
import { useAgentChat } from '@/ai/useAgentChat';
import { fmtNum } from '@/utils/format';
import { useStudioState } from '@/state/studioStore';
import { ACCURACY_LABEL, ALGORITHM_NAMES, DATASET_NAMES, MODEL_NAMES } from '@/data/hiveflLabels';

const EXAMPLES = [
  'ISIC, DeiT-Tiny, 55% for 5 rounds, floor 45%, lowest energy',
  'FEMNIST under 30 kJ, fastest',
  'Remove the floor and the energy limit',
];

/** Active parameters, read from the committed request so the reader sees each message take effect. */
export function ActiveParams() {
  const { request: r } = useStudioState();
  const items = [
    DATASET_NAMES[r.dataset], r.model ? MODEL_NAMES[r.model] : 'All models', r.algorithm ? ALGORITHM_NAMES[r.algorithm] : 'All algorithms', r.batch ? `batch ${r.batch}` : 'any batch',
    `τ ${fmtNum(r.tau)}% ${ACCURACY_LABEL[r.dataset]}`, `w ${fmtNum(r.w, 0)}`,
    r.energyLimitKj !== undefined ? `≤ ${fmtNum(r.energyLimitKj)} kJ` : undefined, r.timeLimitMin !== undefined ? `≤ ${fmtNum(r.timeLimitMin)} min` : undefined,
    r.worstFloor !== undefined ? `floor ${fmtNum(r.worstFloor)}%` : undefined,
  ].filter(Boolean) as string[];
  return (
    <div className="flex flex-wrap gap-1" data-testid="agent-active" aria-label="Active parameters">
      {items.map((c) => <span key={c} className="rounded-full border border-line bg-ink-900/55 px-2 py-0.5 text-[10px] text-paper">{c}</span>)}
    </div>
  );
}

/** Agent chat: natural-language constraints update the Studio request and Decide in real time. */
export default function AgentChat({ className = '', tall = false, highlighted = false, autoPrompt }: { className?: string; tall?: boolean; highlighted?: boolean; autoPrompt?: string }) {
  const { turns, busy, ready, send, reset, live } = useAgentChat(autoPrompt);
  const [text, setText] = useState('');
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = log.current; if (el) el.scrollTop = el.scrollHeight; }, [turns]);
  const submit = (value: string) => { if (!value.trim()) return; setText(''); void send(value); };

  return (
    <section className={`flex flex-col rounded-xl border bg-ink-800 p-3 ${highlighted ? 'border-signal ring-1 ring-signal' : 'border-line'} ${className}`} data-testid="agent-chat" aria-label="Constraint text input">
      <div className="flex items-center justify-between gap-2">
        <div className="eyebrow text-fog">Agent chat</div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-mist" data-testid="agent-label">{live ? '' : ''}</span>
          <button type="button" onClick={reset} data-testid="agent-reset" className="rounded-md border border-line px-2 py-0.5 text-[10px] text-mist transition hover:border-fog hover:text-paper">Reset</button>
        </div>
      </div>
      <div className="mt-2"><ActiveParams /></div>
      <div ref={log} className={`mt-2 ${tall ? 'max-h-80 min-h-[12rem]' : 'max-h-44 min-h-[5rem]'} space-y-2 overflow-y-auto pr-1`} role="log" aria-live="polite" data-testid="agent-log">
        {turns.map((t) => (
          <div key={t.id} className={`flex ${t.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[92%] rounded-lg px-3 py-2 text-sm ${t.role === 'user' ? 'bg-signal-dim text-paper' : 'border border-line bg-ink-900/55 text-mist'}`}>
              <p>{t.text}</p>
              {t.chips && <div className="mt-1.5 flex flex-wrap items-center gap-1">{t.chips.map((c) => <span key={c} className="rounded-full border border-line px-2 py-0.5 text-[10px] text-paper">{c}</span>)}
                {t.source && <span data-testid="parse-source" data-source={t.source} className="rounded-full border border-dashed border-fog px-2 py-0.5 text-[10px] text-mist">{t.source === 'llm' ? 'Parsed by LLM' : 'Parsed by deterministic rules'}</span>}</div>}
            </div>
          </div>
        ))}
        {busy && <p className="text-xs text-mist">Applying…</p>}
      </div>
      <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
        {EXAMPLES.map((e) => <button key={e} type="button" disabled={!ready || busy} onClick={() => submit(e)} className="shrink-0 whitespace-nowrap rounded-full border border-line px-2.5 py-1 text-[11px] text-mist transition hover:border-signal hover:text-paper disabled:opacity-50">{e}</button>)}
      </div>
      <div className="mt-1 flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(text); }} placeholder="e.g. 55% for 5 rounds, floor 45%" aria-label="Describe your constraints" data-testid="agent-input"
          className="min-w-0 flex-1 rounded-md border border-line bg-ink-900 px-3 py-2 text-sm text-paper placeholder:text-fog" />
        <button type="button" onClick={() => submit(text)} disabled={busy || !ready} data-testid="agent-send" className="rounded-md border-2 border-signal bg-signal-dim px-4 py-2 text-sm font-semibold text-paper disabled:opacity-50">Apply</button>
      </div>
    </section>
  );
}
