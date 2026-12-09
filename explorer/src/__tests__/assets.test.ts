import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));

describe('images and symbols', () => {
  it('ships the files PhotoSlot requests', () => {
    expect(existsSync(join(ROOT, 'public/images/datasets_panel.png'))).toBe(true);
  });
  it('ships no testbed hardware photo (the interactive cluster diagram replaces it)', () => {
    expect(existsSync(join(ROOT, 'public/images/testbed.jpg'))).toBe(false);
  });
  it('has no garbled symbol characters in source', () => {
    const bad = walk(join(ROOT, 'src')).filter((f) => /\.(ts|tsx|css)$/.test(f) && /\u00cf\u0084|\u00ce\u0084|\u00c3|\u00e2\u0080/.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
  it('writes the stable target as r*(τ)', () => {
    expect(readFileSync(join(ROOT, 'src/components/studio/DecideCards.tsx'), 'utf8')).toContain('r*(τ)');
  });
});
