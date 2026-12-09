import { EXPLAIN_SYSTEM, PARSE_SYSTEM, QUERY_TOOL, explanationIsGrounded, intentToQuery, modelAcceptsSampling, validateQuery, type AgentQuery } from '../shared/agentQuery.js';
import { parseIntent } from '../src/ai/parseRequest.js';

/** Vercel serverless route /api/agent. The API key lives in the server environment only; the browser never sees it. */
interface Req { method?: string; headers: Record<string, string | string[] | undefined>; body?: unknown; socket?: { remoteAddress?: string } }
interface Res { status(code: number): Res; setHeader(name: string, value: string): Res; json(body: unknown): void }

const MODEL = process.env.AGENT_MODEL || 'claude-sonnet-5-5';
/** Claude 5.x models answer 400 to a temperature, so the parse and explain calls send it only when the model accepts it. */
const SAMPLING = modelAcceptsSampling(MODEL) ? { temperature: 0 } : {};
const MAX_TEXT_CHARS = 500;
const MAX_RESULT_CHARS = 8000;
const PARSE_MAX_TOKENS = 300;
const EXPLAIN_MAX_TOKENS = 220;
const TIMEOUT_MS = 8000;
const WINDOW_MS = 10 * 60 * 1000;
const PER_IP_LIMIT = 20;
const PER_INSTANCE_LIMIT = 400;

// Best-effort limiter: state is per warm instance. Use a shared store (for example Vercel KV) if you need a hard global limit.
const hits = new Map<string, number[]>();
let instanceHits: number[] = [];
function limited(ip: string, now: number): number {
  const mine = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  instanceHits = instanceHits.filter((t) => now - t < WINDOW_MS * 6);
  if (mine.length >= PER_IP_LIMIT) return Math.ceil((WINDOW_MS - (now - mine[0])) / 1000);
  if (instanceHits.length >= PER_INSTANCE_LIMIT) return 60;
  mine.push(now); instanceHits.push(now); hits.set(ip, mine);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return 0;
}

async function callModel(body: Record<string, unknown>): Promise<{ content?: Array<{ type: string; text?: string; input?: unknown }> } | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: MODEL, ...body }) });
    return res.ok ? await res.json() : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

async function parseWithModel(text: string): Promise<AgentQuery | null> {
  const out = await callModel({ max_tokens: PARSE_MAX_TOKENS, ...SAMPLING, system: PARSE_SYSTEM, tools: [QUERY_TOOL], tool_choice: { type: 'tool', name: QUERY_TOOL.name }, messages: [{ role: 'user', content: text }] });
  const block = out?.content?.find((b) => b.type === 'tool_use');
  if (!block) return null;
  const checked = validateQuery(block.input, text);
  return 'query' in checked ? checked.query : null;
}

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ llm: Boolean(process.env.ANTHROPIC_API_KEY) });
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'method not allowed' }); }

  const fwd = req.headers['x-forwarded-for'];
  const ip = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
  const wait = limited(ip, Date.now());
  if (wait > 0) { res.setHeader('Retry-After', String(wait)); return res.status(429).json({ error: 'rate limited', retryAfterS: wait }); }

  const body = (typeof req.body === 'string' ? safeJson(req.body) : req.body) as { mode?: string; text?: unknown; result?: unknown } | null;
  if (!body || typeof body !== 'object') return res.status(400).json({ error: 'bad json' });

  if (body.mode === 'explain') {
    const resultJson = JSON.stringify(body.result ?? null);
    if (resultJson.length > MAX_RESULT_CHARS) return res.status(413).json({ error: 'result too large' });
    const out = await callModel({ max_tokens: EXPLAIN_MAX_TOKENS, ...SAMPLING, system: EXPLAIN_SYSTEM, messages: [{ role: 'user', content: resultJson }] });
    const text = out?.content?.filter((b) => b.type === 'text').map((b) => b.text ?? '').join(' ').trim();
    // Reject any explanation that states a number the measured result does not contain.
    if (!text || !explanationIsGrounded(text, resultJson)) return res.status(200).json({ ok: false, source: 'none' });
    return res.status(200).json({ ok: true, source: 'llm', text });
  }

  if (typeof body.text !== 'string' || !body.text.trim()) return res.status(400).json({ error: 'text required' });
  if (body.text.length > MAX_TEXT_CHARS) return res.status(413).json({ error: `text over ${MAX_TEXT_CHARS} characters` });
  const text = body.text.trim();
  const viaModel = await parseWithModel(text);
  if (viaModel) return res.status(200).json({ ok: true, source: 'llm', query: viaModel });
  // Any failure (no key, timeout, bad JSON, failed validation) falls back to the rule-based parser.
  return res.status(200).json({ ok: true, source: 'rules', query: intentToQuery(parseIntent(text)) });
}

function safeJson(s: string): unknown { try { return JSON.parse(s); } catch { return null; } }
