import { describe, expect, it } from 'vitest';
import { explanationIsGrounded, intentToQuery, queryToIntent, validateQuery } from '../../../shared/agentQuery';
import { parseIntent } from '../parseRequest';

const TEXT = 'Fed-ISIC2019, DeiT-Tiny, 55% for 5 rounds, worst hospital floor 45%, lowest energy';
describe('agent query validation', () => {
  it('keeps stated numbers and drops invented ones', () => {
    const r = validateQuery({ dataset: 'isic', models: ['deit_tiny'], tau: 55, w: 5, worst_floor: 45, energy_max_kj: 30, priority: 'energy' }, TEXT);
    expect(r).toEqual({ query: { dataset: 'isic', models: ['deit_tiny'], tau: 55, w: 5, worst_floor: 45, priority: 'energy' } });
  });
  it('accepts unit conversions the reader wrote', () => {
    expect(validateQuery({ energy_max_kj: 30, time_max_min: 120 }, 'under 30000 J and 2 hours')).toEqual({ query: { energy_max_kj: 30, time_max_min: 120 } });
  });
  it('rejects non-objects, bad enums and empty queries', () => {
    expect('error' in validateQuery('x', TEXT)).toBe(true);
    expect('error' in validateQuery({ dataset: 'unknown_ds', models: ['resnet'] }, TEXT)).toBe(true);
  });
  it('round-trips the rule-based parser through the same schema', () => {
    const q = intentToQuery(parseIntent(TEXT));
    expect(q).toMatchObject({ dataset: 'isic', models: ['deit_tiny'], tau: 55, w: 5, worst_floor: 45, priority: 'energy' });
    expect(queryToIntent(q).patch).toMatchObject({ dataset: 'isic', model: 'deit_tiny', tau: 55, worstFloor: 45 });
  });
});

describe('explanation grounding', () => {
  const json = JSON.stringify({ top: { energy_kj: { mean: 58.6, sd: 0.9 }, batch_size: 64 }, seeds: 3 });
  it('accepts values present in the result', () => { expect(explanationIsGrounded('It needs 58.6 kJ at batch size 64 across 3 seeds.', json)).toBe(true); });
  it('rejects an invented number', () => { expect(explanationIsGrounded('It saves 40% energy.', json)).toBe(false); });
});
