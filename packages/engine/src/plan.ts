// Care plan: referrals, recommendations and the vestibular rehabilitation program.
// Ported from v85 (referrals(), recommendations(), vrProblems(), VRX, vrProgram(), vrCautions(),
// VROM) onto the structured visit record. Doses follow the APTA Academy of Neurologic Physical
// Therapy clinical practice guideline for peripheral vestibular hypofunction (Hall et al. 2022).
import { MANEUVERS, type ManeuverKey, type Precaution } from './bppv.ts';
import type { RankedCondition } from './history.ts';
import { fnTag, type AuAnswers, type FnAnswers } from './findings.ts';
import type { VisitEvaluation, VisitInput } from './visit.ts';

// ---------------------------------------------------------------------------
// Shared reading of the visit

export type RetestResult = 'resolved' | 'improved' | 'same' | '';
export interface TreatmentEntry {
  at: string;
  maneuver: string;
  side: 'R' | 'L' | null;
  result: string;
}

/** What the clinician chose on the rehabilitation tab. */
export interface RehabState {
  /** problems the clinician switched off */
  off?: Record<string, boolean>;
  /** exercises added or removed by hand */
  add?: string[];
  remove?: string[];
  /** Motion Sensitivity Quotient: intensity 0–5 and duration 0–3 per position */
  msq?: Record<string, { i?: number; d?: number }>;
}

export interface PlanInput extends VisitInput {
  treatmentLog?: TreatmentEntry[];
  rehab?: RehabState;
  reviewDate?: string;
}

interface Read {
  d: readonly RankedCondition[];
  sc: (id: string) => number;
  top: (n: number) => string[];
  h: PlanInput['history'];
  has: (field: keyof PlanInput['history'], id: string) => boolean;
  is: (field: keyof PlanInput['history'], id: string) => boolean;
  au: AuAnswers;
  fn: FnAnswers;
  rf: (find: string) => boolean;
  vR: boolean;
  vL: boolean;
  calR: boolean;
  calL: boolean;
  uni: boolean;
  bil: boolean;
  central: boolean;
  acute: boolean;
  age: number;
  neuroReal: string[];
  failedManeuvers: number;
  bppv: { label: string; code: string }[];
}

function read(p: PlanInput, ev: VisitEvaluation): Read {
  const d = ev.history.differential;
  const h = p.history;
  const au = ev.tests.au;
  const fn = p.tests.fn ?? {};
  const has = (f: keyof typeof h, id: string) => {
    const v = h[f] as unknown;
    return Array.isArray(v) ? v.includes(id) : v === id;
  };
  const vhit = au.vhit ?? {};
  const vR = vhit.R === 'reduced' && vhit.L !== 'reduced';
  const vL = vhit.L === 'reduced' && vhit.R !== 'reduced';
  const calR = au.cal === 'uwR';
  const calL = au.cal === 'uwL';
  const bil = (vhit.R === 'reduced' && vhit.L === 'reduced') || au.cal === 'bilateral' || au.rot === 'reducedBoth' || ['mild', 'severe', 'bedside'].includes(au.vorq ?? '');
  const finds = new Set(p.tests.imaging?.find ?? []);
  return {
    d,
    sc: (id) => d.find((c) => c.id === id)?.score ?? 0,
    top: (n) => d.slice(0, n).map((c) => c.id),
    h,
    has,
    is: has,
    au,
    fn,
    rf: (f) => finds.has(f as never),
    vR,
    vL,
    calR,
    calL,
    uni: !bil && (vR || vL || calR || calL),
    bil,
    central: ev.tests.central,
    acute: h.course === 'single' && (h.dur === 'days' || h.dur === 'h12to3d'),
    age: p.age ?? h.age ?? 0,
    neuroReal: (h.neuro ?? []).filter((x) => x !== 'none' && x !== 'faint'),
    failedManeuvers: (p.treatmentLog ?? []).filter((t) => t.result === 'same').length,
    bppv: ev.bppv.working.filter((w) => !w.refer).map((w) => ({ label: w.label, code: w.code })),
  };
}

// ---------------------------------------------------------------------------
// Referrals

export type Urgency = 0 | 1 | 2 | 3;
export const URGENCY: Record<Urgency, { label: string; level: 'ok' | 'info' | 'warn' | 'bad' }> = {
  0: { label: 'Optional', level: 'info' },
  1: { label: 'Routine', level: 'ok' },
  2: { label: 'Urgent', level: 'warn' },
  3: { label: 'Emergency', level: 'bad' },
};
export interface Referral {
  to: string;
  urgency: Urgency;
  why: string[];
}

