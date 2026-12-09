import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ALGORITHM_ORDER, ALGORITHMS } from '@/data/algorithms';
import { ALGORITHM_CODE } from '@/data/algorithmCode';
import { useCustomState } from '@/state/customStore';
import CodeBlock from './CodeBlock';
import { useModalControls } from './Modal';
import ToyAggregationLab from './ToyAggregationLab';

interface Props {
  /** Show uploaded / built methods as chips (default true). */
  includeCustom?: boolean;
  /** Hide the five built-in chips; used by the Custom Lab, which only lists the reader's methods. */
  customOnly?: boolean;
  /** Drawer inside an algorithm card: no outer frame, no heading, no algorithm chips. */
  compact?: boolean;
  /** Algorithm id to show: a built-in name such as "FedAvg" or a custom id such as "custom-my-method". */
  selected: string;
  onSelect: (id: string) => void;
}

type Tab = 'pseudocode' | 'python' | 'source' | 'try';

export default function AlgorithmCodeView({ selected, onSelect, includeCustom = true, customOnly = false, compact = false }: Props) {
  const { algorithms: custom } = useCustomState();
  const modal = useModalControls();
  const builtIn = ALGORITHM_ORDER.includes(selected as never) ? ALGORITHM_CODE[selected as keyof typeof ALGORITHM_CODE] : undefined;
  const customEntry = custom.find((entry) => entry.id === selected);
  const [tab, setTab] = useState<Tab>(builtIn ? 'pseudocode' : 'source');

  useEffect(() => {
    setTab(builtIn ? 'pseudocode' : 'source');
  }, [selected, builtIn]);

  const options = useMemo(
    () => [
      ...(customOnly ? [] : ALGORITHM_ORDER.map((id) => ({ id: id as string, label: ALGORITHMS[id].short, custom: false }))),
      ...(includeCustom ? custom.filter((entry) => entry.code !== '').map((entry) => ({ id: entry.id, label: entry.name, custom: true })) : []),
    ],
    [custom, includeCustom, customOnly],
  );

  if (!builtIn && !customEntry) return null;

  const tabs: Array<{ id: Tab; label: string }> = builtIn
    ? [{ id: 'pseudocode', label: 'Pseudocode' }, { id: 'python', label: 'Python sketch' }]
    : [{ id: 'source', label: 'Your code' }, ...(customEntry?.runnable ? [{ id: 'try' as Tab, label: 'Try on toy problem' }] : [])];

  return (
    <div id={compact ? undefined : 'algorithm-code-view'} className={compact ? '' : 'mt-4 mb-1 rounded-xl border border-line bg-ink-900/60 p-4 sm:p-5'} data-testid="algorithm-code-view">
      <div className={compact ? 'hidden' : 'flex flex-wrap items-center justify-between gap-3'}>
        <div>
          <div className="eyebrow text-signal">Algorithm &amp; code view</div>
          <h3 className="mt-1 font-display text-xl text-paper">
            {builtIn ? ALGORITHMS[selected as keyof typeof ALGORITHMS].short : customEntry?.name}
          </h3>
        </div>
        <div className="ml-auto flex items-center gap-3">
        <div className="flex flex-wrap justify-end gap-1.5" role="tablist" aria-label="Choose an algorithm">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={selected === option.id}
              onClick={() => onSelect(option.id)}
              className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider transition ${
                selected === option.id ? 'border-signal bg-signal/10 text-paper' : 'border-line text-mist hover:border-fog'
              }`}
            >
              {option.label}{option.custom ? ' ·custom' : ''}
            </button>
          ))}
        </div>
        {modal && (
          <>
            <span className="h-6 w-px shrink-0 bg-line" aria-hidden="true" />
            <button ref={modal.closeRef} type="button" onClick={modal.onClose} data-testid="modal-close" className="shrink-0 rounded-md border border-line px-3 py-1.5 text-xs font-semibold text-paper transition hover:border-signal">✕ Close</button>
          </>
        )}
        </div>
      </div>

      {builtIn && (
        <p className="mt-2 text-[12px] leading-relaxed text-mist">
          Acts at: <span className="text-paper/90">{builtIn.stage}</span>. Reference: {builtIn.reference}
        </p>
      )}
      {customEntry && <p className="mt-2 text-[12px] leading-relaxed text-mist">{customEntry.description}</p>}

      <div className="mt-3 flex gap-1.5" role="tablist" aria-label="Code view">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-md border px-3 py-1.5 text-[11px] transition ${
              tab === item.id ? 'border-signal/60 bg-signal/10 text-paper' : 'border-line text-mist hover:border-fog'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={`${selected}-${tab}`}
        className="mt-3"
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
      >
        {builtIn && tab === 'pseudocode' && <CodeBlock code={builtIn.pseudocode} lang="pseudocode" label={`${selected} pseudocode`} />}
        {builtIn && tab === 'python' && <CodeBlock code={builtIn.python} lang="python" label={`${selected} Python sketch`} />}
        {customEntry && tab === 'source' && (
          <CodeBlock code={customEntry.code} lang={customEntry.language === 'text' ? 'pseudocode' : customEntry.language} label={`${customEntry.name} source`} />
        )}
        {customEntry && tab === 'try' && customEntry.runnable && <ToyAggregationLab algorithm={customEntry} />}
      </motion.div>
      </AnimatePresence>

      {builtIn && (
        <p className="mt-3 text-[11px] leading-relaxed text-fog">
          These are teaching sketches of the published methods. They are not the benchmark&apos;s own training code, so
          hyper-parameters and engineering details in the measured runs can differ.
        </p>
      )}
    </div>
  );
}
