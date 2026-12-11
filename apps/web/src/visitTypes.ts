import type { RehabState, CaseHistory, GateAnswers, HintsExam, PositionalFindings, Precaution, TestResults } from '@vcp/engine';

export type VogTest = 'dhR' | 'dhL' | 'slR' | 'slL' | 'hang' | 'rollR' | 'rollL' | 'spontaneous';

export interface VogRecord {
  test: VogTest;
  recordedAt: string;
  present: boolean;
  horizontal: 'R' | 'L' | null;
  vertical: 'up' | 'down' | null;
  peakSpv: number;
  latencySec: number | null;
  durationSec: number | null;
  spv: [number, number, number][];
}

/** Mirrors the server's visitDataSchema (apps/api/src/schemas.ts). */
export interface VisitData {
  complaint: string;
  history: CaseHistory;
  tests: TestResults;
  proforma?: { cx: 'avs' | 'rsv' | 'walk'; a: Record<string, string | number | string[]>; skip?: Record<string, boolean> };
  age?: number;
  severeFalls?: boolean;
  precautions: Precaution[];
  redFlags: string[];
  positional: PositionalFindings;
  chosenCandidate?: string;
  hints?: { gate: GateAnswers; exam: HintsExam };
  vog: VogRecord[];
  treatmentLog: { at: string; maneuver: string; side: 'R' | 'L' | null; result: '' | 'resolved' | 'improved' | 'same' }[];
  rehab?: RehabState;
  reviewDate?: string;
  notes: string;
}

export const RED_FLAGS = [
  'New weakness, numbness, slurred speech, facial droop or double vision',
  'Sudden severe headache or neck pain',
  'Cannot stand or walk unaided',
  'Sudden hearing loss',
  'Fainting, chest pain or palpitations',
  'Vertigo after recent head or neck trauma',
];
