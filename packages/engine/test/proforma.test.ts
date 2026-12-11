import { describe, expect, it } from 'vitest';
import { proforma as pf, evaluateVisit } from '../src/index.ts';

describe('acute vertigo proforma', () => {
  it('scores a peripheral pattern as vestibular neuritis', () => {
    const a = { nys: 'Nystagmus seen', hit: 'Rightward impaired', nyg_center: 'Left-beating', skew: 'No deviation', hear_R: 'Normal', hear_L: 'Normal' };
    expect(pf.pfCentral(a)).toEqual([]);
    const s = pf.pfScore('avs', a);
    expect(s[0]).toMatchObject({ id: 'vn', s: 9 });
    expect(pf.pfLevel(9)).toBe('Probable');
  });
  it('treats a normal head impulse with nystagmus and skew as central and stops maneuvers', () => {
    const a = { nys: 'Nystagmus seen', hit: 'Normal', skew: 'Vertical skew', nyg_right: 'Right-beating', nyg_left: 'Left-beating' };
    const s = pf.pfScore('avs', a);
    expect(s[0]?.id).toBe('stroke');
    expect(s[0]?.s).toBeGreaterThanOrEqual(24);
    const t = pf.pfTests('avs', a, s);
    expect(t[0]?.u).toBe('em');
    expect(t.map((x) => x.t)).toContain('STOP: no positional tests or maneuvers');
    // BPPV screen questions are hidden once there is a central sign
    expect(pf.pfItems('avs', a).some((q) => q.id === 'dhR')).toBe(false);
  });
  it('adds emergency weight to the main differential', () => {
    const e = evaluateVisit({
      precautions: [], redFlags: [], positional: { performed: [] }, history: { course: 'single', dur: 'days' }, tests: {},
      proforma: { cx: 'avs', a: { nys: 'Nystagmus seen', hit: 'Normal', skew: 'Vertical skew' } },
    });
    expect(e.history.differential[0]?.id).toBe('stroke');
    expect(e.history.differential[0]?.pro).toContain('Proforma: probable posterior-circulation stroke / central acute vestibular syndrome');
  });
});

describe('recurrent spontaneous vertigo proforma', () => {
  it('counts migraine pointers and Ménière features', () => {
    const vm = pf.pfScore('rsv', { fh1: 'Yes', fh2: 'Yes', ph3: 'Yes', ph5: 'Gets headache / dizziness / unwell', ph6: 'Avoids it', hb1: 'Yes', at1: 'No: prefer the dark', at2: 'No: sounds bother me', count: '5 or more' });
    expect(vm[0]?.id).toBe('vm');
    const md = pf.pfScore('rsv', { tin: 'Yes', tinP: 'Only during attacks', hl: 'Yes', hlP: 'Only during attacks', ful: 'Yes', dur: ['20 min – 12 h'], count: '2 – 4', hlE: 'Left' });
    expect(md[0]).toMatchObject({ id: 'md' });
    expect(md[0]!.s).toBeGreaterThanOrEqual(8);
  });
});

describe('difficulty walking proforma', () => {
  it('calculates orthostatic hypotension from the lying-standing readings', () => {
    const a = { obp_sup_p: 70, obp_sup_s: 140, obp_sup_d: 80, obp_s1_p: 72, obp_s1_s: 110, obp_s1_d: 70 };
    const o = pf.pfOBP(a);
    expect(o).toMatchObject({ oh: true, neuro: true });
    const s = pf.pfScore('walk', a).map((x) => x.id);
    expect(s).toEqual(expect.arrayContaining(['oh', 'noh']));
  });
  it('recognises a supranuclear gaze palsy and a Romberg pattern', () => {
    const s = pf.pfScore('walk', { em_sv: 'Limited', em_rv: 'Full range', sd_eof: 'Stable', sd_ecf: 'Falls / unable', vibM_R: 'Absent', vibM_L: 'Absent' });
    expect(s.map((x) => x.id)).toEqual(expect.arrayContaining(['psp', 'sens']));
  });
});

describe('helpers', () => {
  it('walks through questions in order and reports progress', () => {
    expect(pf.pfNext('avs', {})?.id).toBe('age');
    expect(pf.pfNext('avs', {}, 'phys')?.id).toBe('alert');
    expect(pf.pfProgress('avs', { age: 40 }).done).toBe(1);
    expect(pf.suggestProforma({ course: 'single' })).toBe('avs');
    expect(pf.suggestProforma({ course: 'recurrent', trig: ['spontaneous'] })).toBe('rsv');
  });
  it('every scored condition and management entry is defined', () => {
    for (const cx of ['avs', 'rsv', 'walk'] as const)
      for (const q of pf.PF[cx].sec.flatMap((s) => s.items)) expect(q.id).toBeTruthy();
    for (const id of Object.keys(pf.PFM)) expect(pf.PFC[id], id).toBeDefined();
  });
});

describe('identifiers', () => {
  it('never asks for name or record number', () => {
    for (const cx of ['avs', 'rsv', 'walk'] as const) {
      const ids = pf.pfItems(cx, {}).map((q) => q.id);
      expect(ids).not.toContain('name');
      expect(ids).not.toContain('mrn');
    }
  });
});
