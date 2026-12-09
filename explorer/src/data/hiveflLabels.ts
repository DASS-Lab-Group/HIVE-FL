import type { AlgorithmId, DatasetId, DecidePriority, ModelId } from '@/types/hivefl';

/** Display names that match the paper's wording. */
export const ALGORITHM_NAMES: Record<AlgorithmId, string> = {
  fedavg: 'FedAvg', fedprox: 'FedProx', fedyogi: 'FedYogi', qfedavg: 'q-FedAvg', oort_yogi: 'Oort+Yogi',
};
export const MODEL_NAMES: Record<ModelId, string> = {
  deit_tiny: 'DeiT-Tiny', mobilevit_xs: 'MobileViT-XS', mobilenetv2: 'MobileNetV2', efficientnet_b0: 'EfficientNet-B0',
};
export const MODEL_FAMILY: Record<ModelId, 'transformer' | 'cnn'> = {
  deit_tiny: 'transformer', mobilevit_xs: 'transformer', mobilenetv2: 'cnn', efficientnet_b0: 'cnn',
};
export const DATASET_NAMES: Record<DatasetId, string> = { femnist: 'FEMNIST', isic: 'Fed-ISIC2019' };
/** Boards that train in a run: Fed-ISIC2019 uses one board per hospital (agx1–3, nano1–3); FEMNIST uses all 8. */
export const ACTIVE_BOARDS: Record<DatasetId, string> = { femnist: '8 boards', isic: '6 boards (agx1–3, nano1–3)' };

export const ACCURACY_LABEL: Record<DatasetId, string> = { femnist: 'accuracy', isic: 'balanced accuracy' };
export const WORST_CLIENT_LABEL: Record<DatasetId, string> = { femnist: 'worst-decile accuracy', isic: 'worst-hospital balanced accuracy' };
export const WORST_CLIENT_TITLE: Record<DatasetId, string> = { femnist: 'Worst-decile accuracy', isic: 'Worst-hospital balanced accuracy' };
export const PRIORITY_NAMES: Record<DecidePriority, string> = {
  time: 'Fastest', energy: 'Lowest energy', accuracy: 'Highest final accuracy', worstClient: 'Highest worst-client accuracy',
};
/** One-line reason a configuration is recommended, by priority. */
export const PRIORITY_RATIONALE: Record<DecidePriority, string> = {
  time: 'Fastest time to target among feasible configurations',
  energy: 'Lowest energy to target among feasible configurations',
  accuracy: 'Highest final accuracy among feasible configurations',
  worstClient: 'Highest worst-client accuracy among feasible configurations',
};
export const DATASETS: DatasetId[] = ['femnist', 'isic'];
export const MODELS: ModelId[] = ['deit_tiny', 'mobilevit_xs', 'mobilenetv2', 'efficientnet_b0'];
export const ALGORITHMS: AlgorithmId[] = ['fedavg', 'fedprox', 'fedyogi', 'qfedavg', 'oort_yogi'];
export const BATCHES = [16, 32, 64] as const;
export const TIER_NAMES: Record<string, string> = {
  agx_maxn: 'AGX Orin (MAXN)', nano_maxn_super: 'Orin Nano (MAXN SUPER)', nano_15w: 'Orin Nano (15 W)',
};
