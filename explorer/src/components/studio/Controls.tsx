import type { ReactNode } from 'react';

/** Small shared controls for the studio steps. Theme tokens only. */

export function ChipGroup<T extends string | number>({
  label, value, options, onChange, testId,
}: {
  label: string;
  value: T | undefined;
  options: Array<{ id: T; label: string; disabled?: boolean; note?: string }>;
  onChange: (id: T) => void;
  testId?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2" data-testid={testId}>
      {options.map((option) => {
        const on = option.id === value;
        return (
          <button
            key={String(option.id)}
            type="button"
            role="radio"
            aria-checked={on}
            aria-disabled={option.disabled || undefined}
            data-value={String(option.id)}
            title={option.disabled ? option.note : undefined}
            onClick={() => { if (!option.disabled) onChange(option.id); }}
            className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
              on ? 'border-signal bg-signal/10 text-paper' : option.disabled ? 'cursor-not-allowed border-dashed border-line text-mist' : 'border-line text-mist hover:border-fog hover:text-paper'
            }`}
          >
            <span className="block font-semibold">{option.label}</span>
            {option.disabled && option.note && <span className="block text-[10px] font-normal">{option.note}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function SwitchRow({
  id, label, description, checked, disabled, onChange, hint, testId,
}: {
  id: string; label: string; description: string; checked: boolean; disabled?: boolean;
  onChange: (on: boolean) => void; hint?: ReactNode; testId: string;
}) {
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-ink-800/70 p-3">
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block text-sm font-semibold text-paper">{label}</label>
        <p className="text-xs text-mist">{description}</p>
        {disabled && hint && <p className="mt-1 text-xs text-mist">{hint}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-disabled={disabled || undefined}
        data-testid={testId}
        onClick={() => { if (!disabled) onChange(!checked); }}
        className={`relative h-6 w-11 shrink-0 rounded-full border transition ${checked ? 'border-signal bg-signal' : 'border-line bg-ink-900'} ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
      >
        <span aria-hidden="true" className={`absolute top-0.5 h-4 w-4 rounded-full transition-all ${checked ? 'left-[1.4rem] bg-ink-900' : 'left-0.5 bg-mist'}`} />
        <span className="sr-only">{checked ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}
