import SectionIntro from '@/components/SectionIntro';
import { sectionNumber } from '@/data/sections';
import Panel from '@/components/Panel';
import RoundDecomposition from '@/visualizations/RoundDecomposition';
import { Caption } from '@/components/InsightReveal';
import ExportableFigure from '@/components/ExportableFigure';

export default function TimeSection() {
  return (
    <section id="time" className="section-shell py-24 sm:py-32 px-6">
      <div className="max-w-6xl mx-auto">
        <SectionIntro
          eyebrow="Round decomposition"
          index={sectionNumber('time')}
          title="Total time tells you how long. The per-board round tells you why."
          dek="Each bar is one board's measured time in a round: compute, waiting and overhead. The longest bar sets the round."
        />
        <div className="mt-10">
          <Panel>
            <ExportableFigure filename="round-decomposition-per-board">
              <RoundDecomposition />
            </ExportableFigure>
            <Caption>Measured per board, median per round, mean of 3 seeds (DeiT-Tiny, FedAvg, batch size 32).</Caption>
          </Panel>
        </div>
      </div>
    </section>
  );
}
