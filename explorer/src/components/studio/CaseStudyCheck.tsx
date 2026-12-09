import { useMemo, useState } from 'react';
import { useHiveflData } from '@/hooks/useHiveflData';
import { verifyCaseStudy } from '@/utils/hivefl/caseStudy';

/** Validation state for the Fed-ISIC2019 / DeiT-Tiny case study, recomputed from the loaded results. */
export default function CaseStudyCheck() {
  const { payload } = useHiveflData();
  const [debug, setDebug] = useState(false);
  const report = useMemo(() => (payload ? verifyCaseStudy(payload, debug) : undefined), [payload, debug]);
  if (!report) return null;
  const ok = report.status === 'pass';
  return (
    <div className="rounded-xl border border-line bg-ink-800 p-4" data-testid="case-study-check" data-status={report.status}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="eyebrow text-signal">Reproduction check vs. paper values</span>
        <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${ok ? 'border-signal text-signal' : 'border-warn text-warn'}`} data-testid="case-study-status">
          {ok ? 'Matches paper' : 'Mismatch'}
        </span>
        <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-[10px] text-fog"><input type="checkbox" checked={debug} onChange={(e) => setDebug(e.target.checked)} data-testid="debug-toggle" />Debug IDs</label>
      </div>
      <p className="mt-1 text-xs text-mist">Fed-ISIC2019 with DeiT-Tiny, stable target τ = 55% balanced accuracy held for w = 5 rounds, prioritising cluster energy.</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {report.checks.map((c) => (
          <li key={c.id} className="rounded-lg border border-line p-3 text-xs" data-testid={`case-check-${c.id}`} data-status={c.status}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-paper">{c.label}</span>
              <span className={c.status === 'pass' ? 'text-signal' : 'text-warn'} aria-label={c.status === 'pass' ? 'passed' : 'failed'}>{c.status === 'pass' ? '✓' : '✗'}</span>
            </div>
            <p className="mt-1 text-mist">{c.detail}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
