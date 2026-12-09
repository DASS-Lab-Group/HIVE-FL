import { describe, expect, it } from 'vitest';
import { applyIntent, parseIntent } from '../parseRequest';
import { INITIAL_REQUEST } from '@/state/studioStore';

describe('parseIntent', () => {
  it('reads the paper case study', () => {
    const { patch } = parseIntent('Fed-ISIC2019 with DeiT-Tiny, reach 55% balanced accuracy held for 5 rounds, worst hospital floor 45%, lowest energy');
    expect(patch).toMatchObject({ dataset: 'isic', model: 'deit_tiny', tau: 55, w: 5, worstFloor: 45, priority: 'energy' });
  });
  it('reads limits and units', () => {
    const { patch } = parseIntent('FEMNIST, under 30 kJ and 2 hours, q-FedAvg batch size 64');
    expect(patch).toMatchObject({ dataset: 'femnist', energyLimitKj: 30, timeLimitMin: 120, algorithm: 'qfedavg', batch: 64 });
  });
  it('clears limits', () => {
    const next = applyIntent(INITIAL_REQUEST, parseIntent('no floor'), () => 55);
    expect(next.worstFloor).toBeUndefined();
  });
});
