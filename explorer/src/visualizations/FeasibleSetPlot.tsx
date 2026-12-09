import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useDimensions } from '@/hooks/useDimensions';
import { buildFrontierLine } from '@/visualizations/frontierPath';
import { activeLimitKj, recommendedIds, type PlotMode } from '@/utils/hivefl/frontier';
import { accuracyDecimals, frontierSummary } from '@/utils/hivefl/insights';
import { declutter, logScaleX, pinOutliers, xDomain, yDomain } from '@/visualizations/plotScale';
import type { AlgorithmId, ConfigEvaluation, DecideResult, ModelId, StudioRequest } from '@/types/hivefl';
import { ACCURACY_LABEL, ALGORITHM_NAMES, MODEL_NAMES } from '@/data/hiveflLabels';

export const MODEL_COLORS: Record<ModelId, string> = {
  deit_tiny: '#3b73e0', mobilevit_xs: '#e0732a', mobilenetv2: '#1fa37a', efficientnet_b0: '#a35ad8',
};
const BATCH_R: Record<number, number> = { 16: 4.5, 32: 6, 64: 7.5 };
const BATCH_FILL: Record<number, number> = { 16: 0.6, 32: 0.82, 64: 1 };
const RECOMMENDED_FILL = '#c6ef52'; // solid lime-gold fill for Recommended and tied winners (Configure & Decide only)
const HOLLOW_DASH = '3 2'; // dashed outline marks "Fails a constraint" without relying on color alone
const BAND = 58;

const star = (r: number) => Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5; const k = i % 2 ? r * 0.5 : r * 1.3;
  return `${(Math.cos(a) * k).toFixed(2)},${(Math.sin(a) * k).toFixed(2)}`;
}).join(' ');

/** Circle = FedAvg, triangle = FedProx, diamond = FedYogi, square = q-FedAvg, star = Oort+Yogi. */
export function Shape({ algo, r, p }: { algo: AlgorithmId; r: number; p: Record<string, string | number> }) {
  switch (algo) {
    case 'fedavg': return <circle r={r} {...p} />;
    case 'fedprox': return <polygon points={`0,${-r * 1.25} ${r * 1.15},${r * 0.9} ${-r * 1.15},${r * 0.9}`} {...p} />;
    case 'fedyogi': return <polygon points={`0,${-r * 1.3} ${r * 1.3},0 0,${r * 1.3} ${-r * 1.3},0`} {...p} />;
    case 'qfedavg': return <rect x={-r} y={-r} width={2 * r} height={2 * r} {...p} />;
    default: return <polygon points={star(r)} {...p} />;
  }
}

const Key = ({ children }: { children: ReactNode }) => <span className="inline-flex items-center gap-1.5 whitespace-nowrap">{children}</span>;

