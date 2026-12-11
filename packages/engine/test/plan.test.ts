import { describe, expect, it } from 'vitest';
import { evaluateVisit, plan, type PlanInput } from '../src/index.ts';

const visit = (p: Partial<PlanInput>): PlanInput => ({ precautions: [], redFlags: [], positional: { performed: [] }, history: {}, tests: {}, ...p });
const run = (p: Partial<PlanInput>) => {
  const v = visit(p);
  return { v, ev: evaluateVisit(v), cp: plan.carePlan(v, evaluateVisit(v)) };
};
const pcR = { performed: ['dhR', 'dhL'], dhR: { dir: 'upT', tor: 'R', lat: 'yes', dur: 'lt60' }, dhL: { dir: 'none' } } as PlanInput['positional'];

describe('referrals', () => {
  it('sends neurological symptoms to the emergency department first', () => {
    const { cp } = run({ history: { course: 'single', dur: 'days', neuro: ['diplopia'] } });
    expect(cp.referrals[0]?.to).toMatch(/Emergency/);
    expect(cp.referrals[0]?.urgency).toBe(3);
  });
  it('refers asymmetric hearing to ENT for an MRI', () => {
    const { cp } = run({ tests: { au: { asym: 'worseL' } } });
    const ent = cp.referrals.find((r) => r.to === 'ENT');
    expect(ent?.urgency).toBe(2);
    expect(ent?.why.join()).toMatch(/internal auditory meatus/);
  });
  it('escalates BPPV that does not respond to two correct maneuvers', () => {
    const log = [0, 1].map(() => ({ at: '2026-01-01T00:00:00Z', maneuver: 'epley', side: 'R' as const, result: 'same' }));
    const { cp } = run({ positional: pcR, treatmentLog: log });
    expect(cp.referrals.map((r) => r.to)).toEqual(expect.arrayContaining(['Neurology', 'ENT']));
  });
  it('gives no referral for an uncomplicated BPPV', () => {
    const { cp } = run({ positional: pcR, history: { trig: ['lying'], dur: 'seconds', course: 'recurrent' } });
    expect(cp.referrals.filter((r) => r.urgency >= 2)).toEqual([]);
  });
});

describe('rehabilitation program', () => {
  it('builds gaze stabilisation and balance for unilateral loss, with guideline doses', () => {
    const { cp } = run({ history: { course: 'chronic', feel: ['unsteady'] }, tests: { au: { vhit: { R: 'reduced', L: 'normal' } } } });
    const r = cp.rehab;
    expect(r.problems.map((p) => p.id)).toContain('uvh');
    expect(r.problems.find((p) => p.id === 'uvh')?.label).toMatch(/RIGHT/);
    expect(r.exercises).toEqual(expect.arrayContaining(['x1h', 'x1v', 'x2', 'stance', 'walkprog']));
    expect(r.gaze?.total).toMatch(/20 minutes/);
    expect(r.measures.map((m) => m.key)).toContain('dhi');
  });
  it('holds back VOR ×2 in the acute phase', () => {
    const { cp } = run({ history: { course: 'single', dur: 'days' }, tests: { au: { vhit: { L: 'reduced', R: 'normal' } } } });
    expect(cp.rehab.exercises).toContain('x1h');
    expect(cp.rehab.exercises).not.toContain('x2');
    expect(cp.rehab.gaze?.total).toMatch(/12 minutes/);
  });
  it('treats bilateral loss with substitution and longer dosing', () => {
    const { cp } = run({ tests: { au: { vorq: 'severe' } } });
    expect(cp.rehab.exercises).toEqual(expect.arrayContaining(['rem', 'eyeh', 'uneven']));
    expect(cp.rehab.gaze?.weeks).toMatch(/5–7/);
  });
  it('respects problems and exercises the clinician changed', () => {
    const { cp } = run({ tests: { au: { vhit: { R: 'reduced', L: 'normal' } } }, rehab: { off: { uvh: true }, add: ['breath'], remove: [] } });
    expect(cp.rehab.problems.find((p) => p.id === 'uvh')?.off).toBe(true);
    expect(cp.rehab.exercises).toEqual(['breath']);
  });
  it('warns to reposition BPPV before exercises', () => {
    const { cp } = run({ positional: pcR, tests: { au: { vhit: { R: 'reduced', L: 'normal' } } } });
    expect(cp.rehab.cautions.map((c) => c.text).join()).toMatch(/repositioning maneuver first/);
  });
  it('computes the Motion Sensitivity Quotient', () => {
    const m = plan.msqScore({ '0': { i: 5, d: 3 }, '4': { i: 2, d: 1 } });
    expect(m.msq).toBeCloseTo((11 * 2) / 20.48, 5);
    expect(plan.msqScore({}).msq).toBe(0);
  });
});

describe('recommendations', () => {
  it('lists the maneuver before rehabilitation for BPPV', () => {
    const { cp } = run({ positional: pcR, tests: { au: { vhit: { R: 'reduced', L: 'normal' } } } });
    const ids = cp.recommendations.map((r) => r.id);
    expect(ids.findIndex((i) => i.startsWith('bppv-plan'))).toBeLessThan(ids.indexOf('vrt'));
    expect(cp.recommendations.find((r) => r.id.startsWith('bppv-plan'))?.text).toMatch(/Epley|Semont/);
  });
  it('records the treatment and follow-up once a maneuver is logged', () => {
    const { cp } = run({ positional: pcR, treatmentLog: [{ at: '2026-01-01T00:00:00Z', maneuver: 'epley', side: 'R', result: 'resolved' }] });
    expect(cp.recommendations.find((r) => r.id === 'bppv-fu')?.text).toMatch(/resolved/);
  });
  it('describes hearing loss per ear and always ends with a review', () => {
    const { cp } = run({ tests: { au: { deg: { L: 'moderate' }, type: { L: 'sn' } } }, reviewDate: '2027-01-15' });
    expect(cp.recommendations.find((r) => r.id === 'hl-L')?.text).toMatch(/^Moderate sensorineural hearing loss in the left ear/);
    expect(cp.recommendations.at(-1)?.text).toBe('Review on 2027-01-15.');
  });
  it('every exercise has steps and a category', () => {
    for (const [k, e] of Object.entries(plan.EXERCISES)) {
      expect(e.how.length, k).toBeGreaterThan(0);
      expect(e.cat, k).toBeTruthy();
    }
  });
});
