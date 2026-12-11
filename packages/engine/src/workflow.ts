// Guided workflow: which steps a visit needs, in which order, given what is known so far.
//
// The full visit has hundreds of inputs. Most patients need a small part of them, and which part
// follows from a few triage answers (the syndrome) and from the conditions still on the list.
// This module turns the current record into a short list of steps, each with its own status,
// so the screen shows only what can still change the result.

import { askNext, notApplicable, syndrome, testPlan, type CaseHistory, type HistoryField, type Syndrome, type TestId } from './history.ts';
import type { VisitEvaluation, VisitInput } from './visit.ts';

export type StepId = 'triage' | 'urgent' | 'hints' | 'positional' | 'questions' | 'tests' | 'summary';
export type TestArea = 'audio' | 'vest' | 'fn' | 'img';
export type StepStatus = 'done' | 'todo' | 'optional';

export interface Step {
  id: StepId;
  title: string;
  /** One line on why this step is in the workflow. */
  why: string;
  status: StepStatus;
}

export interface Workflow {
  /** null until the triage answers place the patient in a syndrome. */
  path: Syndrome;
  steps: Step[];
  /** The first step not yet done (the summary when everything is). */
  current: StepId;
  /** Test areas worth opening in the tests step, with the conditions asking for each. */
  areas: { area: TestArea; for: string[] }[];
  /** Tests that are arranged elsewhere (referrals, ECG, blood tests…), shown in the summary. */
  arrange: { id: TestId; label: string; for: string[] }[];
}

/** Where each suggested test is entered. Tests not listed are arranged outside the visit. */
const WHERE: Partial<Record<TestId, StepId | TestArea>> = {
  hints: 'hints',
  // outside acute vertigo these are vestibular tests, not HINTS+ (see workflow())
  spont: 'vest',
  hit: 'vest',
  hsn: 'vest',
  pos: 'positional',
  posm: 'positional',
  oto: 'audio',
  pta: 'audio',
  tymp: 'audio',
  ecochg: 'audio',
  abr: 'audio',
  otoMon: 'audio',
  cal: 'vest',
  vemp: 'vest',
  rot: 'vest',
  dva: 'vest',
  bal: 'vest',
  fist: 'vest',
  hv: 'vest',
  gait: 'fn',
  q: 'fn',
  mri: 'img',
  ct: 'img',
};
const AREAS: TestArea[] = ['audio', 'vest', 'fn', 'img'];

const answered = (h: CaseHistory, f: HistoryField) => {
  const v = (h as Record<string, unknown>)[f];
  return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== '';
};

/** The triage questions still open, in order. Triage places the patient in a syndrome. */
export function triageOpen(h: CaseHistory): HistoryField[] {
  const out: HistoryField[] = [];
  if (!answered(h, 'neuro')) out.push('neuro');
  if (!answered(h, 'course')) out.push('course');
  const na = notApplicable(h);
  const continuous = h.course === 'single' || h.course === 'chronic';
  if (!answered(h, 'dur') && !continuous) out.push('dur');
  if (h.course === 'recurrent' && !answered(h, 'trig')) out.push('trig');
  return out.filter((f) => !na[f]);
}

export function workflow(d: VisitInput, ev: VisitEvaluation): Workflow {
  const h = { ...d.history, ...(d.age != null ? { age: d.age } : {}) };
  const ddx = ev.history.differential;
  const path = syndrome(h);
  const triaged = triageOpen(h).length === 0 && d.age != null;
  const plan = testPlan(ddx);

  const wanted = new Set<StepId | TestArea>();
  const forArea = new Map<TestArea, string[]>();
  const arrange: Workflow['arrange'] = [];
  for (const t of plan) {
    const w = path === 'avs' && (t.id === 'spont' || t.id === 'hit' || t.id === 'hsn') ? 'hints' : WHERE[t.id];
    if (!w) {
      arrange.push(t);
      continue;
    }
    wanted.add(w);
    if ((AREAS as string[]).includes(w)) forArea.set(w as TestArea, [...new Set([...(forArea.get(w as TestArea) ?? []), ...t.for])]);
  }

  const red = path === 'red' || d.redFlags.length > 0 || ev.alerts.some((a) => /emergency|Urgent medical|red flag/i.test(a));
  const steps: Step[] = [];
  const add = (id: StepId, title: string, why: string, status: StepStatus) => steps.push({ id, title, why, status });

  add('triage', 'Triage', 'Age, red flags and the pattern of the dizziness decide the rest of the workflow.', triaged ? 'done' : 'todo');
  // Red flags never wait for the rest of triage.
  if (red) add('urgent', 'Urgent', 'Red flags: arrange medical assessment before anything else.', 'todo');
  if (triaged) {
    // The syndrome decides the main examination; the differential adds what it asks for.
    // HINTS+ is valid only in acute continuous vertigo (GRACE-3); elsewhere head impulse etc. are vestibular tests.
    const hintsWanted = path === 'avs';
    const posWanted = path === 'tevs' || wanted.has('positional') || d.positional.performed.length > 0;
    if (hintsWanted && !(red && path !== 'avs')) {
      const r = ev.hints?.result.kind;
      add(
        'hints',
        'HINTS+ exam',
        path === 'avs' ? 'Continuous vertigo for days: separate neuritis from stroke.' : 'Suggested by the conditions on the list.',
        r === 'central' || r === 'peripheral' ? 'done' : path === 'avs' ? 'todo' : 'optional',
      );
    }
    if (posWanted && !red) {
      const b = ev.bppv;
      const done = d.positional.performed.length > 0 && (b.working.length > 0 || b.unexplained || b.next === null);
      add(
        'positional',
        'Positional tests',
        path === 'tevs' ? 'Triggered by position: find the canal and side.' : 'Suggested by the conditions on the list.',
        done ? 'done' : path === 'tevs' ? 'todo' : 'optional',
      );
    }

    const q = askNext(h, ddx);
    add('questions', 'Key questions', 'Only the questions that can still change the list of conditions.', q ? (path === 'red' ? 'optional' : 'todo') : 'done');

    const areas = AREAS.filter((a) => forArea.has(a));
    if (areas.length) {
      const anyResult = Object.keys(d.tests ?? {}).length > 0;
      add('tests', 'Tests', `Asked for by: ${[...new Set(areas.flatMap((a) => forArea.get(a)!))].slice(0, 3).join(', ')}.`, anyResult ? 'done' : 'optional');
    }
  }
  add('summary', 'Result & plan', 'Working diagnosis, alerts, treatment and what to arrange.', 'todo');

  const current = red ? 'urgent' : (steps.find((s) => s.status === 'todo' && s.id !== 'summary')?.id ?? 'summary');
  return {
    path,
    steps,
    current,
    areas: AREAS.filter((a) => forArea.has(a)).map((a) => ({
      area: a,
      for: forArea.get(a)!,
    })),
    arrange,
  };
}
