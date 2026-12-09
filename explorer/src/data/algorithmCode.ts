import type { Algorithm } from '@/types';

/**
 * Reference pseudocode and Python sketches for the five methods compared in the study.
 * These follow the published algorithms. They are teaching sketches, not the benchmark's
 * own training code, so hyper-parameter defaults and engineering details can differ.
 */
export interface AlgorithmCodeEntry {
  pseudocode: string;
  python: string;
  /** What to read next. */
  reference: string;
  /** Where in the round the method acts. */
  stage: 'Client objective' | 'Server aggregation' | 'Server optimizer' | 'Client selection + server optimizer';
}

export const ALGORITHM_CODE: Record<Algorithm, AlgorithmCodeEntry> = {
  FedAvg: {
    stage: 'Server aggregation',
    reference: 'McMahan et al., "Communication-Efficient Learning of Deep Networks from Decentralized Data", AISTATS 2017.',
    pseudocode: `# FedAvg
server:
  initialise w
  for round t = 1..T:
    S_t <- sample m clients
    for each client k in S_t (in parallel):
      w_k <- ClientUpdate(k, w)
    n   <- sum of n_k over S_t
    w   <- sum over k in S_t of (n_k / n) * w_k      # size-weighted mean

ClientUpdate(k, w):
  repeat E local epochs:
    for each mini-batch b of size B:
      w <- w - eta * grad loss(w; b)
  return w`,
    python: `import numpy as np

def aggregate_fedavg(client_weights, client_sizes):
    """Size-weighted mean of the clients' model weights."""
    total = float(sum(client_sizes))
    return sum((n / total) * w for w, n in zip(client_weights, client_sizes))`,
  },
  FedProx: {
    stage: 'Client objective',
    reference: 'Li et al., "Federated Optimization in Heterogeneous Networks", MLSys 2020.',
    pseudocode: `# FedProx: the server step is identical to FedAvg.
# Only the client's local objective changes.
ClientUpdate(k, w_t):
  w <- w_t
  minimise  h_k(w; w_t) = F_k(w) + (mu / 2) * ||w - w_t||^2
  repeat E local epochs:
    for each mini-batch b:
      w <- w - eta * ( grad loss(w; b) + mu * (w - w_t) )
  return w

server:
  w <- sum over k of (n_k / n) * w_k            # same as FedAvg`,
    python: `import torch

def fedprox_local_step(model, global_params, batch, loss_fn, optimizer, mu=0.01):
    """One local step. The proximal term pulls the model back toward the global weights."""
    optimizer.zero_grad()
    loss = loss_fn(model(batch.x), batch.y)
    prox = sum(((p - g.detach()) ** 2).sum() for p, g in zip(model.parameters(), global_params))
    (loss + 0.5 * mu * prox).backward()
    optimizer.step()`,
  },
  FedYogi: {
    stage: 'Server optimizer',
    reference: 'Reddi et al., "Adaptive Federated Optimization", ICLR 2021.',
    pseudocode: `# FedYogi: clients train as in FedAvg; the server treats the averaged
# change as a gradient and applies the Yogi adaptive optimizer.
server (round t):
  delta <- sum over k of (n_k / n) * (w_k - w_t)   # pseudo-gradient
  m     <- beta1 * m + (1 - beta1) * delta
  v     <- v - (1 - beta2) * delta^2 * sign(v - delta^2)
  w     <- w_t + eta_s * m / (sqrt(v) + tau)`,
    python: `import numpy as np

class FedYogi:
    def __init__(self, lr=0.01, beta1=0.9, beta2=0.99, tau=1e-3, v0=1e-6):
        self.lr, self.b1, self.b2, self.tau = lr, beta1, beta2, tau
        self.m = None
        self.v = None
        self.v0 = v0

    def step(self, w_global, client_weights, client_sizes):
        total = float(sum(client_sizes))
        delta = sum((n / total) * (w - w_global) for w, n in zip(client_weights, client_sizes))
        if self.m is None:
            self.m = np.zeros_like(delta)
            self.v = np.full_like(delta, self.v0)
        self.m = self.b1 * self.m + (1 - self.b1) * delta
        d2 = delta ** 2
        self.v = self.v - (1 - self.b2) * d2 * np.sign(self.v - d2)
        return w_global + self.lr * self.m / (np.sqrt(self.v) + self.tau)`,
  },
  qFedAvg: {
    stage: 'Server aggregation',
    reference: 'Li et al., "Fair Resource Allocation in Federated Learning" (q-FFL), ICLR 2020.',
    pseudocode: `# q-FedAvg: clients with higher loss get more weight (q >= 0).
# q = 0 recovers an unweighted update; larger q pushes toward uniform performance.
server (round t), for each selected client k:
  F_k   <- loss of w_t on client k's data (before local training)
  w_k   <- ClientUpdate(k, w_t)
  dw_k  <- L * (w_t - w_k)
  D_k   <- F_k^q * dw_k
  h_k   <- q * F_k^(q-1) * ||dw_k||^2 + L * F_k^q
w_{t+1} <- w_t - (sum_k D_k) / (sum_k h_k)`,
    python: `import numpy as np

def aggregate_qfedavg(w_global, client_weights, client_losses, q=1.0, lipschitz=1.0):
    deltas, hs = [], []
    for w_k, loss in zip(client_weights, client_losses):
        loss = max(float(loss), 1e-10)
        dw = lipschitz * (w_global - w_k)
        deltas.append((loss ** q) * dw)
        hs.append(q * loss ** (q - 1) * float(np.sum(dw ** 2)) + lipschitz * loss ** q)
    return w_global - sum(deltas) / sum(hs)`,
  },
  'Oort+Yogi': {
    stage: 'Client selection + server optimizer',
    reference: 'Lai et al., "Oort: Efficient Federated Learning via Guided Participant Selection", OSDI 2021; plus Yogi from Reddi et al., 2021.',
    pseudocode: `# Oort+Yogi: choose clients by utility, then aggregate with Yogi (see FedYogi).
utility(i) = |B_i| * sqrt( (1/|B_i|) * sum_{k in B_i} loss_k^2 )       # statistical utility
             * (T / t_i)^( 1[T < t_i] * alpha )                          # penalty if slower than target T

select clients (round t):
  with probability epsilon: explore unexplored clients (prefer fast ones)
  otherwise: exploit, i.e. sample m clients from the highest-utility candidates

aggregate: delta <- weighted mean of (w_k - w_t); apply the Yogi update.`,
    python: `import math, random

def oort_utility(num_samples, sum_sq_loss, duration, preferred_duration, alpha=2.0):
    stat = num_samples * math.sqrt(sum_sq_loss / num_samples)
    penalty = (preferred_duration / duration) ** alpha if duration > preferred_duration else 1.0
    return stat * penalty

def select_clients(utilities, m, epsilon=0.1, rng=random):
    ranked = sorted(utilities, key=utilities.get, reverse=True)
    explore = int(round(epsilon * m))
    chosen = ranked[: m - explore]
    rest = [c for c in utilities if c not in chosen]
    return chosen + rng.sample(rest, min(explore, len(rest)))`,
  },
};

/** Starter template shown in the custom aggregation uploader. */
export const CUSTOM_AGGREGATION_TEMPLATE = `// Define aggregate(ctx). It runs once per round in an isolated, offline sandbox.
//
// ctx = {
//   round:          1-based round number
//   globalWeights:  number[]    the current global model
//   clientWeights:  number[][]  each client's weights after local training
//   clientSizes:    number[]    each client's number of samples
//   clientLosses:   number[]    each client's loss at the global model, before training
//   state:          any         whatever you returned as "state" last round (undefined at round 1)
// }
//
// Return the new global weights, or { weights, state }.

function aggregate(ctx) {
  // Example: coordinate-wise median (robust to a few outlier clients).
  const d = ctx.globalWeights.length;
  const weights = new Array(d);
  for (let j = 0; j < d; j++) {
    const column = ctx.clientWeights.map((w) => w[j]).sort((a, b) => a - b);
    const mid = column.length >> 1;
    weights[j] = column.length % 2 ? column[mid] : (column[mid - 1] + column[mid]) / 2;
  }
  return { weights, state: ctx.state };
}
`;
