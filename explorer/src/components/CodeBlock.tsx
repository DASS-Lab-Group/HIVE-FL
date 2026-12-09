import { useState } from 'react';

type Lang = 'python' | 'javascript' | 'pseudocode' | 'text';

const KEYWORDS: Record<Lang, string[]> = {
  python: ['def', 'return', 'for', 'in', 'if', 'else', 'elif', 'import', 'from', 'as', 'class', 'self', 'None', 'True', 'False', 'zip', 'sum', 'max', 'min', 'sorted', 'with', 'and', 'or', 'not'],
  javascript: ['function', 'return', 'for', 'if', 'else', 'const', 'let', 'var', 'new', 'of', 'in', 'true', 'false', 'null', 'undefined', 'class', 'throw'],
  pseudocode: ['for', 'each', 'in', 'if', 'else', 'repeat', 'return', 'initialise', 'server', 'with', 'probability', 'otherwise', 'select', 'sample', 'minimise', 'aggregate', 'round'],
  text: [],
};

const TOKEN = /(#[^\n]*|\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b\d+(?:\.\d+)?(?:e-?\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)/g;

function highlight(code: string, lang: Lang) {
  const keywords = new Set(KEYWORDS[lang]);
  const parts: React.ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of code.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    if (index > last) parts.push(code.slice(last, index));
    const [text, comment, string, number, word] = match;
    if (comment) parts.push(<span key={key++} className="text-fog italic">{text}</span>);
    else if (string) parts.push(<span key={key++} className="text-warn/90">{text}</span>);
    else if (number) parts.push(<span key={key++} className="text-agx">{text}</span>);
    else if (word && keywords.has(word)) parts.push(<span key={key++} className="text-signal">{text}</span>);
    else parts.push(text);
    last = index + text.length;
  }
  if (last < code.length) parts.push(code.slice(last));
  return parts;
}

/** Code is rendered as React text nodes only, so uploaded source can never inject markup. */
export default function CodeBlock({ code, lang, label }: { code: string; lang: Lang; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="relative rounded-lg border border-line bg-ink-900">
      <button
        type="button"
        onClick={() => void copy()}
        className="absolute right-2 top-2 rounded-md border border-line bg-ink-800 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-mist transition hover:border-fog hover:text-paper"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
      <pre
        tabIndex={0}
        aria-label={label}
        className="max-h-[26rem] overflow-auto p-4 pr-16 font-mono text-[11.5px] leading-relaxed text-paper/90"
      >
        <code>{highlight(code, lang)}</code>
      </pre>
    </div>
  );
}
