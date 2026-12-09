import { useMemo, useState } from 'react';
import SegmentedControl from '@/components/SegmentedControl';
import { useHiveflData } from '@/hooks/useHiveflData';
import { DATASETS, DATASET_NAMES, TIER_NAMES } from '@/data/hiveflLabels';
import { boardTimes } from '@/utils/hivefl/views';
import type { DatasetId } from '@/types/hivefl';

const SEGMENTS = [
  { key: 'busyS', label: 'Compute (board busy time)', color: 'rgb(var(--signal))' },
  { key: 'waitS', label: 'Waiting (round time minus busy time minus overhead)', color: 'rgb(var(--mist))' },
  { key: 'overheadS', label: 'Overhead (round time minus slowest board, shared)', color: 'rgb(var(--warn))' },
] as const;

const TEXT: Record<DatasetId, string> = {
  femnist: 'On FEMNIST the 15 W Orin Nano (nano2) is the straggler in every round: 99 of 99, with round 1 excluded.',
  isic: 'On Fed-ISIC2019 the straggler is agx1, the AGX Orin that holds the largest hospital (53% of the data).',
};

/** Measured time per round for each of the 8 boards (DeiT-Tiny, FedAvg, batch size 32): compute, waiting and overhead. */
export default function RoundDecomposition() {
  const { payload, error } = useHiveflData();
  const [dataset, setDataset] = useState<DatasetId>('femnist');
  const boards = useMemo(() => (payload ? boardTimes(payload, dataset) : []), [payload, dataset]);
  if (error) return <p role="alert" className="text-sm text-paper">Could not load hivefl-results.json: {error}</p>;
  // One shared round length for every bar; overhead is the same for all boards and the straggler waits zero.
  const round = Math.max(1, ...boards.map((b) => b.roundS));
  const parts = (b: (typeof boards)[number]) => ({ busyS: b.busyS, overheadS: b.overheadS, waitS: b.waitS });
  return (
    <div data-testid="round-decomposition">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <SegmentedControl size="sm" label="Dataset" value={dataset} onChange={setDataset} options={DATASETS.map((d) => ({ value: d, label: DATASET_NAMES[d] }))} />
        <p className="text-sm text-mist" data-testid="round-time">Round time: <span className="font-mono text-paper">{round.toFixed(1)} s</span>, shared by all {boards.length} boards</p>
      </div>
      <ul className="grid gap-2.5" aria-label="Time per round for each board">
        {boards.map((b) => (
          <li key={b.site} className="grid grid-cols-[4.5rem_1fr] items-center gap-3 text-xs" data-testid={`board-${b.site}`} data-straggler={b.stragglerRounds > 0}>
            <span className="text-paper" title={TIER_NAMES[b.tier]}>{b.site}{b.stragglerRounds > 0 && <span className="ml-1 text-warn" title="Straggler">★</span>}</span>
            <span className="flex h-5 overflow-hidden rounded-sm bg-ink-600" style={{ width: '100%' }}>
              {SEGMENTS.map((s) => { const v = parts(b)[s.key]; return <span key={s.key} title={`${s.label}: ${v.toFixed(1)} s`} style={{ width: `${(v / round) * 100}%`, background: s.color }} data-segment={s.key} />; })}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-mist" data-testid="decomposition-legend">
        {SEGMENTS.map((s) => <span key={s.key} className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</span>)}
        <span><span className="text-warn">★</span> straggler</span>
      </div>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-mist" data-testid="decomposition-facts">
        <li>{TEXT[dataset]}</li>
        <li>The board with the longest compute sets the round; the others wait.</li>
      </ul>
    </div>
  );
}
