// Audiology, vestibular laboratory, balance, functional tests and imaging.
//
// Two ways to enter results:
//  - categorical answers, as in v85 (otoscopy "perforation", vHIT "reduced gain"…);
//  - numbers (audiogram thresholds, vHIT gains, caloric velocities, lying–standing blood
//    pressure), from which the categorical answers are derived. A categorical answer the
//    clinician picked always wins over a derived one.
//
// interpretFindings() returns plain-language findings, evidence for the history differential,
// and safety flags for the BPPV screen.

import type { ExtraEvidence } from './history.ts';

export type Ear = 'R' | 'L';
export const EARS: readonly Ear[] = ['R', 'L'];
type Opt = readonly [id: string, label: string];
const o = (...p: Opt[]) => p;

// ---------------------------------------------------------------------------
// Categorical options

export const AU_OPTIONS = {
  oto: o(['normal', 'Normal'], ['wax', 'Wax (not obstructing)'], ['perforation', 'Perforation'], ['discharge', 'Discharge / infection'], ['effusion', 'Retracted / effusion'], ['inflamed', 'Inflamed ear canal'], ['nd', 'Not done']),
  tymp: o(['A', 'Type A'], ['As', 'Type As (stiff)'], ['Ad', 'Type Ad (flaccid)'], ['B', 'Type B (flat)'], ['C', 'Type C (negative pressure)'], ['nd', 'Not done']),
  refl: o(['normal', 'Present, normal'], ['elevated', 'Elevated'], ['absent', 'Absent'], ['despiteAbg', 'Present despite an air-bone gap'], ['decay', 'Reflex decay positive'], ['nd', 'Not done']),
  deg: o(['normal', 'Normal'], ['mild', 'Mild'], ['moderate', 'Moderate'], ['modSevere', 'Moderately severe'], ['severe', 'Severe'], ['profound', 'Profound'], ['nd', 'Not done']),
  type: o(['sn', 'Sensorineural'], ['conductive', 'Conductive'], ['mixed', 'Mixed'], ['na', 'Not applicable']),
  cfg: o(['rising', 'Low-frequency / rising'], ['flat', 'Flat'], ['sloping', 'High-frequency sloping'], ['notch', '4 kHz notch'], ['cookie', 'Mid-frequency (cookie-bite)'], ['na', 'Not applicable']),
  abg: o(['lowFreq', 'Low-freq air-bone gap, normal / supranormal bone conduction'], ['none', 'None'], ['nd', 'Not done']),
  bcneg: o(['no', 'No'], ['yes', 'Yes (e.g. −5 to −10 dB HL at 250–500 Hz)'], ['nd', 'Not done']),
  sds: o(['good', 'Good (fits the audiogram)'], ['poor', 'Poorer than expected / rollover'], ['nd', 'Not done']),
  asym: o(['sym', 'Symmetric'], ['worseR', 'Worse on the RIGHT (significant asymmetry)'], ['worseL', 'Worse on the LEFT (significant asymmetry)'], ['na', 'Not applicable / not done']),
  mdaud: o(
    ['uni', 'One ear ≥ 30 dB worse than the other at 2 adjacent frequencies below 2 kHz'],
    ['bi', 'Both ears ≥ 35 dB at 2 adjacent frequencies below 2 kHz (bilateral)'],
    ['notMet', 'Low-frequency loss not meeting the criterion'],
    ['none', 'No low-frequency loss'],
    ['nd', 'Not done'],
  ),
  fluct: o(['stable', 'Stable on repeat testing'], ['fluct', 'Fluctuates between tests'], ['once', 'Only one test so far']),
  ecochg: o(['normal', 'Normal'], ['raised', 'Raised SP/AP ratio'], ['nd', 'Not done']),
  abr: o(['normal', 'Normal'], ['abnormal', 'Abnormal (prolonged I–V or interaural wave V)'], ['nd', 'Not done']),
  cvemp: o(['normal', 'Normal'], ['reduced', 'Reduced / absent'], ['enhanced', 'Low threshold / enlarged'], ['nd', 'Not done']),
  ovemp: o(['normal', 'Normal'], ['reduced', 'Reduced / absent'], ['enhanced', 'Enlarged amplitude'], ['nd', 'Not done']),
  spont: o(['none', 'None'], ['beatR', 'Horizontal, beating RIGHT (suppressed by fixation)'], ['beatL', 'Horizontal, beating LEFT (suppressed by fixation)'], ['vertTors', 'Vertical or pure torsional'], ['notSuppressed', 'Not suppressed by fixation'], ['nd', 'Not done']),
  gaze: o(['none', 'None'], ['dirChanging', 'Direction-changing gaze-evoked'], ['nd', 'Not done']),
  skew: o(['none', 'No skew'], ['skew', 'Skew deviation'], ['nd', 'Not done']),
  oculo: o(['normal', 'Normal pursuit & saccades'], ['abnormal', 'Abnormal pursuit or saccades'], ['nd', 'Not done']),
  hsn: o(['none', 'None'], ['beatR', 'Beating RIGHT'], ['beatL', 'Beating LEFT'], ['perverted', 'Vertical (perverted)'], ['nd', 'Not done']),
  vhit: o(['normal', 'Normal gain'], ['reduced', 'Reduced gain (± corrective saccades)'], ['nd', 'Not done']),
  cal: o(['normal', 'Normal'], ['uwR', 'Unilateral weakness RIGHT'], ['uwL', 'Unilateral weakness LEFT'], ['bilateral', 'Bilateral weakness'], ['dpOnly', 'Directional preponderance only'], ['nd', 'Not done']),
  rot: o(['normal', 'Normal'], ['reducedBoth', 'Reduced gain both sides'], ['asym', 'Asymmetry'], ['nd', 'Not done']),
  vorq: o(
    ['normal', 'Normal (vHIT gain > 0.8 both sides; caloric sum > 25°/s each side)'],
    ['mild', 'Mild bilateral loss (vHIT 0.6–0.8, caloric sum 6–25°/s each side): presbyvestibulopathy range'],
    ['severe', 'Severe bilateral loss (vHIT < 0.6, caloric sum < 6°/s each side): bilateral vestibulopathy range'],
    ['bedside', 'Bedside head impulse abnormal on both sides only (probable bilateral vestibulopathy)'],
    ['nd', 'Not done'],
  ),
  hv: o(['none', 'None'], ['positive', 'Hyperventilation-induced nystagmus'], ['nd', 'Not done']),
  fist: o(['negative', 'Negative'], ['posR', 'Positive RIGHT'], ['posL', 'Positive LEFT'], ['nd', 'Not done']),
  romberg: o(['normal', 'Normal'], ['positive', 'Positive'], ['nd', 'Not done']),
  ctsib: o(['normal', 'Normal'], ['vestibular', 'Falls on foam, eyes closed (vestibular pattern)'], ['other', 'Abnormal in other conditions'], ['nd', 'Not done']),
  fukuda: o(['normal', 'Normal'], ['turnR', 'Turns > 45° to the RIGHT'], ['turnL', 'Turns > 45° to the LEFT'], ['nd', 'Not done']),
  dva: o(['normal', 'Normal'], ['abnormal', 'Abnormal (marked loss of acuity with head movement)'], ['nd', 'Not done']),
  gait: o(['normal', 'Normal'], ['abnormal', 'Abnormal / high fall risk (TUG, DGI, FGA)'], ['nd', 'Not done']),
  bp: o(
    ['none', 'No orthostatic drop'],
    ['classic', 'Drop ≥ 20/10 mmHg within 3 min'],
    ['initial', 'Initial OH: drop > 40/20 mmHg within 15 s, then recovers'],
    ['delayed', 'Delayed OH: drop ≥ 20/10 mmHg after 3 min'],
    ['pots', 'Heart rate up ≥ 30 bpm (≥ 40 at 12–19 y) or ≥ 120 bpm in 10 min, no BP drop (POTS pattern)'],
    ['presyncope', 'Presyncope or syncope during the stand test, no BP / HR criterion met'],
    ['nd', 'Not done'],
  ),
  nyst2: o(
    ['none', 'None'],
    ['peripheral', "Peripheral spontaneous: horizontal-torsional, direction-fixed, stronger without fixation (Alexander's law)"],
    ['downbeat', 'Downbeat (cerebellum / craniocervical junction)'],
    ['upbeat', 'Upbeat (brainstem / cerebellum)'],
    ['torsional', 'Pure torsional (brainstem)'],
    ['pan', 'Periodic alternating (reverses every ~2 min)'],
    ['seesaw', 'See-saw'],
    ['flutter', 'Ocular flutter / opsoclonus (back-to-back saccades, no slow phase)'],
    ['voluntary', 'Voluntary "nystagmus" (functional)'],
    ['endpoint', 'Physiological end-point nystagmus (normal)'],
    ['nd', 'Not done'],
  ),
} as const satisfies Record<string, readonly Opt[]>;

export type AuKey = keyof typeof AU_OPTIONS;
type AuId<K extends AuKey> = (typeof AU_OPTIONS)[K][number][0];

