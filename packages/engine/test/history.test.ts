import { describe, expect, it } from 'vitest';
import { history } from '../src/index.ts';
const { differential, syndrome, askNext, toggleAnswer, notApplicable, testPlan, HISTORY_OPTIONS, CONDITIONS, CONDITION_BY_ID } = history;
type H = history.CaseHistory;

// v85 "Load example": typical BPPV history with neck spondylosis.
const bppvExample: H = {
  age: 62,
  feel: ['spin'],
  onset: 'sudden',
  course: 'recurrent',
  dur: 'seconds',
  freq: 'daily',
  nEp: '10plus',
  between: 'normal',
  trig: ['lying', 'lookUp'],
  ear: ['none'],
  neuro: ['none'],
  mig: ['none'],
  auto: ['nausea'],
  pre: ['none'],
  med: ['htn', 'neck'],
  meds: ['bp'],
  falls: 'near',
  aid: 'none',
};

describe('differential', () => {
  it('puts BPPV first for the v85 example history', () => {
    const d = differential(bppvExample);
    expect(d[0]?.id).toBe('bppv');
    expect(d[0]?.band).toBe('strong');
    expect(d[0]?.pro).toContain('Lying down / rolling over in bed');
    expect(d[0]?.opensPositional).toBe(true);
    expect(syndrome(bppvExample)).toBe('tevs');
  });

  it('flags stroke as urgent with neurological symptoms and overrides the syndrome', () => {
    const h: H = { age: 70, course: 'single', onset: 'sudden', dur: 'days', neuro: ['diplopia', 'dysarthria'], med: ['htn', 'diabetes'] };
    const d = differential(h);
    expect(d[0]?.id).toBe('stroke');
    expect(d[0]?.band).toBe('urgent');
    expect(syndrome(h)).toBe('red');
  });

  it('ranks vestibular neuritis for an acute continuous vertigo without hearing loss', () => {
    const h: H = { age: 45, feel: ['spin'], onset: 'sudden', course: 'single', dur: 'days', pre: ['viral'], auto: ['nausea'], ear: ['none'], neuro: ['none'] };
    const d = differential(h);
    expect(d[0]?.id).toBe('vn');
    const lab = d.find((c) => c.id === 'lab');
    expect(lab === undefined || lab.score < (d[0]?.score ?? 0)).toBe(true);
    expect(syndrome(h)).toBe('avs');
  });

  it('separates Ménière’s from vestibular migraine on ear features', () => {
    const md: H = { age: 50, course: 'recurrent', dur: 'min20to12h', ear: ['hl', 'tinnitus', 'fullness'], hearSide: 'L', hearPat: 'fluct', trig: ['spontaneous'], mig: ['none'] };
    expect(differential(md)[0]?.id).toBe('md');
    expect(syndrome(md)).toBe('sevs');
    const vm: H = { age: 35, course: 'recurrent', dur: 'min20to12h', ear: ['none'], mig: ['history', 'headache', 'photo'], trig: ['migraine'], vmS: ['halfEpisodes', 'photoPhono'] };
    expect(differential(vm)[0]?.id).toBe('vm');
  });

  it('applies the childhood criteria only to children', () => {
    const child: H = { age: 9, course: 'recurrent', dur: 'min1to20', childS: ['recurrent', 'migraine', 'family'], mig: ['history'] };
    const ids = differential(child).map((c) => c.id);
    expect(ids[0]).toBe('vmc');
    expect(ids).not.toContain('vm');
    const adult: H = { ...child, age: 40 };
    expect(differential(adult).map((c) => c.id)).not.toContain('vmc');
  });

  it('adds outside evidence to the score', () => {
    const h: H = { course: 'recurrent', dur: 'min20to12h' };
    const before = differential(h).find((c) => c.id === 'md')?.score ?? 0;
    const after = differential(h, [{ condition: 'md', weight: 4, why: 'Test: audiogram meets the criterion' }]).find((c) => c.id === 'md');
    expect(after?.score).toBe(before + 4);
    expect(after?.pro).toContain('Test: audiogram meets the criterion');
  });

  it('only lists conditions at or above the threshold', () => {
    expect(differential({})).toEqual([]);
    for (const c of differential(bppvExample)) expect(c.score).toBeGreaterThanOrEqual(3);
  });
});

describe('rule hygiene', () => {
  it('every rule refers only to answers that exist', () => {
    // Build a context that records every lookup and fails on unknown ids.
    const bad: string[] = [];
    const ctx = {
      has: (f: string, id: string) => {
        const opts = (HISTORY_OPTIONS as Record<string, readonly (readonly [string, string])[]>)[f];
        if (!opts?.some(([i]) => i === id)) bad.push(`${f}.${id}`);
        return true;
      },
      is: (f: string, id: string) => {
        const opts = (HISTORY_OPTIONS as Record<string, readonly (readonly [string, string])[]>)[f];
        if (!opts?.some(([i]) => i === id)) bad.push(`${f}.${id}`);
        return true;
      },
      age: 50, vr: 3, neuroReal: ['x'], hl: true, kid: false, adult: true, notChild: true,
    };
    for (const c of CONDITIONS) c.rules(ctx as never);
    expect(bad).toEqual([]);
  });

  it('has unique option ids and unique condition ids', () => {
    for (const [f, opts] of Object.entries(HISTORY_OPTIONS)) {
      const ids = opts.map(([i]) => i);
      expect(new Set(ids).size, f).toBe(ids.length);
    }
    expect(CONDITION_BY_ID.size).toBe(CONDITIONS.length);
  });
});

describe('history helpers', () => {
  it('keeps "none" exclusive in multi-choice answers', () => {
    let h: H = {};
    h = toggleAnswer(h, 'ear', 'hl');
    h = toggleAnswer(h, 'ear', 'tinnitus');
    expect(h.ear).toEqual(['hl', 'tinnitus']);
    h = toggleAnswer(h, 'ear', 'none');
    expect(h.ear).toEqual(['none']);
    h = toggleAnswer(h, 'ear', 'hl');
    expect(h.ear).toEqual(['hl']);
    h = toggleAnswer(h, 'onset', 'sudden');
    expect(h.onset).toBe('sudden');
    h = toggleAnswer(h, 'onset', 'sudden');
    expect(h.onset).toBeUndefined();
  });

  it('asks key questions first, then condition clues', () => {
    const first = askNext({});
    expect(first?.field).toBe('feel');
    expect(first?.answered).toBe(0);
    const full: H = { ...bppvExample, fun: ['none'] };
    const next = askNext({ ...full, mig: ['history'], vmS: undefined, trig: ['migraine'], dur: 'min20to12h', course: 'recurrent' });
    expect(next?.answered).toBe(11);
    expect(next?.field).toBeDefined();
  });

  it('marks hearing and episode questions not applicable', () => {
    expect(notApplicable({ ear: ['none'], course: 'single' })).toEqual({ hearSide: 'na', hearPat: 'na', freq: 'na', between: 'na' });
    expect(notApplicable({ ear: ['hl'], hearSide: 'R' })).toEqual({});
  });

  it('builds a test plan from the top conditions', () => {
    const plan = testPlan(differential(bppvExample));
    expect(plan.map((t) => t.id)).toContain('pos');
    expect(plan.find((t) => t.id === 'pos')?.for).toContain('BPPV');
  });
});
