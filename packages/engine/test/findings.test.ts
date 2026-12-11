import { describe, expect, it } from 'vitest';
import { findings, history } from '../src/index.ts';
const { summarizeEar, asymmetry, meniereAudiometric, summarizeVhit, summarizeCaloric, summarizeStand, interpretFindings, fnTag, nextTest, derive } = findings;

const flat = (db: number) => ({ 250: db, 500: db, 1000: db, 2000: db, 3000: db, 4000: db, 6000: db, 8000: db });

describe('audiogram', () => {
  it('grades degree from the four-frequency average and classifies type', () => {
    expect(summarizeEar('R', { ac: flat(10), bc: flat(5) })).toMatchObject({ pta4: 10, deg: 'normal', type: 'na', cfg: 'na' });
    expect(summarizeEar('R', { ac: flat(45), bc: flat(40) })).toMatchObject({ pta4: 45, deg: 'moderate', type: 'sn', cfg: 'flat' });
    expect(summarizeEar('R', { ac: flat(40), bc: flat(10) })).toMatchObject({ deg: 'moderate', type: 'conductive', abg: 30 });
    expect(summarizeEar('R', { ac: flat(70), bc: flat(40) })).toMatchObject({ deg: 'severe', type: 'mixed' });
  });
  it('recognises rising, sloping and notched configurations', () => {
    expect(summarizeEar('L', { ac: { 250: 50, 500: 45, 1000: 30, 2000: 20, 3000: 15, 4000: 15, 6000: 15, 8000: 15 } }).cfg).toBe('rising');
    expect(summarizeEar('L', { ac: { 250: 10, 500: 15, 1000: 20, 2000: 30, 3000: 45, 4000: 55, 6000: 60, 8000: 65 } }).cfg).toBe('sloping');
    expect(summarizeEar('L', { ac: { 250: 10, 500: 10, 1000: 15, 2000: 20, 3000: 40, 4000: 50, 6000: 40, 8000: 25 } }).cfg).toBe('notch');
  });
  it('flags third-window signs at low frequencies', () => {
    const s = summarizeEar('R', { ac: { 250: 30, 500: 25, 1000: 15, 2000: 10, 4000: 10 }, bc: { 250: -10, 500: -5, 1000: 10, 2000: 10 } });
    expect(s.lowFreqAbg).toBe(true);
    expect(s.negativeBc).toBe(true);
  });
  it('detects asymmetry of 15 dB at two adjacent frequencies', () => {
    expect(asymmetry({ R: { ac: flat(20) }, L: { ac: flat(20) } })).toBe('sym');
    expect(asymmetry({ R: { ac: { ...flat(20), 3000: 40, 4000: 45 } }, L: { ac: flat(20) } })).toBe('worseR');
    expect(asymmetry({ R: { ac: { ...flat(20), 4000: 45 } }, L: { ac: flat(20) } })).toBe('sym');
  });
  it("applies the Bárány Ménière's audiometric criterion", () => {
    const lf = { 250: 55, 500: 50, 1000: 35, 2000: 20, 4000: 15 };
    expect(meniereAudiometric({ L: { ac: lf }, R: { ac: { 250: 15, 500: 15, 1000: 15, 2000: 15 } } })).toBe('uni');
    expect(meniereAudiometric({ L: { ac: lf }, R: { ac: lf } })).toBe('bi');
    expect(meniereAudiometric({ L: { ac: flat(10) }, R: { ac: flat(10) } })).toBe('none');
  });
});

describe('vHIT and calorics', () => {
  it('marks low gains per canal and the bilateral level', () => {
    const s = summarizeVhit({ latR: 0.45, latL: 0.95, postR: 0.6, postL: 0.9 });
    expect(s.vhit).toEqual({ R: 'reduced', L: 'normal' });
    expect(s.low).toEqual(['right lateral (0.45)', 'right posterior (0.60)']);
    expect(summarizeVhit({ latR: 0.5, latL: 0.4 }).vorq).toBe('severe');
    expect(summarizeVhit({ latR: 0.7, latL: 0.75 }).vorq).toBe('mild');
  });
  it('computes Jongkees unilateral weakness and directional preponderance', () => {
    const left = summarizeCaloric({ rw: 30, rc: 25, lw: 8, lc: 7 });
    expect(left.cal).toBe('uwL');
    expect(left.uw).toBeCloseTo(-57.1, 1);
    expect(summarizeCaloric({ rw: 20, rc: 20, lw: 20, lc: 20 }).cal).toBe('normal');
    expect(summarizeCaloric({ rw: 30, rc: 10, lw: 10, lc: 30 }).cal).toBe('dpOnly');
    expect(summarizeCaloric({ rw: 2, rc: 2, lw: 3, lc: 1 })).toMatchObject({ cal: 'bilateral', vorq: 'severe' });
  });
});