/** Results recorded for each ear separately. */
export const PER_EAR = ['oto', 'tymp', 'refl', 'deg', 'type', 'cfg', 'abg', 'bcneg', 'sds', 'ecochg', 'abr', 'cvemp', 'ovemp', 'vhit'] as const;
export type PerEarKey = (typeof PER_EAR)[number];
export type SingleAuKey = Exclude<AuKey, PerEarKey>;
export const isPerEar = (k: AuKey): k is PerEarKey => (PER_EAR as readonly string[]).includes(k);

export type AuAnswers = { [K in PerEarKey]?: Partial<Record<Ear, AuId<K>>> } & { [K in SingleAuKey]?: AuId<K> };

export const AU_SECTIONS: readonly { title: string; items: readonly (readonly [AuKey, string])[] }[] = [
  { title: 'Ear canal & middle ear', items: [['oto', 'Otoscopy'], ['tymp', 'Tympanometry'], ['refl', 'Acoustic reflexes']] },
  {
    title: 'Pure-tone & speech audiometry',
    items: [
      ['deg', 'Degree of hearing loss'],
      ['type', 'Type of loss'],
      ['cfg', 'Configuration'],
      ['abg', 'Air-bone gap pattern'],
      ['bcneg', 'Negative low-frequency bone conduction (third window)'],
      ['sds', 'Speech discrimination'],
      ['asym', 'Asymmetry'],
      ['mdaud', "Ménière's audiometric criterion (low–mid frequencies)"],
      ['fluct', 'Over repeat tests'],
    ],
  },
  { title: 'Electrophysiology', items: [['ecochg', 'ECochG'], ['abr', 'ABR'], ['cvemp', 'cVEMP'], ['ovemp', 'oVEMP']] },
  {
    title: 'Vestibular function (VNG / vHIT / bedside)',
    items: [
      ['spont', 'Spontaneous nystagmus'],
      ['nyst2', 'Nystagmus type (Bárány 2019 classification)'],
      ['gaze', 'Gaze-evoked nystagmus'],
      ['skew', 'Test of skew'],
      ['oculo', 'Pursuit & saccades'],
      ['hsn', 'Head-shake nystagmus'],
      ['vhit', 'vHIT / head impulse'],
      ['cal', 'Caloric test'],
      ['rot', 'Rotary chair'],
      ['vorq', 'Bilateral VOR level (vHIT / caloric sum / rotary chair)'],
      ['hv', 'Hyperventilation'],
      ['fist', 'Fistula / Hennebert / Tullio'],
    ],
  },
  {
    title: 'Balance & blood pressure',
    items: [
      ['romberg', 'Romberg'],
      ['ctsib', 'mCTSIB / foam'],
      ['fukuda', 'Fukuda stepping'],
      ['dva', 'Dynamic visual acuity'],
      ['gait', 'Gait & falls risk'],
      ['bp', 'Lying–standing BP & heart rate (active stand)'],
    ],
  },
];

export function auLabel(k: AuKey, id: string | undefined): string {
  return (AU_OPTIONS[k] as readonly Opt[]).find(([i]) => i === id)?.[1] ?? '';
}

// ---------------------------------------------------------------------------
// Numbers

export const FREQS = [250, 500, 1000, 2000, 3000, 4000, 6000, 8000] as const;
export type Freq = (typeof FREQS)[number];
export interface EarAudiogram {
  ac?: Partial<Record<Freq, number>>;
  bc?: Partial<Record<Freq, number>>;
}
export type Audiogram = Partial<Record<Ear, EarAudiogram>>;

/** vHIT gains by canal: lateral, anterior, posterior. */
export type VhitGains = Partial<Record<'latR' | 'latL' | 'antR' | 'antL' | 'postR' | 'postL', number>>;
/** Peak slow-phase velocity (°/s) for each bithermal irrigation. */
export type Caloric = Partial<Record<'rw' | 'rc' | 'lw' | 'lc', number>>;
/** Active stand test: blood pressure (mmHg) and heart rate (bpm). */
export interface StandReading {
  sys?: number;
  dia?: number;
  hr?: number;
}
export type StandTest = Partial<Record<'lying' | 'min1' | 'min3' | 'min10', StandReading>> & { symptoms?: boolean };

// ---------------------------------------------------------------------------
// Functional tests and questionnaires

export const FN_CHOICES = {
  svvM: o(['bucket', 'Bucket test'], ['svv', 'Computerised SVV'], ['svh', 'Computerised SVH'], ['nd', 'Not done']),
  svvDir: o(['R', "Patient's RIGHT"], ['L', "Patient's LEFT"], ['none', 'No consistent tilt']),
  srom: o(['held', 'Held 30 s'], ['failed', 'Stepped / fell before 30 s'], ['unable', 'Unable to attempt'], ['nd', 'Not done']),
  sls: o(['normal', 'Normal for age'], ['reduced', 'Reduced for age'], ['unable', 'Unable'], ['nd', 'Not done']),
  tandem: o(['normal', 'Normal'], ['offLine', 'Steps off the line'], ['unable', 'Unable'], ['nd', 'Not done']),
  gst: o(['normal', 'Normal'], ['reducedR', 'Reduced with head turns to the RIGHT'], ['reducedL', 'Reduced with head turns to the LEFT'], ['reducedBoth', 'Reduced both directions'], ['nd', 'Not done']),
  pastp: o(['normal', 'Normal'], ['R', 'Deviates to the RIGHT'], ['L', 'Deviates to the LEFT'], ['nd', 'Not done']),
  cereb: o(['normal', 'Normal'], ['ataxiaR', 'Ataxia on the RIGHT'], ['ataxiaL', 'Ataxia on the LEFT'], ['ataxiaBoth', 'Bilateral ataxia'], ['nd', 'Not done']),
} as const satisfies Record<string, readonly Opt[]>;
export type FnChoiceKey = keyof typeof FN_CHOICES;

/** Numeric functional measures with plausible ranges [min, max, whole numbers only, unit]. */
export const FN_NUMBERS = {
  svvDeg: ['Mean deviation (degrees)', 0, 30, false, '°'],
  sromS: ['Time held (s)', 0, 120, false, 's'],
  slsR: ['Right leg (s)', 0, 120, false, 's'],
  slsL: ['Left leg (s)', 0, 120, false, 's'],
  tug: ['Timed Up and Go (s)', 3, 120, false, 's'],
  dgi: ['Dynamic Gait Index (/24)', 0, 24, true, ''],
  fga: ['Functional Gait Assessment (/30)', 0, 30, true, ''],
  berg: ['Berg Balance Scale (/56)', 0, 56, true, ''],
  dhi: ['DHI total (/100)', 0, 100, true, ''],
  abc: ['ABC scale (%)', 0, 100, false, '%'],
  vss: ['Vertigo Symptom Scale – short form (/60)', 0, 60, true, ''],
  vadl: ['VADL (median score, 1–10)', 1, 10, false, ''],
  npq: ['Niigata PPPD Questionnaire (/72)', 0, 72, true, ''],
  vvas: ['Visual Vertigo Analogue Scale (/100)', 0, 100, false, ''],
  mssq: ['MSSQ-short (percentile)', 0, 100, false, ''],
  hadsA: ['HADS anxiety (/21)', 0, 21, true, ''],
  hadsD: ['HADS depression (/21)', 0, 21, true, ''],
} as const satisfies Record<string, readonly [string, number, number, boolean, string]>;
export type FnNumberKey = keyof typeof FN_NUMBERS;

export type FnAnswers = { [K in FnChoiceKey]?: (typeof FN_CHOICES)[K][number][0] } & { [K in FnNumberKey]?: number };

export const FN_SECTIONS: readonly { title: string; items: readonly (FnChoiceKey | FnNumberKey)[]; labels?: Partial<Record<FnChoiceKey, string>> }[] = [
  { title: 'Perception of vertical', items: ['svvM', 'svvDeg', 'svvDir'], labels: { svvM: 'Method', svvDir: 'Line tilted toward' } },
  { title: 'Static balance', items: ['srom', 'sromS', 'sls', 'slsR', 'slsL'], labels: { srom: 'Sharpened (tandem) Romberg, eyes closed', sls: 'Single-leg stance' } },
  { title: 'Gait & mobility', items: ['tandem', 'tug', 'dgi', 'fga', 'berg'], labels: { tandem: 'Tandem walk (10 heel-to-toe steps)' } },
  {
    title: 'Gaze & coordination',
    items: ['gst', 'pastp', 'cereb'],
    labels: { gst: 'Gaze stabilisation test', pastp: 'Past-pointing', cereb: 'Finger-nose / heel-shin / rapid alternating movements' },
  },
  { title: 'Questionnaires', items: ['dhi', 'abc', 'vss', 'vadl', 'npq', 'vvas', 'mssq', 'hadsA', 'hadsD'] },
];

export const isFnChoice = (k: string): k is FnChoiceKey => k in FN_CHOICES;

export type Level = 'ok' | 'info' | 'warn' | 'bad';

