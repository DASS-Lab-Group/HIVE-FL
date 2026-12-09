import { motion } from 'framer-motion';
import SectionIntro from '@/components/SectionIntro';
import { sectionNumber } from '@/data/sections';

const FINDINGS = [
  { n: '01', text: 'Final accuracy rarely separates FL algorithms; architecture moves it more than the algorithm.' },
  { n: '02', text: 'Equally accurate configurations can differ 2× in energy to target.' },
  { n: '03', text: 'The best batch size depends on the algorithm and the workload.' },
  { n: '04', text: 'Global accuracy can hide a 30+ point gap between the best and worst hospital.' },
  { n: '05', text: 'The straggler is set by device speed in cross-device FL and by data volume in cross-silo FL.' },
];

export default function ConclusionsSection() {
  return (
    <section id="conclusions" className="section-shell py-24 sm:py-32 px-6 bg-ink-800/40">
      <div className="max-w-6xl mx-auto">
        <SectionIntro
          eyebrow="Wrap-up"
          index={sectionNumber('conclusions')}
          title="Five takeaways."
          align="center"
          dek="What the measurements on the heterogeneous edge cluster say about choosing an algorithm, model and batch size."
        />

        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {FINDINGS.map((f, i) => (
            <motion.div
              key={f.n}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-10%' }}
              transition={{ duration: 0.5, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-xl border border-line bg-ink-900 p-5 flex flex-col gap-4"
            >
              <span className="eyebrow text-signal">{f.n}</span>
              <p className="font-display text-lg text-paper leading-snug">{f.text}</p>
            </motion.div>
          ))}
        </div>

        <p className="mx-auto mt-6 max-w-3xl text-center text-xs text-fog" data-testid="takeaway-conditions">
          Takeaways quote the paper defaults: mean of 3 seeds, τ = 55% (Fed-ISIC2019) and 87% (FEMNIST), w = 5, all models unless a finding names one.
        </p>
        <p className="mx-auto mt-10 max-w-3xl text-center text-base leading-relaxed text-mist">
          Which algorithm, model, and batch size meet my accuracy, time, energy, and fairness needs on this cluster?
          Configure and Decide answers that for your own target and limits.
        </p>

      </div>
    </section>
  );
}
