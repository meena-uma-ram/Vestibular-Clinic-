/**
 * Acute vestibular syndrome: gate (is HINTS+ valid here?) and HINTS+ interpretation.
 *
 * Ported from Vestibular Clinic Protocol v85. Based on GRACE-3 (Edlow et al. 2023),
 * HINTS / HINTS+ (Kattah 2009, Newman-Toker 2013), STANDING, and truncal gait grading.
 * Teaching/decision aid only: a "peripheral" pattern never overrides clinical concern.
 */

export type Side = 'R' | 'L';

export interface GateAnswers {
  /** continuous dizziness right now? */
  continuous?: 'yes' | 'no';
  sinceOnset?: 'lt24h' | '1to7d' | '1to2w' | 'gt2w';
  nystagmus?: 'spontaneous' | 'none' | 'positionalOnly' | 'cannotAssess';
  redFlags?: 'none' | 'yes';
  neckSafe?: 'yes' | 'no';
}

/** What the case history already says, used when a gate question is unanswered. */
export interface GateHistory {
  acuteVestibularSyndrome?: boolean;
  neuroSigns?: boolean;
  positionalTrigger?: boolean;
  episodic?: boolean;
  chronic?: boolean;
  neckProblem?: boolean;
}

export type GateKind = 'emerg' | 'tevs' | 'cvs' | 'sevs' | 'unk' | 'pos' | 'gait' | 'noassess' | 'do';

export interface GateVerdict {
  kind: GateKind;
  level: 'bad' | 'warn' | 'info' | 'ok';
  title: string;
  detail: string;
}

export function gate(a: GateAnswers, h: GateHistory = {}): GateVerdict {
  const avs = a.continuous === 'yes' || (a.continuous == null && !!h.acuteVestibularSyndrome);
  const red = a.redFlags === 'yes' || (a.redFlags == null && !!h.neuroSigns);
  if (red)
    return {
      kind: 'emerg',
      level: 'bad',
      title: 'Do not wait for HINTS: emergency stroke pathway now',
      detail: 'Clear neurological signs already answer the question. Call the stroke / emergency team; HINTS only matters when the rest of the examination is normal.',
    };
  if (a.continuous === 'no' || (a.continuous == null && !h.acuteVestibularSyndrome && (h.episodic || h.chronic))) {
    if (h.positionalTrigger)
      return {
        kind: 'tevs',
        level: 'info',
        title: 'HINTS is not for positional spells',
        detail:
          'Brief spells set off by head position (triggered episodic): do the Dix–Hallpike and supine roll tests (BPPV protocol). Atypical positional nystagmus (pure downbeat, no fatigue, no vertigo) → central positional: refer.',
      };
    if (h.chronic)
      return {
        kind: 'cvs',
        level: 'info',
        title: 'HINTS is not for chronic dizziness',
        detail: 'Dizziness for months: vHIT, calorics, balance and the chronic-syndrome criteria (PPPD, bilateral loss, presbyvestibulopathy).',
      };
    return {
      kind: 'sevs',
      level: 'warn',
      title: 'HINTS is not valid between spells',
      detail:
        "Spontaneous spells, normal now: the eye signs have gone. Ask about brainstem symptoms and vascular risk: possible TIA → same-day stroke / TIA service with CTA or MRA (GRACE-3). Recurrent with hearing / migraine features → Ménière's, vestibular migraine. Spontaneous horizontal nystagmus without ongoing symptoms: watch it for 90–120 s, otherwise periodic alternating nystagmus (PAN, a central sign) is missed.",
    };
  }
  if (!avs)
    return {
      kind: 'unk',
      level: 'info',
      title: 'First decide: is the dizziness continuous right now?',
      detail:
        'HINTS is only for the acute vestibular syndrome: sudden, continuous vertigo or dizziness lasting hours to days, still present, usually with nausea or vomiting, head-motion intolerance and unsteadiness.',
    };
  if (a.nystagmus === 'positionalOnly')
    return {
      kind: 'pos',
      level: 'info',
      title: 'Only positional nystagmus: HINTS does not apply',
      detail: 'STANDING step 1: positional, not spontaneous, nystagmus → test for BPPV (Dix–Hallpike, supine roll). If it is not a typical BPPV pattern → central positional: refer.',
    };
  if (a.nystagmus === 'none')
    return {
      kind: 'gait',
      level: 'warn',
      title: 'No nystagmus: do not rely on HINTS; grade the gait instead',
      detail:
        'No nystagmus = no HINTS. About 2.6% of peripheral but 41.5% of central acute vestibular syndromes have no spontaneous nystagmus (Wüthrich 2023), and in this group every HINTS reads "central", so the test has no value. Grade the trunk and gait instead (GRACE-3): grade 2–3 → central until proven otherwise → MRI with diffusion. Grade 0–1 with vascular risk → still consider MRI.',
    };
  if (a.nystagmus === 'cannotAssess')
    return {
      kind: 'noassess',
      level: 'warn',
      title: 'Eyes cannot be assessed: treat as unresolved',
      detail: 'Without a reliable eye examination, stroke cannot be excluded at the bedside. Refer for emergency assessment and MRI with diffusion.',
    };
  const neck = a.neckSafe === 'no' || (a.neckSafe == null && !!h.neckProblem);
  const parts: string[] = [];
  if (a.sinceOnset === 'gt2w')
    parts.push('Over 2 weeks: compensation fades the signs and HINTS was validated in the first days; interpret with care and document with vHIT and calorics.');
  if (a.sinceOnset === 'lt24h')
    parts.push('Under 24 h: an early MRI with diffusion can miss small brainstem and cerebellar strokes, so a central HINTS+ needs stroke care even if a first scan is normal.');
  if (neck)
    parts.push('Neck not safe for head impulses: skip the impulses (or use gentle vHIT only if the doctor agrees); without the impulse test HINTS is incomplete → MRI.');
  parts.push('Nystagmus first, then skew, then head impulses to each side, then finger rub for hearing, then gait.');
  return { kind: 'do', level: 'ok', title: 'Do HINTS+ now', detail: parts.join(' ') };
}

