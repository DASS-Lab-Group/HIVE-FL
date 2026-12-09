import { useState } from 'react';
import type { DatasetId, HiveflPayload } from '@/types/hivefl';

type Board = HiveflPayload['cluster']['boards'][number];

const W = 760;
const BOX_W = 80;
const GAP = 14;
const X0 = (W - (8 * BOX_W + 7 * GAP)) / 2;
const SW_Y = 150;
const BOARD_Y = 262;
const TIER_LABEL: Record<string, string> = { agx_maxn: 'MAXN', nano_maxn_super: 'MAXN SUPER', nano_15w: '15 W' };
const colorOf = (b: Board) => (b.tier === 'agx_maxn' ? 'var(--agx)' : 'var(--nano)');

function Arrow({ x, y1, y2, label }: { x: number; y1: number; y2: number; label?: string }) {
  const down = y2 > y1; const tip = y2; const dir = down ? -1 : 1;
  return (
    <g aria-hidden="true" stroke="rgb(var(--paper))" strokeOpacity={0.75} fill="rgb(var(--paper))" fillOpacity={0.75}>
      <line x1={x} x2={x} y1={y1} y2={tip + dir * 5} strokeWidth={1.6} />
      <polygon points={`${x},${tip} ${x - 4.5},${tip + dir * 9} ${x + 4.5},${tip + dir * 9}`} stroke="none" />
      {label && <text x={x + (down ? -10 : 10)} y={(y1 + y2) / 2 + 3} textAnchor={down ? 'end' : 'start'} fontSize={10} stroke="none" fill="rgb(var(--mist))" fillOpacity={1}>{label}</text>}
    </g>
  );
}

/** Cluster topology from the results file: server, switch, 8 boards, with the active boards for the chosen dataset. */
export default function ClusterTopology({ cluster, dataset }: { cluster?: HiveflPayload['cluster']; dataset: DatasetId }) {
  const [hover, setHover] = useState<string>();
  if (!cluster) return null;
  const hospitalOf = new Map(Object.entries(cluster.isicHospitalSite).map(([h, site]) => [site, `H${h}`]));
  const isic = dataset === 'isic';
  const caption = isic
    ? '6 hospitals, all participating every round: one hospital per board. agx4 and nano4 are idle.'
    : '8 clients sampled per round, one per board.';
  return (
    <figure data-testid="cluster-topology" data-dataset={dataset}>
      <svg viewBox={`0 0 ${W} 372`} className="block w-full rounded-lg border border-line bg-ink-800" role="img" aria-label={`Cluster topology: server, switch and 8 edge boards. ${caption}`}>
        {/* Server: aggregation and evaluation only, never a training client */}
        <rect x={250} y={12} width={260} height={64} rx={10} fill="rgb(var(--azure) / 0.12)" stroke="rgb(var(--azure))" strokeWidth={1.8} data-testid="topology-server" />
        <text x={380} y={36} textAnchor="middle" fontSize={14} fontWeight={700} fill="rgb(var(--paper))">RTX 5070 Ti</text>
        <text x={380} y={55} textAnchor="middle" fontSize={11} fill="rgb(var(--mist))">server: aggregation + evaluation</text>
        <text x={380} y={69} textAnchor="middle" fontSize={9} fill="rgb(var(--fog))">does not train</text>

        {/* NVIDIA FLARE links: global model down, local updates up */}
        <Arrow x={352} y1={76} y2={SW_Y} label="global model" />
        <Arrow x={408} y1={SW_Y} y2={76} label="local updates" />
        <text x={380} y={118} textAnchor="middle" fontSize={11} fontWeight={700} fill="rgb(var(--paper))" data-testid="topology-flare">NVIDIA FLARE</text>

        {/* Switch */}
        <rect x={X0} y={SW_Y} width={W - 2 * X0} height={36} rx={8} fill="rgb(var(--ink-600))" stroke="rgb(var(--fog))" strokeWidth={1.4} data-testid="topology-switch" />
        <text x={W / 2} y={SW_Y + 23} textAnchor="middle" fontSize={13} fontWeight={700} fill="rgb(var(--paper))">wired 1 Gbps network (about 940 Mbit/s measured)</text>

        {/* Boards */}
        {cluster.boards.map((b, i) => {
          const x = X0 + i * (BOX_W + GAP); const cx = x + BOX_W / 2;
          const hospital = hospitalOf.get(b.site);
          const active = !isic || hospital !== undefined;
          const slow = b.tier === 'nano_15w';
          const strag = (!isic && slow) || (isic && b.site === 'agx1');
          const col = colorOf(b);
          return (
            <g key={b.site} opacity={active ? 1 : 0.28} data-testid={`topology-board-${b.site}`} data-active={active} data-straggler={strag}
              onMouseEnter={() => setHover(b.site)} onMouseLeave={() => setHover(undefined)}>
              <line x1={cx} x2={cx} y1={SW_Y + 36} y2={BOARD_Y} stroke="rgb(var(--fog))" strokeWidth={1.4} strokeDasharray={active ? undefined : '3 3'} />
              {active && <polygon points={`${cx},${BOARD_Y} ${cx - 3.5},${BOARD_Y - 7} ${cx + 3.5},${BOARD_Y - 7}`} fill="rgb(var(--paper))" fillOpacity={0.6} />}
              <rect x={x} y={BOARD_Y} width={BOX_W} height={slow || strag ? 76 : 72} rx={8} fill={`rgb(${col} / 0.14)`} stroke={slow ? 'rgb(var(--warn))' : `rgb(${col})`} strokeWidth={slow ? 3 : 1.6} />
              <text x={cx} y={BOARD_Y + 20} textAnchor="middle" fontSize={13} fontWeight={700} fill="rgb(var(--paper))">{b.site}</text>
              <text x={cx} y={BOARD_Y + 35} textAnchor="middle" fontSize={9.5} fill="rgb(var(--mist))">{b.board.replace(' 8GB', '')}</text>
              <text x={cx} y={BOARD_Y + 48} textAnchor="middle" fontSize={9.5} fontWeight={600} fill={slow ? 'rgb(var(--warn))' : `rgb(${col})`}>{TIER_LABEL[b.tier]}</text>
              {isic && hospital && <g data-testid={`topology-hospital-${b.site}`}><rect x={cx - 17} y={BOARD_Y + 54} width={34} height={15} rx={7.5} fill="rgb(var(--signal))" /><text x={cx} y={BOARD_Y + 65} textAnchor="middle" fontSize={10} fontWeight={700} fill="rgb(var(--ink-800))">{hospital}</text></g>}
              {isic && !hospital && <text x={cx} y={BOARD_Y + 63} textAnchor="middle" fontSize={9} fill="rgb(var(--fog))">idle</text>}
              {!isic && <text x={cx} y={BOARD_Y + 63} textAnchor="middle" fontSize={9} fill="rgb(var(--fog))">1 client / round</text>}
              {strag && <text x={cx} y={BOARD_Y + 94} textAnchor="middle" fontSize={10} fontWeight={700} fill="rgb(var(--warn))">★ straggler</text>}
              {hover === b.site && <title>{`${b.site}: ${b.board}, ${cluster.tiers[b.tier]}`}</title>}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 text-xs text-mist" data-testid="topology-caption">
        {caption} <span className="text-fog">Power: {cluster.power}.</span>
      </figcaption>
    </figure>
  );
}