export function referrals(p: PlanInput, ev: VisitEvaluation): Referral[] {
  const r = read(p, ev);
  const { sc, has, au, rf } = r;
  const R: Record<string, Referral> = {};
  const add = (to: string, u: Urgency, why: string) => {
    const x = (R[to] ??= { to, urgency: 0, why: [] });
    x.urgency = Math.max(x.urgency, u) as Urgency;
    if (!x.why.includes(why)) x.why.push(why);
  };
  const ED = 'Emergency department / stroke team';
  const PHYSIO = 'Vestibular physiotherapy (rehabilitation)';
  // emergency
  if (r.neuroReal.length) add(ED, 3, 'Neurological symptoms with the dizziness');
  if (sc('stroke') >= 6) add(ED, 3, 'History / findings suggest posterior-circulation stroke or TIA');
  if (p.history.course === 'single' && (au.skew === 'skew' || au.gaze === 'dirChanging' || au.spont === 'vertTors' || au.spont === 'notSuppressed'))
    add(ED, 3, 'Central signs with acute vertigo');
  if (ev.hints && (ev.hints.result.kind === 'central' || ev.hints.gate.kind === 'emerg')) add(ED, 3, 'HINTS+: central pattern or red flags');
  if (rf('acuteInfarct') || rf('vbStenosis')) add(ED, 3, `Imaging: ${rf('acuteInfarct') ? 'acute infarct' : 'vertebral / basilar stenosis or dissection'}`);
  if (has('auto', 'chest') || has('syncS', 'exertionLying')) add('Cardiology / acute medical team', 3, has('auto', 'chest') ? 'Chest pain / breathlessness' : 'Blackout during exercise or lying down');
  else if (has('syncS', 'familySCD')) add('Cardiology / acute medical team', 2, 'Family history of sudden death');
  if (sc('cardiac') >= 5) add('Cardiology / acute medical team', 2, 'Features of cardiac syncope / arrhythmia');
  // neurology
  if (sc('central') >= 4) add('Neurology', 2, 'Possible central cause');
  if (p.history.course !== 'single' && (au.oculo === 'abnormal' || au.gaze === 'dirChanging' || au.hsn === 'perverted')) add('Neurology', 2, 'Central oculomotor signs on testing');
  if (ev.bppv.working.some((w) => w.refer)) add('Neurology', 2, 'Positional nystagmus that looks central (pure / persistent downbeat)');
  if (rf('posteriorFossa') || rf('demyelination') || rf('chiari')) add('Neurology', 2, 'Imaging: central structural finding');
  if (has('syncS', 'seizureSigns')) add('Neurology', 2, 'Tongue biting / jerking / confusion: possible seizure');
  if (sc('vm') >= 6 && !(r.age > 0 && r.age < 18)) add('Neurology', 1, 'Vestibular migraine management');
  if (sc('vp') >= 6) add('Neurology', 1, 'Possible vestibular paroxysmia');
  if (sc('mdds') >= 6) add('Neurology', 1, 'Possible mal de débarquement');
  if (r.failedManeuvers >= 2) {
    add('Neurology', 2, 'BPPV not responding to repeated correct maneuvers');
    add('ENT', 2, 'BPPV not responding to repeated correct maneuvers');
  }
  // ENT
  const snLoss = (['R', 'L'] as const).some((e) => au.type?.[e] === 'sn' && au.deg?.[e] && au.deg[e] !== 'normal' && au.deg[e] !== 'nd');
  if ((has('ear', 'hl') && p.history.hearPat === 'sudden') || (p.history.course === 'single' && snLoss)) add('ENT', 2, 'Sudden sensorineural hearing loss (treatment window of days)');
  if (au.asym === 'worseR' || au.asym === 'worseL' || au.abr?.R === 'abnormal' || au.abr?.L === 'abnormal')
    add('ENT', 2, 'Asymmetric hearing / retrocochlear signs: MRI of the internal auditory meatus');
  if (rf('schwannoma')) add('ENT', 2, 'Imaging: vestibular schwannoma / CPA lesion (ENT / neurosurgery)');
  else if (sc('schw') >= 8) add('ENT', 2, 'Features of vestibular schwannoma');
  if (sc('md') >= 6) add('ENT', 1, "Probable Ménière's disease");
  if (sc('scds') >= 6 || rf('scd') || rf('thirdWindow') || au.cvemp?.R === 'enhanced' || au.cvemp?.L === 'enhanced') add('ENT', 1, 'Third-window signs (superior canal dehiscence?)');
  if (sc('plf') >= 5 || au.fist === 'posR' || au.fist === 'posL') add('ENT', 2, 'Possible perilymph fistula');
  const me = (['R', 'L'] as const).some((e) => ['perforation', 'discharge', 'effusion'].includes(au.oto?.[e] ?? '') || au.tymp?.[e] === 'B');
  if (me || has('ear', 'pain') || rf('cholesteatoma')) add('ENT', (['R', 'L'] as const).some((e) => au.oto?.[e] === 'discharge') ? 2 : 1, 'Middle-ear findings / ear discharge');
  if (r.bil) add('ENT', 1, 'Bilateral vestibular loss: find the cause');
  if (sc('lab') >= 8) add('ENT', 2, 'Labyrinthitis with hearing loss');
  else if (sc('vn') >= 8) add('ENT', 1, 'Acute vestibular neuritis (early medical review)');
  // GP
  const oh = ['classic', 'delayed', 'initial'].includes(au.bp ?? '');
  if (oh || (sc('ortho') >= 6 && sc('ortho') >= sc('pots')))
    add('GP / physician', 1, oh ? 'Orthostatic blood-pressure drop: medicines and fluids review' : 'Probable orthostatic dizziness: lying–standing BP, medicines and fluids review');
  if (au.bp === 'pots' || sc('pots') >= 6) add('GP / physician', 1, 'POTS pattern: physician assessment');
  if (sc('sync') >= 6) add('GP / physician', 1, 'Reflex syncope: ECG and lying–standing BP');
  if (sc('drug') >= 5 || (has('meds', 'suppressants') && p.history.course === 'chronic')) add('GP / physician', 1, 'Medication review (including long-term vestibular suppressants)');
  if (p.precautions.includes('recur' as Precaution)) add('GP / physician', 1, 'Recurrent BPPV: consider checking vitamin D');
  // rehabilitation and psychology
  if (sc('uvh') >= 5 || (r.uni && p.history.course !== 'single')) add(PHYSIO, 1, 'Unilateral vestibular loss: gaze stabilisation and balance');
  if (sc('bvp') >= 5) add(PHYSIO, 1, 'Bilateral vestibular loss: substitution and balance training');
  if (sc('pvp') >= 5) add(PHYSIO, 1, 'Age-related / multisensory imbalance: balance and falls program');
  if (sc('vn') >= 8) add(PHYSIO, 1, 'After the acute phase of vestibular neuritis');
  const pppdLead = r.top(2).includes('pppd') && sc('pppd') >= 8;
  if (pppdLead) add(PHYSIO, 1, 'PPPD: habituation-based rehabilitation');
  if (sc('ms') >= 8) add(PHYSIO, 1, 'Motion sickness: graded habituation');
  if (au.gait === 'abnormal' || au.ctsib === 'vestibular' || p.history.falls === 'multiple' || ev.tests.fallRisk) add(PHYSIO, 1, 'Balance impairment / falls');
  if (sc('cervico') >= 6 || rf('cspondylosis')) add(PHYSIO, 1, 'Neck assessment (cervicogenic component)');
  if (pppdLead || (sc('anx') >= 5 && r.top(3).includes('anx'))) add('Psychology / CBT', 1, pppdLead ? 'PPPD: CBT alongside rehabilitation' : 'Anxiety / panic contributing to dizziness');
  if (has('med', 'vision') && (p.history.falls === 'one' || p.history.falls === 'multiple')) add('Optometry / ophthalmology', 1, 'Poor vision with falls');
  return Object.values(R).sort((a, b) => b.urgency - a.urgency);
}

// ---------------------------------------------------------------------------
// Management summary per condition (v85 MGMT)

