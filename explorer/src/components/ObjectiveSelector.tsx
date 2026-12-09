import type { Objective } from '@/types';
import SegmentedControl from './SegmentedControl';

const OPTIONS: { value: Objective; label: string }[] = [
  { value: 'accuracy', label: 'Accuracy' },
  { value: 'time', label: 'Time to a stable target' },
  { value: 'energy', label: 'Cluster energy' },
  { value: 'equity', label: 'Client equity' },
];

export default function ObjectiveSelector({
  value,
  onChange,
}: {
  value: Objective;
  onChange: (v: Objective) => void;
}) {
  return (
    <SegmentedControl
      label="What do you care about most?"
      options={OPTIONS}
      value={value}
      onChange={onChange}
    />
  );
}