export interface HintsExam {
  headImpulseR?: 'abnormal' | 'normal' | 'notDone';
  headImpulseL?: 'abnormal' | 'normal' | 'notDone';
  nystagmus?: 'unidirectional' | 'directionChanging' | 'verticalTorsional' | 'none';
  /** fast-phase direction of unidirectional horizontal nystagmus */
  nystagmusDir?: Side;
  skew?: 'none' | 'present' | 'notDone';
  hearing?: 'normal' | 'newLoss' | 'oldLoss' | 'notDone';
  /** truncal / gait instability grade 0–3 (GRACE-3) */
  gait?: 0 | 1 | 2 | 3 | 'notDone';
  /** further bedside signs */
  verticalGazeEvoked?: boolean;
  saccadicPursuit?: boolean;
  faceSigns?: boolean;
  bulbarSigns?: boolean;
  limbAtaxia?: boolean;
  drowsy?: boolean;
  horner?: boolean;
  hoarse?: boolean;
  cannotSitUnaided?: boolean;
  headTiltOrEyesNotStraight?: boolean;
}

export interface HintsResult {
  kind: 'central' | 'peripheral' | 'incomplete' | 'notStarted';
  /** central signs found: [short label, explanation] */
  central: [string, string][];
  warnings: string[];
  missing: string[];
  /** side of the abnormal head impulse in the one-sided pattern */
  side: Side | null;
}