/** Pareto plot: cluster energy to target (x, kJ, lower is better) against final accuracy (y, %, higher is better). Only the filtered configurations are drawn. */
/** mode="explore": pure Pareto view (frontier rings only). mode="decide": adds Recommended picks and constraint status. */
export default function FeasibleSetPlot({ result, request, maxHeight = 420, mode = 'decide' }: { result: DecideResult; request: StudioRequest; maxHeight?: number; mode?: PlotMode }) {
  const { ref, dimensions } = useDimensions<HTMLDivElement>();
  const [showFrontier, setShowFrontier] = useState(false);
  const [showDominated, setShowDominated] = useState(true);
  const [hoverId, setHoverId] = useState<string>();
  const width = Math.max(320, dimensions.width || 640);
  const height = Math.max(300, Math.min(maxHeight, width * 0.58));
  const m = { top: 16, right: 20, bottom: 44, left: 56 };

  // Only finite points are plotted, so a malformed row can never produce NaN coordinates.
  const visible = useMemo(() => result.evaluations.filter((e) => Number.isFinite(e.accuracy.mean) && (!e.energyKj || Number.isFinite(e.energyKj.mean)) && Number.isFinite(e.config.totalEnergyJ?.mean ?? 0)), [result.evaluations]);
  useEffect(() => { setHoverId(undefined); }, [visible]);
  const reached = useMemo(() => visible.filter((e) => e.energyKj), [visible]);
  const missed = useMemo(() => visible.filter((e) => !e.energyKj), [visible]);
  // The single frontier array from decide(): rings, line, legend and summary all read it, so they cannot disagree.
  const front = useMemo(() => new Set(result.frontierPoints.map((e) => e.config.id)), [result.frontierPoints]);
  const summary = useMemo(() => frontierSummary(result), [result]);
  const topIds = useMemo(() => recommendedIds(result, mode), [result, mode]);
  const decide = mode === 'decide';

  const all = [...reached, ...missed];
  const limit = activeLimitKj(request); // None draws no limit line
  const band = missed.length > 0 ? BAND : 0;
  // Log x axis so tightly clustered configurations (for example 21-25 kJ) separate; the lower bound hugs the cheapest run.
  const eVals = reached.map((e) => e.energyKj!.mean).filter((v) => v > 0);
  const { lo: xLo, hi: xHi } = xDomain(eVals, limit);
  // The y axis is set by the reached configurations (and tau), never by "not reached" runs: one FEMNIST run at 13.8% would otherwise squash every reached marker into the top few percent.
  const { lo: yLo, hi: yHi } = yDomain(reached.map((e) => e.accuracy.mean), all.map((e) => e.accuracy.mean), request.tau);
  const X = logScaleX(xLo, xHi, m.left, width - m.right - band);
  // Runs that never hold the target have no energy to target: they sit in a separate "not reached" band, never at a made-up x.
  const bandX = width - m.right - band / 2;
  const xOf = (e: ConfigEvaluation) => (e.energyKj ? X(e.energyKj.mean) : bandX);
  const Y = (v: number) => height - m.bottom - ((v - yLo) / (yHi - yLo || 1)) * (height - m.top - m.bottom);
  // A marker whose accuracy is outside the plotted range (only a "not reached" run can be) is pinned inside the plot edge and labelled with its true value.
  const pins = pinOutliers(all.map((e) => ({ id: e.config.id, acc: e.accuracy.mean, r: BATCH_R[e.config.batch] ?? 6 })), { lo: yLo, hi: yHi }, { top: m.top, bottom: height - m.bottom }, Y);
  const yOf = (e: ConfigEvaluation) => pins.get(e.config.id)?.y ?? Y(e.accuracy.mean);
  const pinned = (e: ConfigEvaluation) => pins.get(e.config.id)?.side ?? null;

  const drawn = all.filter((e) => e.reachedAll ? (showDominated || front.has(e.config.id)) : true);
  const nudged = useMemo(() => declutter(drawn.map((e) => ({ id: e.config.id, x: xOf(e), y: yOf(e), r: BATCH_R[e.config.batch] ?? 6 })), { x0: m.left, x1: width - m.right, y0: m.top, y1: height - m.bottom }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [drawn.map((e) => e.config.id).join('|'), width, height, xLo, xHi, yLo, yHi]);

  // One shared, unit-tested selection (frontierPath.ts) drives the line in Explore and Configure alike.
  // Same X/Y scale functions as the markers (log axis included); points are clamped to the plot area so the line can never leave the canvas.
  const bounds = { x0: m.left, x1: width - m.right - band, y0: m.top, y1: height - m.bottom };
  const line = buildFrontierLine(reached.map((e) => ({ x: xOf(e), y: yOf(e), energy: e.energyKj!.mean, acc: e.accuracy.mean, flagged: front.has(e.config.id) })), bounds);
  const path = line.path;
  const linePts = { length: line.used };
  // Round log ticks (1, 2, 3, 5 x 10^k), at least 44 px apart and clear of the not-reached band so labels never collide.
  const xTicks = (() => {
    const out: number[] = []; const limitX = width - m.right - band - (band > 0 ? 16 : 0);
    for (let k = Math.floor(Math.log10(xLo)); k <= Math.ceil(Math.log10(xHi)); k += 1) for (const f of [1, 2, 3, 5]) {
      const t = f * 10 ** k;
      if (t >= xLo && t <= xHi && X(t) <= limitX && (out.length === 0 || X(t) - X(out[out.length - 1]) >= 44)) out.push(t);
    }
    return out;
  })();
  const yTicks = Array.from({ length: 5 }, (_, i) => yLo + ((yHi - yLo) / 4) * i);
  const modelsShown = [...new Set(all.map((e) => e.config.model))];
  const algosShown = [...new Set(all.map((e) => e.config.algorithm))];
  const status = (e: ConfigEvaluation) => (!e.reachedAll ? 'target not sustained' : topIds.has(e.config.id) ? 'recommended' : e.feasible || !decide ? 'feasible' : 'fails a constraint');
  const accDec = accuracyDecimals(result.frontierPoints); // 1 decimal, more only when two frontier points would read as the same accuracy
  const statusText = (e: ConfigEvaluation) => (!decide && status(e) === 'feasible' ? 'reached target' : status(e));
  const hover = hoverId ? all.find((e) => e.config.id === hoverId) : undefined;
  // Draw order: dominated, feasible, top, hovered last.
  const order = (e: ConfigEvaluation) => (e.config.id === hoverId ? 4 : topIds.has(e.config.id) ? 3 : e.feasible ? 2 : e.onFrontier ? 1 : 0);
  const sorted = [...drawn].sort((a, b) => order(a) - order(b));
  const icon = { fill: 'rgb(var(--mist))', stroke: 'rgb(var(--paper))', strokeWidth: 1 };

  return (
    <div className="min-w-0 max-w-full" data-testid="feasible-set-plot">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
        {([['Show frontier line', showFrontier, setShowFrontier, 'toggle-frontier'], ['Show dominated', showDominated, setShowDominated, 'toggle-dominated']] as const).map(([label, on, set, id]) => (
          <button key={id} type="button" aria-pressed={on} data-testid={id} onClick={() => set(!on)}
            className={`rounded-full border px-3 py-1 font-medium transition ${on ? 'border-signal bg-signal-dim text-paper' : 'border-line text-mist hover:border-fog'}`}>{on ? '✓ ' : ''}{label}</button>
        ))}
        {showFrontier && path === '' && (
          <span className="text-[11px] text-mist" role="status" data-testid="frontier-note">
            {line.used === 0 ? 'No configuration reaches the target in this view.' : line.used === 1 ? 'Only one frontier point in this view, so there is no line to draw.' : 'The frontier points coincide in this view, so there is no line to draw.'}
          </span>
        )}
        <span className="ml-auto min-h-[1rem] min-w-0 max-w-full truncate text-[11px] text-mist" aria-live="polite" data-testid="envelope-readout">
          {hover ? `${ALGORITHM_NAMES[hover.config.algorithm]} · ${MODEL_NAMES[hover.config.model]} · B${hover.config.batch} · ${hover.accuracy.mean.toFixed(accDec)}% · ${hover.energyKj ? `${hover.energyKj.mean.toFixed(1)} kJ` : 'not reached'} · ${statusText(hover)}` : 'Hover a marker for details'}
        </span>
      </div>
      <p className="mb-2 text-[11px] leading-snug text-mist" data-testid="frontier-summary" data-frontier-count={summary.frontier} data-reached-count={summary.reached}>
        Frontier: {summary.frontier} of {summary.reached} reached configuration{summary.reached === 1 ? '' : 's'} in this slice, found on energy to target and final accuracy{decide ? <> before any limit is applied; {summary.feasible} of {summary.shown} meet all constraints.</> : '.'}
      </p>
      <div ref={ref} className="w-full min-w-0 max-w-full overflow-hidden">
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Final accuracy against cluster energy to target" className="block h-auto w-full max-w-full rounded-lg border border-line bg-ink-800">
          <defs>
            <filter id="glow" filterUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            <filter id="mshadow" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="0" dy="1" stdDeviation="1.1" floodColor="#000" floodOpacity="0.38" /></filter>
          </defs>
          {yTicks.map((t) => (
            <g key={`y${t}`}><line x1={m.left} x2={width - m.right} y1={Y(t)} y2={Y(t)} stroke="rgb(var(--chart-grid))" />
              <text x={m.left - 8} y={Y(t) + 4} textAnchor="end" fontSize={11} fill="rgb(var(--chart-label))">{t.toFixed(0)}</text></g>
          ))}
          {xTicks.map((t) => (
            <g key={`x${t}`}><line x1={X(t)} x2={X(t)} y1={m.top} y2={height - m.bottom} stroke="rgb(var(--chart-grid))" />
              <text x={X(t)} y={height - m.bottom + 16} textAnchor="middle" fontSize={11} fill="rgb(var(--chart-label))">{t}</text></g>
          ))}
          <text x={(m.left + width - m.right) / 2} y={height - 8} textAnchor="middle" fontSize={12} fill="rgb(var(--paper))">Cluster energy to target (kJ, log scale), lower is better</text>
          <text transform={`translate(14 ${(m.top + height - m.bottom) / 2}) rotate(-90)`} textAnchor="middle" fontSize={12} fill="rgb(var(--paper))">Final {ACCURACY_LABEL[request.dataset]} (%), higher is better</text>

          <line x1={m.left} x2={width - m.right} y1={Y(request.tau)} y2={Y(request.tau)} stroke="rgb(var(--paper))" strokeOpacity={0.7} strokeDasharray="6 4" data-testid="tau-line" />
          <text x={width - m.right - 4} y={Y(request.tau) - 5} textAnchor="end" fontSize={11} fill="rgb(var(--paper))">τ = {request.tau}%</text>
          {limit !== undefined && (
            <g><line x1={X(limit)} x2={X(limit)} y1={m.top} y2={height - m.bottom} stroke="rgb(var(--warn))" strokeDasharray="5 4" />
              <text x={X(limit) + 4} y={m.top + 11} fontSize={10} fill="rgb(var(--warn))">{limit} kJ limit</text></g>
          )}

          {band > 0 && (
            <g data-testid="not-reached-band">
              <rect x={width - m.right - band} y={m.top} width={band} height={height - m.top - m.bottom} fill="rgb(var(--ink-900))" fillOpacity={0.5} stroke="rgb(var(--chart-grid))" strokeDasharray="3 3" />
              <text x={bandX} y={height - m.bottom + 16} textAnchor="middle" fontSize={10} fill="rgb(var(--chart-label))">not reached</text>
            </g>
          )}
          {drawn.map((e) => { const q = nudged.get(e.config.id); const tx = xOf(e); const ty = yOf(e);
            if (!q || Math.hypot(q.x - tx, q.y - ty) < 2.5) return null;
            return <g key={`l${e.config.id}`} pointerEvents="none"><line x1={tx} y1={ty} x2={q.x} y2={q.y} stroke="rgb(var(--paper))" strokeOpacity={0.45} strokeWidth={1} /><circle cx={tx} cy={ty} r={1.6} fill="rgb(var(--paper))" fillOpacity={0.7} /></g>; })}
          {showFrontier && path !== '' && (
            <g data-testid="frontier-line" data-points={linePts.length} data-stage={line.stage} pointerEvents="none">
              <path d={path} fill="none" stroke="rgb(var(--signal))" strokeWidth={6} strokeOpacity={0.22} strokeLinejoin="round" strokeLinecap="round" pointerEvents="none" />
              <path d={path} fill="none" stroke="rgb(var(--signal))" strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" pointerEvents="none" />
            </g>
          )}

          {sorted.map((e) => {
            const pos = nudged.get(e.config.id); if (!pos) return null;
            const color = MODEL_COLORS[e.config.model]; const r = BATCH_R[e.config.batch] ?? 6;
            const top = topIds.has(e.config.id); const hollow = decide && e.reachedAll && !e.feasible; const on = e.config.id === hoverId;
            return (
              <g key={e.config.id} transform={`translate(${pos.x} ${pos.y})`} tabIndex={0} style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoverId(e.config.id)} onMouseLeave={() => setHoverId(undefined)} onFocus={() => setHoverId(e.config.id)} onBlur={() => setHoverId(undefined)}
                data-testid="envelope-point" data-config-id={e.config.id} data-feasible={e.feasible} data-frontier={front.has(e.config.id)} data-status={status(e)} data-y-clamped={pinned(e) ?? undefined}>
                {pinned(e) && <title>{`${ALGORITHM_NAMES[e.config.algorithm]} · ${MODEL_NAMES[e.config.model]} · B${e.config.batch}: not reached; true final accuracy ${e.accuracy.mean.toFixed(1)}%, outside the plotted ${yLo}–${yHi}% range`}</title>}
                {e.reachedAll && front.has(e.config.id) && <circle r={r + 5} fill="none" stroke="rgb(var(--signal))" strokeWidth={2} data-testid="frontier-ring" />}
                {!e.reachedAll ? (
                  <g filter="url(#mshadow)">
                    <path d={`M${-r},${-r} L${r},${r} M${-r},${r} L${r},${-r}`} stroke="rgb(var(--ink-800))" strokeWidth={5.5} strokeLinecap="round" fill="none" />
                    <path d={`M${-r},${-r} L${r},${r} M${-r},${r} L${r},${-r}`} stroke={color} strokeWidth={2.8} strokeLinecap="round" fill="none" />
                  </g>
                ) : (
                  <g filter="url(#mshadow)" transform={on ? 'scale(1.25)' : undefined}><Shape algo={e.config.algorithm} r={r} p={{ fill: top ? RECOMMENDED_FILL : hollow ? 'rgb(var(--ink-800))' : color, fillOpacity: top || hollow ? 1 : BATCH_FILL[e.config.batch] ?? 0.8, stroke: hollow ? color : 'rgb(var(--paper))', strokeWidth: hollow ? 2 : 1.5, strokeLinejoin: 'round', ...(hollow ? { strokeDasharray: HOLLOW_DASH } : {}) }} /></g>
                )}
                {pinned(e) && <text y={pinned(e) === 'below' ? -r - 4 : r + 11} textAnchor="middle" fontSize={9} fill="rgb(var(--chart-label))" pointerEvents="none" data-testid="clamped-label">{pinned(e) === 'below' ? '↓' : '↑'} {e.accuracy.mean.toFixed(1)}%</text>}
              </g>
            );
          })}
          {all.length === 0 && <text x={width / 2} y={height / 2} textAnchor="middle" fontSize={12} fill="rgb(var(--chart-label))">No configurations for this selection</text>}
        </svg>
      </div>
      <dl className="mt-2 grid min-w-0 grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 text-[11px] text-mist" data-testid="plot-legend">
        <dt className="text-fog">Model</dt>
        <dd className="flex flex-wrap gap-x-4 gap-y-1">{modelsShown.map((id) => <Key key={id}><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: MODEL_COLORS[id] }} />{MODEL_NAMES[id]}</Key>)}<span>Size = batch 16 / 32 / 64</span></dd>
        <dt className="text-fog">Algorithm</dt>
        <dd className="flex flex-wrap gap-x-4 gap-y-1">{algosShown.map((a) => <Key key={a}><svg width="16" height="16" viewBox="-9 -9 18 18" aria-hidden="true"><Shape algo={a} r={5} p={icon} /></svg>{ALGORITHM_NAMES[a]}</Key>)}</dd>
        <dt className="text-fog">Status</dt>
        <dd className="flex flex-wrap gap-x-4 gap-y-1">
          {decide && <Key><svg width="16" height="16" viewBox="-9 -9 18 18" aria-hidden="true"><circle r={5.5} fill={RECOMMENDED_FILL} stroke="rgb(var(--paper))" strokeWidth={1.5} /></svg>Recommended</Key>}
          <Key><svg width="18" height="18" viewBox="-10 -10 20 20" aria-hidden="true"><circle r={4} fill="rgb(var(--mist))" /><circle r={8} fill="none" stroke="rgb(var(--signal))" strokeWidth={2} /></svg>Pareto frontier{decide ? '' : ` (${summary.frontier})`}</Key>
          <Key><svg width="14" height="14" viewBox="-8 -8 16 16" aria-hidden="true"><circle r={5} fill="rgb(var(--mist))" /></svg>{decide ? 'Feasible' : 'Reached target'}</Key>
          {decide && <Key><svg width="14" height="14" viewBox="-8 -8 16 16" aria-hidden="true"><circle r={5} fill="none" stroke="rgb(var(--mist))" strokeWidth={2} strokeDasharray={HOLLOW_DASH} /></svg><span data-testid="fails-legend">Fails a constraint (hollow, dashed outline in the model color)</span></Key>}
          <Key><svg width="14" height="14" viewBox="-8 -8 16 16" aria-hidden="true"><path d="M-5,-5 L5,5 M-5,5 L5,-5" stroke="rgb(var(--mist))" strokeWidth={2.4} strokeLinecap="round" /></svg>Target not sustained</Key>
          {showFrontier && <Key><svg width="22" height="10" viewBox="0 0 22 10" aria-hidden="true"><line x1="1" x2="21" y1="5" y2="5" stroke="rgb(var(--signal))" strokeWidth={2.4} strokeLinecap="round" /></svg>Frontier line</Key>}
        </dd>
      </dl>
      <p className="mt-1 flex items-start gap-2 text-[11px] leading-snug text-mist" data-testid="tau-caption">
        <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true" className="mt-1 shrink-0"><line x1="0" x2="22" y1="4" y2="4" stroke="rgb(var(--paper))" strokeOpacity={0.8} strokeDasharray="5 3" strokeWidth={1.5} /></svg>
        <span>Dashed line: τ = {request.tau}%, the minimum {ACCURACY_LABEL[request.dataset]} a run must reach and hold for w = {request.w} rounds to be feasible (Eq. 2).</span>
      </p>
      {missed.length > 0 && <p className="mt-1 text-[11px] text-mist" data-testid="not-reached-list">× runs miss the target on some seed, so they have no energy to target and sit in the not-reached band. A faint leader joins a shifted marker to its true value.{missed.some((e) => pinned(e)) && ' Runs below the plotted accuracy range are pinned to the bottom edge and labelled with their true accuracy.'}</p>}
    </div>
  );
}
