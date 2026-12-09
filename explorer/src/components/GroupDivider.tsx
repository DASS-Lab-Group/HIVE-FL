import { motion } from 'framer-motion';
import type { GroupMeta } from '@/data/sections';
import { toRomanNumeral } from '@/utils/romanNumeral';

/** Purely a visual/wayfinding cue — the real semantic label lives on the
 * parent <section aria-label> in App.tsx, so this is aria-hidden to avoid
 * double announcement for screen readers. */
export default function GroupDivider({ group }: { group: GroupMeta }) {
  const roman = toRomanNumeral(group.index);
  return (
    <div aria-hidden="true" className="max-w-6xl mx-auto px-6 pt-14 sm:pt-20 pb-1">
      <motion.div
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true, margin: '-20% 0px' }}
        transition={{ duration: 0.5 }}
        className="flex items-center gap-4"
      >
        <span className="eyebrow text-fog tabular-nums shrink-0">
          Part {roman}
        </span>
        <span className="h-px flex-1 bg-line" />
        <span className="eyebrow text-signal shrink-0">{group.label}</span>
      </motion.div>
    </div>
  );
}
