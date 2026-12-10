import { differential, syndrome, history as hx, findCanal, flagsOf, interpretHints, hintsGate, planFor, type PositionalFindings, type TreatmentPlan } from '@vcp/engine';
import type { VisitData } from './schemas.ts';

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
  alerts: string[];
}

/** The server re-runs the engine on every save, so the stored summary never depends on the browser. */
export function evaluateVisit(d: VisitData): VisitEvaluation {
  const pf = { precautions: d.precautions, ...(d.age != null ? { age: d.age } : {}), ...(d.severeFalls ? { severeFalls: true } : {}) };
  const flags = flagsOf(pf);
  const finder = findCanal(d.positional as PositionalFindings, { neck: flags.neck }, d.chosenCandidate);
  const alerts: string[] = [];
  if (d.redFlags.length) alerts.push('Red flags recorded: medical assessment before positional testing or maneuvers.');
  const plans = d.redFlags.length ? [] : finder.working.map((c) => ({ candidate: c.id, plan: planFor(c, pf) }));
  if (finder.unexplained) alerts.push('The positional findings fit no single canal pattern: check the recordings; consider a central cause.');
  if (finder.working.some((c) => c.refer)) alerts.push('Positional findings need referral (possible central cause).');
  const h = { ...(d.history as hx.CaseHistory), ...(d.age != null ? { age: d.age } : {}) };
  const ddx = differential(h);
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
