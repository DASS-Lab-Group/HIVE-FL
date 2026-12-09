import { useMemo, useState } from 'react';
import ObjectiveSelector from '@/components/ObjectiveSelector';
import { useHiveflData } from '@/hooks/useHiveflData';
import { decide } from '@/utils/hivefl/engine';
import { ALGORITHM_NAMES, MODEL_NAMES } from '@/data/hiveflLabels';
import type { DecidePriority } from '@/types/hivefl';
import type { Objective } from '@/types';

const PRIORITY: Record<Objective, DecidePriority> = { accuracy: 'accuracy', time: 'time', energy: 'energy', equity: 'worstClient' };
const CAPTION: Record<Objective, string> = {
  accuracy: 'Highest final balanced accuracy', time: 'Shortest time to a stable target', energy: 'Lowest cluster energy to the stable target', equity: 'Highest worst-hospital balanced accuracy',
};

/** Hero panel: pick one of the four objectives and see the best configuration for each (Fed-ISIC2019, DeiT-Tiny, all algorithms and batch sizes). */
export default function HeroRanking() {
  const { payload } = useHiveflData();
  const [objective, setObjective] = useState<Objective>('accuracy');
  const result = useMemo(() => (payload ? decide(payload, { dataset: 'isic', model: 'deit_tiny', tau: 55, w: 5, priority: PRIORITY[objective] }) : undefined), [payload, objective]);
  const metric = (e: NonNullable<typeof result>['feasible'][number]) =>
    objective === 'accuracy' ? `${e.accuracy.mean.toFixed(1)}%` : objective === 'time' ? `${e.timeMin!.mean.toFixed(1)} min` : objective === 'energy' ? `${e.energyKj!.mean.toFixed(1)} kJ` : `${e.worstClient.mean.toFixed(1)}%`;
  const best = result?.top;
  return (
    <div className="rounded-xl border border-line bg-ink-800 p-5 shadow-panel" data-testid="hero-ranking">
      <ObjectiveSelector value={objective} onChange={setObjective} />
      <p className="mt-4 text-sm text-mist">{CAPTION[objective]} · Fed-ISIC2019, {MODEL_NAMES.deit_tiny}</p>
      <div className="mt-3 text-sm" aria-live="polite" data-testid="hero-best">
        {best ? (
          <div className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-lg border-2 border-signal bg-signal-dim/40 px-3 py-2">
            <div>
              <span className="eyebrow block text-signal">Recommended</span>
              <span className="text-paper">{ALGORITHM_NAMES[best.config.algorithm]}, batch size {best.config.batch}</span>
            </div>
            <span className="font-mono text-xs text-mist">{metric(best)}</span>
          </div>
        ) : <span className="text-xs text-mist">Loading…</span>}
      </div>
    </div>
  );
}