/** Interpretation tag for one numeric functional measure (cut-offs as in v85). */
export function fnTag(k: FnNumberKey, v: number | undefined, fn: FnAnswers = {}): [string, Level] | null {
  if (v === undefined || !Number.isFinite(v)) return null;
  const [, min, max, whole] = FN_NUMBERS[k];
  if (v < min || v > max || (whole && !Number.isInteger(v))) return [`Check: expected ${min}–${max}${whole ? ', whole numbers' : ''}`, 'warn'];
  switch (k) {
    case 'svvDeg': {
      const t = fn.svvM === 'bucket' ? 2.9 : 2;
      return Math.abs(v) > t ? [`Abnormal (beyond ±${t}°)`, 'bad'] : ['Within normal range', 'ok'];
    }
    case 'sromS':
      return v < 30 ? ['Under 30 s', 'warn'] : ['30 s held', 'ok'];
    case 'tug':
      return v > 13.5 ? ['> 13.5 s: fall risk (older adults)', 'bad'] : v > 11.1 ? ['> 11.1 s: fall-risk marker in vestibular disorders', 'warn'] : ['Within normal', 'ok'];
    case 'dgi':
      return v <= 19 ? ['≤ 19: fall risk', 'bad'] : ['Above fall-risk cut-off', 'ok'];
    case 'fga':
      return v <= 22 ? ['≤ 22: fall risk', 'bad'] : ['Above fall-risk cut-off', 'ok'];
    case 'berg':
      return v < 45 ? ['< 45: fall risk', 'bad'] : ['Above fall-risk cut-off', 'ok'];
    case 'dhi':
      return v >= 54 ? ['Severe handicap', 'bad'] : v >= 36 ? ['Moderate handicap', 'warn'] : v >= 16 ? ['Mild handicap', 'warn'] : ['Minimal', 'ok'];
    case 'abc':
      return v < 50 ? ['< 50%: low functioning; fall risk', 'bad'] : v <= 67 ? ['≤ 67%: fall risk', 'bad'] : v <= 80 ? ['Moderate functioning', 'warn'] : ['High functioning', 'ok'];
    case 'npq':
      return v >= 27 ? ['≥ 27: positive (low specificity)', 'warn'] : ['Below 27', 'ok'];
    case 'vvas':
      return v >= 50 ? ['Upper half of the scale: marked visual vertigo', 'warn'] : v > 0 ? ['Some visual vertigo', 'info'] : ['None', 'ok'];
    case 'mssq':
      return v >= 75 ? ['Upper quartile: high susceptibility', 'warn'] : ['Below upper quartile', 'ok'];
    case 'hadsA':
    case 'hadsD':
      return v >= 11 ? ['≥ 11: abnormal', 'bad'] : v >= 8 ? ['8–10: borderline', 'warn'] : ['0–7: normal', 'ok'];
    default:
      return null;
  }
}

export const FN_CUTOFF_NOTE =
  'Cut-offs: SVV ±2° (computerised) / ±2.9° (bucket); TUG > 13.5 s (older adults) and > 11.1 s (vestibular disorders); DGI ≤ 19; FGA ≤ 22; Berg < 45; ABC ≤ 67%; DHI 16–34 mild, 36–52 moderate, ≥ 54 severe; NPQ ≥ 27; HADS 8–10 borderline, ≥ 11 abnormal. VSS, VADL, VVAS and MSSQ have no single diagnostic cut-off: track them over time.';

// ---------------------------------------------------------------------------
// Imaging

export const IMAGING_OPTIONS = {
  done: o(
    ['mri', 'MRI brain / IAM with contrast'],
    ['mriHr', 'MRI high-resolution sequences (CISS / FIESTA)'],
    ['mriHydrops', 'Delayed gadolinium MRI (hydrops)'],
    ['ctTemporal', 'CT temporal bone (high-resolution)'],
    ['ctHead', 'CT head'],
    ['vascular', 'MRA / CTA / carotid–vertebral Doppler'],
    ['cspine', 'Cervical spine X-ray / MRI'],
    ['none', 'No imaging done'],
  ),
  find: o(
    ['normal', 'Normal'],
    ['schwannoma', 'Vestibular schwannoma / CPA lesion'],
    ['acuteInfarct', 'Acute posterior-circulation infarct'],
    ['oldInfarct', 'Old infarct / small-vessel disease'],
    ['posteriorFossa', 'Cerebellar or brainstem lesion (other)'],
    ['demyelination', 'Demyelination (MS-type plaques)'],
    ['chiari', 'Chiari malformation'],
    ['scd', 'Superior canal dehiscence'],
    ['thirdWindow', 'Other third-window lesion (e.g. enlarged vestibular aqueduct)'],
    ['nvc', 'Neurovascular compression of the 8th nerve'],
    ['hydrops', 'Endolymphatic hydrops'],
    ['labyrinthitis', 'Labyrinthine enhancement / ossificans'],
    ['cholesteatoma', 'Cholesteatoma / middle-ear disease'],
    ['fracture', 'Temporal bone fracture'],
    ['vbStenosis', 'Vertebral / basilar stenosis or dissection'],
    ['cspondylosis', 'Cervical spondylosis / canal stenosis'],
    ['otosclerosis', 'Otosclerosis (otospongiosis)'],
    ['nerveEnhancement', 'Facial / vestibulocochlear nerve enhancement'],
    ['cerebAtrophy', 'Cerebellar atrophy'],
    ['eva', 'Enlarged vestibular aqueduct'],
  ),
  side: o(['R', 'Right'], ['L', 'Left'], ['both', 'Both'], ['na', 'Not applicable']),
} as const satisfies Record<string, readonly Opt[]>;

export interface ImagingAnswers {
  done?: (typeof IMAGING_OPTIONS.done)[number][0][];
  find?: (typeof IMAGING_OPTIONS.find)[number][0][];
  side?: (typeof IMAGING_OPTIONS.side)[number][0];
  date?: string;
}

// ---------------------------------------------------------------------------
// All test results of a visit

export interface TestResults {
  au?: AuAnswers;
  audiogram?: Audiogram;
  vhitGains?: VhitGains;
  caloric?: Caloric;
  stand?: StandTest;
  fn?: FnAnswers;
  imaging?: ImagingAnswers;
}

export interface InterpretContext {
  age?: number;
  /** One long episode (acute vestibular syndrome). */
  acute?: boolean;
  chronic?: boolean;
  briefSpells?: boolean;
  /** BPPV working diagnosis from the positional tests, e.g. ["pc-BPPV (R)"]; empty when tested and nothing found. */
  positional?: { tested: boolean; labels: string[]; central: boolean; none: boolean };
}

// ---- derived numbers ----

const mean = (xs: (number | undefined)[]): number | undefined => {
  const v = xs.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  return v.length === xs.length && v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined;
};
const round1 = (x: number) => Math.round(x * 10) / 10;

export interface AudiogramSummary {
  ear: Ear;
  /** four-frequency average (0.5, 1, 2, 4 kHz), air conduction */
  pta4?: number;
  /** average air-bone gap at 0.5, 1, 2 kHz */
  abg?: number;
  deg?: AuId<'deg'>;
  type?: AuId<'type'>;
  cfg?: AuId<'cfg'>;
  lowFreqAbg?: boolean;
  negativeBc?: boolean;
}

/** WHO 2021 grades, collapsed to v85's categories (profound includes complete). */
export function degreeOf(pta: number): AuId<'deg'> {
  return pta < 20 ? 'normal' : pta < 35 ? 'mild' : pta < 50 ? 'moderate' : pta < 65 ? 'modSevere' : pta < 80 ? 'severe' : 'profound';
}

export function summarizeEar(ear: Ear, a: EarAudiogram | undefined): AudiogramSummary {
  const ac = a?.ac ?? {};
  const bc = a?.bc ?? {};
  const pta4 = mean([ac[500], ac[1000], ac[2000], ac[4000]]);
  const s: AudiogramSummary = { ear };
  if (pta4 === undefined) return s;
  s.pta4 = round1(pta4);
  s.deg = degreeOf(pta4);
  const bcAvg = mean([bc[500], bc[1000], bc[2000]]);
  const abg = bcAvg === undefined ? undefined : mean([ac[500], ac[1000], ac[2000]])! - bcAvg;
  if (abg !== undefined) s.abg = round1(abg);
  if (s.deg === 'normal') s.type = 'na';
  else if (abg === undefined) s.type = undefined;
  else if (abg >= 15) s.type = bcAvg! <= 20 ? 'conductive' : 'mixed';
  else s.type = 'sn';
  // configuration from air conduction
  const low = mean([ac[250], ac[500]]);
  const high = mean([ac[4000], ac[8000]]);
  const mid = mean([ac[1000], ac[2000]]);
  if (s.deg === 'normal') s.cfg = 'na';
  else if (low !== undefined && high !== undefined) {
    // a notch recovers at 8 kHz, so test it before the sloping pattern
    if (ac[4000] !== undefined && ac[2000] !== undefined && ac[8000] !== undefined && ac[4000] - ac[2000] >= 15 && ac[4000] - ac[8000] >= 10) s.cfg = 'notch';
    else if (low - high >= 15) s.cfg = 'rising';
    else if (high - low >= 20) s.cfg = 'sloping';
    else if (mid !== undefined && mid - low >= 15 && mid - high >= 15) s.cfg = 'cookie';
    else s.cfg = 'flat';
  }
  // third-window signs at 250–500 Hz
  const lfGap = ([250, 500] as const).some((f) => ac[f] !== undefined && bc[f] !== undefined && ac[f]! - bc[f]! >= 15 && bc[f]! <= 10);
  if (bc[250] !== undefined || bc[500] !== undefined) s.lowFreqAbg = lfGap;
  if (bc[250] !== undefined || bc[500] !== undefined) s.negativeBc = ([250, 500] as const).some((f) => bc[f] !== undefined && bc[f]! < 0);
  return s;
}

