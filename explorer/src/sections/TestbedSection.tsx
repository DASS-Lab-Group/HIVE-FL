import SectionIntro from '@/components/SectionIntro';
import { sectionNumber } from '@/data/sections';
import Panel from '@/components/Panel';
import TestbedPanel from '@/components/TestbedPanel';
import ExportableFigure from '@/components/ExportableFigure';

/** Replaces the old per-tier accuracy and CUDA-caveat sections with one testbed panel. */
export default function TestbedSection() {
  return (
    <section id="testbed" className="section-shell py-24 sm:py-32 px-6">
      <div className="max-w-6xl mx-auto">
        <SectionIntro
          eyebrow="Testbed"
          index={sectionNumber('testbed')}
          title="One heterogeneous edge cluster of 8 boards."
          dek="Four AGX Orin and four Orin Nano boards train together in every run; the RTX 5070 Ti workstation is the server only."
        />
        <div className="mt-10">
          <Panel>
            <ExportableFigure filename="testbed-cluster"><TestbedPanel /></ExportableFigure>
          </Panel>
        </div>
      </div>
    </section>
  );
}
