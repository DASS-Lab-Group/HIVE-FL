import type { DatasetId, HiveflCluster } from '@/types/hivefl';

type Board = HiveflCluster['boards'][number];

export interface BoardSummary { total: number; agx: number; nano: number; byTier: Record<string, number> }

/**
 * Shown until the results file has loaded, and when the file lists no hospital sites.
 * Fed-ISIC2019 trains on 6 boards (agx1-3, nano1-3: nano2 is the 15 W tier); FEMNIST trains on all 8 (nano2 is the 15 W tier).
 */
export const FALLBACK_BOARDS: Record<DatasetId, BoardSummary> = {
  femnist: { total: 8, agx: 4, nano: 4, byTier: { agx_maxn: 4, nano_maxn_super: 3, nano_15w: 1 } },
  isic: { total: 6, agx: 3, nano: 3, byTier: { agx_maxn: 3, nano_maxn_super: 2, nano_15w: 1 } },
};

/** Boards that train in a run: one per hospital for Fed-ISIC2019 (cluster.isicHospitalSite), every board for FEMNIST. */
export function activeBoards(cluster: HiveflCluster | undefined, dataset: DatasetId): Board[] | undefined {
  if (!cluster) return undefined;
  if (dataset !== 'isic') return cluster.boards;
  const sites = new Set(Object.values(cluster.isicHospitalSite ?? {}));
  const mine = cluster.boards.filter((b) => sites.has(b.site));
  return mine.length > 0 ? mine : undefined;
}

export function summarizeBoards(boards: readonly Board[]): BoardSummary {
  const byTier: Record<string, number> = {};
  for (const b of boards) byTier[b.tier] = (byTier[b.tier] ?? 0) + 1;
  const family = (prefix: string) => boards.filter((b) => b.tier.startsWith(prefix)).length;
  return { total: boards.length, agx: family('agx'), nano: family('nano'), byTier };
}

/** Board counts for the dataset, from the loaded cluster when there is one and from FALLBACK_BOARDS otherwise. */
export function boardSummary(cluster: HiveflCluster | undefined, dataset: DatasetId): BoardSummary {
  const boards = activeBoards(cluster, dataset);
  return boards ? summarizeBoards(boards) : FALLBACK_BOARDS[dataset];
}