/** Interaural asymmetry: a difference of ≥ 15 dB at two or more adjacent frequencies (air conduction). */
export function asymmetry(a: Audiogram): AuId<'asym'> | undefined {
  const r = a.R?.ac ?? {};
  const l = a.L?.ac ?? {};
  let both = 0;
  let worseR = 0;
  let worseL = 0;
  let runR = 0;
  let runL = 0;
  for (const f of FREQS) {
    const x = r[f];
    const y = l[f];
    if (x === undefined || y === undefined) {
      runR = runL = 0;
      continue;
    }
    both++;
    runR = x - y >= 15 ? runR + 1 : 0;
    runL = y - x >= 15 ? runL + 1 : 0;
    worseR = Math.max(worseR, runR);
    worseL = Math.max(worseL, runL);
  }
  if (both < 2) return undefined;
  if (worseR >= 2 && worseR >= worseL) return 'worseR';
  if (worseL >= 2) return 'worseL';
  return 'sym';
}

/** Bárány Ménière's criterion (Lopez-Escamez 2015): low- to mid-frequency SNHL below 2 kHz. */
export function meniereAudiometric(a: Audiogram): AuId<'mdaud'> | undefined {
  const LF = [250, 500, 1000] as const;
  const r = a.R?.ac ?? {};
  const l = a.L?.ac ?? {};
  const pairs = [
    [250, 500],
    [500, 1000],
  ] as const;
  const has = (e: Partial<Record<Freq, number>>) => LF.some((f) => e[f] !== undefined);
  if (!has(r) && !has(l)) return undefined;
  const uni = pairs.some(([f, g]) => r[f] !== undefined && l[f] !== undefined && r[g] !== undefined && l[g] !== undefined && ((r[f]! - l[f]! >= 30 && r[g]! - l[g]! >= 30) || (l[f]! - r[f]! >= 30 && l[g]! - r[g]! >= 30)));
  const bi = pairs.some(([f, g]) => [r, l].every((e) => e[f] !== undefined && e[g] !== undefined && e[f]! >= 35 && e[g]! >= 35));
  if (bi) return 'bi';
  if (uni) return 'uni';
  const anyLow = [r, l].some((e) => LF.some((f) => (e[f] ?? 0) > 20));
  return anyLow ? 'notMet' : 'none';
}

export interface VhitSummary {
  /** abnormal canals */
  low: string[];
  vhit: Partial<Record<Ear, AuId<'vhit'>>>;
  /** bilateral VOR level from lateral gains (Bárány BVP 2017 / PVP 2019) */
  vorq?: AuId<'vorq'>;
}

/** vHIT: lateral gain < 0.8, vertical < 0.7 is abnormal (common laboratory norms; check yours). */
export function summarizeVhit(g: VhitGains | undefined): VhitSummary {
  const s: VhitSummary = { low: [], vhit: {} };
  if (!g) return s;
  const names: Record<keyof VhitGains, string> = { latR: 'right lateral', latL: 'left lateral', antR: 'right anterior', antL: 'left anterior', postR: 'right posterior', postL: 'left posterior' };
  for (const k of Object.keys(names) as (keyof VhitGains)[]) {
    const v = g[k];
    if (v === undefined) continue;
    if (v < (k.startsWith('lat') ? 0.8 : 0.7)) s.low.push(`${names[k]} (${v.toFixed(2)})`);
  }
  for (const e of EARS) {
    const vals = (['lat', 'ant', 'post'] as const).map((c) => g[`${c}${e}` as keyof VhitGains]).filter((x) => x !== undefined);
    if (!vals.length) continue;
    s.vhit[e] = s.low.some((x) => x.startsWith(e === 'R' ? 'right' : 'left')) ? 'reduced' : 'normal';
  }
  const r = g.latR;
  const l = g.latL;
  if (r !== undefined && l !== undefined) s.vorq = r < 0.6 && l < 0.6 ? 'severe' : r <= 0.8 && l <= 0.8 ? 'mild' : r > 0.8 && l > 0.8 ? 'normal' : undefined;
  return s;
}

export interface CaloricSummary {
  /** Jongkees unilateral weakness, %; positive = right weaker */
  uw?: number;
  /** directional preponderance, %; positive = right-beating stronger */
  dp?: number;
  sumR?: number;
  sumL?: number;
  cal?: AuId<'cal'>;
  vorq?: AuId<'vorq'>;
}

/** Calorics: UW ≥ 25 % and DP ≥ 30 % abnormal; sum of bithermal peak SPV < 6°/s each side = bilateral vestibulopathy range. */
export const CALORIC_UW = 25;
export const CALORIC_DP = 30;

export function summarizeCaloric(c: Caloric | undefined): CaloricSummary {
  if (!c) return {};
  const { rw, rc, lw, lc } = c;
  if ([rw, rc, lw, lc].some((x) => x === undefined || x < 0)) return {};
  const R = rw! + rc!;
  const L = lw! + lc!;
  const total = R + L;
  const s: CaloricSummary = { sumR: round1(R), sumL: round1(L) };
  if (R < 6 && L < 6) {
    s.cal = 'bilateral';
    s.vorq = 'severe';
    return s;
  }
  if (total > 0) {
    s.uw = round1(((L - R) / total) * 100);
    // right-beating nystagmus: right warm and left cool
    s.dp = round1((((rw! + lc!) - (lw! + rc!)) / total) * 100);
  }
  if (s.uw !== undefined && Math.abs(s.uw) >= CALORIC_UW) s.cal = s.uw > 0 ? 'uwR' : 'uwL';
  else if (s.dp !== undefined && Math.abs(s.dp) >= CALORIC_DP) s.cal = 'dpOnly';
  else s.cal = 'normal';
  s.vorq = R <= 25 && L <= 25 ? 'mild' : 'normal';
  return s;
}

export interface StandSummary {
  bp?: AuId<'bp'>;
  maxSysDrop?: number;
  maxDiaDrop?: number;
  maxHrRise?: number;
  /** ΔHR / ΔSBP below 0.5 bpm/mmHg suggests neurogenic orthostatic hypotension */
  neurogenic?: boolean;
  hypertensionLying?: boolean;
}

/** Consensus definitions (Freeman 2011; ESC 2018 syncope guideline). */
export function summarizeStand(t: StandTest | undefined, age?: number): StandSummary {
  const lying = t?.lying;
  if (!t || !lying || lying.sys === undefined) return {};
  const s: StandSummary = {};
  const early = [t.min1, t.min3].filter((x): x is StandReading => !!x);
  const late = t.min10 ? [t.min10] : [];
  const drop = (r: StandReading) => ({ sys: lying.sys! - (r.sys ?? lying.sys!), dia: (lying.dia ?? 0) - (r.dia ?? lying.dia ?? 0), hr: (r.hr ?? lying.hr ?? 0) - (lying.hr ?? r.hr ?? 0) });
  const all = [...early, ...late];
  if (!all.length) return {};
  const drops = all.map(drop);
  s.maxSysDrop = Math.max(...drops.map((d) => d.sys));
  s.maxDiaDrop = Math.max(...drops.map((d) => d.dia));
  s.maxHrRise = Math.max(...drops.map((d) => d.hr));
  const supine = lying.sys >= 140 || (lying.dia ?? 0) >= 90;
  // in supine hypertension the systolic criterion is a 30 mmHg drop
  const ohStrict = (r: StandReading) => (supine ? drop(r).sys >= 30 : drop(r).sys >= 20) || drop(r).dia >= 10;
  s.hypertensionLying = supine;
  const potsHr = (age !== undefined && age < 20 ? 40 : 30);
  if (early.some(ohStrict)) s.bp = 'classic';
  else if (late.some(ohStrict)) s.bp = 'delayed';
  else if (s.maxHrRise >= potsHr || all.some((r) => (r.hr ?? 0) >= 120)) s.bp = 'pots';
  else if (t.symptoms) s.bp = 'presyncope';
  else s.bp = 'none';
  if ((s.bp === 'classic' || s.bp === 'delayed') && s.maxSysDrop > 0) {
    const worst = all.reduce((a, b) => (drop(b).sys > drop(a).sys ? b : a));
    const dHr = drop(worst).hr;
    s.neurogenic = dHr / drop(worst).sys < 0.5;
  }
  return s;
}

