import type { ParsedIntent, ClearKey } from '../src/ai/parseRequest';

/** Structured query the agent produces. Shared by the serverless route and the browser; no secrets, no I/O. */
export const DATASET_IDS = ['femnist', 'isic'] as const;
export const MODEL_IDS = ['deit_tiny', 'mobilevit_xs', 'mobilenetv2', 'efficientnet_b0'] as const;
export const ALGORITHM_IDS = ['fedavg', 'fedprox', 'fedyogi', 'qfedavg', 'oort_yogi'] as const;
export const BATCH_IDS = [16, 32, 64] as const;
export const PRIORITY_IDS = ['time', 'energy', 'accuracy', 'worstClient'] as const;
/** Consecutive-rounds window w: the Configure slider's domain, so the agent can never set a value the slider cannot show. */
export const W_MIN = 1;
export const W_MAX = 30;

/** Claude 5.x models reject temperature, top_p and top_k with a 400; send them only to models that accept them. */
export const modelAcceptsSampling = (model: string) => !/^claude-(?:[a-z]+-)*[5-9](?:-\d+)?$/.test(model);

export interface AgentQuery {
  dataset?: (typeof DATASET_IDS)[number];
  models?: Array<(typeof MODEL_IDS)[number]>;
  algorithms?: Array<(typeof ALGORITHM_IDS)[number]>;
  batches?: number[];
  tau?: number; w?: number; time_max_min?: number; energy_max_kj?: number; worst_floor?: number;
  priority?: (typeof PRIORITY_IDS)[number];
  /** A question for the reader when the request is ambiguous; nothing is applied then. */
  clarify?: string;
}

const num = (description: string) => ({ type: ['number', 'null'], description });
/** Tool definition bound to the structured query schema (Anthropic tool-calling format). */
export const QUERY_TOOL = {
  name: 'set_query',
  description: 'Record the reader\'s constraints exactly as stated. Use null for anything not stated. Never guess a number.',
  input_schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      dataset: { type: ['string', 'null'], enum: [...DATASET_IDS, null], description: 'femnist (cross-device) or isic (Fed-ISIC2019, cross-silo).' },
      models: { type: 'array', items: { type: 'string', enum: [...MODEL_IDS] }, description: 'Models named by the reader.' },
      algorithms: { type: 'array', items: { type: 'string', enum: [...ALGORITHM_IDS] }, description: 'Algorithms named by the reader.' },
      batches: { type: 'array', items: { type: 'integer', enum: [...BATCH_IDS] }, description: 'Batch sizes named by the reader.' },
      tau: num('Accuracy target in percent, as stated.'),
      w: num('Consecutive rounds the target must hold, as stated.'),
      time_max_min: num('Time limit in minutes.'),
      energy_max_kj: num('Cluster energy limit in kJ.'),
      worst_floor: num('Floor for the worst hospital (isic) or worst decile (femnist), in percent.'),
      priority: { type: ['string', 'null'], enum: [...PRIORITY_IDS, null], description: 'time = fastest, energy = lowest energy, accuracy = highest final accuracy, worstClient = highest worst-client accuracy.' },
      clarify: { type: ['string', 'null'], description: 'One short question if the request is ambiguous or contradictory.' },
    },
    required: [],
  },
} as const;

export const PARSE_SYSTEM = 'You convert one request about a federated-learning design space into a structured query by calling set_query. Use only values the reader states; never invent or estimate numbers; leave unstated fields null; ask via clarify when ambiguous. Do not answer the request.';
export const EXPLAIN_SYSTEM = 'You explain a ranked result in at most three short sentences. The JSON in the user message is the only source: state only values that appear in it, copy them as written, never estimate, round, convert or add numbers, and never claim anything the JSON does not show. If the JSON has a conflict, name the conflicting constraints.';

const numbersIn = (s: string): number[] => (s.replace(/,/g, '').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)) + 1e-9;
/** A number the model returned must be stated in the reader's text, in the same unit or a plain conversion. */
const stated = (text: string, v: number, scales: number[]) => numbersIn(text).some((n) => scales.some((k) => near(n * k, v)));
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const pick = <T extends readonly (string | number)[]>(allowed: T, v: unknown): Array<T[number]> => (Array.isArray(v) ? v.filter((x): x is T[number] => allowed.includes(x as T[number])) : []);

