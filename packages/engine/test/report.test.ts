import { describe, expect, it } from 'vitest';
import { evaluateVisit, report, type ReportInput } from '../src/index.ts';

const ctx: report.ReportContext = {
  clinic: { name: 'Test Clinic', phone: '0100 000' },
  clinician: { name: 'Dr A', qualification: 'Audiologist', regNo: 'X1' },
  patient: { name: 'Pat Example', dob: '1960-05-01', mrn: 'M1' },
  visitDate: '2026-12-01',
  signed: false,
};
const pcR = { performed: ['dhR', 'dhL'], dhR: { dir: 'upT', tor: 'R', lat: 'yes', dur: 'lt60' }, dhL: { dir: 'none' } } as ReportInput['positional'];
const base = (p: Partial<ReportInput>): ReportInput => ({ precautions: [], redFlags: [], positional: { performed: [] }, history: {}, tests: {}, ...p });
const text = (d: report.ReportDoc) => report.reportText(d);

describe('clinical report', () => {
  const v = base({
    positional: pcR,
    complaint: 'Spins when I turn over in bed',
    history: { trig: ['lying'], dur: 'seconds', course: 'recurrent', feel: ['spin'] },
    tests: { au: { deg: { L: 'mild' }, type: { L: 'sn' } }, fn: { dhi: 40 } },
    treatmentLog: [{ at: '2026-12-01T10:00:00Z', maneuver: 'epley', side: 'R', result: 'resolved' }],
    notes: 'Private note',
  });
  const ev = evaluateVisit(v);
  it('puts patient details, impression and signature in every level', () => {
    for (const lvl of ['simple', 'detailed', 'full'] as const) {
      const t = text(report.buildReport(v, ev, ctx, lvl));
      expect(t).toContain('Pat Example');
      expect(t).toContain('66 y');
      expect(t).toMatch(/posterior canal/i);
      expect(t).toContain('Draft: not signed');
    }
  });
  it('grows with the level', () => {
    const s = text(report.buildReport(v, ev, ctx, 'simple'));
    const d = text(report.buildReport(v, ev, ctx, 'detailed'));
    const f = text(report.buildReport(v, ev, ctx, 'full'));
    expect(s.length).toBeLessThan(d.length);
    expect(d.length).toBeLessThan(f.length);
    expect(s).not.toContain('HISTORY');
    expect(d).toContain('Spins when I turn over in bed');
    expect(d).toContain('Epley maneuver (right), retest: resolved');
    expect(d).not.toContain('Private note');
    expect(f).toContain('Private note');
    expect(f).toMatch(/Outcome measures|Home exercise program|Video/);
  });
  it('flags urgent referrals at the top', () => {
    const u = base({ history: { course: 'single', dur: 'days', neuro: ['dysarthria'] } });
    const d = report.buildReport(u, evaluateVisit(u), ctx, 'simple');
    expect(d.urgent).toBe(true);
    expect(d.summary[0]).toMatchObject({ k: 'alert' });
  });
});

describe('patient letter', () => {
  it('explains BPPV in plain language and gives safety-netting', () => {
    const v = base({ positional: pcR, treatmentLog: [{ at: '2026-12-01T10:00:00Z', maneuver: 'epley', side: 'R', result: 'resolved' }], reviewDate: '2027-01-10' });
    const t = text(report.buildLetter(v, evaluateVisit(v), { ...ctx, referrer: 'Dr GP' }));
    expect(t).toContain('Dear Pat Example');
    expect(t).toMatch(/chalk crystals/);
    expect(t).toMatch(/emergency department or call an ambulance/);
    expect(t).toContain('Your review appointment: 2027-01-10.');
    expect(t).toContain('Copy to: Dr GP');
    expect(t).not.toMatch(/canalolithiasis|nystagmus/i);
  });
  it('asks the patient to act today when a referral is an emergency', () => {
    const v = base({ history: { course: 'single', dur: 'days', neuro: ['diplopia'] } });
    expect(text(report.buildLetter(v, evaluateVisit(v), ctx))).toMatch(/Please act today: see the emergency department/);
  });
});
