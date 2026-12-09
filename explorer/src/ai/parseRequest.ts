import type { AlgorithmId, BatchSize, DatasetId, DecidePriority, ModelId, StudioRequest } from '../types/hivefl';
import { W_MAX, W_MIN } from '../../shared/agentQuery.js';

/** Fields the chat can clear (the reader said "no floor", "drop the energy limit"). */
export type ClearKey = 'worstFloor' | 'energyLimitKj' | 'timeLimitMin' | 'model' | 'algorithm' | 'batch';
export interface ParsedIntent {
  patch: Partial<StudioRequest>;
  clear: ClearKey[];
  /** Human-readable list of what was understood, e.g. "τ = 55%". */
  understood: string[];
}

const num = (s: string) => Number(s.replace(/,/g, ''));
const NUM = String.raw`(\d+(?:[.,]\d+)?)`;

/** Rule-based intent parser. Always available, deterministic, and the only source the chat trusts for numbers. */
export function parseIntent(input: string): ParsedIntent {
  let t = ` ${input.replace(/[–—]/g, '-')} `;
  const patch: Partial<StudioRequest> = {};
  const clear: ClearKey[] = [];
  const understood: string[] = [];
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(t);
    if (m) t = t.slice(0, m.index) + ' '.repeat(m[0].length) + t.slice(m.index + m[0].length);
    return m;
  };

  // Clearing phrases first.
  if (take(/\b(?:no|without|drop|remove|ignore)\s+(?:the\s+|a\s+)?(?:worst[- ]?\w*\s+)?floor\b/i)) { clear.push('worstFloor'); understood.push('worst-client floor off'); }
  if (take(/\b(?:no|without|drop|remove|ignore)\s+(?:the\s+|an?\s+)?energy\s+(?:limit|cap|budget)\b/i)) { clear.push('energyLimitKj'); understood.push('energy limit off'); }
  if (take(/\b(?:no|without|drop|remove|ignore)\s+(?:the\s+|a\s+)?time\s+(?:limit|cap|budget)\b/i)) { clear.push('timeLimitMin'); understood.push('time limit off'); }

  // Dataset.
  if (/isic|skin|lesion|melanoma|hospital|dermat/i.test(t)) { patch.dataset = 'isic' as DatasetId; understood.push('dataset: Fed-ISIC2019'); }
  else if (/femnist|writer|handwrit|letters?\b|characters?\b/i.test(t)) { patch.dataset = 'femnist' as DatasetId; understood.push('dataset: FEMNIST'); }

  // Model, algorithm, batch size.
  const models: Array<[RegExp, ModelId, string]> = [
    [/deit/i, 'deit_tiny', 'DeiT-Tiny'], [/mobile\s*-?vit/i, 'mobilevit_xs', 'MobileViT-XS'],
    [/mobile\s*-?net(?:\s*-?v?2)?/i, 'mobilenetv2', 'MobileNetV2'], [/efficient\s*-?net/i, 'efficientnet_b0', 'EfficientNet-B0'],
  ];
  for (const [re, id, name] of models) if (re.test(t)) { patch.model = id; understood.push(`model: ${name}`); break; }
  const algos: Array<[RegExp, AlgorithmId, string]> = [
    [/\bq\s*-?\s*fed\s*-?avg\b/i, 'qfedavg', 'q-FedAvg'], [/fed\s*-?prox/i, 'fedprox', 'FedProx'], [/fed\s*-?yogi/i, 'fedyogi', 'FedYogi'],
    [/oort/i, 'oort_yogi', 'Oort+Yogi'], [/fed\s*-?avg/i, 'fedavg', 'FedAvg'],
  ];
  for (const [re, id, name] of algos) if (re.test(t)) { patch.algorithm = id; understood.push(`algorithm: ${name}`); break; }
  const b = take(/\bbatch(?:\s*size)?\s*(?:of|=|:)?\s*(16|32|64)\b/i) ?? take(/\b(16|32|64)\s*batch\b/i) ?? take(/\bB\s*=\s*(16|32|64)\b/);
  if (b) { patch.batch = Number(b[1]) as BatchSize; understood.push(`batch size: ${b[1]}`); }

  // Worst-client floor.
  const floor = take(new RegExp(String.raw`worst[- ]?(?:hospital|client|decile|site|10%)?[^\d%.;,]{0,30}?${NUM}\s*%?`, 'i'))
    ?? take(new RegExp(String.raw`${NUM}\s*%\s*(?:worst|floor|minimum for the worst)`, 'i'))
    ?? take(new RegExp(String.raw`floor[^\d%.;,]{0,20}${NUM}\s*%?`, 'i'));
  if (floor && !clear.includes('worstFloor')) { patch.worstFloor = num(floor[1]); understood.push(`worst-client floor: ${floor[1]}%`); }

  // Energy limit (kJ, J, Wh, kWh), time limit (minutes, hours, seconds).
  const en = take(new RegExp(String.raw`${NUM}\s*(kwh|wh|kj|kilojoules?|joules?|j)\b`, 'i'));
  if (en) {
    const v = num(en[1]); const u = en[2].toLowerCase();
    const kj = u === 'kwh' ? v * 3600 : u === 'wh' ? v * 3.6 : /^kj|kilo/.test(u) ? v : v / 1000;
    patch.energyLimitKj = Math.round(kj * 100) / 100; understood.push(`energy limit: ${patch.energyLimitKj} kJ`);
  }
  const tm = take(new RegExp(String.raw`${NUM}\s*(hours?|hrs?|h|minutes?|mins?|seconds?|secs?)\b`, 'i'));
  if (tm) {
    const v = num(tm[1]); const u = tm[2].toLowerCase();
    const min = u.startsWith('h') ? v * 60 : u.startsWith('s') ? v / 60 : v;
    patch.timeLimitMin = Math.round(min * 100) / 100; understood.push(`time limit: ${patch.timeLimitMin} min`);
  }

  // Consecutive rounds w, then target tau.
  const w = take(new RegExp(String.raw`(?:for|hold(?:s|ing)?|held|sustain(?:ed|s)?|stay(?:s|ing)?|w\s*=)\s*${NUM}\s*(?:consecutive\s*)?(?:rounds?)?`, 'i')) ?? take(new RegExp(String.raw`${NUM}\s*(?:consecutive\s*)?rounds?(?:\s*in a row)?`, 'i'));
  if (w && Number.isInteger(num(w[1])) && num(w[1]) >= W_MIN && num(w[1]) <= W_MAX) { patch.w = num(w[1]); understood.push(`w = ${w[1]} rounds`); }
  const tau = take(new RegExp(String.raw`(?:target|tau|τ|reach(?:es)?|hit|at least|accuracy(?:\s*of)?|≥|>=)[^\d%.;]{0,20}${NUM}\s*%?`, 'i')) ?? take(new RegExp(String.raw`${NUM}\s*%`, 'i'));
  if (tau && num(tau[1]) > 0 && num(tau[1]) <= 100) { patch.tau = num(tau[1]); understood.push(`τ = ${tau[1]}%`); }

  // Priority.
  const prio: Array<[RegExp, DecidePriority, string]> = [
    [/lowest energy|least energy|energy[- ]efficien|minimi[sz]e energy|save energy|greenest|cheapest/i, 'energy', 'lowest energy'],
    [/fastest|quickest|minimi[sz]e time|shortest time|least time|as fast/i, 'time', 'fastest'],
    [/fairest|fairness|equit|(?:best|highest|maximi[sz]e)\s+worst|protect(?:s|ing)? the worst/i, 'worstClient', 'highest worst-client accuracy'],
    [/highest accuracy|most accurate|best accuracy|maximi[sz]e accuracy|highest (?:stable|final) accuracy/i, 'accuracy', 'highest final accuracy'],
  ];
  for (const [re, id, name] of prio) if (re.test(input)) { patch.priority = id; understood.push(`priority: ${name}`); break; }

  return { patch, clear, understood };
}

/** Builds the next request from the current one; a dataset switch resets tau and limits unless the text set them. */
export function applyIntent(current: StudioRequest, intent: ParsedIntent, defaultTau: (d: DatasetId) => number): StudioRequest {
  const next: StudioRequest = { ...current, ...intent.patch };
  if (intent.patch.dataset && intent.patch.dataset !== current.dataset) {
    if (intent.patch.tau === undefined) next.tau = defaultTau(intent.patch.dataset);
    if (intent.patch.w === undefined) next.w = 5;
    if (intent.patch.worstFloor === undefined) next.worstFloor = undefined;
    if (intent.patch.energyLimitKj === undefined) next.energyLimitKj = undefined;
    if (intent.patch.timeLimitMin === undefined) next.timeLimitMin = undefined;
  }
  for (const k of intent.clear) (next as unknown as Record<string, unknown>)[k] = undefined;
  return next;
}
