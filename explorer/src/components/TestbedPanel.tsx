import { useState } from 'react';
import ClusterCard from '@/components/studio/ClusterCard';
import ClusterTopology from '@/components/ClusterTopology';
import Modal from '@/components/Modal';
import SegmentedControl from '@/components/SegmentedControl';
import { useHiveflData } from '@/hooks/useHiveflData';
import { DATASETS, DATASET_NAMES } from '@/data/hiveflLabels';
import type { DatasetId } from '@/types/hivefl';

const PHOTO = 'testbed_labeled_v2.png';

/** Labeled hardware photo: a thumbnail that opens full size in a dialog. Served from public/{PHOTO}; renders nothing (no placeholder) until the file exists. */
function PhotoInset() {
  const [missing, setMissing] = useState(false);
  const [open, setOpen] = useState(false);
  if (missing) return null;
  const src = `${import.meta.env.BASE_URL}${PHOTO}`;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="group block w-40 shrink-0 overflow-hidden rounded-lg border border-line bg-ink-800 text-left transition hover:border-signal" data-testid="testbed-photo-link" aria-label="Open the labeled hardware photo">
        <img src={src} alt="Labeled photo of the 8-board cluster" onError={() => setMissing(true)} className="block h-24 w-full object-cover" />
        <span className="block px-2 py-1 text-[10px] text-mist group-hover:text-paper">Open labeled photo ↗</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Testbed: labeled hardware photo">
        <img src={src} alt="Labeled photo of the 8-board cluster" className="block w-full rounded-lg object-contain" data-testid="testbed-photo-full" />
      </Modal>
    </>
  );
}

/** Explore testbed: topology diagram with a dataset toggle, the labeled photo, and the compute-tier table. */
export default function TestbedPanel() {
  const { payload } = useHiveflData();
  const [dataset, setDataset] = useState<DatasetId>('femnist');
  return (
    <div className="grid gap-5" data-testid="testbed-panel">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <SegmentedControl size="sm" label="Dataset" value={dataset} onChange={setDataset} options={DATASETS.map((d) => ({ value: d, label: DATASET_NAMES[d] }))} />
        <PhotoInset />
      </div>
      <ClusterTopology cluster={payload?.cluster} dataset={dataset} />
      <ClusterCard cluster={payload?.cluster} dataset={dataset} />
    </div>
  );
}
