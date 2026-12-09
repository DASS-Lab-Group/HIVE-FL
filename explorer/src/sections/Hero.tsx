import { motion } from 'framer-motion';
import HeroRanking from '@/components/HeroRanking';
import { jumpToSection } from '@/utils/sectionNavigation';
import type { Objective } from '@/types';

// Merged in from the former standalone "why is selection hard" section: the
// same interactive objective ranking only needs to be taught once, so this
// now lives entirely in the hook, with the four-dimension explainer directly
// underneath it instead of being repeated in its own section later.
const DIMENSIONS: { id: Objective; title: string; desc: string }[] = [
  { id: 'accuracy', title: 'Accuracy', desc: 'How good is the final global model?' },
  { id: 'time', title: 'Time to a stable target', desc: 'How long until accuracy holds the target?' },
  { id: 'energy', title: 'Energy', desc: 'How much cluster energy is spent to reach the target?' },
  { id: 'equity', title: 'Client equity', desc: 'How well does the worst hospital or worst decile do?' },
];

export default function Hero() {
  return (
    <section id="hero" className="section-shell relative min-h-[100svh] flex flex-col justify-center overflow-hidden pt-24 pb-20 px-6">
      <div className="absolute inset-0 grid-backdrop mask-fade-b pointer-events-none" aria-hidden="true" />
      <div className="absolute -top-40 right-[-10%] h-[520px] w-[520px] rounded-full bg-azure/10 blur-[120px] pointer-events-none" aria-hidden="true" />
      <div className="absolute top-1/3 left-[-10%] h-[420px] w-[420px] rounded-full bg-nano/10 blur-[120px] pointer-events-none" aria-hidden="true" />

      <div className="relative max-w-6xl mx-auto w-full">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="flex items-center gap-3 mb-8"
        >
          <span className="eyebrow text-signal border border-signal/40 rounded-full px-3 py-1">
            HIVE-FL
          </span>
          <span className="eyebrow text-fog hidden sm:inline">Interactive design-space exploration</span>
        </motion.div>

        <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-14 items-start">
          <div>
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="font-display text-[2.4rem] leading-[1.05] sm:text-6xl sm:leading-[1.03] font-medium text-paper text-balance"
            >
              HIVE-FL: Interactive Design-Space Exploration for Federated Vision on a Heterogeneous Edge Cluster
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="mt-6 text-lg text-mist max-w-xl leading-relaxed"
            >
              Which algorithm, model, and batch size meet my accuracy, time, energy, and fairness needs on this cluster?
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.3 }}
              className="mt-10 flex flex-wrap items-center gap-4"
            >
              <a
                href="#launch-studio"
                onClick={(event) => {
                  event.preventDefault();
                  jumpToSection('launch-studio');
                }}
                className="inline-flex items-center rounded-lg bg-signal px-5 py-3 text-sm font-semibold text-ink-900 transition-colors hover:bg-signal/90"
              >
                Open Configure and Decide ↓
              </a>
              <a
                href="#fl-intro"
                className="eyebrow inline-flex items-center gap-2 text-fog hover:text-signal transition-colors"
              >
                Follow the study from first principles ↓
              </a>
            </motion.div>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.35 }}
              className="mt-4 max-w-xl text-sm leading-relaxed text-fog"
            >
              One heterogeneous edge cluster of 8 boards (4× AGX Orin and 4× Orin Nano) trains FEMNIST and Fed-ISIC2019
              with natural partitions, 100 rounds and 3 seeds. Explore, Configure, Decide.
            </motion.p>

            {/* Four-dimension explainer: why this "which would you choose"
                question doesn't have one right answer. */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.4 }}
              className="mt-10 grid sm:grid-cols-2 gap-3 max-w-xl"
            >
              {DIMENSIONS.map((d) => (
                <div key={d.id} className="rounded-lg border border-line bg-ink-800/60 p-4">
                  <div className="font-display text-base text-paper">{d.title}</div>
                  <div className="text-sm text-mist mt-1">{d.desc}</div>
                </div>
              ))}
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
          >
            <HeroRanking />
          </motion.div>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1, duration: 1 }}
        className="relative max-w-6xl mx-auto w-full mt-16 flex items-center gap-3"
      >
        <span className="h-px flex-1 bg-line" />
        <span className="eyebrow text-fog animate-floaty">Scroll to explore</span>
        <span className="h-px flex-1 bg-line" />
      </motion.div>
    </section>
  );
}