describe('active stand test', () => {
  it('finds classic, delayed and POTS patterns', () => {
    expect(summarizeStand({ lying: { sys: 130, dia: 80, hr: 70 }, min1: { sys: 104, dia: 72, hr: 78 } }).bp).toBe('classic');
    expect(summarizeStand({ lying: { sys: 130, dia: 80, hr: 70 }, min3: { sys: 125, dia: 78, hr: 75 }, min10: { sys: 105, dia: 70, hr: 76 } }).bp).toBe('delayed');
    expect(summarizeStand({ lying: { sys: 115, dia: 70, hr: 70 }, min3: { sys: 118, dia: 74, hr: 104 } }, 25).bp).toBe('pots');
    expect(summarizeStand({ lying: { sys: 120, dia: 75, hr: 65 }, min3: { sys: 118, dia: 74, hr: 70 } }).bp).toBe('none');
  });
  it('uses the 30 mmHg criterion with supine hypertension and flags a neurogenic pattern', () => {
    expect(summarizeStand({ lying: { sys: 170, dia: 85, hr: 70 }, min3: { sys: 145, dia: 80, hr: 72 } }).bp).toBe('none');
    const n = summarizeStand({ lying: { sys: 140, dia: 80, hr: 70 }, min3: { sys: 100, dia: 65, hr: 72 } });
    expect(n).toMatchObject({ bp: 'classic', neurogenic: true });
  });
});

describe('interpretation', () => {
  it('turns a left caloric weakness with spontaneous right-beating nystagmus into neuritis evidence', () => {
    const r = interpretFindings({ caloric: { rw: 30, rc: 25, lw: 8, lc: 7 }, au: { spont: 'beatR' }, vhitGains: { latR: 0.95, latL: 0.6 } }, { acute: true });
    expect(r.evidence.filter((e) => e.condition === 'vn').map((e) => e.why)).toEqual(
      expect.arrayContaining(['Test: one-sided reduced vHIT gain', 'Test: unilateral caloric weakness']),
    );
    expect(r.findings.map((f) => f.text).join(' ')).toMatch(/Left peripheral vestibular hypofunction/);
    const h: history.CaseHistory = { course: 'single', dur: 'days', feel: ['spin'] };
    expect(history.differential(h, r.evidence)[0]?.id).toBe('vn');
  });
  it('raises central signs and penalises neuritis', () => {
    const r = interpretFindings({ au: { skew: 'skew', spont: 'beatL' }, vhitGains: { latR: 1, latL: 1 } }, { acute: true });
    expect(r.central).toBe(true);
    expect(r.evidence).toContainEqual({ condition: 'stroke', weight: 4, why: 'Test: normal head impulse with spontaneous nystagmus (HINTS central pattern)' });
    expect(r.evidence).toContainEqual({ condition: 'vn', weight: -4, why: 'Test: central signs present' });
  });
  it('lets a clinician choice override a derived value', () => {
    const { au } = derive({ audiogram: { R: { ac: flat(10) } }, au: { deg: { R: 'mild' } } });
    expect(au.deg?.R).toBe('mild');
  });
  it('maps imaging to safety flags', () => {
    const r = interpretFindings({ imaging: { done: ['cspine', 'vascular'], find: ['cspondylosis', 'vbStenosis'] } });
    expect(r.safety).toEqual({ neck: true, vascular: true, redFlag: 'Imaging: vertebral / basilar stenosis or dissection' });
  });
  it('tags functional scores and fall risk', () => {
    expect(fnTag('tug', 14)).toEqual(['> 13.5 s: fall risk (older adults)', 'bad']);
    expect(fnTag('svvDeg', 2.5, { svvM: 'bucket' })?.[1]).toBe('ok');
    expect(fnTag('svvDeg', 2.5)?.[1]).toBe('bad');
    expect(fnTag('dgi', 25)?.[1]).toBe('warn');
    expect(interpretFindings({ fn: { berg: 40 } }).fallRisk).toBe(true);
  });
  it('suggests the next missing test for the top conditions', () => {
    expect(nextTest({}, [{ name: "Ménière's disease", tests: ['pta', 'tymp'] }])).toEqual({ test: 'pta', key: 'deg', for: "Ménière's disease" });
    expect(nextTest({ deg: { R: 'normal' } }, [{ name: "Ménière's disease", tests: ['pta', 'tymp'] }])?.test).toBe('tymp');
  });
});
