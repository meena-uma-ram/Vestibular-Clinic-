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