// ---- effective categorical answers ----

export interface Derived {
  audiogram: Partial<Record<Ear, AudiogramSummary>>;
  vhit: VhitSummary;
  caloric: CaloricSummary;
  stand: StandSummary;
}

export function derive(t: TestResults, age?: number): { au: AuAnswers; derived: Derived } {
  const d: Derived = {
    audiogram: { R: summarizeEar('R', t.audiogram?.R), L: summarizeEar('L', t.audiogram?.L) },
    vhit: summarizeVhit(t.vhitGains),
    caloric: summarizeCaloric(t.caloric),
    stand: summarizeStand(t.stand, age),
  };
  const manual = t.au ?? {};
  const au: Record<string, unknown> = {};
  const perEar = (k: PerEarKey, fromNumbers: Partial<Record<Ear, string | undefined>>) => {
    const m = (manual as Record<string, Partial<Record<Ear, string>> | undefined>)[k] ?? {};
    const v: Partial<Record<Ear, string>> = {};
    for (const e of EARS) {
      const x = m[e] ?? fromNumbers[e];
      if (x !== undefined) v[e] = x;
    }
    if (Object.keys(v).length) au[k] = v;
  };
  const a = d.audiogram;
  perEar('deg', { R: a.R?.deg, L: a.L?.deg });
  perEar('type', { R: a.R?.type, L: a.L?.type });
  perEar('cfg', { R: a.R?.cfg, L: a.L?.cfg });
  perEar('abg', { R: a.R?.lowFreqAbg === undefined ? undefined : a.R.lowFreqAbg ? 'lowFreq' : 'none', L: a.L?.lowFreqAbg === undefined ? undefined : a.L.lowFreqAbg ? 'lowFreq' : 'none' });
  perEar('bcneg', { R: a.R?.negativeBc === undefined ? undefined : a.R.negativeBc ? 'yes' : 'no', L: a.L?.negativeBc === undefined ? undefined : a.L.negativeBc ? 'yes' : 'no' });
  perEar('vhit', d.vhit.vhit);
  for (const k of PER_EAR) if (!(k in au) && manual[k]) au[k] = manual[k];
  const single = (k: SingleAuKey, fromNumbers: string | undefined) => {
    const x = (manual as Record<string, string | undefined>)[k] ?? fromNumbers;
    if (x !== undefined) au[k] = x;
  };
  single('asym', t.audiogram ? asymmetry(t.audiogram) : undefined);
  single('mdaud', t.audiogram ? meniereAudiometric(t.audiogram) : undefined);
  single('cal', d.caloric.cal);
  single('bp', d.stand.bp);
  // the worse of the vHIT and caloric bilateral levels
  const vq = [d.vhit.vorq, d.caloric.vorq].filter(Boolean) as string[];
  single('vorq', vq.includes('severe') ? 'severe' : vq.includes('mild') ? 'mild' : vq.includes('normal') ? 'normal' : undefined);
  for (const k of Object.keys(AU_OPTIONS) as AuKey[]) if (!isPerEar(k) && !(k in au) && manual[k] !== undefined) au[k] = manual[k];
  return { au: au as AuAnswers, derived: d };
}

// ---------------------------------------------------------------------------
// Interpretation

export interface Interpretation {
  au: AuAnswers;
  derived: Derived;
  findings: { text: string; level: Level; area: 'audiology' | 'vestibular' | 'balance' | 'function' | 'imaging' | 'positional' }[];
  evidence: ExtraEvidence[];
  /** for the BPPV safety screen */
  safety: { neck: boolean; vascular: boolean; redFlag: string | null };
  /** central signs on testing */
  central: boolean;
  fallRisk: boolean;
}