export const MANAGEMENT: Record<string, string> = {
  stroke: 'Emergency referral now (stroke pathway). No positional maneuvers.',
  tia: 'Same-day stroke assessment (TIA pathway). No positional maneuvers.',
  central: 'Neurology referral and imaging as advised. Do not treat as a peripheral disorder.',
  cardiac: 'Prompt GP / cardiology review (ECG) before provocative testing.',
  bppv: 'BPPV protocol: canal-specific repositioning, retest, review within 1 month.',
  vn: 'Doctor review early (anti-sickness short-term only); then vestibular rehabilitation (gaze stabilisation, balance). Recheck vHIT / calorics in 6–12 weeks.',
  lab: 'Urgent ENT if the hearing loss is sudden (treatment window of days); serial audiograms; vestibular rehabilitation once settled.',
  md: 'ENT management; serial audiograms; hearing aids / tinnitus care; vestibular rehabilitation between attacks for residual imbalance.',
  vm: 'GP / neurology for migraine management; trigger diary and lifestyle; vestibular rehabilitation for motion sensitivity.',
  pppd: 'Explain the diagnosis; vestibular rehabilitation with habituation; CBT; medication via the doctor.',
  bvp: 'ENT / neurology to find the cause; vestibular rehabilitation (substitution, balance); falls prevention; avoid ototoxic drugs.',
  pvp: 'Balance and falls-prevention program (physiotherapy); review vision, footwear and medicines.',
  uvh: 'Vestibular rehabilitation: gaze stabilisation, balance and habituation exercises.',
  vp: 'ENT / neurology: MRI with high-resolution sequences; the doctor may trial carbamazepine or oxcarbazepine.',
  scds: 'ENT: high-resolution CT; counsel on triggers; surgery is an option for disabling cases.',
  plf: 'ENT review; avoid straining, heavy lifting and forceful nose-blowing.',
  ortho: 'GP: medication review, fluids, slow rising; repeat lying–standing BP.',
  pots: 'Physician review; fluids and salt as advised; compression; graded recumbent exercise.',
  sync: 'GP: ECG and lying–standing BP; counter-manoeuvres; avoid triggers.',
  cervico: 'Neck physiotherapy after BPPV is excluded with modified tests (diagnosis of exclusion).',
  mdds: 'Neurology / specialist centre; reassurance; readaptation therapy where available.',
  schw: 'ENT: MRI of the internal auditory meatus with contrast; audiological monitoring; hearing rehabilitation.',
  anx: 'GP / psychology; breathing control; vestibular rehabilitation if a vestibular disorder co-exists.',
  drug: 'Medication review with the doctor / pharmacist; reduce vestibular suppressants.',
  ome: 'GP / ENT treatment of the ear; re-test hearing afterwards.',
  ms: 'Explain triggers; graded habituation (vestibular rehabilitation); practical strategies (front seat, look at the horizon, limit screen time); medicine only via the doctor. Screen for vestibular migraine.',
  vmc: 'Paediatric ENT / neurology; headache diary, sleep and trigger management; exclude ear, eye and hearing causes.',
  rvc: 'Paediatric ENT / neurology; full audiological and vestibular assessment; follow up, as many later develop migraine.',
};

// ---------------------------------------------------------------------------
// Rehabilitation: problems

export interface RehabProblem {
  id: string;
  label: string;
  evidence: string[];
  severity: 'mod' | 'high';
  off: boolean;
}

export const MSQ_POSITIONS = [
  'Sitting → lying on the back',
  'Lying on the back → onto the LEFT side',
  'Lying on the back → onto the RIGHT side',
  'Lying on the back → sitting up',
  'LEFT Dix–Hallpike (head turned left, lie back)',
  'Up from the LEFT Hallpike',
  'RIGHT Dix–Hallpike',
  'Up from the RIGHT Hallpike',
  'Sitting, nose to LEFT knee',
  'Head up from the LEFT knee',
  'Sitting, nose to RIGHT knee',
  'Head up from the RIGHT knee',
  'Sitting: turn the head side to side 5 times',
  'Sitting: nod the head up and down 5 times',
  'Standing: turn 180° to the RIGHT',
  'Standing: turn 180° to the LEFT',
] as const;

/** Motion Sensitivity Quotient (Smith-Wheelock et al.): (sum of scores × positions provoking) / 20.48. */
export function msqScore(m: RehabState['msq'] = {}) {
  let tot = 0;
  let n = 0;
  const scores = MSQ_POSITIONS.map((_, i) => {
    const r = m[String(i)] ?? {};
    const s = (r.i ?? 0) + (r.d ?? 0);
    if (s > 0) {
      tot += s;
      n++;
    }
    return s;
  });
  const msq = n ? (tot * n) / 20.48 : 0;
  return { scores, msq, any: Object.keys(m).length > 0, band: msq > 30 ? ('severe' as const) : msq > 10 ? ('moderate' as const) : ('mild' as const) };
}

const nameOf = (r: Read, ids: string[]) => r.d.find((c) => ids.includes(c.id))?.name;

