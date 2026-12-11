import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import type { VisitEvaluation } from './evaluate.ts';
import type { VisitData } from './schemas.ts';

/**
 * AI clinical assistant (Claude).
 *
 * Privacy: only STRUCTURED findings are sent: age band, precautions, red-flag labels,
 * positional and HINTS+ findings, video-oculography numbers and the rule engine's output.
 * No name, date of birth, MRN, contact details or free text (free text can contain names).
 * Before using this with real patients, the clinic needs a data-processing agreement
 * with Anthropic that covers health data in its jurisdiction.
 *
 * The rule engine stays authoritative: the assistant explains, cross-checks and drafts;
 * it never replaces the engine's red flags.
 */

export const MODEL = 'claude-opus-5-5';

export const AssistantOutput = z.object({
  summary: z.string().describe('Two to four sentences: what the findings show, in clinical language.'),
  differential: z
    .array(
      z.object({
        condition: z.string(),
        likelihood: z.enum(['leading', 'possible', 'less likely', 'must exclude']),
        supporting: z.array(z.string()),
        against: z.array(z.string()),
      }),
    )
    .describe('Ordered list, most likely first. Include dangerous conditions that must be excluded.'),
  agreesWithEngine: z.boolean().describe('Whether the rule engine result fits the findings.'),
  engineConcerns: z.array(z.string()).describe('Anything in the engine output that looks inconsistent with the findings. Empty if none.'),
  redFlags: z.array(z.string()),
  nextSteps: z.array(z.string()).describe('Concrete next tests or actions, in order.'),
  missingData: z.array(z.string()).describe('Findings that would change the assessment if recorded.'),
  reportDraft: z.string().describe('A short clinical report paragraph the clinician can edit. No patient identifiers.'),
  answer: z.string().nullable().describe("Answer to the clinician's question, or null if no question was asked."),
});
export type AssistantOutput = z.infer<typeof AssistantOutput>;

/** Fixed system prompt: kept byte-identical across requests so it is served from the prompt cache. */
const SYSTEM = `You are a clinical decision-support assistant in a vestibular (dizziness and balance) clinic.
Your readers are trained audiologists, physiotherapists, ENT surgeons and neurologists.

You receive one visit as structured JSON: patient factors, the structured case history (answer ids from fixed lists), audiology / vestibular laboratory / balance / functional / imaging results (with the engine's derived findings), positional test findings, HINTS+ findings, video-oculography measurements, and the output of the clinic's deterministic rule engine (BPPV canal finder based on Bárány Society criteria and the AAO-HNS 2017 guideline; HINTS+ interpretation following GRACE-3; a weighted history differential with a Bárány syndrome layer).

How to work:
- Reason from the findings. Use Bárány Society ICVD criteria, AAO-HNS BPPV guideline (2017) and GRACE-3 (2023).
- Treat the rule engine as a careful colleague: check it, and say plainly where the findings do not fit its result.
- Safety first. Any central sign (normal head impulse with spontaneous nystagmus, direction-changing nystagmus, skew, new hearing loss in acute vestibular syndrome, gait grade 2–3, pure downbeat or non-fatiguing positional nystagmus, neurological signs) must appear in redFlags and the differential must list stroke or other central causes as "must exclude".
- Never downgrade a red flag raised by the engine.
- Say what is missing when the data cannot support a conclusion. Do not invent findings.
- Video-oculography numbers come from a webcam: torsion is not measured, and amplitudes are estimates.
- Write in plain clinical English. Use the patient's side as right/left, not the examiner's.
- You support the clinician's judgement; you do not make the diagnosis.`;

/** Build the de-identified payload. Exported for tests: nothing identifying may leave the server. */
import { proforma as pfx, carePlan } from '@vcp/engine';

function proformaStructured(p: NonNullable<VisitData['proforma']>) {
  const q = new Map(pfx.PF[p.cx].sec.flatMap((s) => s.items).map((i) => [i.id, i]));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p.a)) {
    const item = q.get(k.replace(/_(R|L|[a-zA-Z0-9]+)$/, '')) ?? q.get(k);
    if (!item || item.txt || item.num) continue;
    out[k] = v;
  }
  return out;
}

