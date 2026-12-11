import { evaluateVisit as evaluate, summaryOf, type VisitEvaluation, type VisitInput } from '@vcp/engine';
import type { VisitData } from './schemas.ts';

export type { VisitEvaluation };
export { summaryOf };

/** The server re-runs the engine on every save, so the stored summary never depends on the browser. */
export function evaluateVisit(d: VisitData): VisitEvaluation {
  return evaluate(d as VisitInput);
}