export function rehabProblems(p: PlanInput, ev: VisitEvaluation): RehabProblem[] {
  const r = read(p, ev);
  const { has, au, fn } = r;
  const d = r.d;
  const lead = new Set(d.filter((c, i) => i === 0 || (i < 3 && c.score >= 0.8 * (d[0]?.score ?? 0) && c.score >= 5)).map((c) => c.id));
  const any = (ids: string[]) => ids.some((x) => lead.has(x));
  const off = p.rehab?.off ?? {};
  const out: RehabProblem[] = [];
  const add = (id: string, label: string, ev: (string | false | undefined | null)[], severity: 'mod' | 'high' = 'mod', weakOnly?: RegExp) => {
    const e = ev.filter((x): x is string => !!x);
    if (!e.length || (weakOnly && e.every((x) => weakOnly.test(x)))) return;
    out.push({ id, label, evidence: e, severity, off: !!off[id] });
  };
  const side = r.vR || r.calR ? 'RIGHT' : r.vL || r.calL ? 'LEFT' : null;
  const msq = msqScore(p.rehab?.msq);
  if (!r.bil)
    add(
      'uvh',
      `Unilateral vestibular hypofunction${side ? ` · ${side}` : ''}${r.acute ? ' (acute / subacute)' : ''}`,
      [
        (r.vR || r.vL) && `vHIT: reduced gain on the ${r.vR ? 'right' : 'left'}`,
        r.calR && 'Caloric: right weakness',
        r.calL && 'Caloric: left weakness',
        (fn.gst === 'reducedR' || fn.gst === 'reducedL') && `Gaze stabilisation test reduced to the ${fn.gst === 'reducedR' ? 'right' : 'left'}`,
        (au.spont === 'beatR' || au.spont === 'beatL' || au.nyst2 === 'peripheral') && 'Spontaneous nystagmus (peripheral)',
        (au.hsn === 'beatR' || au.hsn === 'beatL') && 'Head-shake nystagmus',
        (au.fukuda === 'turnR' || au.fukuda === 'turnL') && 'Fukuda: turns to one side',
        any(['vn', 'uvh', 'lab']) && `Diagnosis: ${nameOf(r, ['vn', 'uvh', 'lab'])}`,
      ],
      r.uni ? 'high' : 'mod',
    );
  add(
    'bvh',
    'Bilateral vestibular hypofunction (or presbyvestibulopathy)',
    [
      r.bil && 'vHIT / caloric / chair: reduced on both sides',
      fn.gst === 'reducedBoth' && 'Gaze stability reduced both ways',
      au.dva === 'abnormal' && 'Dynamic visual acuity abnormal',
      au.ctsib === 'vestibular' && 'Falls on foam with eyes closed',
      has('feel', 'oscillopsia') && 'Oscillopsia with head movement',
      any(['bvp', 'pvp', 'oto', 'canvas']) && `Diagnosis: ${nameOf(r, ['bvp', 'pvp', 'oto', 'canvas'])}`,
      has('trig', 'dark') && 'Worse in the dark or on uneven ground',
    ],
    r.bil ? 'high' : 'mod',
    /dark|Dynamic visual|foam|Oscillopsia/,
  );
  add('vis', 'Visual and motion sensitivity (needs habituation)', [
    fn.vvas != null && fn.vvas >= 40 && `VVAS ${fn.vvas}`,
    fn.npq != null && fn.npq >= 27 && `NPQ ${fn.npq}`,
    has('trig', 'visual') && 'Worse in busy visual places',
    (has('pppdS', 'visual') || has('pppdS', 'motion')) && 'PPPD features: visual / motion provocation',
    fn.mssq != null && fn.mssq >= 75 && 'MSSQ upper quartile',
    any(['pppd', 'vm', 'ms', 'mdds']) && `Diagnosis: ${nameOf(r, ['pppd', 'vm', 'ms', 'mdds'])}`,
    msq.msq >= 11 && `MSQ ${msq.msq.toFixed(0)}`,
  ]);
  add(
    'pos',
    'Positional vertigo',
    [r.bppv.length > 0 && 'BPPV found: treat with the repositioning maneuver first', lead.has('bppv') && !r.bppv.length && 'BPPV is likely on the history: positional tests first', has('trig', 'lying') && 'Brought on by lying down / turning in bed'],
    'mod',
    /turning in bed/,
  );
  add('bal', 'Postural (standing) instability', [
    au.ctsib === 'vestibular' || au.ctsib === 'other' ? 'mCTSIB abnormal' : false,
    au.romberg === 'positive' && 'Romberg positive',
    (fn.srom === 'failed' || fn.srom === 'unable') && 'Sharpened Romberg failed',
    (fn.sls === 'reduced' || fn.sls === 'unable') && 'Single-leg stance reduced',
    has('feel', 'unsteady') && 'Complaint of unsteadiness',
  ]);
  const tag = (k: 'dgi' | 'fga' | 'tug' | 'berg') => fnTag(k, fn[k], fn);
  add('gait', 'Gait impairment', [
    tag('dgi')?.[1] === 'bad' && `DGI ${fn.dgi}`,
    tag('fga')?.[1] === 'bad' && `FGA ${fn.fga}`,
    tag('tug') && tag('tug')![1] !== 'ok' && `TUG ${fn.tug} s`,
    au.gait === 'abnormal' && 'Gait / falls-risk assessment abnormal',
    (fn.tandem === 'offLine' || fn.tandem === 'unable') && 'Tandem walk abnormal',
  ]);
  add(
    'fall',
    'Falls risk',
    [
      ev.tests.fallRisk && 'Functional tests below fall-risk cut-offs',
      p.history.falls === 'multiple' && 'Two or more falls',
      p.history.falls === 'near' && 'Near-falls',
      fn.abc != null && fn.abc <= 67 && `ABC ${fn.abc}%`,
      (p.history.aid === 'stick' || p.history.aid === 'wheelchair') && 'Uses a walking aid',
      r.age >= 65 && 'Age 65 or older',
    ],
    'high',
    /Age 65/,
  );
  add('soma', 'Reduced foot sensation (somatosensory loss)', [has('med', 'neuropathy') && 'Peripheral neuropathy']);
  add('cerv', 'Cervical (neck) contribution', [lead.has('cervico') && 'Diagnosis: cervicogenic dizziness', has('med', 'neck') && 'Cervical spondylosis / neck pain', has('trig', 'neck') && 'Brought on by neck movement']);
  add('orth', 'Orthostatic intolerance', [
    any(['ortho', 'pots', 'sync']) && `Diagnosis: ${nameOf(r, ['ortho', 'pots', 'sync'])}`,
    au.bp && au.bp !== 'none' && au.bp !== 'nd' && 'Active stand abnormal',
    has('trig', 'standing') && 'Dizzy on standing up',
  ]);
  add('psy', 'Anxiety, fear of falling or low mood', [
    fn.hadsA != null && fn.hadsA >= 8 && `HADS-A ${fn.hadsA}`,
    fn.hadsD != null && fn.hadsD >= 8 && `HADS-D ${fn.hadsD}`,
    has('auto', 'anxiety') && 'Anxiety / panic with symptoms',
    has('auto', 'fear') && 'Fear of falling',
    lead.has('anx') && 'Diagnosis: anxiety-related dizziness',
    has('pppdS', 'distress') && 'Symptoms limit daily life',
  ]);
  add(
    'cent',
    'Central (cerebellar / brainstem) signs',
    [
      r.central && 'Central signs on testing',
      (fn.cereb ?? '').startsWith('ataxia') && 'Limb ataxia',
      any(['central', 'stroke', 'ea2', 'canvas']) && `Diagnosis: ${nameOf(r, ['central', 'stroke', 'ea2', 'canvas'])}`,
    ],
    'high',
  );
  return out;
}

// ---------------------------------------------------------------------------
// Rehabilitation: exercise library

export type ExerciseCategory = 'Gaze stability' | 'Habituation' | 'Balance' | 'Gait' | 'Endurance' | 'Strength' | 'Neck' | 'Blood pressure' | 'Self-management' | 'Parkinsonism' | 'Central';
export interface Exercise {
  name: string;
  cat: ExerciseCategory;
  /** short patient-facing steps */
  how: string[];
  /** ways to make it harder once easy */
  progress: string[];
  /** default timer in seconds for the patient app (0 = repetitions, no timer) */
  seconds: number;
  /** needs supervision or a safe set-up (corner, counter, chair behind) */
  safety?: string;
}

