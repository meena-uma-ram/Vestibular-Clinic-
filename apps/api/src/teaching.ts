import type { Identity, VisitData } from './schemas.ts';
import { TEACHING_CASES as CASES } from '@vcp/engine';

/** Synthetic teaching cases (packages/engine/src/teaching.ts), typed for the server. */
export const TEACHING_CASES = CASES as unknown as { identity: Identity; daysAgo: number; visit: Partial<VisitData>; dhi?: [number, number][] }[];
