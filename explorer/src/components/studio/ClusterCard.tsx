import type { DatasetId, HiveflPayload } from '@/types/hivefl';
import { TIER_NAMES } from '@/data/hiveflLabels';
import { boardSummary } from '@/utils/hivefl/boards';

const MEMORY_BW: Record<string, string> = { agx_maxn: '205 GB/s', nano_maxn_super: '102 GB/s', nano_15w: '102 GB/s' };
const CLOCKS: Record<string, string> = { agx_maxn: 'MAXN', nano_maxn_super: 'MAXN SUPER clock limits (GPU 1020 MHz)', nano_15w: '15 W clock limits (GPU 612 MHz)' };

/**
 * The heterogeneous edge cluster, shown openly: summary chips and the board table.
 * With a dataset, only the boards that train in that dataset are counted (6 for Fed-ISIC2019, 8 for FEMNIST);
 * without one, the whole 8-board cluster is shown.
 */
export default function ClusterCard({ cluster, compact = false, dataset }: { cluster?: HiveflPayload['cluster']; compact?: boolean; dataset?: DatasetId }) {
  const tiers = Object.keys(TIER_NAMES);
  const ds: DatasetId = dataset ?? 'femnist';
  const summary = boardSummary(cluster, ds);
  const chips = [`${summary.total} boards`, `${summary.agx}× AGX Orin`, `${summary.nano}× Orin Nano`, 'RTX 5070 Ti server'];
  return (
    <div className="rounded-lg border border-line bg-ink-800/70" data-testid="cluster-card" data-dataset={ds} data-boards={summary.total}>
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 text-xs">
        <span className="eyebrow mr-1 text-fog" data-testid="cluster-title">Cluster · {summary.total} boards</span>
        {chips.map((c) => <span key={c} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-paper" data-testid="cluster-chip">{c}</span>)}
      </div>
      {!compact && <div className="overflow-x-auto border-t border-line px-3 pb-3 pt-2">
        <table className="w-full min-w-[30rem] text-left text-xs text-mist">
          <thead><tr className="border-b border-line text-[10px] uppercase tracking-wider text-fog">
            <th className="py-1 pr-3 font-medium">Boards</th><th className="py-1 pr-3 font-medium">Count</th><th className="py-1 pr-3 font-medium">Clocks</th><th className="py-1 font-medium">Memory bandwidth</th>
          </tr></thead>
          <tbody>
            {tiers.map((tier) => (
              <tr key={tier} className="border-b border-line/60" data-testid={`cluster-tier-${tier}`}>
                <td className="py-1 pr-3 text-paper">{TIER_NAMES[tier]}</td><td className="py-1 pr-3" data-testid={`cluster-tier-count-${tier}`}>{cluster ? (summary.byTier[tier] ?? 0) : '–'}</td><td className="py-1 pr-3">{CLOCKS[tier]}</td><td className="py-1">{MEMORY_BW[tier]}</td>
              </tr>
            ))}
            <tr><td className="py-1 pr-3 text-paper">RTX 5070 Ti workstation</td><td className="py-1 pr-3">1</td><td className="py-1 pr-3">Server: aggregation and test-set evaluation</td><td className="py-1">n/a</td></tr>
          </tbody>
        </table>
        <p className="mt-2 text-[11px] leading-snug text-mist">Wired 1 Gbps network (about 940 Mbit/s measured); NVIDIA FLARE; on-board INA3221 power sampled at 10 Hz.</p>
      </div>}
    </div>
  );
}