export const EXERCISES: Record<string, Exercise> = {
  x1h: {
    name: 'Gaze stabilisation · VOR ×1, side to side',
    cat: 'Gaze stability',
    seconds: 60,
    how: [
      "Hold a card with a letter at arm's length, at eye level (sitting to start).",
      'Keep the letter in focus and turn the head side to side about 30–45°.',
      'Go as fast as you can while the letter stays sharp; slow down if it blurs or jumps.',
      '1 minute without stopping, then rest.',
    ],
    progress: ['Faster head speed', 'Busy (checkered) background instead of plain', 'Standing → feet together → on foam → while walking', 'Card on the wall 3 m away'],
  },
  x1v: {
    name: 'Gaze stabilisation · VOR ×1, up and down',
    cat: 'Gaze stability',
    seconds: 60,
    how: ["Same card at arm's length.", 'Nod the head up and down about 20–30° while keeping the letter clear.', '1 minute, then rest.'],
    progress: ['Faster', 'Busy background', 'Standing, then walking'],
  },
  x2: {
    name: 'Gaze stabilisation · VOR ×2',
    cat: 'Gaze stability',
    seconds: 60,
    how: ['Move the card one way while the head turns the other way, eyes on the letter.', 'Start slowly; only once VOR ×1 is easy.', '1 minute, then rest.'],
    progress: ['Faster', 'Standing', 'Vertical direction'],
  },
  rem: {
    name: 'Remembered target (imaginary target)',
    cat: 'Gaze stability',
    seconds: 0,
    how: [
      'Look at a target straight ahead.',
      'Close the eyes and turn the head slowly to one side, keeping the eyes on where the target is.',
      'Open the eyes: are they still on the target? Correct and repeat to the other side.',
      '5–10 repetitions each side.',
    ],
    progress: ['Larger head turns', 'Faster turns', 'Standing'],
  },
  eyeh: {
    name: 'Eye–head coordination between two targets',
    cat: 'Gaze stability',
    seconds: 60,
    how: ['Two letters on the wall, a shoulder-width apart.', 'Look at one letter with the eyes first, then turn the head to face it, keeping it clear.', 'Repeat to the other letter. 1 minute.'],
    progress: ['Targets further apart', 'Standing, then walking'],
  },
  hab: {
    name: 'Habituation to provoking movements (from the MSQ)',
    cat: 'Habituation',
    seconds: 0,
    how: [
      'Do the 2–4 movements chosen by your clinician, each quickly enough to bring on MILD to MODERATE dizziness.',
      'Wait until the symptoms settle, then repeat: 3–5 times each movement.',
      '2–3 sessions a day. Symptoms should settle within about 15–30 minutes after the session.',
    ],
    progress: ['When a movement no longer provokes, replace it with the next one', 'Faster, then standing versions'],
  },
  vhab: {
    name: 'Visual-motion habituation (optokinetic)',
    cat: 'Habituation',
    seconds: 45,
    how: ['Watch a moving pattern (stripes, scrolling video, traffic) on a screen for 30–60 s, sitting.', 'Stop at mild to moderate symptoms and let them settle.', 'Build up time first, then busier or faster patterns.'],
    progress: ['Standing', 'Walking past the screen', 'Real places: graded visits to a supermarket or mall, starting at quiet times'],
  },
  stance: {
    name: 'Standing balance ladder',
    cat: 'Balance',
    seconds: 30,
    safety: 'Stand in a corner or at a counter with a chair behind you.',
    how: [
      'Stand in a corner or with a counter in front and a chair behind.',
      'Hold each stance for 30 s, 3 times: feet apart → feet together → half-tandem → tandem → one leg.',
      'At each step: eyes open, then eyes closed; firm floor, then on a cushion / foam.',
      'Move up a step only when the current one is steady for 30 s.',
    ],
    progress: ['Head turns while standing', 'Reach outside the base', 'Catch / throw a ball'],
  },
  shift: {
    name: 'Weight shifts and reaching',
    cat: 'Balance',
    seconds: 0,
    safety: 'At a counter with a chair behind you.',
    how: ['Feet hip-width apart, sway slowly forward–back and side to side as far as safely possible.', 'Reach for objects placed at shoulder height, then lower, outside the base.', '10 each direction.'],
    progress: ['Feet closer', 'On foam', 'Step out to recover'],
  },
  walkht: {
    name: 'Walking with head turns',
    cat: 'Gait',
    seconds: 0,
    how: ['Walk along a hallway, turning the head right and left every 2–3 steps, keeping a straight line.', 'Then nodding up and down. 2–3 lengths each.'],
    progress: ['Faster', 'Outdoors / uneven ground', 'Carrying something'],
  },
  pivot: {
    name: 'Walking with quick turns and stops',
    cat: 'Gait',
    seconds: 0,
    how: ['Walk, stop on command and turn 180° to the right, then to the left.', 'Add stepping over small obstacles and around cones.'],
    progress: ['Faster turns', 'Eyes on a target while turning'],
  },
  dual: {
    name: 'Dual-task walking',
    cat: 'Gait',
    seconds: 0,
    how: ['Walk while counting backwards by 3s, naming animals or carrying a cup of water.', '2–3 lengths.'],
    progress: ['Harder task', 'Busy environment'],
  },
  tandemw: {
    name: 'Heel-to-toe walking',
    cat: 'Gait',
    seconds: 0,
    safety: 'Next to a wall.',
    how: ['Walk heel to toe along a line next to a wall, 10 steps.', 'Then backwards and with eyes up, not on the feet.'],
    progress: ['No wall', 'Eyes closed (supervised only)'],
  },
  uneven: {
    name: 'Walking on varied surfaces and in dim light',
    cat: 'Gait',
    seconds: 0,
    safety: 'Dim light only with someone nearby.',
    how: ['Practise walking on grass, sand, gravel and carpet; ramps and stairs with the rail.', 'In dim light only with someone nearby.'],
    progress: ['Longer distances', 'Head turns on uneven ground'],
  },
  walkprog: {
    name: 'Daily walking program',
    cat: 'Endurance',
    seconds: 0,
    how: ['Walk outside every day, building up to 20–30 minutes.', 'Choose safe routes; build up distance before speed.'],
    progress: ['Longer', 'Hilly routes'],
  },
  sts: {
    name: 'Sit-to-stand',
    cat: 'Strength',
    seconds: 0,
    how: ['From a firm chair, arms crossed if possible, stand up fully and sit down slowly.', '10 times, 2–3 sets.'],
    progress: ['Lower chair', 'Slower lowering', 'Holding a weight'],
  },
  heel: {
    name: 'Heel raises and toe raises',
    cat: 'Strength',
    seconds: 0,
    safety: 'Hold a counter.',
    how: ['Holding a counter, rise onto the toes, then rock back onto the heels.', '10–15 each, 2–3 sets.'],
    progress: ['One hand', 'No hands', 'One leg'],
  },
  hip: {
    name: 'Side leg raises and knee straightening',
    cat: 'Strength',
    seconds: 0,
    how: ['Holding a counter, lift one leg out to the side and back, 10 each side.', 'Sitting, straighten the knee and hold 3 s, 10 each side (ankle weight later).'],
    progress: ['Ankle weights', 'More sets'],
  },
  cerv: {
    name: 'Neck position-sense retraining',
    cat: 'Neck',
    seconds: 0,
    how: [
      'Light pointer on a headband aimed at a target on the wall 90 cm away.',
      'Eyes closed, turn the head and return to the centre; open and check the error.',
      '10 each direction, 2 times a day, plus gentle neck mobility.',
    ],
    progress: ['Smaller targets', 'Standing', 'Eye–head and trunk–head coordination'],
  },
  orthoX: {
    name: 'Counter-manoeuvres and slow rising',
    cat: 'Blood pressure',
    seconds: 30,
    how: [
      'Before standing: sit on the edge 30–60 s, pump the ankles 10 times, then stand.',
      'If faint when upright: cross the legs and squeeze the thighs and buttocks, or clench the fists, for 30 s; sit or squat if it does not settle.',
      'Drink fluids through the day as advised by the physician; avoid large meals, alcohol and hot showers before activity.',
    ],
    progress: ['Graded upright exercise (recumbent bike, rowing, swimming → walking) for POTS'],
  },
  breath: {
    name: 'Slow breathing and relaxation',
    cat: 'Self-management',
    seconds: 300,
    how: ['Breathe in through the nose for 4 s, out slowly for 6 s, 5 minutes.', 'Use it before exposure tasks and when symptoms rise.', 'Pair with an explanation of the condition and, where available, CBT.'],
    progress: ['Use during walking and in busy places'],
  },
  bdaroff: {
    name: 'Brandt–Daroff exercises',
    cat: 'Habituation',
    seconds: 30,
    how: ['Sit, turn the head 45° to one side, lie quickly on the other side; stay 30 s or until settled.', 'Sit up 30 s, repeat to the other side.', '5 times each side, 2–3 times a day.'],
    progress: ['Stop when 2 days pass without symptoms'],
  },
  big: {
    name: 'Large-amplitude movement and cueing',
    cat: 'Parkinsonism',
    seconds: 0,
    how: [
      'Walk with big, deliberate steps and wide arm swing; practise turning in a wide arc.',
      'For freezing: step over a line on the floor or walk to a metronome / counting rhythm.',
      'Refer for neuro-physiotherapy (e.g. LSVT BIG).',
    ],
    progress: ['Dual tasks', 'Outdoors'],
  },
  coord: {
    name: 'Coordination and trunk control (supervised)',
    cat: 'Central',
    seconds: 0,
    safety: 'Supervised by a neuro-physiotherapist only.',
    how: ['Supervised by a neuro-physiotherapist: kneeling and four-point balance, stepping drills, finger–nose and heel–shin practice.', 'High repetition, in safe settings.'],
    progress: ['From supported to unsupported, then dynamic'],
  },
};

