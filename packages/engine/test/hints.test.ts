import { describe, expect, it } from 'vitest';
import { gate, interpretHints } from '../src/hints.ts';

describe('HINTS+ gate', () => {
  it('neurological red flags go straight to the stroke pathway', () => {
    expect(gate({ continuous: 'yes', redFlags: 'yes' }).kind).toBe('emerg');
  });
  it('positional spells are not for HINTS', () => {
    expect(gate({ continuous: 'no' }, { positionalTrigger: true }).kind).toBe('tevs');
  });
  it('no nystagmus: grade the gait', () => {
    expect(gate({ continuous: 'yes', redFlags: 'none', nystagmus: 'none' }).kind).toBe('gait');
  });
  it('AVS with spontaneous nystagmus: do HINTS+, with early-MRI warning under 24 h', () => {
    const g = gate({ continuous: 'yes', redFlags: 'none', nystagmus: 'spontaneous', sinceOnset: 'lt24h' });
    expect(g.kind).toBe('do');
    expect(g.detail).toMatch(/early MRI/);
  });
});

describe('HINTS+ interpretation', () => {
  const neuritisR = {
    headImpulseR: 'abnormal',
    headImpulseL: 'normal',
    nystagmus: 'unidirectional',
    nystagmusDir: 'L',
    skew: 'none',
    hearing: 'normal',
    gait: 1,
  } as const;
  it('right vestibular neuritis pattern is peripheral', () => {
    const r = interpretHints(neuritisR);
    expect(r.kind).toBe('peripheral');
    expect(r.side).toBe('R');
  });
  it('normal head impulse both sides with nystagmus is central', () => {
    expect(interpretHints({ ...neuritisR, headImpulseR: 'normal' }).kind).toBe('central');
  });
  it('direction-changing nystagmus is central', () => {
    expect(interpretHints({ ...neuritisR, nystagmus: 'directionChanging' }).kind).toBe('central');
  });
  it('skew deviation is central', () => {
    expect(interpretHints({ ...neuritisR, skew: 'present' }).kind).toBe('central');
  });
  it('new hearing loss is central (HINTS plus)', () => {
    expect(interpretHints({ ...neuritisR, hearing: 'newLoss' }).kind).toBe('central');
  });
  it('nystagmus beating toward the abnormal impulse side is a mismatch: central', () => {
    const r = interpretHints({ ...neuritisR, nystagmusDir: 'R' });
    expect(r.kind).toBe('central');
    expect(r.central.map((c) => c[0])).toContain('Mismatch');
  });
  it('gait grade 2 is central even with a peripheral-looking HINTS', () => {
    expect(interpretHints({ ...neuritisR, gait: 2 }).kind).toBe('central');
  });
  it('missing skew test keeps it incomplete, never peripheral', () => {
    const r = interpretHints({ ...neuritisR, skew: 'notDone' });
    expect(r.kind).toBe('incomplete');
    expect(r.missing).toContain('Test of skew');
  });
  it('bilateral abnormal impulse is not peripheral', () => {
    expect(interpretHints({ ...neuritisR, headImpulseL: 'abnormal' }).kind).toBe('incomplete');
  });
});