export function deidentify(data: VisitData, evaluation: VisitEvaluation) {
  const ageBand = data.age == null ? null : data.age >= 90 ? '90+' : `${Math.floor(data.age / 10) * 10}–${Math.floor(data.age / 10) * 10 + 9}`;
  return {
    patient: { ageBand, precautions: data.precautions, severeFalls: !!data.severeFalls, redFlagCount: data.redFlags.length },
    // structured answers only (option ids from a fixed list); the free-text complaint is never sent
    caseHistory: data.history,
    positional: data.positional,
    // numbers and option ids only; the imaging date is left out
    // proforma: structured answers only; free-text fields (name, MRN, notes, medicines) are dropped
    proforma: data.proforma ? { complaint: data.proforma.cx, answers: proformaStructured(data.proforma) } : null,
    testResults: { ...data.tests, ...(data.tests.imaging ? { imaging: { ...data.tests.imaging, date: undefined } } : {}) },
    hints: data.hints ?? null,
    videoOculography: data.vog.map((v) => ({
      test: v.test,
      present: v.present,
      horizontal: v.horizontal,
      vertical: v.vertical,
      peakSlowPhaseVelocityDegPerSec: Math.round(v.peakSpv * 10) / 10,
      latencySec: v.latencySec,
      durationSec: v.durationSec,
    })),
    maneuversDone: data.treatmentLog.map((t) => ({ maneuver: t.maneuver, side: t.side, retest: t.result || null })),
    ruleEngine: {
      bppvWorkingDiagnosis: evaluation.bppv.working.map((w) => ({ code: w.code, label: w.label, refer: w.refer })),
      bppvCandidatesRemaining: evaluation.bppv.remaining,
      multiCanal: evaluation.bppv.multiCanal,
      unexplainedPositionalFindings: evaluation.bppv.unexplained,
      treatment: evaluation.bppv.plans.map((p) => ({ for: p.candidate, primary: p.plan.primary?.name ?? null, side: p.plan.primary?.side ?? null })),
      hints: evaluation.hints ? { gate: evaluation.hints.gate.title, result: evaluation.hints.result.kind, centralSigns: evaluation.hints.result.central.map((c) => c[1]) } : null,
      testFindings: evaluation.tests.findings.map((f) => f.text),
      historySyndrome: evaluation.history.syndrome,
      historyDifferential: evaluation.history.differential.slice(0, 8).map((c) => ({ condition: c.name, score: c.score, band: c.band, for: c.pro, against: c.con })),
      alerts: evaluation.alerts,
      ...(() => {
        const cp = carePlan(data, evaluation);
        return {
          referrals: cp.referrals.map((r) => ({ to: r.to, urgency: r.urgency, why: r.why })),
          rehabProblems: cp.rehab.problems.filter((x) => !x.off).map((x) => x.label),
          rehabExercises: cp.rehab.exercises,
        };
      })(),
    },
  };
}

export class AssistantError extends Error {}

export function createAssistant(apiKey: string, client = new Anthropic({ apiKey })) {
  return async ({ evaluation, data, question }: { evaluation: VisitEvaluation; data: VisitData; question?: string }): Promise<AssistantOutput & { model: string }> => {
    const payload = deidentify(data, evaluation);
    const content = `Visit findings (JSON):\n${JSON.stringify(payload, null, 2)}${question ? `\n\nClinician's question: ${question}` : '\n\nNo specific question: give the assessment.'}`;
    let response;
    try {
      response = await client.beta.messages.parse({
        model: MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        // if a safety classifier declines, the API re-runs the request on a suitable model
        fallbacks: 'default',
        output_config: { effort: 'high', format: betaZodOutputFormat(AssistantOutput) },
        system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content }],
      });
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) throw new AssistantError('The AI assistant is busy. Try again in a minute.');
      if (e instanceof Anthropic.AuthenticationError) throw new AssistantError('The AI assistant is misconfigured (API key).');
      if (e instanceof Anthropic.APIError) throw new AssistantError(`The AI assistant failed (${e.status ?? 'network'}).`);
      throw e;
    }
    if (response.stop_reason === 'refusal') throw new AssistantError('The AI assistant declined this request.');
    if (response.stop_reason === 'max_tokens' || !response.parsed_output) throw new AssistantError('The AI assistant returned an incomplete answer. Try again.');
    return { ...response.parsed_output, model: response.model };
  };
}