export interface Dose {
  frequency?: string;
  total: string;
  weeks: string;
}
export interface RehabProgram {
  problems: RehabProblem[];
  /** exercise ids, in library order */
  exercises: string[];
  suggested: string[];
  gaze: Dose | null;
  /** shown when a balance or gait exercise is in the program */
  balance: Dose | null;
  cautions: { level: 'bad' | 'warn' | 'info'; text: string }[];
  measures: OutcomeMeasure[];
  msq: ReturnType<typeof msqScore>;
  /** MSQ positions to use for habituation, most provoking first */
  habituationMoves: string[];
}

export function rehabProgram(p: PlanInput, ev: VisitEvaluation): RehabProgram {
  const problems = rehabProblems(p, ev);
  const active = problems.filter((x) => !x.off);
  const has = (id: string) => active.some((x) => x.id === id);
  const r = read(p, ev);
  const sel = new Set<string>();
  const pick = (...k: string[]) => k.forEach((x) => sel.add(x));
  const uvh = has('uvh');
  const bvh = has('bvh');
  if (uvh) {
    pick('x1h', 'x1v');
    if (!r.acute) pick('x2');
  }
  if (bvh) pick('x1h', 'x1v', 'rem', 'eyeh');
  if (has('vis')) pick('hab', 'vhab', 'breath');
  if (has('bal') || uvh || bvh) pick('stance', 'shift');
  if (has('gait') || uvh || bvh || has('fall')) pick('walkht', 'pivot', 'dual');
  if (bvh || has('soma')) pick('uneven');
  if (has('cent')) pick('coord', 'tandemw');
  if (has('fall') || (r.age >= 65 && active.length)) pick('sts', 'heel', 'hip');
  if (has('cerv')) pick('cerv');
  if (has('orth')) pick('orthoX');
  if (has('psy')) pick('breath');
  if (sel.size) pick('walkprog');
  const suggested = Object.keys(EXERCISES).filter((k) => sel.has(k));
  const added = new Set(p.rehab?.add ?? []);
  const removed = new Set(p.rehab?.remove ?? []);
  const exercises = Object.keys(EXERCISES).filter((k) => (sel.has(k) || added.has(k)) && !removed.has(k));
  const gaze: Dose | null = bvh
    ? { frequency: '3–5 times a day', total: '20–40 minutes a day in total', weeks: 'about 5–7 weeks' }
    : uvh && r.acute
      ? { frequency: 'at least 3 times a day', total: 'at least 12 minutes a day in total', weeks: 'start within 2 weeks of onset; review weekly' }
      : uvh
        ? { frequency: '3–5 times a day', total: 'at least 20 minutes a day in total', weeks: 'about 4–6 weeks' }
        : null;
  const balance: Dose | null = exercises.some((k) => ['Balance', 'Gait'].includes(EXERCISES[k]!.cat))
    ? { total: 'at least 20 minutes a day', weeks: bvh ? 'about 6–9 weeks' : 'at least 4–6 weeks' }
    : null;
  const msq = msqScore(p.rehab?.msq);
  const habituationMoves = msq.scores
    .map((s, i) => [s, i] as const)
    .filter(([s]) => s > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 4)
    .map(([, i]) => MSQ_POSITIONS[i]!);
  return { problems, exercises, suggested, gaze, balance, cautions: rehabCautions(p, ev, active), measures: outcomeMeasures(active), msq, habituationMoves };
}

