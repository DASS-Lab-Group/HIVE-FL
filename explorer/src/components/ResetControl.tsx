interface Props {
  onReset: () => void;
  disabled?: boolean;
  className?: string;
}

export default function ResetControl({ onReset, disabled = false, className = '' }: Props) {
  return (
    <button
      type="button"
      onClick={onReset}
      disabled={disabled}
      aria-label="Reset interaction to its default state"
      className={`inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-mist transition-colors hover:border-signal hover:text-paper disabled:cursor-default disabled:opacity-35 disabled:hover:border-line disabled:hover:text-mist ${className}`}
    >
      <span aria-hidden="true" className="text-sm leading-none">↻</span>
      Reset
    </button>
  );
}
