import ProgressNav from '@/components/ProgressNav';
import GroupDivider from '@/components/GroupDivider';
import { GROUPS } from '@/data/sections';
import Hero from '@/sections/Hero';
import IntroFL from '@/sections/IntroFL';
import RoundsTimeEnergy from '@/sections/RoundsTimeEnergy';
import AlgorithmsSection from '@/sections/AlgorithmsSection';
import TestbedSection from '@/sections/TestbedSection';
import TimeSection from '@/sections/TimeSection';
import EnergySection from '@/sections/EnergySection';
import BatchSizeSection from '@/sections/BatchSizeSection';
import ParetoSection from '@/sections/ParetoSection';
import EquitySection from '@/sections/EquitySection';
import LaunchStudio from '@/sections/LaunchStudio';
import ConclusionsSection from '@/sections/ConclusionsSection';

// Each group renders as its own semantic <section id="...">, per data/sections.ts.
export default function PrimaryView() {
  return (
    <>
      <ProgressNav />
      <div data-testid="primary-view">
        <section id="group-start" aria-label={GROUPS[0].label}>
          <Hero />
        </section>

        <section id="group-tutorial" aria-label={GROUPS[1].label}>
          <GroupDivider group={GROUPS[1]} />
          <IntroFL />
          <RoundsTimeEnergy />
          <AlgorithmsSection />
        </section>

        <section id="group-explore" aria-label={GROUPS[2].label}>
          <GroupDivider group={GROUPS[2]} />
          <TestbedSection />
          <TimeSection />
          <EnergySection />
          <BatchSizeSection />
          <ParetoSection />
          <EquitySection />
        </section>

        <section id="group-configure" aria-label={GROUPS[3].label}>
          <GroupDivider group={GROUPS[3]} />
          <LaunchStudio />
        </section>

        <section id="group-wrapup" aria-label={GROUPS[4].label}>
          <GroupDivider group={GROUPS[4]} />
          <ConclusionsSection />
        </section>
      </div>
    </>
  );
}