/** Strict validation of the model's tool input. Returns a cleaned query, or an error so the caller can fall back to the rule-based parser. */
export function validateQuery(raw: unknown, userText: string): { query: AgentQuery } | { error: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { error: 'not an object' };
  const r = raw as Record<string, unknown>;
  const q: AgentQuery = {};
  if (typeof r.dataset === 'string' && (DATASET_IDS as readonly string[]).includes(r.dataset)) q.dataset = r.dataset as AgentQuery['dataset'];
  const models = pick(MODEL_IDS, r.models); if (models.length) q.models = [...new Set(models)];
  const algorithms = pick(ALGORITHM_IDS, r.algorithms); if (algorithms.length) q.algorithms = [...new Set(algorithms)];
  const batches = pick(BATCH_IDS, r.batches); if (batches.length) q.batches = [...new Set(batches)];
  if (finite(r.tau) && r.tau > 0 && r.tau <= 100 && stated(userText, r.tau, [1])) q.tau = r.tau;
  if (finite(r.w) && Number.isInteger(r.w) && r.w >= W_MIN && r.w <= W_MAX && stated(userText, r.w, [1])) q.w = r.w;
  if (finite(r.worst_floor) && r.worst_floor >= 0 && r.worst_floor <= 100 && stated(userText, r.worst_floor, [1])) q.worst_floor = r.worst_floor;
  if (finite(r.energy_max_kj) && r.energy_max_kj > 0 && r.energy_max_kj <= 100000 && stated(userText, r.energy_max_kj, [1, 0.001, 3.6, 3600])) q.energy_max_kj = r.energy_max_kj;
  if (finite(r.time_max_min) && r.time_max_min > 0 && r.time_max_min <= 10000 && stated(userText, r.time_max_min, [1, 60, 1 / 60])) q.time_max_min = r.time_max_min;
  if (typeof r.priority === 'string' && (PRIORITY_IDS as readonly string[]).includes(r.priority)) q.priority = r.priority as AgentQuery['priority'];
  if (typeof r.clarify === 'string' && r.clarify.trim()) q.clarify = r.clarify.trim().slice(0, 240);
  return Object.keys(q).length ? { query: q } : { error: 'empty query' };
}

/** Query to the Studio patch the browser applies (single model, algorithm or batch only; several mean "all"). */
export function queryToIntent(q: AgentQuery): ParsedIntent {
  const patch: ParsedIntent['patch'] = {}; const clear: ClearKey[] = []; const understood: string[] = [];
  if (q.dataset) { patch.dataset = q.dataset; understood.push(`dataset: ${q.dataset === 'isic' ? 'Fed-ISIC2019' : 'FEMNIST'}`); }
  const one = <K extends 'model' | 'algorithm' | 'batch'>(key: K, list: unknown[] | undefined, label: string) => {
    if (!list || list.length === 0) return;
    if (list.length === 1) { (patch as Record<string, unknown>)[key] = list[0]; understood.push(`${label}: ${String(list[0])}`); }
    else { clear.push(key); understood.push(`${label}s: ${list.join(', ')} (showing all)`); }
  };
  one('model', q.models, 'model'); one('algorithm', q.algorithms, 'algorithm'); one('batch', q.batches, 'batch size');
  if (q.tau !== undefined) { patch.tau = q.tau; understood.push(`τ = ${q.tau}%`); }
  if (q.w !== undefined) { patch.w = q.w; understood.push(`w = ${q.w} rounds`); }
  if (q.time_max_min !== undefined) { patch.timeLimitMin = q.time_max_min; understood.push(`time limit: ${q.time_max_min} min`); }
  if (q.energy_max_kj !== undefined) { patch.energyLimitKj = q.energy_max_kj; understood.push(`energy limit: ${q.energy_max_kj} kJ`); }
  if (q.worst_floor !== undefined) { patch.worstFloor = q.worst_floor; understood.push(`worst-client floor: ${q.worst_floor}%`); }
  if (q.priority) { patch.priority = q.priority; understood.push(`priority: ${q.priority}`); }
  return { patch, clear, understood };
}

/** Rule-based intent to the same structured query, so the route answers in one shape whatever parsed it. */
export function intentToQuery(i: ParsedIntent): AgentQuery {
  const p = i.patch; const q: AgentQuery = {};
  if (p.dataset) q.dataset = p.dataset; if (p.model) q.models = [p.model]; if (p.algorithm) q.algorithms = [p.algorithm]; if (p.batch) q.batches = [p.batch];
  if (p.tau !== undefined) q.tau = p.tau; if (p.w !== undefined) q.w = p.w; if (p.timeLimitMin !== undefined) q.time_max_min = p.timeLimitMin;
  if (p.energyLimitKj !== undefined) q.energy_max_kj = p.energyLimitKj; if (p.worstFloor !== undefined) q.worst_floor = p.worstFloor; if (p.priority) q.priority = p.priority;
  return q;
}

/** True when every number in the explanation also appears in the result JSON (as written, or rounded to the same decimals). */
export function explanationIsGrounded(text: string, resultJson: string): boolean {
  const have = numbersIn(resultJson);
  const decimals = (s: string) => (s.split('.')[1] ?? '').length;
  const tokens = text.replace(/,/g, '').match(/\d+(?:\.\d+)?/g) ?? [];
  return tokens.every((t) => { const v = Number(t); const d = decimals(t); return have.some((n) => near(n, v) || Math.abs(Number(n.toFixed(d)) - v) < 1e-9); });
}
