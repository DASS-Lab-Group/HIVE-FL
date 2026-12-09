import { useState } from 'react';
import { motion } from 'framer-motion';
import type { Algorithm } from '@/types';
import { ALGORITHMS } from '@/data/algorithms';
import { useSelection } from '@/hooks/useSelection';
import AlgorithmGlyph from './AlgorithmGlyph';
import AlgorithmCodeView from './AlgorithmCodeView';
import Modal from './Modal';

export default function AlgorithmCard({ id }: { id: Algorithm }) {
  const info = ALGORITHMS[id];
  const { highlightedAlgorithm, toggleAlgorithm } = useSelection();
  const [codeOpen, setCodeOpen] = useState(false);
  const [shown, setShown] = useState<string>(id);
  const active = highlightedAlgorithm === id;
  const dimmed = highlightedAlgorithm !== null && !active;

  return (
    <motion.div
      whileHover={{ y: -3 }}
      animate={{ opacity: dimmed ? 0.5 : 1 }}
      transition={{ duration: 0.25 }}
      className={`flex h-full flex-col rounded-xl border transition-colors ${active ? 'border-signal/60 bg-signal/[0.06]' : 'border-line bg-ink-800 hover:border-fog'}`}
      data-testid={`algorithm-card-${id}`}
    >
      <button type="button" onClick={() => toggleAlgorithm(id)} aria-pressed={active} className="flex flex-1 flex-col gap-4 p-5 text-left">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full border" style={{ borderColor: info.color, background: `color-mix(in srgb, ${info.color} 10%, transparent)` }}>
            <AlgorithmGlyph shape={info.shape} color={info.color} size={15} />
          </span>
          <div>
            <div className="font-display text-base leading-none text-paper">{info.short}</div>
            <div className="mt-1 text-[0.7rem] text-fog">{info.family}</div>
          </div>
        </div>
        <dl className="flex flex-col gap-2.5 text-sm">
          <div><dt className="eyebrow text-fog">Changes</dt><dd className="mt-1 leading-snug text-paper/85">{info.changes}</dd></div>
          <div><dt className="eyebrow text-fog">Why use it</dt><dd className="mt-1 leading-snug text-paper/85">{info.whyUse}</dd></div>
          <div><dt className="eyebrow text-fog">Cost</dt><dd className="mt-1 leading-snug text-paper/85">{info.cost}</dd></div>
        </dl>
      </button>
      <div className="border-t border-line px-5 py-2">
        <button type="button" onClick={() => { setShown(id); setCodeOpen(true); }} aria-haspopup="dialog" data-testid={`code-toggle-${id}`}
          className="rounded-md border border-line px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-paper transition hover:border-signal">
          Show algorithm code
        </button>
        <Modal bare open={codeOpen} onClose={() => setCodeOpen(false)} title={`${info.short}: algorithm code`}>
          <AlgorithmCodeView selected={shown} onSelect={setShown} includeCustom={false} />
        </Modal>
      </div>
    </motion.div>
  );
}
