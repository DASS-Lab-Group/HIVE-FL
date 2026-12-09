interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
  label?: string;
  size?: 'sm' | 'md';
}

export default function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'md',
}: Props<T>) {
  return (
    <div>
      {label && <div className="eyebrow text-fog mb-2">{label}</div>}
      <div
        role="radiogroup"
        aria-label={label}
        className="inline-flex rounded-lg border border-line bg-ink-900 p-1 gap-1"
      >
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              role="radio"
              aria-checked={active}
              onClick={() => onChange(opt.value)}
              className={`rounded-md font-medium transition-colors ${
                size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm'
              } ${active ? 'bg-signal text-ink-900' : 'text-mist hover:text-paper'}`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
