import { z } from 'zod';
import { history as hx, findings as fx, plan as px } from '@vcp/engine';

/** Case-history answers: only known fields and option ids are accepted. */
export const historySchema = z
  .object(
    Object.fromEntries(
      (Object.keys(hx.HISTORY_OPTIONS) as hx.HistoryField[]).map((f) => {
        const ids = hx.HISTORY_OPTIONS[f].map(([id]) => id) as [string, ...string[]];
        const one = z.enum(ids);
        return [f, (hx.isSingleField(f) ? one : z.array(one).max(ids.length)).optional()];
      }),
    ),
  )
  .strict();


const dh = z
  .object({
    dir: z.enum(['none', 'upT', 'downT', 'pureDown', 'horiz']).optional(),
    tor: z.enum(['R', 'L', 'unclear']).optional(),
    lat: z.enum(['yes', 'no']).optional(),
    dur: z.enum(['lt60', 'gt60']).optional(),
    latencySec: z.number().min(0).max(600).optional(),
    durationSec: z.number().min(0).max(3600).optional(),
  })
  .strict();

const ids = (opts: readonly (readonly [string, string])[]) => z.enum(opts.map(([id]) => id) as [string, ...string[]]);
const db = z.number().min(-20).max(130);
const earAudio = z
  .object({ ac: z.partialRecord(z.enum(fx.FREQS.map(String) as [string, ...string[]]), db).optional(), bc: z.partialRecord(z.enum(fx.FREQS.map(String) as [string, ...string[]]), db).optional() })
  .strict();
const reading = z.object({ sys: z.number().min(40).max(280).optional(), dia: z.number().min(20).max(180).optional(), hr: z.number().min(20).max(250).optional() }).strict();

