// Shared presentation types for the HIVE-FL story. Measured-result types live in ./hivefl.

export type Algorithm =
  | 'FedAvg'
  | 'FedProx'
  | 'FedYogi'
  | 'qFedAvg'
  | 'Oort+Yogi';

export type Objective = 'accuracy' | 'time' | 'energy' | 'equity';

export interface AlgorithmInfo {
  id: Algorithm;
  short: string;
  family: string;
  changes: string;
  whyUse: string;
  cost: string;
  color: string;
  shape: 'circle' | 'square' | 'triangle' | 'diamond' | 'cross' | 'pentagram';
}