function rehabCautions(p: PlanInput, ev: VisitEvaluation, active: RehabProblem[]): RehabProgram['cautions'] {
  const ids = new Set(ev.history.differential.slice(0, 3).map((c) => c.id));
  const has = (id: string) => active.some((x) => x.id === id);
  const c: RehabProgram['cautions'] = [];
  if (has('cent') || ids.has('stroke')) c.push({ level: 'bad', text: 'Central signs: medical / neurology review first. Rehabilitation is then supervised by a neuro-physiotherapist.' });
  if (ids.has('bppv') || ev.bppv.working.length) c.push({ level: 'warn', text: 'BPPV: treat with the repositioning maneuver first. Exercises are for residual imbalance afterwards.' });
  if (ids.has('md')) c.push({ level: 'warn', text: "Ménière's disease: exercises do not stop attacks. Use them between attacks for persisting imbalance, or after ablative treatment." });
  if (ids.has('vm') || ids.has('vmc')) c.push({ level: 'warn', text: 'Vestibular migraine: control the migraine (triggers, sleep, preventive treatment) and progress more slowly; a symptom flare can trigger an attack.' });
  if (ids.has('pppd'))
    c.push({ level: 'info', text: 'PPPD: explaining the diagnosis is the first therapeutic act. Start gently and titrate slowly; combine with CBT-informed care; avoid long-term vestibular suppressants; reassess every 4–8 weeks.' });
  if (ids.has('mdds')) c.push({ level: 'info', text: 'Mal de débarquement: standard habituation helps little; refer for specialist readaptation if available.' });
  if (has('orth')) c.push({ level: 'warn', text: 'Orthostatic intolerance: do standing exercises after a slow rise, with a chair behind; stop if faint.' });
  if (has('fall')) c.push({ level: 'warn', text: 'Falls risk: all standing exercises in a corner or at a counter, with a chair behind; supervise eyes-closed and foam work.' });
  if (has('cerv') || p.precautions.includes('neck') || ev.tests.safety.neck) c.push({ level: 'warn', text: 'Neck precautions: limit head-turn range and speed to what is pain-free.' });
  if ((p.history.meds ?? []).some((m) => m === 'suppressants' || m === 'sedatives'))
    c.push({ level: 'warn', text: 'Vestibular suppressants and sedatives slow compensation: taper and stop them as soon as possible (physician).' });
  c.push({ level: 'info', text: 'Expected: mild to moderate symptoms during exercise that settle within about 15–30 minutes. Stop and report: new neurological symptoms, fainting, chest pain, or symptoms lasting hours.' });
  c.push({ level: 'info', text: 'Do not give saccade or smooth-pursuit eye exercises on their own: the guideline found them no better than placebo for vestibular hypofunction.' });
  return c;
}

// ---------------------------------------------------------------------------
// Outcome measures to record at baseline and re-test

export interface OutcomeMeasure {
  key: string;
  name: string;
  note: string;
}
const MEASURES: (OutcomeMeasure & { for: string[] })[] = [
  { key: 'dhi', name: 'Dizziness Handicap Inventory (DHI)', for: ['all'], note: 'Change ≥ 18 points is meaningful' },
  { key: 'abc', name: 'Activities-specific Balance Confidence (ABC)', for: ['fall', 'bal', 'psy', 'bvh', 'uvh'], note: '≤ 67% = falls risk' },
  { key: 'vvas', name: 'Visual Vertigo Analogue Scale', for: ['vis'], note: 'Re-test after habituation' },
  { key: 'npq', name: 'Niigata PPPD Questionnaire', for: ['vis'], note: '≥ 27 supports PPPD' },
  { key: 'hads', name: 'HADS (anxiety, depression)', for: ['psy', 'vis'], note: '≥ 8 borderline, ≥ 11 abnormal' },
  { key: 'msq', name: 'Motion Sensitivity Quotient', for: ['vis', 'pos'], note: '0–10 mild, 11–30 moderate, > 30 severe' },
  { key: 'gst', name: 'Gaze stabilisation test', for: ['uvh', 'bvh'], note: 'Shows the slower side' },
  { key: 'dva', name: 'Dynamic visual acuity', for: ['uvh', 'bvh'], note: 'Loss ≥ 0.2 logMAR (2 lines) is abnormal' },
  { key: 'ctsib', name: 'mCTSIB (foam, eyes closed)', for: ['bal', 'uvh', 'bvh', 'soma'], note: '30 s steady is normal' },
  { key: 'srom', name: 'Sharpened Romberg', for: ['bal', 'bvh'], note: '30 s eyes closed' },
  { key: 'sls', name: 'Single-leg stance', for: ['bal', 'fall'], note: 'Compare with age norms' },
  { key: 'fga', name: 'Functional Gait Assessment', for: ['gait', 'fall', 'uvh', 'bvh', 'cent'], note: '≤ 22/30 = falls risk; change ≥ 4 meaningful' },
  { key: 'dgi', name: 'Dynamic Gait Index', for: ['gait', 'fall'], note: '≤ 19/24 = falls risk' },
  { key: 'tug', name: 'Timed Up and Go', for: ['gait', 'fall'], note: '> 13.5 s falls risk (older adults)' },
  { key: 'bp', name: 'Active stand (lying–standing BP)', for: ['orth'], note: 'Fall ≥ 20/10 mmHg = OH' },
];
function outcomeMeasures(active: RehabProblem[]): OutcomeMeasure[] {
  if (!active.length) return [];
  const ids = new Set(active.map((x) => x.id));
  return MEASURES.filter((m) => m.for.includes('all') || m.for.some((f) => ids.has(f))).map(({ key, name, note }) => ({ key, name, note }));
}

// ---------------------------------------------------------------------------
// Recommendations (the plan that goes into the report)

export type RecGroup = 'Referral' | 'BPPV' | 'Hearing' | 'Rehabilitation' | 'Medical' | 'Safety' | 'Lifestyle' | 'Follow-up';
export interface Recommendation {
  id: string;
  group: RecGroup;
  text: string;
}

