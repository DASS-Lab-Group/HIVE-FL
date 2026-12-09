import type { AggregationContext, Aggregator } from '@/utils/aggregationSim';

/**
 * Runs reader-supplied JavaScript with no network, no storage and no access to this page.
 *
 *  - The code runs inside a Web Worker that lives inside a sandboxed iframe (sandbox="allow-scripts",
 *    no allow-same-origin): an opaque origin, so no cookies, localStorage or DOM access to the site.
 *  - The iframe document carries its own Content-Security-Policy meta tag. It blocks fetch, XHR,
 *    WebSocket, images and frames, and workers inherit it, so uploaded code cannot send data anywhere.
 *  - Each call has a time limit; on timeout the whole iframe (and its worker) is destroyed.
 *
 * It is a best-effort browser sandbox for your own code, not a hardened multi-tenant jail:
 * do not paste code you do not trust with data that you cannot afford to lose from this tab.
 */

export const CALL_TIMEOUT_MS = 4000;
export const MAX_CODE_BYTES = 100 * 1024;

const WORKER_SOURCE = `
// Defence in depth: the iframe's CSP already blocks these, and they are removed before user code runs.
for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'Worker', 'SharedWorker', 'indexedDB', 'caches', 'BroadcastChannel']) {
  try { delete self[name]; } catch (error) {}
  try { self[name] = undefined; } catch (error) {}
}
let userFn;
let initError;
self.onmessage = (event) => {
  const msg = event.data;
  if (msg.type === 'init') {
    try {
      userFn = new Function('"use strict";\\n' + msg.code + '\\n;return typeof aggregate === "function" ? aggregate : undefined;')();
      if (!userFn) initError = 'Define a function named aggregate(ctx).';
    } catch (error) { initError = String(error && error.message || error); }
    self.postMessage({ type: 'ready', error: initError });
    return;
  }
  if (msg.type === 'call') {
    try {
      const out = userFn(msg.ctx);
      self.postMessage({ type: 'result', id: msg.id, out: Array.isArray(out) ? { weights: out } : out });
    } catch (error) {
      self.postMessage({ type: 'result', id: msg.id, error: String(error && error.message || error) });
    }
  }
};`;

export const IFRAME_DOCUMENT = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:">
</head><body><script>
const workerSource = ${JSON.stringify(WORKER_SOURCE)};
let worker;
window.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'init') {
    try {
      worker = new Worker(URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' })));
      worker.onmessage = (e) => parent.postMessage(e.data, '*');
      worker.onerror = (e) => parent.postMessage({ type: 'ready', error: String(e.message || 'Worker failed to start') }, '*');
      worker.postMessage(msg);
    } catch (error) { parent.postMessage({ type: 'ready', error: String(error && error.message || error) }, '*'); }
  } else if (msg.type === 'call' && worker) {
    worker.postMessage(msg);
  }
});
parent.postMessage({ type: 'loaded' }, '*');
<\/script></body></html>`;

export interface SandboxHandle {
  aggregate: Aggregator;
  dispose: () => void;
}

export function createAggregationSandbox(code: string): Promise<SandboxHandle> {
  if (new Blob([code]).size > MAX_CODE_BYTES) {
    return Promise.reject(new Error(`Code is larger than ${MAX_CODE_BYTES / 1024} KB.`));
  }
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.setAttribute('data-testid', 'aggregation-sandbox');
    iframe.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
    iframe.srcdoc = IFRAME_DOCUMENT;

    const pending = new Map<number, { resolve: (value: { weights: number[]; state?: unknown }) => void; reject: (error: Error) => void; timer: number }>();
    let nextId = 1;
    let disposed = false;
    let ready = false;

    const dispose = () => {
      if (disposed) return;
      disposed = true;
      window.removeEventListener('message', onMessage);
      pending.forEach((entry) => { window.clearTimeout(entry.timer); entry.reject(new Error('Sandbox closed.')); });
      pending.clear();
      iframe.remove();
    };

    const startTimer = window.setTimeout(() => {
      if (!ready) { dispose(); reject(new Error('The sandbox did not start.')); }
    }, CALL_TIMEOUT_MS * 2);

    function onMessage(event: MessageEvent) {
      if (event.source !== iframe.contentWindow) return;
      const msg = event.data as { type?: string; id?: number; error?: string; out?: { weights: number[]; state?: unknown } };
      if (msg?.type === 'loaded') {
        iframe.contentWindow?.postMessage({ type: 'init', code }, '*');
      } else if (msg?.type === 'ready') {
        ready = true;
        window.clearTimeout(startTimer);
        if (msg.error) { dispose(); reject(new Error(msg.error)); return; }
        resolve({ aggregate, dispose });
      } else if (msg?.type === 'result' && typeof msg.id === 'number') {
        const entry = pending.get(msg.id);
        if (!entry) return;
        pending.delete(msg.id);
        window.clearTimeout(entry.timer);
        if (msg.error) entry.reject(new Error(msg.error));
        else entry.resolve(msg.out as { weights: number[]; state?: unknown });
      }
    }

    function aggregate(ctx: AggregationContext) {
      return new Promise<{ weights: number[]; state?: unknown }>((resolveCall, rejectCall) => {
        if (disposed) { rejectCall(new Error('Sandbox closed.')); return; }
        const id = nextId++;
        const timer = window.setTimeout(() => {
          pending.delete(id);
          dispose();
          rejectCall(new Error(`aggregate did not finish within ${CALL_TIMEOUT_MS / 1000} s (possible infinite loop), so the sandbox was stopped.`));
        }, CALL_TIMEOUT_MS);
        pending.set(id, { resolve: resolveCall, reject: rejectCall, timer });
        iframe.contentWindow?.postMessage({ type: 'call', id, ctx }, '*');
      });
    }

    window.addEventListener('message', onMessage);
    document.body.appendChild(iframe);
  });
}
