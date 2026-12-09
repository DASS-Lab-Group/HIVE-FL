import { motion, AnimatePresence } from 'framer-motion';
import type { ReactNode } from 'react';

interface Props {
  question?: string;
  visible: boolean;
  children: ReactNode;
  tone?: 'default' | 'surprise' | 'caution';
}

const TONE_STYLES: Record<NonNullable<Props['tone']>, string> = {
  default: 'border-signal/40 bg-signal/[0.06]',
  surprise: 'border-nano/40 bg-nano/[0.06]',
  caution: 'border-warn/40 bg-warn/[0.06]',
};

/** A "so what" callout that appears after the visitor has interacted with a chart. */
export function InsightReveal({ visible, children, tone = 'default' }: Props) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 8, height: 0 }}
          animate={{ opacity: 1, y: 0, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className={`mt-5 rounded-lg border px-5 py-4 ${TONE_STYLES[tone]}`}
        >
          <div className="flex gap-3 items-start">
            <span className="eyebrow text-paper/90 shrink-0 mt-0.5">Insight</span>
            <p className="text-sm sm:text-[0.95rem] text-paper/90 leading-relaxed">{children}</p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The small "predict before you look" prompt shown above an interactive chart. */
export function PredictPrompt({ children }: { children: ReactNode }) {
  return (
    <p className="eyebrow text-fog mb-3 flex items-center gap-2">
      {children}
    </p>
  );
}

export function Caption({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-xs text-fog leading-relaxed max-w-2xl">{children}</p>;
}
