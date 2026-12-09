import type { AlgorithmInfo, Algorithm } from '@/types';

// Algorithm = shape, everywhere in this site.
export const ALGORITHMS: Record<Algorithm, AlgorithmInfo> = {
  FedAvg: {
    id: 'FedAvg',
    short: 'FedAvg',
    family: 'Baseline',
    changes:
      'Nothing extra — clients train locally, the server averages their weights, weighted by local dataset size.',
    whyUse:
      'It is the reference point. Simple, cheap, and a fair baseline for judging whether any added machinery is worth its cost.',
    cost: 'Lowest computational overhead of the five methods tested.',
    color: 'rgb(var(--paper))',
    shape: 'circle',
  },
  FedProx: {
    id: 'FedProx',
    short: 'FedProx',
    family: 'Drift control',
    changes:
      'Adds a proximal term to each client’s local objective that penalizes drifting too far from the global model.',
    whyUse:
      'Aims to keep heterogeneous clients from pulling the global model in conflicting directions during local training.',
    cost:
      'Extra proximal-term computation every local step.',
    color: 'rgb(var(--warn))',
    shape: 'triangle',
  },
  FedYogi: {
    id: 'FedYogi',
    short: 'FedYogi',
    family: 'Server optimization',
    changes:
      'Replaces simple averaging on the server with an adaptive optimizer (Yogi) applied to the aggregated update.',
    whyUse:
      'Adaptive server-side updates can stabilize and speed up convergence compared to plain averaging.',
    cost: 'Modest — the extra work happens once per round on the server, not once per client.',
    color: 'rgb(var(--signal))',
    shape: 'diamond',
  },
  qFedAvg: {
    id: 'qFedAvg',
    short: 'q-FedAvg',
    family: 'Fairness-oriented',
    changes:
      'Reweights the aggregation to favor clients with higher local loss, trading some average performance for more uniform performance.',
    whyUse:
      'Directly targets client equity — useful when a few struggling clients matter as much as the average.',
    cost: 'Low-to-moderate; the main cost is a small aggregation-side reweighting step. On FEMNIST it can stall at batch sizes other than the one it was tuned at.',
    color: 'rgb(var(--mist))',
    shape: 'square',
  },
  'Oort+Yogi': {
    id: 'Oort+Yogi',
    short: 'Oort+Yogi',
    family: 'Utility-aware selection',
    changes:
      'Selects clients by a utility score (informativeness × speed) each round, then applies Yogi on the server.',
    whyUse:
      'Aims to make every round count more by preferring clients that are both fast and informative.',
    cost:
      'Selection bookkeeping is cheap. FEMNIST only; Fed-ISIC2019 uses every client every round.',
    color: 'rgb(var(--azure))',
    shape: 'pentagram',
  },
};

export const ALGORITHM_ORDER: Algorithm[] = [
  'FedAvg',
  'FedProx',
  'FedYogi',
  'qFedAvg',
  'Oort+Yogi',
];
