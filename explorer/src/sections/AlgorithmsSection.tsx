import SectionIntro from '@/components/SectionIntro';
import { sectionNumber } from '@/data/sections';
import AlgorithmCard from '@/components/AlgorithmCard';
import { ALGORITHM_ORDER } from '@/data/algorithms';
import { useSelection } from '@/hooks/useSelection';
import ResetControl from '@/components/ResetControl';

export default function AlgorithmsSection() {
  const { highlightedAlgorithm, setHighlightedAlgorithm } = useSelection();
  return (
    <section id="algorithms" className="section-shell py-24 sm:py-32 px-6 bg-ink-800/40">
      <div className="max-w-6xl mx-auto">
        <SectionIntro
          eyebrow="Method"
          index={sectionNumber('algorithms')}
          title="Federated learning algorithms"
          dek="This study examines five federated learning algorithms: one standard aggregation baseline and four methods that modify local optimization, server optimization, aggregation weighting, or client selection. Select a card to highlight it in the visualizations; open a card's pseudocode drawer for its algorithm and code."
        />
        <div className="mt-6 flex justify-end">
          <ResetControl disabled={highlightedAlgorithm === null} onReset={() => setHighlightedAlgorithm(null)} />
        </div>
        <div className="mt-3 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ALGORITHM_ORDER.map((id) => <AlgorithmCard key={id} id={id} />)}
        </div>
      </div>
    </section>
  );
}
