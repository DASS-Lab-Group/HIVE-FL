import { useState } from 'react';
import SectionIntro from '@/components/SectionIntro';
import { sectionNumber } from '@/data/sections';
import Panel from '@/components/Panel';
import BatchStepper from '@/visualizations/BatchStepper';
import { PredictPrompt, Caption } from '@/components/InsightReveal';
import ExportableFigure from '@/components/ExportableFigure';

export default function BatchSizeSection() {
  const [touched, setTouched] = useState(false);
  return (
    <section id="batch-size" className="section-shell py-24 sm:py-32 px-6 bg-ink-800/40">
      <div className="max-w-6xl mx-auto">
        <SectionIntro
          eyebrow="Batch size"
          index={sectionNumber('batch-size')}
          title="The best batch size depends on the algorithm and the workload."
          dek="Step through B = 16, 32 and 64 to see accuracy, time to target and energy to target on both datasets."
        />
        <div className="mt-10">
          <Panel>
            <PredictPrompt>Does a larger batch size always cost less energy to reach the target?</PredictPrompt>
            <div onClickCapture={() => setTouched(true)}>
              <ExportableFigure filename="batch-size-comparison"><BatchStepper insightVisible={touched} /></ExportableFigure>
            </div>
            <Caption>Cluster energy to target is summed over the active boards (6 on Fed-ISIC2019, 8 on FEMNIST) up to r*(τ). A run that never holds the target is shown as not reached.</Caption>
          </Panel>
        </div>
      </div>
    </section>
  );
}
