import { useEffect, useState } from 'react';

interface Props {
  label: string;
  value: number | undefined;
  onCommit: (v: number | undefined) => void;
  /** Optional fields commit undefined when emptied; required fields keep the last valid value instead of falling to 0. */
  optional?: boolean;
  min?: number; max?: number; step?: number; integer?: boolean; placeholder?: string; testId: string;
}

/** Number input with its own text draft: clearing or retyping never writes 0 or NaN into the request. */
export default function NumberField({ label, value, onCommit, optional, min = 0, max, step, integer, placeholder, testId }: Props) {
  const toText = (v: number | undefined) => (v === undefined || !Number.isFinite(v) ? '' : String(v));
  const [draft, setDraft] = useState(toText(value));
  useEffect(() => { setDraft((d) => (d.trim() !== '' && Number(d) === value ? d : toText(value))); }, [value]);

  const change = (text: string) => {
    setDraft(text);
    if (text.trim() === '') { if (optional) onCommit(undefined); return; }
    const n = Number(text);
    if (!Number.isFinite(n) || n < min || (max !== undefined && n > max) || (integer && !Number.isInteger(n))) return;
    if (!optional && n === 0 && min > 0) return;
    onCommit(n);
  };
  return (
    <label className="block text-xs text-mist">
      <span className="mb-1 block leading-tight" title={label}>{label}</span>
      <input className="control" type="number" inputMode="decimal" min={min} max={max} step={step ?? (integer ? 1 : 0.1)} placeholder={placeholder}
        value={draft} data-testid={testId} onChange={(e) => change(e.target.value)} onBlur={() => setDraft(toText(value))} />
    </label>
  );
}