export function interpretFindings(t: TestResults, ctx: InterpretContext = {}): Interpretation {
  const { au, derived } = derive(t, ctx.age);
  const ear = <K extends PerEarKey>(k: K, e: Ear) => (au[k] as Partial<Record<Ear, string>> | undefined)?.[e];
  const anyEar = <K extends PerEarKey>(k: K, id: string) => EARS.some((e) => ear(k, e) === id);
  const is = <K extends SingleAuKey>(k: K, id: AuId<K>) => au[k] === id;
  const hl = (e: Ear) => {
    const d = ear('deg', e);
    return !!d && d !== 'normal' && d !== 'nd';
  };
  const lowSN = (e: Ear) => ear('type', e) === 'sn' && ear('cfg', e) === 'rising';
  const vR = ear('vhit', 'R') === 'reduced';
  const vL = ear('vhit', 'L') === 'reduced';
  const vNorm = ear('vhit', 'R') === 'normal' && ear('vhit', 'L') === 'normal';
  const calR = is('cal', 'uwR');
  const calL = is('cal', 'uwL');
  const calB = is('cal', 'bilateral');
  const calN = is('cal', 'normal');
  const centralNyst = ['downbeat', 'upbeat', 'torsional', 'pan', 'seesaw', 'flutter'].includes(au.nyst2 ?? '');
  const central = is('skew', 'skew') || is('gaze', 'dirChanging') || is('spont', 'vertTors') || is('spont', 'notSuppressed') || is('oculo', 'abnormal') || is('hsn', 'perverted') || centralNyst;
  const dissoc: Ear | null = calR && ear('vhit', 'R') === 'normal' ? 'R' : calL && ear('vhit', 'L') === 'normal' ? 'L' : null;
  const bil = (vR && vL) || calB || is('rot', 'reducedBoth') || is('vorq', 'severe');
  const allNormal = EARS.every((e) => ear('deg', e) === 'normal');
  const tw = EARS.some((e) => ear('abg', e) === 'lowFreq' || ear('refl', e) === 'despiteAbg' || ear('cvemp', e) === 'enhanced' || ear('ovemp', e) === 'enhanced' || ear('bcneg', e) === 'yes') || is('fist', 'posR') || is('fist', 'posL');
  const retro = (is('asym', 'worseR') || is('asym', 'worseL')) && EARS.some((e) => ear('sds', e) === 'poor' || ear('refl', e) === 'decay' || ear('abr', e) === 'abnormal');
  const me = EARS.some((e) => ['perforation', 'discharge', 'effusion'].includes(ear('oto', e) ?? '') || ['B', 'C'].includes(ear('tymp', e) ?? '') || ear('type', e) === 'conductive');
  const hydrops = EARS.some(lowSN) && (is('fluct', 'fluct') || anyEar('ecochg', 'raised'));
  const acute = !!ctx.acute;
  const fn = t.fn ?? {};
  const fv = (k: FnNumberKey) => fn[k];
  const tag = (k: FnNumberKey) => fnTag(k, fv(k), fn);
  const svvAbn = tag('svvDeg')?.[1] === 'bad';
  const ataxia = fn.cereb === 'ataxiaR' || fn.cereb === 'ataxiaL' || fn.cereb === 'ataxiaBoth';
  const fallRisk =
    (['tug', 'dgi', 'fga', 'berg', 'abc'] as const).some((k) => tag(k)?.[1] === 'bad') ||
    fn.srom === 'failed' ||
    fn.srom === 'unable' ||
    fn.tandem === 'unable' ||
    fn.sls === 'reduced' ||
    fn.sls === 'unable' ||
    is('gait', 'abnormal');
  const img = t.imaging ?? {};
  const RF = (id: NonNullable<ImagingAnswers['find']>[number]) => (img.find ?? []).includes(id);
  const done = (id: NonNullable<ImagingAnswers['done']>[number]) => (img.done ?? []).includes(id);
  const pos = ctx.positional;

  const E: ExtraEvidence[] = [];
  const add = (condition: string, when: boolean, weight: number, why: string) => {
    if (when) E.push({ condition, weight, why });
  };

  // audiology & vestibular lab (v85 AUR)
  add('md', EARS.some(lowSN), 4, 'Test: low-frequency SNHL');
  add('md', is('fluct', 'fluct'), 3, 'Test: hearing fluctuates between tests');
  add('md', anyEar('ecochg', 'raised'), 3, 'Test: raised SP/AP on ECochG');
  add('md', !!dissoc, 3, 'Test: caloric–vHIT dissociation (hydrops pattern)');
  add('md', allNormal, -3, 'Test: normal hearing both ears');
  add('md', is('mdaud', 'uni') || is('mdaud', 'bi'), 4, 'Test: audiogram meets the criterion');
  add('md', is('mdaud', 'none'), -2, 'Test: no low-frequency loss');
  add('lab', acute && EARS.some((e) => ear('type', e) === 'sn' && hl(e)), 3, 'Test: SNHL with acute vertigo');
  add('lab', is('spont', 'beatR') || is('spont', 'beatL'), 2, 'Test: spontaneous horizontal nystagmus');
  add('lab', allNormal, -4, 'Test: normal hearing');
  add('vn', is('spont', 'beatR') || is('spont', 'beatL'), 3, 'Test: spontaneous horizontal nystagmus, suppressed by fixation');
  add('vn', vR !== vL, 3, 'Test: one-sided reduced vHIT gain');
  add('vn', calR || calL, 3, 'Test: unilateral caloric weakness');
  add('vn', is('hsn', 'beatR') || is('hsn', 'beatL'), 1, 'Test: head-shake nystagmus');
  add('vn', central, -4, 'Test: central signs present');
  add('vn', vNorm && acute, -3, 'Test: normal head impulse in acute vertigo');
  // labyrinthitis is peripheral too: the same central signs argue against it
  add('lab', central, -4, 'Test: central signs present');
  add('lab', vNorm && acute, -3, 'Test: normal head impulse in acute vertigo');
  add('vn', svvAbn && acute, 2, 'Test: tilted SVV in acute vertigo');
  add('vn', (fn.pastp === 'R' || fn.pastp === 'L') && acute, 1, 'Test: past-pointing');
  add('stroke', is('skew', 'skew'), 4, 'Test: skew deviation');
  add('stroke', is('gaze', 'dirChanging'), 4, 'Test: direction-changing gaze-evoked nystagmus');
  add('stroke', is('spont', 'vertTors') || is('spont', 'notSuppressed'), 3, 'Test: central-type spontaneous nystagmus');
  add('stroke', acute && vNorm && (is('spont', 'beatR') || is('spont', 'beatL')), 4, 'Test: normal head impulse with spontaneous nystagmus (HINTS central pattern)');
  add('stroke', svvAbn && acute, 1, 'Test: tilted SVV (also in brainstem lesions)');
  add('stroke', ataxia && acute, 4, 'Test: limb ataxia in acute vertigo');
  add('central', is('oculo', 'abnormal'), 3, 'Test: abnormal pursuit / saccades');
  add('central', is('gaze', 'dirChanging'), 3, 'Test: gaze-evoked nystagmus');
  add('central', is('hsn', 'perverted'), 3, 'Test: perverted head-shake nystagmus');
  add('central', is('spont', 'vertTors') || is('spont', 'notSuppressed'), 3, 'Test: central-type spontaneous nystagmus');
  add('central', centralNyst, 5, 'Test: central nystagmus type');
  add('central', ataxia, 4, 'Test: limb ataxia');
  add('central', !!pos?.central, 4, 'Positional: pure downbeat / central-type nystagmus');
  add('bppv', centralNyst, -3, 'Central nystagmus type');
  add('anx', au.nyst2 === 'voluntary', 2, 'Test: voluntary eye oscillation');
  add('bvp', bil, 5, 'Test: bilateral vestibular hypofunction');
  add('bvp', is('dva', 'abnormal'), 2, 'Test: abnormal dynamic visual acuity');
  add('bvp', is('ctsib', 'vestibular'), 2, 'Test: falls on foam, eyes closed');
  add('bvp', vNorm, -4, 'Test: normal vHIT both sides');
  add('bvp', calN, -3, 'Test: normal calorics');
  add('bvp', is('vorq', 'severe'), 6, 'Test: VOR in the BVP range');
  add('bvp', is('vorq', 'bedside'), 3, 'Test: bilateral bedside head impulse abnormal');
  add('bvp', is('vorq', 'mild'), -2, 'Test: mild bilateral loss (presbyvestibulopathy range)');
  add('bvp', is('vorq', 'normal'), -4, 'Test: normal VOR');
  add('bvp', fn.gst === 'reducedBoth', 2, 'Test: reduced gaze stability both ways');
  add('bvp', fn.srom === 'failed' || fn.srom === 'unable', 1, 'Test: sharpened Romberg failed');
  add('pvp', (ctx.age ?? 0) >= 60 && (bil || is('gait', 'abnormal')), 2, 'Test: reduced function / gait problems at 60+');
  add('pvp', is('gait', 'abnormal'), 2, 'Test: abnormal gait / high fall risk');
  add('pvp', is('ctsib', 'vestibular') || is('romberg', 'positive'), 1, 'Test: balance abnormal');
  add('pvp', is('vorq', 'mild'), 5, 'Test: mild bilateral loss (presbyvestibulopathy range)');
  add('pvp', is('vorq', 'severe'), -2, 'Test: severe loss (BVP range)');
  add('pvp', is('vorq', 'normal'), -3, 'Test: normal VOR');
  add('pvp', fallRisk, 2, 'Test: fall risk on functional tests');
  add('uvh', vR !== vL && !acute, 3, 'Test: one-sided reduced vHIT gain');
  add('uvh', (calR || calL) && !acute, 3, 'Test: unilateral caloric weakness');
  add('uvh', is('hsn', 'beatR') || is('hsn', 'beatL'), 2, 'Test: head-shake nystagmus');
  add('uvh', is('dva', 'abnormal'), 1, 'Test: abnormal DVA');
  add('uvh', is('fukuda', 'turnR') || is('fukuda', 'turnL'), 1, 'Test: Fukuda turning');
  add('uvh', fn.gst === 'reducedR' || fn.gst === 'reducedL', 2, 'Test: one-sided reduced gaze stability');
  add('uvh', (fn.pastp === 'R' || fn.pastp === 'L') && !acute, 1, 'Test: past-pointing');
  add('vp', is('hv', 'positive'), 3, 'Test: hyperventilation-induced nystagmus');
  add('scds', anyEar('abg', 'lowFreq'), 4, 'Test: low-frequency air-bone gap with normal bone conduction');
  add('scds', anyEar('refl', 'despiteAbg'), 3, 'Test: reflexes present despite an air-bone gap');
  add('scds', anyEar('cvemp', 'enhanced'), 3, 'Test: low cVEMP thresholds');
  add('scds', anyEar('ovemp', 'enhanced'), 3, 'Test: enlarged oVEMP');
  add('scds', is('fist', 'posR') || is('fist', 'posL'), 2, 'Test: positive fistula / Tullio sign');
  add('scds', anyEar('bcneg', 'yes'), 4, 'Test: negative bone-conduction thresholds');
  add('plf', is('fist', 'posR') || is('fist', 'posL'), 3, 'Test: positive fistula sign');
  add('schw', is('asym', 'worseR') || is('asym', 'worseL'), 3, 'Test: asymmetric hearing loss');
  add('schw', anyEar('sds', 'poor'), 3, 'Test: poor speech discrimination / rollover');
  add('schw', anyEar('refl', 'absent') || anyEar('refl', 'decay'), 2, 'Test: absent reflexes or reflex decay');
  add('schw', anyEar('abr', 'abnormal'), 4, 'Test: abnormal ABR');
  add('schw', allNormal, -3, 'Test: normal hearing');
  add('schw', anyEar('type', 'conductive'), -3, 'Test: conductive loss points away from a retrocochlear lesion');
  add('ortho', is('bp', 'classic'), 5, 'Test: orthostatic BP drop');
  add('ortho', is('bp', 'initial') || is('bp', 'delayed'), 5, 'Test: initial / delayed orthostatic hypotension');
  add('ortho', is('bp', 'none'), -3, 'Test: no orthostatic drop');
  add('ortho', is('bp', 'pots'), -2, 'Heart-rate rise without BP drop: POTS');
  add('ortho', is('bp', 'presyncope'), 2, 'Test: presyncope on standing');
  add('pots', is('bp', 'pots'), 7, 'Test: heart-rate rise without BP drop');
  add('pots', is('bp', 'classic') || is('bp', 'delayed'), -4, 'Test: BP drop (orthostatic hypotension instead)');
  add('sync', is('bp', 'presyncope'), 3, 'Test: faint / near-faint on standing');
  add('ome', me, 4, 'Test: middle-ear findings');
  add('pppd', vNorm && !central && !!ctx.chronic, 2, 'Test: vestibular tests normal (common in PPPD)');
  add('pppd', (fv('npq') ?? 0) >= 27, 2, 'Test: NPQ ≥ 27');
  add('pppd', (fv('vvas') ?? 0) >= 50, 2, 'Test: marked visual vertigo (VVAS)');
  add('vm', (fv('vvas') ?? 0) >= 50, 1, 'Test: visual vertigo');
  add('vm', (fv('mssq') ?? 0) >= 75, 1, 'Test: high motion sickness susceptibility');
  add('ms', (fv('mssq') ?? 0) >= 75, 3, 'Test: MSSQ upper quartile');
  add('ms', (fv('vvas') ?? 0) >= 50, 1, 'Test: visual vertigo');
  add('anx', (fv('hadsA') ?? 0) >= 11, 3, 'Test: HADS anxiety ≥ 11');
  add('anx', (fv('hadsA') ?? 0) >= 8 && (fv('hadsA') ?? 0) < 11, 1, 'Test: HADS anxiety borderline');
  add('canvas', fn.cereb === 'ataxiaBoth', 2, 'Test: bilateral ataxia');
  add('canvas', bil, 3, 'Test: bilateral vestibular loss');
  add('canvas', is('oculo', 'abnormal'), 1, 'Test: abnormal pursuit / saccades');
  add('ea2', ataxia, 1, 'Test: ataxia');
  add('ea2', is('gaze', 'dirChanging') || !!pos?.central, 2, 'Test: gaze-evoked / downbeat nystagmus between attacks');
  add('otos', EARS.some((e) => ['conductive', 'mixed'].includes(ear('type', e) ?? '')), 2, 'Test: conductive / mixed loss');
  add('otos', anyEar('tymp', 'As'), 2, 'Test: stiff middle ear (As)');
  add('otos', anyEar('refl', 'absent'), 1, 'Test: absent reflexes');
  add('oto', EARS.every((e) => ear('type', e) === 'sn' && ear('cfg', e) === 'sloping'), 2, 'Test: bilateral high-frequency SNHL');
  add('oto', bil, 3, 'Test: bilateral vestibular loss');
  add('aied', EARS.every((e) => ear('type', e) === 'sn' && hl(e)) && is('fluct', 'fluct'), 3, 'Test: bilateral fluctuating SNHL');
  add('deh', EARS.some((e) => ['severe', 'profound'].includes(ear('deg', e) ?? '')), 2, 'Test: severe–profound loss in one ear');
  add('deh', anyEar('ecochg', 'raised'), 1, 'Test: raised SP/AP');
  add('eva', anyEar('abg', 'lowFreq'), 2, 'Test: low-frequency air-bone gap');
  add('eva', anyEar('cvemp', 'enhanced'), 1, 'Test: enhanced VEMP');
  add('rhs', vR !== vL, 1, 'Test: one-sided reduced vHIT');
  add('rhs', anyEar('oto', 'inflamed'), 1, 'Test: inflamed ear canal');
  add('lconc', EARS.some((e) => ear('type', e) === 'sn' && hl(e)), 1, 'Test: SNHL');
  add('lconc', !!pos && pos.labels.length > 0 && !pos.central, 1, 'Positional: post-traumatic BPPV');
  add('ms', vNorm, 1, 'Test: vestibular tests normal');
  add('noh', !!derived.stand.neurogenic, 4, 'Test: small heart-rate rise for the BP fall (neurogenic pattern)');
  // positional results
  if (pos?.tested) {
    add('bppv', pos.labels.length > 0 && !pos.central, 6, 'Positional: ' + pos.labels.join(' + '));
    add('bppv', pos.none, -3, 'Positional: no positional nystagmus');
  }
  // imaging (v85 RAR)
  add('schw', RF('schwannoma'), 9, 'Imaging: vestibular schwannoma / CPA lesion');
  add('schw', (done('mri') || done('mriHr')) && RF('normal'), -5, 'Imaging: MRI normal');
  add('stroke', RF('acuteInfarct'), 10, 'Imaging: acute posterior-circulation infarct');
  add('stroke', RF('vbStenosis'), 6, 'Imaging: vertebral / basilar stenosis or dissection');
  add('stroke', RF('oldInfarct'), 2, 'Imaging: old infarct / small-vessel disease');
  add('tia', RF('vbStenosis'), 3, 'Imaging: vertebral / basilar stenosis');
  add('vbi', RF('vbStenosis'), 4, 'Imaging: vertebral / basilar stenosis');
  add('central', RF('posteriorFossa'), 7, 'Imaging: cerebellar / brainstem lesion');
  add('central', RF('demyelination'), 6, 'Imaging: demyelination');
  add('central', RF('chiari'), 6, 'Imaging: Chiari malformation');
  add('scds', RF('scd'), 9, 'Imaging: superior canal dehiscence');
  add('scds', RF('thirdWindow'), 4, 'Imaging: other third-window lesion');
  add('scds', done('ctTemporal') && RF('normal'), -4, 'Imaging: CT temporal bone normal');
  add('vp', RF('nvc'), 4, 'Imaging: neurovascular compression (also seen without symptoms)');
  add('vp', !!ctx.briefSpells && (RF('demyelination') || RF('schwannoma')), 1, 'Imaging: demyelination or a posterior-fossa lesion (secondary paroxysmia)');
  add('md', RF('hydrops'), 6, 'Imaging: endolymphatic hydrops');
  add('lab', RF('labyrinthitis'), 5, 'Imaging: labyrinthine enhancement / ossificans');
  add('ome', RF('cholesteatoma'), 5, 'Imaging: cholesteatoma / middle-ear disease');
  add('plf', RF('cholesteatoma'), 2, 'Imaging: cholesteatoma (fistula risk)');
  add('plf', RF('fracture'), 3, 'Imaging: temporal bone fracture');
  add('bppv', RF('fracture'), 2, 'Imaging: temporal bone fracture (post-traumatic BPPV)');
  add('lconc', RF('fracture'), 3, 'Imaging: temporal bone fracture');
  add('cervico', RF('cspondylosis'), 3, 'Imaging: cervical spondylosis / stenosis');
  add('otos', RF('otosclerosis'), 5, 'Imaging: otosclerosis');
  add('rhs', RF('nerveEnhancement'), 4, 'Imaging: nerve enhancement');
  add('canvas', RF('cerebAtrophy'), 3, 'Imaging: cerebellar atrophy');
  add('ea2', RF('cerebAtrophy'), 1, 'Imaging: cerebellar atrophy');
  add('eva', RF('eva'), 6, 'Imaging: enlarged vestibular aqueduct');
  add('eva', RF('thirdWindow'), 3, 'Imaging: third-window lesion (EVA?)');

  // findings in words
  const F: Interpretation['findings'] = [];
  const say = (area: Interpretation['findings'][number]['area'], level: Level, text: string) => F.push({ area, level, text });
  for (const e of EARS) {
    const s = derived.audiogram[e];
    if (s?.pta4 !== undefined) {
      const side = e === 'R' ? 'Right' : 'Left';
      say('audiology', s.deg === 'normal' ? 'ok' : 'info', `${side} ear: PTA4 ${s.pta4} dB HL (${auLabel('deg', s.deg).toLowerCase()}${s.type && s.type !== 'na' ? ', ' + auLabel('type', s.type).toLowerCase() : ''}${s.cfg && s.cfg !== 'na' ? ', ' + auLabel('cfg', s.cfg).toLowerCase() : ''})${s.abg !== undefined ? `; air-bone gap ${s.abg} dB` : ''}.`);
    }
  }
  if (central) say('vestibular', 'bad', 'Central signs present (skew, gaze-evoked, vertical / non-suppressing or perverted nystagmus, abnormal pursuit / saccades): neurology review, urgent if acute.');
  if (bil) say('vestibular', 'warn', 'Bilateral vestibular hypofunction pattern.');
  else {
    if (vR || calR) say('vestibular', 'warn', 'Right peripheral vestibular hypofunction.');
    if (vL || calL) say('vestibular', 'warn', 'Left peripheral vestibular hypofunction.');
  }
  if (derived.vhit.low.length) say('vestibular', 'info', `vHIT gain below norm: ${derived.vhit.low.join(', ')}.`);
  const c = derived.caloric;
  if (c.uw !== undefined) say('vestibular', Math.abs(c.uw) >= CALORIC_UW ? 'warn' : 'ok', `Calorics: unilateral weakness ${Math.abs(c.uw)}%${Math.abs(c.uw) >= CALORIC_UW ? ` (${c.uw > 0 ? 'right' : 'left'} weaker; ≥ ${CALORIC_UW}% abnormal)` : ''}, directional preponderance ${Math.abs(c.dp ?? 0)}%${Math.abs(c.dp ?? 0) >= CALORIC_DP ? ` toward the ${(c.dp ?? 0) > 0 ? 'right' : 'left'}` : ''}.`);
  if (c.sumR !== undefined && c.cal === 'bilateral') say('vestibular', 'bad', `Calorics: bithermal sums ${c.sumR}°/s right and ${c.sumL}°/s left (< 6°/s each side: bilateral vestibulopathy range).`);
  if (is('spont', 'beatR')) say('vestibular', 'info', 'Spontaneous nystagmus beating right: if peripheral, suggests a LEFT-sided loss.');
  if (is('spont', 'beatL')) say('vestibular', 'info', 'Spontaneous nystagmus beating left: if peripheral, suggests a RIGHT-sided loss.');
  if (dissoc) say('vestibular', 'warn', `Caloric weakness with normal vHIT on the ${dissoc === 'R' ? 'right' : 'left'}: dissociation seen in hydrops (Ménière's).`);
  if (hydrops) say('audiology', 'warn', 'Low-frequency SNHL with fluctuation or raised SP/AP: hydrops pattern.');
  if (is('mdaud', 'uni') || is('mdaud', 'bi')) say('audiology', 'warn', `Audiogram meets the Ménière's low–mid frequency criterion${is('mdaud', 'bi') ? ' (bilateral)' : ''}.`);
  if (tw) say('audiology', 'warn', 'Third-window signs (air-bone gap with normal bone conduction, reflexes present, low VEMP thresholds, fistula / Tullio): consider superior canal dehiscence → CT via ENT.');
  if (is('asym', 'worseR') || is('asym', 'worseL')) say('audiology', retro ? 'bad' : 'warn', `Asymmetric hearing, worse on the ${is('asym', 'worseR') ? 'right' : 'left'} (≥ 15 dB at two adjacent frequencies)${retro ? ' with poor speech discrimination, reflex decay or abnormal ABR: retrocochlear red flag → MRI via ENT' : ': MRI of the internal auditory meatus is usually advised'}.`);
  if (me) say('audiology', 'info', 'Middle-ear findings: treat and re-test before interpreting vestibular results.');
  if (is('vorq', 'severe')) say('vestibular', 'bad', 'VOR in the bilateral vestibulopathy range.');
  if (is('vorq', 'mild')) say('vestibular', 'warn', 'VOR in the presbyvestibulopathy (mild bilateral) range.');
  if (is('vorq', 'bedside')) say('vestibular', 'warn', 'Bedside head impulse abnormal on both sides.');
  if (centralNyst) say('vestibular', 'bad', `Central nystagmus type: ${auLabel('nyst2', au.nyst2)}.`);
  if (au.nyst2 === 'voluntary') say('vestibular', 'warn', 'Voluntary (functional) eye oscillation.');
  const st = derived.stand;
  if (st.maxSysDrop !== undefined) say('balance', st.bp === 'none' ? 'ok' : 'warn', `Active stand: largest fall ${st.maxSysDrop}/${st.maxDiaDrop} mmHg, heart-rate rise ${st.maxHrRise} bpm${st.hypertensionLying ? '; supine hypertension (30 mmHg systolic criterion used)' : ''}.`);
  if (is('bp', 'classic')) say('balance', 'warn', 'Orthostatic hypotension (classic).');
  if (is('bp', 'initial')) say('balance', 'warn', 'Initial orthostatic hypotension.');
  if (is('bp', 'delayed')) say('balance', 'warn', 'Delayed orthostatic hypotension.');
  if (is('bp', 'pots')) say('balance', 'warn', 'Postural tachycardia (POTS pattern).');
  if (is('bp', 'presyncope')) say('balance', 'warn', 'Presyncope / syncope on standing without a BP or heart-rate criterion.');
  if (st.neurogenic) say('balance', 'warn', 'Heart-rate rise under 0.5 bpm per mmHg of systolic fall: suggests neurogenic orthostatic hypotension (autonomic failure), unless the patient takes a beta-blocker or rate-limiting drug.');
  if (is('gait', 'abnormal') || is('ctsib', 'vestibular') || is('romberg', 'positive')) say('balance', 'info', 'Balance impairment / fall risk: falls-prevention advice.');
  if (svvAbn) say('function', 'warn', `Abnormal ${fn.svvM === 'svh' ? 'SVH' : 'SVV'} (${fv('svvDeg')}°${fn.svvDir === 'R' ? ' toward the right' : fn.svvDir === 'L' ? ' toward the left' : ''}): graviceptive / utricular imbalance. In acute peripheral loss the tilt is usually toward the affected ear; also seen in brainstem lesions.`);
  if (ataxia) say('function', 'bad', 'Limb ataxia on cerebellar testing: central sign → neurology (urgent if acute).');
  if (fn.pastp === 'R' || fn.pastp === 'L') say('function', 'info', `Past-pointing to the ${fn.pastp === 'R' ? 'right' : 'left'}: in a peripheral loss it usually deviates toward the affected side.`);
  if (fn.gst && fn.gst.startsWith('reduced')) say('function', 'warn', `Reduced gaze stability ${fn.gst === 'reducedBoth' ? 'in both directions' : 'with turns to the ' + (fn.gst === 'reducedR' ? 'right' : 'left')}: suggests VOR hypofunction on that side.`);
  if (fallRisk) say('function', 'bad', 'Functional tests show fall risk: falls-prevention advice and balance rehabilitation.');
  const dt = tag('dhi');
  if (dt && !dt[0].startsWith('Check')) say('function', dt[1] === 'ok' ? 'ok' : 'info', `DHI ${fv('dhi')}/100: ${dt[0].toLowerCase()} (baseline for outcome tracking).`);
  if ((fv('npq') ?? 0) >= 27) say('function', 'info', 'NPQ ≥ 27: compatible with PPPD, but the questionnaire has low specificity.');
  if ((fv('vvas') ?? 0) >= 50) say('function', 'info', 'Marked visual vertigo (VVAS): consider PPPD, vestibular migraine or visually induced motion sickness; habituation helps.');
  if ((fv('mssq') ?? 0) >= 75) say('function', 'info', 'High motion sickness susceptibility (MSSQ upper quartile).');
  const hA = (fv('hadsA') ?? 0) >= 11;
  const hD = (fv('hadsD') ?? 0) >= 11;
  if (hA || hD) say('function', 'warn', `HADS ${[hA && 'anxiety', hD && 'depression'].filter(Boolean).join(' and ')} in the abnormal range: discuss support with the GP.`);
  const sd = img.side && img.side !== 'na' ? ` (${auLabel2('side', img.side).toLowerCase()})` : '';
  if (RF('acuteInfarct') || RF('vbStenosis')) say('imaging', 'bad', 'Vascular finding: urgent neurology / stroke-team input. No positional maneuvers until cleared.');
  if (RF('posteriorFossa') || RF('demyelination') || RF('chiari')) say('imaging', 'bad', 'Central structural finding: neurology. Positional nystagmus may be central.');
  if (RF('schwannoma')) say('imaging', 'bad', `Vestibular schwannoma / CPA lesion${sd}: ENT / neurosurgery pathway; audiological monitoring.`);
  if (RF('scd') || RF('thirdWindow')) say('imaging', 'warn', `Third-window lesion${sd}: matches sound / pressure symptoms? ENT.`);
  if (RF('hydrops')) say('imaging', 'warn', `Endolymphatic hydrops${sd}: supports Ménière's disease.`);
  if (RF('nvc')) say('imaging', 'info', `Neurovascular compression${sd}: relevant only with typical brief attacks (vestibular paroxysmia). Vascular loops are common in people without symptoms.`);
  if (RF('fracture')) say('imaging', 'warn', 'Temporal bone fracture: check hearing, fistula signs and BPPV (often bilateral after trauma).');
  if (RF('cspondylosis')) say('imaging', 'warn', 'Cervical spondylosis / stenosis: use modified positional tests and neck-friendly maneuvers.');
  if (RF('normal')) say('imaging', 'ok', 'Imaging normal.');
  if (pos?.tested && pos.labels.length) say('positional', pos.central ? 'bad' : 'ok', `Positional testing: ${pos.labels.join(' + ')}.`);

  return {
    au,
    derived,
    findings: F,
    evidence: E.filter((e) => e.weight !== 0),
    safety: {
      neck: RF('cspondylosis'),
      vascular: RF('vbStenosis'),
      redFlag: RF('acuteInfarct') ? 'Imaging: acute posterior-circulation infarct' : RF('vbStenosis') ? 'Imaging: vertebral / basilar stenosis or dissection' : null,
    },
    central,
    fallRisk,
  };
}

