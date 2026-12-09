import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
  className?: string;
  bleed?: boolean;
}

export default function Panel({ children, className = '', bleed = false }: Props) {
  return (
    <div
      className={`rounded-xl border border-line bg-ink-800 shadow-panel ${
        bleed ? '' : 'p-5 sm:p-7'
      } ${className}`}
    >
      {children}
    </div>
  );
}
