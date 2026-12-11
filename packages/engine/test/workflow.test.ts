import { describe, expect, it } from 'vitest';
import { evaluateVisit, type VisitInput } from '../src/index.ts';
import { workflow, triageOpen } from '../src/workflow.ts';
import type { CaseHistory } from '../src/history.ts';

const input = (i: Partial<VisitInput>): VisitInput =>
  ({
    precautions: [],
    redFlags: [],
    positional: { performed: [] },
    history: {},
    tests: {},
    ...i,
  }) as VisitInput;
const wf = (i: Partial<VisitInput>) => {
  const d = input(i);
  return workflow(d, evaluateVisit(d));
};
const ids = (i: Partial<VisitInput>) => wf(i).steps.map((s) => s.id);
const hx = (h: CaseHistory) => ({
  age: 60,
  history: { neuro: ['none'], ...h } as CaseHistory,
});

describe('guided workflow', () => {
  it('starts with triage only', () => {
    expect(ids({})).toEqual(['triage', 'summary']);
    expect(wf({}).current).toBe('triage');
    expect(triageOpen({})).toEqual(['neuro', 'course', 'dur']);
  });

  it('asks for triggers only when episodes recur', () => {
    expect(
      triageOpen({
        neuro: ['none'],
        course: 'recurrent',
        dur: 'seconds',
      } as CaseHistory),
    ).toEqual(['trig']);
    expect(triageOpen({ neuro: ['none'], course: 'single' } as CaseHistory)).toEqual([]);
  });

  it('needs the age before leaving triage', () => {
    expect(ids({ history: { neuro: ['none'], course: 'single' } as CaseHistory })).toEqual(['triage', 'summary']);
  });

  it('triggered episodes go to the positional tests', () => {
    const w = wf(hx({ course: 'recurrent', dur: 'seconds', trig: ['lying'] }));
    expect(w.path).toBe('tevs');
    expect(w.steps.map((s) => s.id)).toContain('positional');
    expect(w.steps.map((s) => s.id)).not.toContain('urgent');
    expect(w.steps.map((s) => s.id)).not.toContain('hints');
    expect(w.current).toBe('positional');
  });

  it('acute continuous vertigo goes to HINTS+', () => {
    const w = wf(hx({ course: 'single', dur: 'days', onset: 'sudden' }));
    expect(w.path).toBe('avs');
    expect(w.current).toBe('hints');
    const pos = w.steps.find((s) => s.id === 'positional');
    if (pos) expect(pos.status).toBe('optional');
  });

  it('neurological symptoms put the urgent step first and drop maneuvers', () => {
    const w = wf({
      age: 70,
      history: { neuro: ['diplopia'], course: 'single' } as CaseHistory,
    });
    expect(w.path).toBe('red');
    expect(w.steps[1]?.id).toBe('urgent');
    const pos = w.steps.find((s) => s.id === 'positional');
    if (pos) expect(pos.status).toBe('optional');
    expect(w.current).toBe('urgent');
  });

  it('spontaneous episodes go to the key questions and the tests the differential asks for', () => {
    const w = wf(
      hx({
        course: 'recurrent',
        dur: 'min20to12h',
        trig: ['spontaneous'],
        ear: ['hl', 'tinnitus', 'fullness'],
      }),
    );
    expect(w.path).toBe('sevs');
    expect(w.steps.map((s) => s.id)).toEqual(expect.arrayContaining(['questions', 'tests']));
    expect(w.areas.map((a) => a.area)).toContain('audio');
  });

  it('chronic dizziness goes to questions; positional tests only as an option, never HINTS+', () => {
    const w = wf(hx({ course: 'chronic' }));
    expect(w.path).toBe('cvs');
    expect(w.steps.map((s) => s.id)).not.toContain('hints');
    const pos = w.steps.find((s) => s.id === 'positional');
    if (pos) expect(pos.status).toBe('optional');
  });

  it('marks positional done once a canal is found and moves on', () => {
    const w = wf({
      ...hx({ course: 'recurrent', dur: 'seconds', trig: ['lying'] }),
      positional: {
        performed: ['dhR', 'dhL'],
        dhR: { dir: 'upT', tor: 'R', lat: 'yes', dur: 'lt60' },
        dhL: { dir: 'none' },
      } as VisitInput['positional'],
    });
    expect(w.steps.find((s) => s.id === 'positional')?.status).toBe('done');
    expect(w.current).not.toBe('positional');
  });

  // Every combination of the triage answers gives a workflow that starts with triage, ends with the
  // summary, has no duplicates, and offers the urgent step exactly when there are red flags.
  it('every triage combination gives a well-formed workflow', () => {
    const courses = ['single', 'recurrent', 'chronic', undefined] as const;
    const durs = ['seconds', 'min1to20', 'min20to12h', 'days', 'constant', undefined] as const;
    const trigs = [['lying'], ['spontaneous'], ['standing'], undefined] as const;
    const neuros = [['none'], ['diplopia'], undefined] as const;
    let n = 0;
    for (const course of courses)
      for (const dur of durs)
        for (const trig of trigs)
          for (const neuro of neuros)
            for (const age of [8, 45, 80, undefined]) {
              const h = { course, dur, trig, neuro } as CaseHistory;
              const d = { ...(age != null ? { age } : {}), history: h };
              const w = wf(d);
              const s = w.steps.map((x) => x.id);
              expect(s[0]).toBe('triage');
              expect(s.at(-1)).toBe('summary');
              expect(new Set(s).size).toBe(s.length);
              if (s.includes('positional')) expect(s).not.toContain('urgent');
              if (w.path === 'red') expect(s).toContain('urgent');
              if (s.includes('hints')) expect(w.path).toBe('avs');
              n++;
            }
    expect(n).toBe(4 * 6 * 4 * 3 * 4);
  });
});

describe('teaching cases', () => {
  // The expected top condition (or BPPV canal) for each case, matching TEACHING_ANSWERS.
  const EXPECT: Record<number, { top?: string; bppv?: string; hints?: string; urgent?: boolean }> = {
    1: { bppv: 'pccaR' },
    2: { bppv: 'pccaL' },
    3: { bppv: 'lcgL' },
    4: { top: 'vn', hints: 'peripheral' },
    5: { hints: 'central', urgent: true },
    6: { top: 'central', urgent: true },
    7: { top: 'md' },
    8: { top: 'vm' },
    9: { top: 'pppd' },
    10: { top: 'ortho' },
  };
  it('every case reaches its teaching answer', async () => {
    const { TEACHING_CASES, TEACHING_ANSWERS } = await import('../src/teaching.ts');
    expect(TEACHING_CASES).toHaveLength(10);
    TEACHING_CASES.forEach((c, i) => {
      const n = i + 1;
      expect(TEACHING_ANSWERS[n]).toBeDefined();
      const d = input(c.visit as Partial<VisitInput>);
      const ev = evaluateVisit(d);
      const e = EXPECT[n]!;
      if (e.top) expect(ev.history.differential[0]?.id, `case ${n}`).toBe(e.top);
      if (e.bppv) expect(ev.bppv.working.map((w) => w.id), `case ${n}`).toEqual([e.bppv]);
      if (e.hints) expect(ev.hints?.result.kind, `case ${n}`).toBe(e.hints);
      if (e.urgent) expect(workflow(d, ev).steps.map((s) => s.id), `case ${n}`).toContain('urgent');
    });
  });
});
