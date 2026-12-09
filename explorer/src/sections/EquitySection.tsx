import SectionIntro from '@/components/SectionIntro';
import { sectionNumber } from '@/data/sections';
import Panel from '@/components/Panel';
import FairnessView from '@/visualizations/FairnessView';
import { Caption } from '@/components/InsightReveal';
import ExportableFigure from '@/components/ExportableFigure';

export default function EquitySection() {
  return (
    <section id="equity" className="section-shell py-24 sm:py-32 px-6 bg-ink-800/40">
      <div className="max-w-6xl mx-auto">
        <SectionIntro
          eyebrow="Client fairness"
          index={sectionNumber('equity')}
          title="Global accuracy can hide who is falling behind."
          dek="Worst-decile accuracy on FEMNIST and worst-hospital balanced accuracy on Fed-ISIC2019 show what the global number hides."
        />
        <div className="mt-10">
          <Panel>
            <ExportableFigure filename="client-fairness"><FairnessView /></ExportableFigure>
            <Caption>Fed-ISIC2019 uses balanced accuracy. Select a row to see its six hospitals.</Caption>
          </Panel>
        </div>
      </div>
    </section>
  );
}
