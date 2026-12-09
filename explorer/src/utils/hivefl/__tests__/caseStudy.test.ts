import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { HiveflPayload } from '@/types/hivefl';
import { CASE_STUDY_BASE, verifyCaseStudy } from '../caseStudy';
import { decide } from '../engine';

const payload = JSON.parse(readFileSync(new URL('../../../../public/data/hivefl-results.json', import.meta.url), 'utf8')) as HiveflPayload;

describe('Fed-ISIC2019 / DeiT-Tiny case study', () => {
  it('recommends FedAvg B=64 with no floor', () => {
    const top = decide(payload, CASE_STUDY_BASE).top;
    expect(top?.config.algorithm).toBe('fedavg');
    expect(top?.config.batch).toBe(64);
  });
  it('with a 45% floor recommends q-FedAvg B=64 (58.6 kJ) and ties q-FedAvg B=32', () => {
    const r = decide(payload, { ...CASE_STUDY_BASE, worstFloor: 45 });
    expect(r.top?.energyKj?.mean.toFixed(1)).toBe('58.6');
    expect(r.tied.map((e) => `${e.config.algorithm}|${e.config.batch}`)).toEqual(['qfedavg|32']);
  });
  it('moves the top pick to q-FedAvg B=64 when a 45% floor is added', () => {
    const top = decide(payload, { ...CASE_STUDY_BASE, worstFloor: 45 }).top;
    expect(top?.config.algorithm).toBe('qfedavg');
    expect(top?.config.batch).toBe(64);
  });
  it('leaves the feasible set empty with a 30 kJ limit', () => {
    const result = decide(payload, { ...CASE_STUDY_BASE, worstFloor: 45, energyLimitKj: 30 });
    expect(result.feasible).toHaveLength(0);
    expect(result.conflict).toMatch(/energy limit/);
  });
  it('reports every check as passing', () => {
    const report = verifyCaseStudy(payload);
    expect(report.checks.map((c) => c.status)).toEqual(['pass', 'pass', 'pass']);
    expect(report.status).toBe('pass');
  });
  it('reports a mismatch when the results change', () => {
    const broken = { ...payload, configurations: payload.configurations.filter((c) => !(c.dataset === 'isic' && c.algorithm === 'qfedavg')) };
    expect(verifyCaseStudy(broken).status).toBe('fail');
  });
});
