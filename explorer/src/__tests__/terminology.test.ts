import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Patterns are assembled from fragments so this file never matches itself.
const j = (...p: string[]) => p.join('');
const PROHIBITED: Array<[string, RegExp]> = [
  ['Jain index', new RegExp(j('ja', 'in'), 'i')],
  ['Dirichlet alpha', new RegExp(j('dirich', 'let'), 'i')],
  ['SVHN', new RegExp(j('sv', 'hn'), 'i')],
  ['CIFAR-10', new RegExp(j('cif', 'ar'), 'i')],
  ['MobileNetV3-Small', new RegExp(j('mobilenet', '_?v3'), 'i')],
  ['300 rounds', new RegExp(j('300', '[ -]rounds?'), 'i')],
  ['RTX training role', new RegExp(j('rtx', '[^.\\n]{0,40}', 'train(s|ing)? (client|role)'), 'i')],
  ['star/P2P topology', new RegExp(j('(star[ -]topo|p', '2p|peer-to-', 'peer)'), 'i')],
  ['EMA', new RegExp(j('\\bE', 'MA\\b'))],
];

const ROOT = resolve(__dirname, '../..');
const SKIP = new Set(['node_modules', 'dist', '.tsbuild-node', 'package-lock.json']);
function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name) || name.endsWith('.png') || name.endsWith('.tsbuildinfo')) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out); else out.push(path);
  }
  return out;
}

describe('terminology audit', () => {
  const files = ['src', 'public', 'e2e'].flatMap((d) => walk(join(ROOT, d))).concat(join(ROOT, 'index.html'), join(ROOT, 'README.md'))
    .filter((f) => !f.endsWith('terminology.test.ts'));
  for (const [label, pattern] of PROHIBITED) {
    it(`contains no "${label}"`, () => {
      const hits = files.filter((f) => pattern.test(readFileSync(f, 'utf8'))).map((f) => relative(ROOT, f));
      expect(hits).toEqual([]);
    });
  }
});
