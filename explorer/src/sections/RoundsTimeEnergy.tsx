import { useState } from 'react';
import SectionIntro from '@/components/SectionIntro';
import { sectionNumber } from '@/data/sections';
import Panel from '@/components/Panel';
import RoundVsTime from '@/visualizations/RoundVsTime';
import StableTargetExplorer from '@/visualizations/StableTargetExplorer';
import { InsightReveal, PredictPrompt, Caption } from '@/components/InsightReveal';
import ExportableFigure from '@/components/ExportableFigure';

export default function RoundsTimeEnergy() {
  const [used, setUsed] = useState(false);

  return (
    <section id="rounds-time-energy" className="section-shell py-24 sm:py-32 px-6">
      <div className="max-w-6xl mx-auto">
        <SectionIntro
          eyebrow="Measurement"
          index={sectionNumber('rounds-time-energy')}
          title="Rounds, time, and energy measure different aspects of efficiency."
          dek="Rounds track training progress, time measures execution duration, and energy measures the total consumption accumulated during execution."
        />

        <div className="mt-10">
          <Panel>
            <PredictPrompt>Which finishes first — the algorithm with 4× fewer rounds, or the one with 4× more?</PredictPrompt>
            <ExportableFigure filename="rounds-versus-execution-time">
              <RoundVsTime />
            </ExportableFigure>
          </Panel>
        </div>

        <div className="mt-16 max-w-2xl">
          <h3 className="font-display text-2xl text-paper mb-3">Now the real experiment</h3>
          <p className="text-mist leading-relaxed">
            Every configuration is read two ways: after a <strong className="text-paper">fixed 100 rounds</strong>,
            and at the <strong className="text-paper">stable target</strong> r*(τ), the first round where accuracy reaches
            the target τ and stays there for w = 5 rounds in a row. Runs that never hold the target are shown as not reached.
          </p>
        </div>

        <div className="mt-8">
          <Panel>
            <div onClickCapture={() => setUsed(true)}>
              <ExportableFigure filename="stopping-rule-comparison">
                <StableTargetExplorer />
              </ExportableFigure>
            </div>
            <InsightReveal visible={used}>
              Switch between "After 100 rounds" and "Stable target". Time and energy to target are summed up to r*(τ), so the
              cheapest algorithm under one rule is not always the cheapest under the other.
            </InsightReveal>
            <Caption>
              Default targets: 87% accuracy on FEMNIST and 55% balanced accuracy on Fed-ISIC2019. Values are measured on the
              heterogeneous edge cluster and averaged over 3 seeds.
            </Caption>
          </Panel>
        </div>
      </div>
    </section>
  );
}