/** Audiology, vestibular laboratory, balance, functional tests and imaging. */
export const testsSchema = z
  .object({
    au: z
      .object(
        Object.fromEntries(
          (Object.keys(fx.AU_OPTIONS) as fx.AuKey[]).map((k) => {
            const one = ids(fx.AU_OPTIONS[k]);
            return [k, (fx.isPerEar(k) ? z.object({ R: one.optional(), L: one.optional() }).strict() : one).optional()];
          }),
        ),
      )
      .strict()
      .optional(),
    audiogram: z.object({ R: earAudio.optional(), L: earAudio.optional() }).strict().optional(),
    vhitGains: z.partialRecord(z.enum(['latR', 'latL', 'antR', 'antL', 'postR', 'postL']), z.number().min(0).max(2)).optional(),
    caloric: z.partialRecord(z.enum(['rw', 'rc', 'lw', 'lc']), z.number().min(0).max(200)).optional(),
    stand: z
      .object({ lying: reading.optional(), min1: reading.optional(), min3: reading.optional(), min10: reading.optional(), symptoms: z.boolean().optional() })
      .strict()
      .optional(),
    fn: z
      .object({
        ...Object.fromEntries((Object.keys(fx.FN_CHOICES) as fx.FnChoiceKey[]).map((k) => [k, ids(fx.FN_CHOICES[k]).optional()])),
        ...Object.fromEntries((Object.keys(fx.FN_NUMBERS) as fx.FnNumberKey[]).map((k) => [k, z.number().min(-90).max(1000).optional()])),
      })
      .strict()
      .optional(),
    imaging: z
      .object({
        done: z.array(ids(fx.IMAGING_OPTIONS.done)).max(20).optional(),
        find: z.array(ids(fx.IMAGING_OPTIONS.find)).max(30).optional(),
        side: ids(fx.IMAGING_OPTIONS.side).optional(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const positionalSchema = z
  .object({
    performed: z.array(z.enum(['dhR', 'dhL', 'slR', 'slL', 'hang', 'roll', 'bow'])).max(7),
    dhR: dh.optional(),
    dhL: dh.optional(),
    slR: dh.optional(),
    slL: dh.optional(),
    hang: dh.optional(),
    roll: z
      .object({
        dir: z.enum(['none', 'geo', 'apo']).optional(),
        str: z.enum(['R', 'L', 'eq']).optional(),
        dur: z.enum(['lt60', 'gt60']).optional(),
      })
      .strict()
      .optional(),
    bow: z
      .object({ bow: z.enum(['R', 'L', 'none']).optional(), lean: z.enum(['R', 'L', 'none']).optional() })
      .strict()
      .optional(),
    vertigo: z.enum(['yes', 'no']).optional(),
  })
  .strict();

export const precautionSchema = z.enum(['neck', 'neckInj', 'vasc', 'cardiac', 'back', 'mobility', 'osteo', 'eye', 'preg', 'anx', 'trauma', 'recur', 'csh']);

export const hintsSchema = z
  .object({
    gate: z
      .object({
        continuous: z.enum(['yes', 'no']).optional(),
        sinceOnset: z.enum(['lt24h', '1to7d', '1to2w', 'gt2w']).optional(),
        nystagmus: z.enum(['spontaneous', 'none', 'positionalOnly', 'cannotAssess']).optional(),
        redFlags: z.enum(['none', 'yes']).optional(),
        neckSafe: z.enum(['yes', 'no']).optional(),
      })
      .strict()
      .default({}),
    exam: z
      .object({
        headImpulseR: z.enum(['abnormal', 'normal', 'notDone']).optional(),
        headImpulseL: z.enum(['abnormal', 'normal', 'notDone']).optional(),
        nystagmus: z.enum(['unidirectional', 'directionChanging', 'verticalTorsional', 'none']).optional(),
        nystagmusDir: z.enum(['R', 'L']).optional(),
        skew: z.enum(['none', 'present', 'notDone']).optional(),
        hearing: z.enum(['normal', 'newLoss', 'oldLoss', 'notDone']).optional(),
        gait: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal('notDone')]).optional(),
        verticalGazeEvoked: z.boolean().optional(),
        saccadicPursuit: z.boolean().optional(),
        faceSigns: z.boolean().optional(),
        bulbarSigns: z.boolean().optional(),
        limbAtaxia: z.boolean().optional(),
        drowsy: z.boolean().optional(),
        horner: z.boolean().optional(),
        hoarse: z.boolean().optional(),
        cannotSitUnaided: z.boolean().optional(),
        headTiltOrEyesNotStraight: z.boolean().optional(),
      })
      .strict()
      .default({}),
  })
  .strict();

/** Video-oculography measurements attached to a test (no video is stored, only the derived numbers). */
export const vogSchema = z
  .object({
    test: z.enum(['dhR', 'dhL', 'slR', 'slL', 'hang', 'rollR', 'rollL', 'spontaneous']),
    recordedAt: z.string().max(40),
    present: z.boolean(),
    horizontal: z.enum(['R', 'L']).nullable(),
    vertical: z.enum(['up', 'down']).nullable(),
    peakSpv: z.number().min(0).max(1000),
    latencySec: z.number().nullable(),
    durationSec: z.number().nullable(),
    /** slow-phase velocity per second, for the trace */
    spv: z.array(z.tuple([z.number(), z.number(), z.number()])).max(1200),
  })
  .strict();

export const visitDataSchema = z
  .object({
    complaint: z.string().max(4000).default(''),
    history: historySchema.default({}),
    age: z.number().int().min(0).max(120).optional(),
    severeFalls: z.boolean().optional(),
    precautions: z.array(precautionSchema).max(20).default([]),
    redFlags: z.array(z.string().max(200)).max(20).default([]),
    positional: positionalSchema.default({ performed: [] }),
    chosenCandidate: z.string().max(20).optional(),
    hints: hintsSchema.optional(),
    tests: testsSchema.default({}),
    // proforma answers: option labels, numbers or short text keyed by question id
    proforma: z
      .object({
        cx: z.enum(['avs', 'rsv', 'walk']),
        a: z.record(z.string().regex(/^[a-zA-Z0-9_]{1,40}$/), z.union([z.string().max(500), z.number(), z.array(z.string().max(200)).max(20)])).refine((r) => Object.keys(r).length <= 400 && !Object.keys(r).some((k) => k === 'name' || k === 'mrn'), 'Proforma answers must not hold the name or record number'),
        skip: z.record(z.string().max(40), z.boolean()).optional(),
      })
      .strict()
      .optional(),
    vog: z.array(vogSchema).max(20).default([]),
    treatmentLog: z
      .array(z.object({ at: z.string().max(40), maneuver: z.string().max(40), side: z.enum(['R', 'L']).nullable(), result: z.enum(['', 'resolved', 'improved', 'same']) }).strict())
      .max(50)
      .default([]),
    rehab: z
      .object({
        off: z.record(z.string().regex(/^[a-z]{2,8}$/), z.boolean()).optional(),
        add: z.array(z.enum(Object.keys(px.EXERCISES) as [string, ...string[]])).max(40).optional(),
        remove: z.array(z.enum(Object.keys(px.EXERCISES) as [string, ...string[]])).max(40).optional(),
        msq: z.record(z.string().regex(/^(?:[0-9]|1[0-5])$/), z.object({ i: z.number().int().min(0).max(5).optional(), d: z.number().int().min(0).max(3).optional() }).strict()).optional(),
      })
      .strict()
      .optional(),
    reviewDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    notes: z.string().max(20000).default(''),
  })
  .strict();

export type VisitData = z.infer<typeof visitDataSchema>;

export const identitySchema = z
  .object({
    name: z.string().min(1).max(200),
    dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    mrn: z.string().max(100).optional(),
    sex: z.enum(['female', 'male', 'other', 'unknown']).optional(),
    phone: z.string().max(50).optional(),
    email: z.string().email().max(200).optional(),
    notes: z.string().max(2000).optional(),
  })
  .strict();

export type Identity = z.infer<typeof identitySchema>;

export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
