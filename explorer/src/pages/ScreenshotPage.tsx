import { useEffect } from 'react';
import ExportableFigure from '@/components/ExportableFigure';
import AgentChat, { ActiveParams } from '@/components/studio/AgentChat';
import DecidePodium from '@/components/studio/DecidePodium';
import LimitsFields from '@/components/studio/LimitsFields';
import LiveEnvelopePanel from '@/components/studio/LiveEnvelopePanel';
import ParetoView from '@/visualizations/ParetoView';
import { useTheme } from '@/hooks/useTheme';
import { commitRequest } from '@/state/studioStore';
import { CASE_STUDY_BASE, CASE_STUDY_FLOOR_PCT } from '@/utils/hivefl/caseStudy';

export type ShotId = 's1' | 's2' | 's3';
const CASE_PROMPT = 'Fed-ISIC2019, DeiT-Tiny, 55% for 5 rounds, worst hospital floor 45%, lowest energy';
const WIDTH: Record<ShotId, string> = { s1: 'max-w-[44rem]', s2: 'max-w-[40rem]', s3: 'max-w-[46rem]' };

/** Reads ?shot=s1|s2|s3 (and optional &bare=1, &agent=1). No navigation, footer, logo or feedback form; Light theme. */
export function readShot(search: string): { id: ShotId; bare: boolean; agent: boolean } | null {
  const q = new URLSearchParams(search); const id = q.get('shot');
  return id === 's1' || id === 's2' || id === 's3' ? { id, bare: q.get('bare') === '1', agent: q.get('agent') === '1' } : null;
}

/** The three paper screenshots as exact, reproducible states. Download is PNG at 2x density, cropped to the figure. */
export default function ScreenshotPage({ id, bare, agent }: { id: ShotId; bare: boolean; agent: boolean }) {
  const { setTheme } = useTheme();
  useEffect(() => { setTheme('light'); }, [setTheme]);
  // S2 and S3 are the case study with the 45% worst-hospital floor, lowest energy.
  useEffect(() => { commitRequest({ ...CASE_STUDY_BASE, worstFloor: CASE_STUDY_FLOOR_PCT, priority: 'energy' }); }, []);
  return (
    <div className="min-h-screen bg-ink-900 p-4 sm:p-6" data-testid={`shot-${id}`}>
      <ExportableFigure filename={`hive-fl-${id}`} scale={2} hideControls={bare} className={`mx-auto w-full ${WIDTH[id]}`}>
        <div className="grid gap-3 bg-ink-900 p-3">
          {id === 's1' && <ParetoView />}
          {id === 's2' && <><ActiveParams /><LimitsFields /><LiveEnvelopePanel /></>}
          {id === 's3' && <>{agent && <AgentChat highlighted autoPrompt={CASE_PROMPT} />}<DecidePodium /></>}
        </div>
      </ExportableFigure>
    </div>
  );
}
