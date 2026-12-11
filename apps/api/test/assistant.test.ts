import { describe, expect, it } from 'vitest';
import { deidentify } from '../src/assistant.ts';
import { evaluateVisit } from '../src/evaluate.ts';
import { visitDataSchema } from '../src/schemas.ts';

describe('AI assistant payload', () => {
  it('sends structured findings only: no free text, exact age or identifiers', () => {
    const data = visitDataSchema.parse({
      complaint: 'Mrs Jane Secret-Name, 12 Private Road, spins in bed',
      notes: 'Daughter Anna Secret-Name called',
      history: { course: 'recurrent', dur: 'seconds', trig: ['lying'] },
      age: 63,
      redFlags: ['New double vision'],
      positional: { performed: ['dhR'], dhR: { dir: 'upT', tor: 'R', lat: 'yes', dur: 'lt60' } },
    });
    const payload = JSON.stringify(deidentify(data, evaluateVisit(data)));
    expect(payload).not.toMatch(/Secret|Jane|Anna|Private Road/);
    expect(payload).not.toContain('63');
    expect(payload).toContain('60–69');
    expect(payload).toContain('upT');
    expect(payload).toContain('BPPV');
  });
});

describe('history validation', () => {
  it('rejects unknown history fields and answer ids', () => {
    expect(visitDataSchema.safeParse({ history: { occupation: 'x' } }).success).toBe(false);
    expect(visitDataSchema.safeParse({ history: { dur: 'forever' } }).success).toBe(false);
    expect(visitDataSchema.safeParse({ history: { dur: 'seconds', trig: ['lying', 'lookUp'] } }).success).toBe(true);
  });
});

describe('test results in the evaluation', () => {
  it('feeds audiology into the differential and imaging into the safety screen', () => {
    const data = visitDataSchema.parse({
      history: { course: 'recurrent', dur: 'min20to12h', ear: ['hl', 'fullness'], hearSide: 'L', hearPat: 'fluct' },
      tests: {
        audiogram: { L: { ac: { 250: 55, 500: 50, 1000: 35, 2000: 20, 4000: 15 } }, R: { ac: { 250: 10, 500: 10, 1000: 10, 2000: 10, 4000: 10 } } },
        imaging: { done: ['cspine'], find: ['cspondylosis'], date: '2026-01-02' },
      },
      age: 50,
      positional: { performed: ['dhR', 'dhL'], dhR: { dir: 'upT', tor: 'R', lat: 'yes', dur: 'lt60' }, dhL: { dir: 'none' } },
    });
    const e = evaluateVisit(data);
    const md = e.history.differential.find((c) => c.id === 'md');
    expect(md?.pro).toContain('Test: audiogram meets the criterion');
    expect(e.alerts.join(' ')).toMatch(/Imaging adds neck precautions/);
    // neck precaution: no Epley; Semont instead
    expect(e.bppv.plans[0]?.plan.primary?.key).toBe('semont');
    const payload = JSON.stringify(deidentify(data, e));
    expect(payload).not.toContain('2026-01-02');
    expect(payload).toContain("Ménière's audiometric criterion".slice(0, 5));
  });
  it('withholds treatment plans when imaging shows a vascular red flag', () => {
    const data = visitDataSchema.parse({
      tests: { imaging: { find: ['vbStenosis'] } },
      positional: { performed: ['dhR', 'dhL'], dhR: { dir: 'upT', tor: 'R', lat: 'yes', dur: 'lt60' }, dhL: { dir: 'none' } },
    });
    const e = evaluateVisit(data);
    expect(e.bppv.plans).toEqual([]);
    expect(e.alerts.join(' ')).toMatch(/vertebral \/ basilar/);
  });
  it('rejects unknown test fields and out-of-range numbers', () => {
    expect(visitDataSchema.safeParse({ tests: { au: { oto: 'normal' } } }).success).toBe(false);
    expect(visitDataSchema.safeParse({ tests: { au: { oto: { R: 'normal' } } } }).success).toBe(true);
    expect(visitDataSchema.safeParse({ tests: { vhitGains: { latR: 5 } } }).success).toBe(false);
    expect(visitDataSchema.safeParse({ tests: { audiogram: { R: { ac: { 750: 20 } } } } }).success).toBe(false);
  });
});

describe('proforma in the assistant payload', () => {
  it('refuses name and record number, and drops free text from the AI payload', () => {
    expect(() => visitDataSchema.parse({ proforma: { cx: 'avs', a: { name: 'Jane Secret' } } })).toThrow();
    expect(() => visitDataSchema.parse({ proforma: { cx: 'avs', a: { mrn: 'MRN-998877' } } })).toThrow();
    const data = visitDataSchema.parse({ proforma: { cx: 'avs', a: { bp: 'Seen by Dr Secret 130/80', age: 63, hit: 'Normal', nys: 'Nystagmus seen', tm_R: 'Vesicles' } } });
    const payload = JSON.stringify(deidentify(data, evaluateVisit(data)));
    expect(payload).not.toMatch(/Secret/);
    expect(payload).toContain('Vesicles');
    expect(payload).toContain('Nystagmus seen');
  });
});
