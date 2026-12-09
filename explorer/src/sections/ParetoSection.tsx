import SectionIntro from '@/components/SectionIntro';
import { sectionNumber } from '@/data/sections';
import Panel from '@/components/Panel';
import ParetoView from '@/visualizations/ParetoView';
import { Caption } from '@/components/InsightReveal';
import ExportableFigure from '@/components/ExportableFigure';

export default function ParetoSection() {
  return (
    <section id="pareto" className="section-shell py-24 sm:py-32 px-6">
      <div className="max-w-6xl mx-auto">
        <SectionIntro
          eyebrow="Pareto frontier"
          index={sectionNumber('pareto')}
          title="Equally accurate configurations can differ 2× in energy to target."
          dek={<>Each marker is one dataset × model × algorithm × batch size configuration. A configuration is <strong className="text-paper">on the Pareto frontier</strong> when no other one is better on both energy to target and final accuracy.</>}
        />
        <div className="mt-10">
          <Panel>
            <ExportableFigure filename="pareto-energy-vs-accuracy"><ParetoView /></ExportableFigure>
            <Caption>Cluster energy to target against final accuracy (balanced accuracy for Fed-ISIC2019). Mean of 3 seeds. The frontier and the callout below the plot are recomputed for the selected dataset and model at the default τ (55% Fed-ISIC2019, 87% FEMNIST) and w = 5; the headline quotes all models at those defaults.</Caption>
          </Panel>
        </div>
      </div>
    </section>
  );
}
