import { queryToIntent, type AgentQuery } from '../../shared/agentQuery';
import type { ParsedIntent } from './parseRequest';

/** Browser client for /api/agent. The key stays on the server; every failure returns null so the caller uses the rule-based parser. */
const ROUTE = '/api/agent';
let status: Promise<boolean> | undefined;

export function agentIsLive(): Promise<boolean> {
  status ??= fetch(ROUTE).then((r) => (r.ok ? r.json() : { llm: false })).then((j: { llm?: boolean }) => j.llm === true).catch(() => false);
  return status;
}

async function post<T>(body: unknown): Promise<T | null> {
  try {
    const res = await fetch(ROUTE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch { return null; }
}

export interface ParsedByAgent { intent: ParsedIntent; source: 'llm' | 'rules'; clarify?: string }
export async function agentParse(text: string): Promise<ParsedByAgent | null> {
  const r = await post<{ ok?: boolean; source?: 'llm' | 'rules'; query?: AgentQuery }>({ mode: 'parse', text });
  if (!r?.ok || !r.query || !r.source) return null;
  return { intent: queryToIntent(r.query), source: r.source, clarify: r.query.clarify };
}

/** Explanation written by the model from the ranked result JSON only; null if the server rejected it as ungrounded. */
export async function agentExplain(result: unknown): Promise<string | null> {
  const r = await post<{ ok?: boolean; text?: string }>({ mode: 'explain', result });
  return r?.ok && r.text ? r.text : null;
}
