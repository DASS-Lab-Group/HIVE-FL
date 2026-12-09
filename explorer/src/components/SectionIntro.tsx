import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { toRomanNumeral } from '@/utils/romanNumeral';

interface Props {
  eyebrow: string;
  index: number;
  title: ReactNode;
  dek?: ReactNode;
  align?: 'left' | 'center';
}

export default function SectionIntro({ eyebrow, index, title, dek, align = 'left' }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-10% 0px' }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className={`max-w-3xl ${align === 'center' ? 'mx-auto text-center' : ''}`}
    >
      <div className={`flex items-center gap-3 mb-4 ${align === 'center' ? 'justify-center' : ''}`}>
        <span className="eyebrow text-signal tabular-nums">{String(index).padStart(2, '0')}</span>
        <span className="h-px w-8 bg-line" />
        <span className="eyebrow text-fog">{eyebrow}</span>
      </div>
      <h2 className="font-display text-3xl sm:text-4xl md:text-[2.75rem] leading-[1.08] font-medium text-paper text-balance">
        {title}
      </h2>
      {dek && (
        <p className="mt-4 text-lg text-mist leading-relaxed max-w-2xl text-balance">{dek}</p>
      )}
    </motion.div>
  );
}
