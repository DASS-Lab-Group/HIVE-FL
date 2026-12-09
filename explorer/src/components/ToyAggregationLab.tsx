import { useEffect, useRef, useState } from 'react';
import type { CustomAlgorithm } from '@/state/customStore';
import { createAggregationSandbox, type SandboxHandle } from '@/utils/aggregationSandbox';
import { DEFAULT_TOY, fedAvgAggregator, runToy, type ToyRun } from '@/utils/aggregationSim';

export default function ToyAggregationLab({ algorithm }: { algorithm: CustomAlgorithm }) {
  const [outlier, setOutlier] = useState(false);
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState<ToyRun>();
  const [baseline, setBaseline] = useState<ToyRun>();
  const [error, setError] = useState<string>();
  const handle = useRef<SandboxHandle>();
  const run = useRef(0);

  useEffect(() => () => handle.current?.dispose(), []);
  useEffect(() => {
    setCustom(undefined);
    setBaseline(undefined);
    setError(undefined);
  }, [algorithm.id, algorithm.code, algorithm.sandboxCode]);

  async function execute() {
    const current = ++run.current;
    handle.current?.dispose();
    setBusy(true);
    setError(undefined);
    setCustom(undefined);
    const options = { ...DEFAULT_TOY, outlier };
    try {
      const base = await runToy(fedAvgAggregator, options);
      handle.current = await createAggregationSandbox(algorithm.sandboxCode ?? algorithm.code);
      const mine = await runToy(handle.current.aggregate, options);
      if (current !== run.current) return;
      setBaseline(base);
      setCustom(mine);
      if (mine.error) setError(mine.error);
    } catch (caught) {
      if (current !== run.current) return;
      setBaseline(undefined);
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      handle.current?.dispose();
      handle.current = undefined;
      if (current === run.current) setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-line bg-ink-800/60 p-4" data-testid="toy-lab">
      <p className="text-[12px] leading-relaxed text-mist">
        Runs your <code className="font-mono text-paper/90">aggregate(ctx)</code>{algorithm.sandboxCode ? ' (the aggregation step of your builder configuration)' : ''} for {DEFAULT_TOY.rounds} rounds on a small
        synthetic problem ({DEFAULT_TOY.clients} clients with different optima), next to FedAvg. It is <strong className="text-paper">not</strong> a benchmark and produces no time or energy measurements.
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-fog">
        Your code runs in an isolated, offline sandbox inside this tab. It cannot reach the network or this page&apos;s data.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() => void execute()}
          disabled={busy}
          className="min-h-[2.25rem] rounded-md bg-signal px-3.5 py-1.5 text-xs font-semibold text-ink-900 transition hover:bg-signal/90 disabled:opacity-60"
        >
          {busy ? 'Running…' : 'Run on toy problem'}
        </button>
        <label className="flex items-center gap-2 text-xs text-mist">
          <input type="checkbox" checked={outlier} onChange={(event) => setOutlier(event.target.checked)} />
          Add one far-off outlier client
        </label>
      </div>
      {error && <p role="alert" className="mt-3 rounded-md border border-warn/50 bg-warn/10 p-2.5 text-xs text-paper">{error}</p>}
      {custom && baseline && <DistanceChart baseline={baseline.distances} custom={custom.distances} name={algorithm.name} />}
    </div>
  );
}

function DistanceChart({ baseline, custom, name }: { baseline: number[]; custom: number[]; name: string }) {
  const width = 520;
  const height = 190;
  const m = { top: 12, right: 12, bottom: 26, left: 44 };
  const rounds = Math.max(baseline.length, custom.length) - 1;
  const max = Math.max(...baseline, ...custom, 1e-9);
  const x = (i: number) => m.left + (i / Math.max(1, rounds)) * (width - m.left - m.right);
  const y = (v: number) => m.top + (1 - v / max) * (height - m.top - m.bottom);
  const path = (values: number[]) => values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = (values: number[]) => values[values.length - 1];

  return (
    <figure className="mt-4" data-testid="toy-chart">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-xl" role="img" aria-label={`Distance to the optimum per round for FedAvg and ${name}`}>
        <line x1={m.left} x2={width - m.right} y1={height - m.bottom} y2={height - m.bottom} stroke="rgb(var(--chart-grid))" />
        <line x1={m.left} x2={m.left} y1={m.top} y2={height - m.bottom} stroke="rgb(var(--chart-grid))" />
        <text x={m.left - 6} y={m.top + 4} textAnchor="end" fontSize={9} fill="rgb(var(--fog))">{max.toFixed(2)}</text>
        <text x={m.left - 6} y={height - m.bottom} textAnchor="end" fontSize={9} fill="rgb(var(--fog))">0</text>
        <text x={(m.left + width - m.right) / 2} y={height - 6} textAnchor="middle" fontSize={10} fill="rgb(var(--mist))">round</text>
        <path d={path(baseline)} fill="none" stroke="rgb(var(--mist))" strokeWidth={1.6} strokeDasharray="4 3" />
        <path d={path(custom)} fill="none" stroke="rgb(var(--signal))" strokeWidth={2} />
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-mist">
        <span><i className="mr-1.5 inline-block h-0.5 w-4 bg-signal align-middle" />{name}: final distance {last(custom).toFixed(3)}</span>
        <span><i className="mr-1.5 inline-block h-0.5 w-4 border-t border-dashed border-mist align-middle" />FedAvg: final distance {last(baseline).toFixed(3)}</span>
        <span className="text-fog">Distance = how far the global model is from the size-weighted optimum (lower is better).</span>
      </figcaption>
    </figure>
  );
}
