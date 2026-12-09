import SectionIntro from '@/components/SectionIntro';
import { sectionNumber } from '@/data/sections';
import { requestTab } from '@/utils/viewNavigation';

/** Overview-only call to action; the interactive workflow lives in the Configure and Decide view. */
export default function LaunchStudio() {
  return (
    <section id="launch-studio" className="section-shell px-6 py-24 sm:py-32">
      <div className="mx-auto max-w-4xl text-center">
        <SectionIntro eyebrow="Configure and Decide" index={sectionNumber('launch-studio')} title="Which configuration meets my needs?" dek="Pick a dataset, model, algorithm and batch size, set the stable target and limits, and read the recommended and feasible configurations on this cluster." />
        <button
          type="button"
          onClick={() => requestTab('studio')}
          data-testid="launch-studio"
          className="mt-8 inline-flex min-h-[3rem] items-center gap-2 rounded-lg border-2 border-signal bg-signal-dim px-6 py-3 text-sm font-semibold text-paper transition hover:bg-signal/20"
        >
          Open Configure and Decide →
        </button>
      </div>
    </section>
  );
}