function auLabel2(k: keyof typeof IMAGING_OPTIONS, id: string): string {
  return (IMAGING_OPTIONS[k] as readonly Opt[]).find(([i]) => i === id)?.[1] ?? id;
}

/** Tests the top conditions ask for that have no result yet (v85 "next test"). */
const TEST_KEYS: Record<string, readonly AuKey[]> = {
  pta: ['deg'],
  tymp: ['tymp', 'refl'],
  oto: ['oto'],
  ecochg: ['ecochg'],
  vemp: ['cvemp', 'ovemp'],
  hit: ['vhit'],
  cal: ['cal'],
  rot: ['rot'],
  spont: ['spont', 'gaze'],
  hsn: ['hsn'],
  dva: ['dva'],
  bal: ['romberg', 'ctsib', 'fukuda'],
  gait: ['gait'],
  bp: ['bp'],
  fist: ['fist'],
  hv: ['hv'],
  abr: ['abr'],
  hints: ['skew', 'spont', 'vhit'],
};

export function nextTest(au: AuAnswers, conditions: readonly { name: string; tests: readonly string[] }[]): { test: string; key: AuKey; for: string } | null {
  const filled = (k: AuKey) => {
    const v = (au as Record<string, unknown>)[k];
    return isPerEar(k) ? !!v && Object.keys(v as object).length > 0 : v !== undefined;
  };
  for (const c of conditions.slice(0, 4))
    for (const t of c.tests) {
      const ks = TEST_KEYS[t];
      if (ks && !ks.some(filled)) return { test: t, key: ks[0]!, for: c.name.split(' (')[0] ?? c.name };
    }
  for (const t of ['oto', 'tymp', 'pta', 'spont', 'hit', 'bal']) {
    const ks = TEST_KEYS[t]!;
    if (!ks.some(filled)) return { test: t, key: ks[0]!, for: 'baseline battery (no strong lead from the history yet)' };
  }
  return null;
}
