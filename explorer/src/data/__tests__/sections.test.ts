import { describe, expect, it } from 'vitest';
import { SECTIONS, sectionNumber, sectionNumberingIssues } from '../sections';

describe('section numbering', () => {
  it('runs 00 to N with no skipped number', () => {
    expect(sectionNumberingIssues()).toEqual([]);
    expect(SECTIONS.map((s) => s.index)).toEqual(SECTIONS.map((_, i) => i));
  });
  it('detects a jump', () => {
    const jumped = SECTIONS.map((s) => (s.index >= 11 ? { ...s, index: 14 } : s));
    expect(sectionNumberingIssues(jumped)).not.toEqual([]);
  });
  it('derives each heading number from its position', () => {
    SECTIONS.forEach((s, i) => expect(sectionNumber(s.id)).toBe(i));
  });
});
