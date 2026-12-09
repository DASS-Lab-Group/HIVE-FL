import { useMemo } from 'react';
import { line, scaleLinear } from 'd3';
import { useDimensions } from '@/hooks/useDimensions';
import type { AlgorithmId, BatchSize, DatasetId, HiveflPayload, ModelId } from '@/types/hivefl';
import { ACCURACY_LABEL, ALGORITHMS, ALGORITHM_NAMES } from '@/data/hiveflLabels';
import { seedOutcomes } from '@/utils/hivefl/engine';

export const ALGORITHM_COLORS: Record<AlgorithmId, string> = {
  fedavg: '#3b73e0', fedprox: '#e0732a', fedyogi: '#1fa37a', qfedavg: '#a35ad8', oort_yogi: '#c28a14',
};

interface Series { algorithm: AlgorithmId; mean: Array<[number, number]>; lo: number[]; hi: number[]; rStar?: number; reached: number; seeds: number }

/** Global accuracy over 100 rounds: mean of the seeds with a min-max band, the target tau dashed, and r*(τ) marked on each line. No smoothing. */
export default function ConvergenceChart({ payload, dataset, model, batch }: { payload: HiveflPayload; dataset: DatasetId; model: ModelId; batch: BatchSize }) {
  const { ref, dimensions } = useDimensions<HTMLDivElement>();
  const tau = payload.datasets[dataset].tau;
  const series = useMemo<Series[]>(() => {
    const out: Series[] = [];
    for (const algorithm of ALGORITHMS) {
      const config = payload.configurations.find((c) => c.dataset === dataset && c.model === model && c.batch === batch && c.algorithm === algorithm);
      if (!config) continue;
      const runs = payload.runs.filter((r) => r.configId === config.id);
      if (!runs.length) continue;
      const n = Math.min(...runs.map((r) => r.rounds.length));
      const mean: Array<[number, number]> = []; const lo: number[] = []; const hi: number[] = [];
      for (let i = 0; i < n; i += 1) {
        const vals = runs.map((r) => r.rounds[i][1]);
        mean.push([runs[0].rounds[i][0], vals.reduce((a, b) => a + b, 0) / vals.length]);
        lo.push(Math.min(...vals)); hi.push(Math.max(...vals));
      }
      const outcomes = seedOutcomes(payload, config, tau, 5);
      const hit = outcomes.filter((o) => o.reached);
      out.push({
        algorithm, mean, lo, hi, seeds: outcomes.length, reached: hit.length,
        rStar: hit.length === outcomes.length ? Math.round(hit.reduce((a, o) => a + (o.round as number), 0) / hit.length) : undefined,
      });
    }
    return out;
  }, [payload, dataset, model, batch, tau]);

  const width = Math.max(320, dimensions.width || 720);
  const height = Math.max(300, Math.min(540, width * 0.5));
  const m = { top: 12, right: 16, bottom: 40, left: 60 };
  const all = series.flatMap((s) => [...s.lo, ...s.hi]);
  const yLo = all.length ? Math.floor(Math.min(...all, tau) - 2) : 0;
  const yHi = all.length ? Math.ceil(Math.max(...all, tau) + 1) : 100;
  const x = scaleLinear().domain([1, 100]).range([m.left, width - m.right]);
  const y = scaleLinear().domain([yLo, yHi]).range([height - m.bottom, m.top]);
  const path = line<[number, number]>().x((d) => x(d[0])).y((d) => y(d[1]));
  const yTicks = y.ticks(5);

  const empty = !series.length;
  return (
    <div ref={ref} className="w-full" data-testid="convergence-chart">
      {empty && <p className="rounded-lg border border-dashed border-line p-6 text-center text-sm text-mist" data-testid="convergence-empty">No runs for this combination in the results file yet.</p>}
      {!empty && <>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', aspectRatio: `${width} / ${height}` }} role="img" aria-label="Global accuracy over 100 rounds" className="block rounded-lg border border-line bg-ink-800">
        {yTicks.map((t) => (
          <g key={t} data-testid={`y-tick-${t}`}><line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} stroke="rgb(var(--chart-grid))" strokeOpacity={0.6} />
            <line x1={m.left - 5} x2={m.left} y1={y(t)} y2={y(t)} stroke="rgb(var(--paper))" strokeWidth={1.5} />
            <text x={m.left - 9} y={y(t) + 4} textAnchor="end" fontSize={12} fontWeight={700} fill="rgb(var(--paper))">{t}%</text></g>
        ))}
        <line x1={m.left} x2={m.left} y1={m.top} y2={height - m.bottom} stroke="rgb(var(--paper))" strokeWidth={1.5} />
        {[1, 25, 50, 75, 100].map((t) => <text key={t} x={x(t)} y={height - m.bottom + 16} textAnchor="middle" fontSize={11} fill="rgb(var(--chart-label))">{t}</text>)}
        <text x={(m.left + width - m.right) / 2} y={height - 8} textAnchor="middle" fontSize={12} fill="rgb(var(--paper))">Communication round</text>
        <text transform={`translate(12 ${(m.top + height - m.bottom) / 2}) rotate(-90)`} textAnchor="middle" fontSize={12} fill="rgb(var(--paper))">Global {ACCURACY_LABEL[dataset]} (%)</text>
        <line x1={m.left} x2={width - m.right} y1={y(tau)} y2={y(tau)} stroke="rgb(var(--paper))" strokeDasharray="6 4" />
        <text x={width - m.right - 4} y={y(tau) - 5} textAnchor="end" fontSize={11} fill="rgb(var(--paper))">τ = {tau}%</text>
        {series.map((s) => {
          const upper = s.mean.map((d, i) => `${i ? 'L' : 'M'}${x(d[0])},${y(s.hi[i])}`).join(' ');
          const lower = [...s.mean].reverse().map((d, i) => `L${x(d[0])},${y(s.lo[s.mean.length - 1 - i])}`).join(' ');
          const band = `${upper} ${lower} Z`;
          const color = ALGORITHM_COLORS[s.algorithm];
          const stop = s.rStar === undefined ? undefined : s.mean.find((d) => d[0] === s.rStar);
          return (
            <g key={s.algorithm} data-testid={`series-${s.algorithm}`}>
              <path d={band} fill={color} opacity={0.12} />
              <path d={path(s.mean) ?? undefined} fill="none" stroke={color} strokeWidth={2} />
              {stop && <g><circle cx={x(stop[0])} cy={y(stop[1])} r={5} fill="rgb(var(--ink-800))" stroke={color} strokeWidth={2} /><title>{`${ALGORITHM_NAMES[s.algorithm]} r*(τ) = ${s.rStar}`}</title></g>}
            </g>
          );
        })}
      </svg>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-mist" data-testid="convergence-legend">
        {series.map((s) => (
          <li key={s.algorithm} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-5" style={{ background: ALGORITHM_COLORS[s.algorithm] }} />
            <span className="text-paper">{ALGORITHM_NAMES[s.algorithm]}</span>
            <span>{s.rStar !== undefined ? `r*(τ) ≈ ${s.rStar}` : `not reached (${s.reached} of ${s.seeds} seeds)`}</span>
          </li>
        ))}
      </ul>
      </>}
    </div>
  );
}