export function interpretHints(x: HintsExam): HintsResult {
  const C: [string, string][] = [];
  const W: string[] = [];
  const miss: string[] = [];
  const hR = x.headImpulseR;
  const hL = x.headImpulseL;
  if (!hR || hR === 'notDone' || !hL || hL === 'notDone') miss.push('Head impulse (both sides)');
  if (!x.nystagmus) miss.push('Nystagmus');
  if (!x.skew || x.skew === 'notDone') miss.push('Test of skew');
  if (!x.hearing || x.hearing === 'notDone') miss.push('Hearing (finger rub)');

  const abnR = hR === 'abnormal';
  const abnL = hL === 'abnormal';
  const normR = hR === 'normal';
  const normL = hL === 'normal';
  const nyPresent = x.nystagmus != null && x.nystagmus !== 'none';

  if (normR && normL && nyPresent) C.push(['Impulse Normal', 'Head impulse normal on both sides in a patient with nystagmus']);
  if (x.nystagmus === 'directionChanging') C.push(['Fast-phase Alternating', 'Nystagmus changes direction with gaze']);
  if (x.nystagmus === 'verticalTorsional') C.push(['Vertical / torsional', 'Vertical or pure torsional spontaneous nystagmus']);
  if (x.skew === 'present') C.push(['Refixation on Cover Test', 'Skew deviation']);
  if (x.hearing === 'newLoss')
    C.push(['+ New hearing loss', 'New one-sided hearing loss: AICA (labyrinthine) stroke cannot be told from labyrinthitis at the bedside']);
  if (x.gait === 3) C.push(['Gait grade 3', 'Cannot stand or sit unaided (central sign: mostly stroke)']);
  if (x.gait === 2) C.push(['Gait grade 2', 'Cannot walk unaided: suggests a central cause']);
  if (abnR && abnL)
    W.push('Head impulse abnormal on both sides: not the one-sided neuritis pattern (bilateral loss, Wernicke, drug toxicity, AICA stroke). Treat as unresolved: MRI.');

  const side: Side | null = abnR && normL ? 'R' : abnL && normR ? 'L' : null;
  if (side && x.nystagmus === 'unidirectional' && x.nystagmusDir === side)
    C.push(['Mismatch', 'Nystagmus beats toward the side of the abnormal head impulse (in neuritis it beats away from it)']);
  if (x.nystagmus === 'none') W.push('No nystagmus now: HINTS is not valid; use the gait grade (GRACE-3).');

  // further central signs (HINTS "plus" bedside exam)
  if (x.drowsy) C.push(['Drowsy / confused', 'Altered consciousness']);
  if (x.horner) C.push(['Horner', 'Droopy eyelid or small pupil']);
  if (x.hoarse) C.push(['Hoarse voice', 'Bulbar sign (lateral medulla)']);
  if (x.cannotSitUnaided) C.push(['Cannot sit unaided', 'Severe truncal ataxia']);
  if (x.verticalGazeEvoked) C.push(['Vertical gaze-evoked', 'Vertical gaze-evoked nystagmus']);
  if (x.faceSigns) C.push(['Face / Horner', 'Facial numbness, weakness or Horner']);
  if (x.bulbarSigns) C.push(['Palate / voice / swallow', 'Bulbar signs']);
  if (x.limbAtaxia) C.push(['Limb ataxia', 'Finger–nose / heel–shin / rapid alternation abnormal']);
  if (x.headTiltOrEyesNotStraight) W.push('Head tilt or eyes not straight: part of the ocular tilt reaction; check the skew test carefully.');
  if (x.saccadicPursuit)
    W.push('Saccadic pursuit or abnormal saccades: a cerebellar / brainstem sign in acute vertigo (common in older people at baseline; interpret with the rest).');

  const anyRecorded = Object.values(x).some((v) => v != null && v !== false);
  if (!anyRecorded) return { kind: 'notStarted', central: [], warnings: [], missing: miss, side: null };

  // peripheral only when every element positively fits the one-sided peripheral pattern
  const peripheral =
    !C.length && !!side && x.nystagmus === 'unidirectional' && x.skew === 'none' && (x.hearing === 'normal' || x.hearing === 'oldLoss') && !(abnR && abnL);
  const kind = C.length ? 'central' : peripheral ? 'peripheral' : 'incomplete';
  return { kind, central: C, warnings: W, missing: miss, side };
}