const SIDE = { R: 'right', L: 'left' } as const;
const RETEST: Record<string, string> = { resolved: 'resolved', improved: 'improved', same: 'no change' };
const DEG: Record<string, string> = { mild: 'Mild', moderate: 'Moderate', modSevere: 'Moderately severe', severe: 'Severe', profound: 'Profound' };
const TYPE: Record<string, string> = { sn: 'sensorineural', conductive: 'conductive', mixed: 'mixed' };

export function recommendations(p: PlanInput, ev: VisitEvaluation): Recommendation[] {
  const r = read(p, ev);
  const L: Recommendation[] = [];
  const add = (id: string, group: RecGroup, text: string) => L.push({ id, group, text });
  for (const x of referrals(p, ev)) add(`ref-${x.to}`, 'Referral', `Refer to ${x.to} (${URGENCY[x.urgency].label.toLowerCase()}): ${x.why.join('; ')}.`);
  // BPPV: repositioning first-line (AAO-HNS 2017)
  if (r.bppv.length) {
    for (const w of r.bppv) add(`bppv-dx-${w.code}`, 'BPPV', `Positional testing consistent with ${w.label}.`);
    const log = p.treatmentLog ?? [];
    if (log.length) {
      const last = log.at(-1)!;
      const line = log.map((t) => `${MANEUVERS[t.maneuver as ManeuverKey]?.name ?? t.maneuver}${t.side ? ` (${SIDE[t.side]})` : ''}${t.result ? `, retest ${RETEST[t.result] ?? t.result}` : ''}`).join('; ');
      add('bppv-tx', 'BPPV', `Canalith repositioning performed: ${line}.`);
      add(
        'bppv-fu',
        'BPPV',
        last.result === 'resolved'
          ? 'Positional nystagmus resolved on retest. Review within 1 month to confirm resolution.'
          : 'Positional nystagmus persists or was not retested: repeat repositioning within 1 week and re-assess canal and side.',
      );
    } else {
      for (const pl of ev.bppv.plans) {
        const pr = pl.plan.primary;
        if (pr) add(`bppv-plan-${pl.candidate}`, 'BPPV', `Recommended maneuver: ${pr.name}${pr.side ? ` (${SIDE[pr.side]})` : ''}. ${pr.why}`);
      }
    }
    add('bppv-adv', 'BPPV', 'No posture restrictions are needed after repositioning; BPPV can recur, so return if positional vertigo comes back.');
  }
  // hearing
  for (const e of ['R', 'L'] as const) {
    const dg = r.au.deg?.[e];
    if (dg && DEG[dg]) {
      const t = r.au.type?.[e];
      add(
        `hl-${e}`,
        'Hearing',
        `${DEG[dg]} ${t && TYPE[t] ? `${TYPE[t]} ` : ''}hearing loss in the ${SIDE[e]} ear: discuss hearing-aid evaluation / audiological management${t === 'conductive' || t === 'mixed' ? ' after ENT review of the middle ear' : ''}.`,
      );
    }
  }
  if (r.au.fluct === 'fluct' || r.top(1)[0] === 'md') add('hl-serial', 'Hearing', 'Serial audiograms to monitor fluctuating hearing.');
  if (r.has('ear', 'tinnitus')) add('tinn', 'Hearing', 'Tinnitus counselling / management as needed.');
  if (r.au.asym === 'worseR' || r.au.asym === 'worseL') add('mri', 'Hearing', 'MRI of the internal auditory meatus with contrast recommended (via ENT) to exclude a retrocochlear lesion.');
  // rehabilitation
  const prog = rehabProgram(p, ev);
  if (prog.exercises.length)
    add(
      'vrt',
      'Rehabilitation',
      `Vestibular rehabilitation home program: ${prog.exercises.length} exercise${prog.exercises.length === 1 ? '' : 's'} (${[...new Set(prog.exercises.map((k) => EXERCISES[k]!.cat.toLowerCase()))].join(', ')})${prog.gaze ? `; gaze stabilisation ${prog.gaze.frequency}, ${prog.gaze.total}, ${prog.gaze.weeks}` : ''}${prog.balance ? `; balance ${prog.balance.total}, ${prog.balance.weeks}` : ''}.`,
    );
  if (r.top(3).includes('pppd'))
    add(
      'vrt-pppd',
      'Rehabilitation',
      'Explanation of the diagnosis; vestibular rehabilitation matched to the symptom pattern (habituation, visual-motion desensitisation, postural retraining, graded exposure); CBT-informed care where available; screen for migraine and anxiety / low mood; review at 4–8 weeks.',
    );
  if (r.au.gait === 'abnormal' || r.au.ctsib === 'vestibular' || p.history.falls === 'one' || p.history.falls === 'multiple' || ev.tests.fallRisk)
    add('falls', 'Rehabilitation', 'Falls-prevention advice given; balance program recommended.');
  // medical
  if (['classic', 'delayed', 'initial'].includes(r.au.bp ?? '')) add('bp', 'Medical', 'Orthostatic blood-pressure drop recorded: GP review of medicines and hydration.');
  if (r.has('meds', 'suppressants') && (p.history.course === 'chronic' || r.bppv.length)) add('supp', 'Medical', 'Review long-term vestibular suppressants with the doctor: they can slow recovery.');
  // safety
  if (r.has('syncS', 'loc') || r.has('neuro', 'drop') || ['vm', 'md', 'vp'].some((x) => r.top(3).includes(x) && r.sc(x) >= 6))
    add('drive', 'Safety', 'Advise against driving and work at heights while attacks or blackouts are uncontrolled (follow local regulations).');
  if (r.top(3).some((x) => x === 'plf' || x === 'scds')) add('pressure', 'Safety', 'Avoid straining, heavy lifting and forceful nose-blowing until reviewed by ENT.');
  // lifestyle
  if (r.top(3).includes('vm')) add('vm-diary', 'Lifestyle', 'Keep a symptom / headache diary and note migraine triggers.');
  if (r.top(3).includes('md')) add('md-life', 'Lifestyle', 'Discuss lifestyle measures with ENT (e.g. salt, caffeine and stress management).');
  add('review', 'Follow-up', p.reviewDate ? `Review on ${p.reviewDate}.` : 'Review in clinic (book within 4 weeks, sooner if symptoms change).');
  return L;
}

export const REC_GROUPS: readonly RecGroup[] = ['Referral', 'BPPV', 'Hearing', 'Rehabilitation', 'Medical', 'Safety', 'Lifestyle', 'Follow-up'];

/** Everything the plan tab and the report need, in one call. */
export function carePlan(p: PlanInput, ev: VisitEvaluation) {
  return { referrals: referrals(p, ev), recommendations: recommendations(p, ev), rehab: rehabProgram(p, ev) };
}
