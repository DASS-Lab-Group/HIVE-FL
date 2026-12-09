import SectionIntro from '@/components/SectionIntro';
import { sectionNumber } from '@/data/sections';
import Panel from '@/components/Panel';
import FLAnimation from '@/visualizations/FLAnimation';
import DatasetPanels from '@/visualizations/DatasetPanels';
import ExportableFigure from '@/components/ExportableFigure';
import { Caption } from '@/components/InsightReveal';

export default function IntroFL() {
  return (
    <section id="fl-intro" className="section-shell py-24 sm:py-32 px-6">
      <div className="max-w-6xl mx-auto">
        <SectionIntro
          eyebrow="Foundations"
          index={sectionNumber('fl-intro')}
          title="What is federated learning?"
          dek="A way to train one shared model across many devices, without ever collecting their raw data in one place."
        />

        <div className="mt-12">
          <Panel>
            <ExportableFigure filename="federated-learning-round">
              <FLAnimation />
            </ExportableFigure>
          </Panel>
        </div>

        <div className="mt-16 max-w-2xl">
          <h3 className="font-display text-2xl text-paper mb-3">The complication: clients hold different data</h3>
          <p className="text-mist leading-relaxed">
            "Everyone is learning the same task, but nobody sees exactly the same data." This study uses two
            real datasets with natural partitions: FEMNIST, where each client pools 32–33 writers, and Fed-ISIC2019,
            where each hospital is a client.
          </p>
        </div>
        <div className="mt-8">
          <Panel>
            <ExportableFigure filename="datasets-and-client-sizes">
              <DatasetPanels />
            </ExportableFigure>
            <Caption>Natural partitions: each client keeps the data it collected, and client sizes differ.</Caption>
          </Panel>
        </div>
      </div>
    </section>
  );
}
