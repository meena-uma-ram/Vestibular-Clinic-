// Whole-visit evaluation, shared by the server (which stores its summary) and the browser
// (which shows it live), so both always agree.
import { findCanal, flagsOf, planFor, type PositionalFindings, type Precaution, type TreatmentPlan } from './bppv.ts';
import { differential, syndrome, type CaseHistory } from './history.ts';
import { interpretFindings, type Interpretation, type TestResults } from './findings.ts';
import { proformaEvidence, type ProformaState } from './proforma.ts';
import { interpretHints, gate as hintsGate, type GateAnswers, type HintsExam } from './hints.ts';

/** The parts of a visit record the engine reads. */
export interface VisitInput {
  age?: number;
  severeFalls?: boolean;
  precautions: Precaution[];
  redFlags: string[];
  positional: PositionalFindings;
  chosenCandidate?: string;
  hints?: { gate: GateAnswers; exam: HintsExam };
  history: CaseHistory;
  tests: TestResults;
  proforma?: ProformaState;
}
type VisitData = VisitInput;

export interface VisitEvaluation {
  bppv: {
    working: { id: string; code: string; label: string; refer: boolean }[];
    remaining: string[];
    multiCanal: boolean;
    unexplained: boolean;
    next: ReturnType<typeof findCanal>['next'];
    plans: { candidate: string; plan: TreatmentPlan }[];
  };
  hints: { gate: ReturnType<typeof hintsGate>; result: ReturnType<typeof interpretHints> } | null;
  history: { syndrome: ReturnType<typeof syndrome>; differential: ReturnType<typeof differential> };
  tests: Pick<Interpretation, 'findings' | 'safety' | 'central' | 'fallRisk' | 'evidence' | 'au'> & { derived: Interpretation['derived'] };
  alerts: string[];
}

/** The server re-runs the engine on every save, so the stored summary never depends on the browser. */
/** Context the test interpretation needs from the history and the positional tests. */
export function testContext(d: VisitData, finder: ReturnType<typeof findCanal>) {
  const h = d.history;
  const real = finder.working.filter((c) => c.canal !== 'none');
  return {
    ...(d.age != null ? { age: d.age } : {}),
    acute: h.course === 'single' || h.dur === 'days',
    chronic: h.course === 'chronic',
    briefSpells: h.dur === 'seconds',
    positional: {
      tested: d.positional.performed.length > 0,
      labels: real.map((c) => c.label),
      central: real.some((c) => c.canal === 'central' || !!c.refer),
      none: d.positional.performed.length > 0 && finder.remaining.length > 0 && finder.remaining.every((c) => c.canal === 'none'),
    },
  };
}

export function evaluateVisit(d: VisitData): VisitEvaluation {
  // imaging adds neck / vascular precautions to the safety screen
  const pre0 = { precautions: d.precautions, ...(d.age != null ? { age: d.age } : {}), ...(d.severeFalls ? { severeFalls: true } : {}) };
  const finder0 = findCanal(d.positional, { neck: flagsOf(pre0).neck }, d.chosenCandidate);
  const interp = interpretFindings(d.tests, testContext(d, finder0));
  const extraPrec = [...(interp.safety.neck ? (['neck'] as const) : []), ...(interp.safety.vascular ? (['vasc'] as const) : [])].filter((p) => !d.precautions.includes(p));
  const pf = { ...pre0, precautions: [...d.precautions, ...extraPrec] };
  const flags = flagsOf(pf);
  const finder = findCanal(d.positional, { neck: flags.neck }, d.chosenCandidate);
  const alerts: string[] = [];
  const redFlag = d.redFlags.length > 0 || !!interp.safety.redFlag;
  if (d.redFlags.length) alerts.push('Red flags recorded: medical assessment before positional testing or maneuvers.');
  if (interp.safety.redFlag) alerts.push(`${interp.safety.redFlag}: no positional maneuvers until cleared.`);
  if (extraPrec.length) alerts.push(`Imaging adds ${extraPrec.map((p) => (p === 'neck' ? 'neck' : 'vascular')).join(' and ')} precautions to the treatment plan.`);
  if (interp.central) alerts.push('Central signs on testing: neurology review, urgent if acute.');
  const plans = redFlag ? [] : finder.working.map((c) => ({ candidate: c.id, plan: planFor(c, pf) }));
  if (finder.unexplained) alerts.push('The positional findings fit no single canal pattern: check the recordings; consider a central cause.');
  if (finder.working.some((c) => c.refer)) alerts.push('Positional findings need referral (possible central cause).');
  const h = { ...d.history, ...(d.age != null ? { age: d.age } : {}) };
  const ddx = differential(h, [...interp.evidence, ...proformaEvidence(d.proforma)]);
  const syn = syndrome(h);
  const urgent = ddx.filter((c) => c.urgent && c.score >= 4);
  if (syn === 'red') alerts.push('History: neurological symptoms: treat as central until proven otherwise.');
  if (urgent.length) alerts.push(`History red flag: ${urgent.map((c) => c.name).join(' / ')}. Urgent medical assessment before positional testing or maneuvers.`);
  let hints: VisitEvaluation['hints'] = null;
  if (d.hints) {
    const gate = hintsGate(d.hints.gate);
    const result = interpretHints(d.hints.exam);
    hints = { gate, result };
    if (gate.kind === 'emerg' || result.kind === 'central') alerts.push('HINTS+: central pattern or red flags: emergency stroke pathway.');
  }
  return {
    bppv: {
      working: finder.working.map((c) => ({ id: c.id, code: c.code, label: c.label, refer: !!c.refer })),
      remaining: finder.remaining.map((c) => c.id),
      multiCanal: finder.multiCanal,
      unexplained: finder.unexplained,
      next: finder.next,
      plans,
    },
    hints,
    history: { syndrome: syn, differential: ddx },
    tests: { findings: interp.findings, safety: interp.safety, central: interp.central, fallRisk: interp.fallRisk, evidence: interp.evidence, au: interp.au, derived: interp.derived },
    alerts,
  };
}

/** Non-identifying summary kept in clear for lists and clinic statistics. */
export function summaryOf(e: VisitEvaluation) {
  return {
    dx: e.bppv.working.map((w) => w.code),
    hints: e.hints?.result.kind ?? null,
    ddx: e.history.differential.slice(0, 3).map((c) => c.id),
    syndrome: e.history.syndrome,
    maneuvers: e.bppv.plans.map((p) => p.plan.primary?.key).filter(Boolean),
    alert: e.alerts.length > 0,
  };
}
