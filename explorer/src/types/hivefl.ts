/** HIVE-FL results schema v2 (hivefl-results.json). */
export type DatasetId = 'femnist' | 'isic';
export type ModelId = 'deit_tiny' | 'mobilevit_xs' | 'mobilenetv2' | 'efficientnet_b0';
export type AlgorithmId = 'fedavg' | 'fedprox' | 'fedyogi' | 'qfedavg' | 'oort_yogi';
export type BatchSize = 16 | 32 | 64;
export type DecidePriority = 'time' | 'energy' | 'accuracy' | 'worstClient';

export interface Stat { mean: number; sd: number; min: number; max: number; n: number }
/** [round, accuracy, cumulativeTimeS, cumulativeEnergyJ] */
export type RoundRow = [number, number, number, number];

export interface HiveflBoardRun {
  site: string; tier: string; roundsSelected: number;
  medianTrainS: number; medianBusyS: number; medianWaitS: number;
  secPerStep: number; joulePerStep: number; trainEnergyJ: number; taskEnergyJ: number; stragglerRounds: number;
}
export interface HiveflRun {
  runId: string; dataset: DatasetId; model: ModelId; algorithm: AlgorithmId; batch: BatchSize; seed: number; configId: string;
  finalAccuracy: number; totalTimeS: number; totalEnergyJ: number; medianRoundS: number;
  target: { tau: number; w: number; round: number | null; timeS: number | null; energyJ: number | null } | null;
  worstClient: number; bestClient: number; clientGap: number;
  perClientFinal: Record<string, number> | null;
  fairnessByRound: Array<{ round: number; worst: number; best: number; gap: number }>;
  rounds: RoundRow[];
  boards: HiveflBoardRun[];
}
export interface HiveflConfig {
  id: string; dataset: DatasetId; model: ModelId; algorithm: AlgorithmId; batch: BatchSize;
  seeds: number[]; runIds: string[]; reachedTargetAllSeeds: boolean; reachedTargetSeeds: number;
  finalAccuracy: Stat; worstClient: Stat; clientGap: Stat;
  targetRound?: Stat | null; timeToTargetS?: Stat | null; energyToTargetJ?: Stat | null;
  totalTimeS: Stat; totalEnergyJ: Stat;
}
export interface HiveflCluster {
  boards: Array<{ site: string; board: string; tier: string }>;
  tiers: Record<string, string>;
  server: string; network: string; framework: string; power: string;
  isicHospitalSite: Record<string, string>;
}
export interface HiveflPayload {
  schemaVersion: number; study: string;
  units: Record<string, string>;
  cluster: HiveflCluster;
  datasets: Record<DatasetId, { name: string; regime: string; metric: string; tau: number; clients: number; perRound: number }>;
  models: Record<ModelId, { name: string; family: string }>;
  algorithms: Record<AlgorithmId, string>;
  configurations: HiveflConfig[];
  runs: HiveflRun[];
}

/** The Studio request: hardware is fixed (the 8-board cluster), so it is not a field. */
export interface StudioRequest {
  dataset: DatasetId;
  /** All models when omitted. */
  model?: ModelId;
  /** All algorithms when omitted. */
  algorithm?: AlgorithmId;
  /** Any batch size when omitted. */
  batch?: BatchSize;
  /** Stable target τ (%). Balanced accuracy for Fed-ISIC2019. */
  tau: number;
  /** Consecutive rounds w. */
  w: number;
  timeLimitMin?: number;
  energyLimitKj?: number;
  /** Worst-client floor (%): worst hospital (Fed-ISIC2019) or worst decile (FEMNIST). */
  worstFloor?: number;
  priority: DecidePriority;
}

export interface SeedOutcome {
  seed: number; reached: boolean;
  round?: number; timeS?: number; energyJ?: number;
  finalAccuracy: number; worstClient: number;
}
export interface MeanSd { mean: number; sd: number }
export interface ConfigEvaluation {
  config: HiveflConfig;
  seeds: SeedOutcome[];
  reachedAll: boolean;
  /** Mean ± SD across seeds; undefined when any seed misses r*. */
  round?: MeanSd; timeMin?: MeanSd; energyKj?: MeanSd;
  accuracy: MeanSd; worstClient: MeanSd;
  feasible: boolean;
  /** Why the configuration fails, constraint by constraint. */
  failed: Array<'target' | 'time' | 'energy' | 'floor'>;
  reasons: string[];
  onFrontier: boolean;
  rank?: number;
  tiedWithTop?: boolean;
  /** Set on configurations grouped under another pick. */
  tiedTo?: string;
}
export interface DecideResult {
  /** Every configuration of the dataset (ignores the model, algorithm and batch filters). */
  all: ConfigEvaluation[];
  /** Configurations matching the model, algorithm and batch filters. */
  evaluations: ConfigEvaluation[];
  /** The one 2-objective frontier (energy to target, final accuracy) over the reached configurations of `evaluations`; rings, line, counts and badges all read this array. */
  frontierPoints: ConfigEvaluation[];
  feasible: ConfigEvaluation[];
  /** Feasible configurations in rank order (best first). */
  ranked: ConfigEvaluation[];
  top?: ConfigEvaluation;
  /** Feasible configurations tied with the top pick, grouped under it. */
  tied: ConfigEvaluation[];
  /** The next best feasible configurations that are not tied with the top pick. */
  runnersUp: ConfigEvaluation[];
  /** Names the constraints that empty the feasible set. */
  conflict?: string;
}
