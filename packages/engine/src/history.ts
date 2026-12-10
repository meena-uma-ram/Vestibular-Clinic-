// Case history and history-based differential diagnosis.
//
// Ported from the v85 single-file protocol. v85 looked answers up by their
// position in each option list, which broke silently whenever a list was edited;
// here every answer has a stable id. Rule weights and wording are kept from v85.
//
// This is a pattern-matching aid on the history alone. It does not diagnose.

export type Opt = readonly [id: string, label: string];

const o = (...pairs: Opt[]): readonly Opt[] => pairs;

/** Answer options for every history question. Single-choice fields hold one id, multi-choice fields an array. */
export const HISTORY_OPTIONS = {
  feel: o(
    ['spin', 'Spinning (vertigo)'],
    ['rock', 'Rocking / swaying / bobbing'],
    ['light', 'Lightheaded / about to faint'],
    ['unsteady', 'Unsteady when standing or walking'],
    ['oscillopsia', 'Vision bounces or blurs with head movement (oscillopsia)'],
    ['foggy', 'Floating / foggy / heavy head'],
    ['tilt', 'Tilting or pulled to one side'],
    ['unsure', 'Not sure / hard to describe'],
  ),
  onset: o(['sudden', 'Sudden'], ['gradual', 'Gradual'], ['unsure', 'Not sure']),
  course: o(
    ['single', 'One long episode (ongoing or recent)'],
    ['recurrent', 'Repeated episodes'],
    ['chronic', 'Constant, most days for 3+ months'],
    ['unsure', 'Not sure'],
  ),
  dur: o(
    ['seconds', 'Seconds (< 1 min)'],
    ['min1to20', '1–20 minutes'],
    ['min20to12h', '20 min – 12 hours'],
    ['h12to3d', '12 hours – 3 days'],
    ['days', 'Days to weeks (continuous)'],
    ['constant', 'Constant'],
    ['unsure', 'Varies / not sure'],
  ),
  freq: o(
    ['manyDaily', 'Many times a day'],
    ['daily', 'Daily'],
    ['weekly', 'Weekly'],
    ['monthly', 'Monthly or less'],
    ['once', 'Only once so far'],
    ['na', 'Not applicable'],
  ),
  nEp: o(['1', '1'], ['2to4', '2–4'], ['5to9', '5–9'], ['10plus', '10 or more'], ['unsure', 'Not sure']),
  between: o(
    ['normal', 'Normal between episodes'],
    ['dizzy', 'Still dizzy / unsteady between episodes'],
    ['na', 'Not applicable'],
  ),
  trig: o(
    ['lying', 'Lying down / rolling over in bed'],
    ['lookUp', 'Looking up or bending down'],
    ['standing', 'Standing up from lying or sitting'],
    ['headMove', 'Any quick head movement'],
    ['neck', 'Neck movement or neck position'],
    ['sound', 'Loud sounds'],
    ['pressure', 'Cough, sneeze, strain, nose-blowing, lifting'],
    ['visual', 'Busy visual places (shops, traffic, scrolling)'],
    ['upright', 'Being upright / walking (better lying down)'],
    ['dark', 'Darkness or uneven ground'],
    ['travel', 'After a boat, flight or long car trip'],
    ['migraine', 'Stress, poor sleep, periods, certain foods'],
    ['exertion', 'Exercise / exertion'],
    ['betterMoving', 'Better while moving (e.g. driving)'],
    ['spontaneous', 'Spontaneous: no trigger'],
    ['unsure', 'Not sure'],
  ),
  ear: o(
    ['hl', 'Hearing loss'],
    ['tinnitus', 'Tinnitus (ringing / roaring)'],
    ['fullness', 'Ear fullness / pressure'],
    ['autophony', 'Hears own voice, eyes or footsteps loudly (autophony)'],
    ['hyperacusis', 'Sound sensitivity'],
    ['pain', 'Ear pain or discharge'],
    ['infection', 'Recent ear infection'],
    ['none', 'No ear symptoms'],
  ),
  hearSide: o(['R', 'Right'], ['L', 'Left'], ['both', 'Both'], ['na', 'Not applicable']),
  hearPat: o(
    ['sudden', 'Sudden'],
    ['fluct', 'Fluctuating (with attacks)'],
    ['progressive', 'Slowly worsening'],
    ['stable', 'Stable / long-standing'],
    ['na', 'Not applicable'],
  ),
  neuro: o(
    ['diplopia', 'Double vision'],
    ['dysarthria', 'Slurred speech'],
    ['dysphagia', 'Difficulty swallowing'],
    ['numbWeak', 'Face or limb numbness / weakness'],
    ['ataxia', 'Clumsy limbs / incoordination'],
    ['cannotStand', 'Cannot stand or walk without support'],
    ['headache', 'Sudden severe headache'],
    ['neckPain', 'New neck pain with the dizziness'],
    ['visionLoss', 'Sudden loss of vision'],
    ['drop', 'Drop attacks (sudden falls, no warning)'],
    ['faint', 'Fainting / loss of consciousness'],
    ['none', 'None of these'],
  ),
  mig: o(
    ['history', 'History of migraine'],
    ['headache', 'Headache during attacks'],
    ['photo', 'Light sensitivity during attacks'],
    ['phono', 'Sound sensitivity during attacks'],
    ['aura', 'Visual aura (zig-zags, flashing lights)'],
    ['motionSick', 'Motion sickness since childhood'],
    ['family', 'Family history of migraine'],
    ['none', 'None of these'],
  ),
  auto: o(
    ['nausea', 'Nausea / vomiting'],
    ['palpitations', 'Palpitations'],
    ['chest', 'Chest pain / breathlessness'],
    ['presyncope', 'Sweating, pale, about to faint'],
    ['anxiety', 'Anxiety or panic'],
    ['fear', 'Fear of falling / avoiding activities'],
    ['none', 'None of these'],
  ),
  pre: o(
    ['viral', 'Cold / flu / viral illness'],
    ['headInjury', 'Head injury / whiplash'],
    ['earSurgery', 'Ear surgery'],
    ['barotrauma', 'Flying, diving or heavy lifting (pressure change)'],
    ['newMed', 'New medication'],
    ['ototoxic', 'Ototoxic medicine (e.g. gentamicin, cisplatin)'],
    ['bedRest', 'Prolonged bed rest'],
    ['none', 'Nothing in particular'],
  ),
  med: o(
    ['htn', 'High blood pressure'],
    ['diabetes', 'Diabetes'],
    ['chol', 'High cholesterol'],
    ['smoker', 'Smoker'],
    ['heart', 'Heart disease / arrhythmia'],
    ['stroke', 'Previous stroke / TIA'],
    ['anxDep', 'Anxiety / depression'],
    ['neuropathy', 'Peripheral neuropathy'],
    ['vision', 'Poor vision / cataract'],
    ['neck', 'Cervical spondylosis / neck pain'],
    ['backHip', 'Back or hip problems'],
    ['osteo', 'Osteoporosis'],
    ['autoimmune', 'Thyroid / autoimmune disease'],
    ['bppv', 'Previous BPPV'],
    ['vn', 'Previous vestibular neuritis'],
    ['md', "Ménière's disease (diagnosed)"],
    ['pregnant', 'Pregnant'],
    ['none', 'None of these'],
  ),
  meds: o(
    ['bp', 'Blood-pressure tablets / diuretics'],
    ['sedatives', 'Sedatives / sleeping tablets'],
    ['cnsDrugs', 'Anticonvulsants / antidepressants'],
    ['suppressants', 'Vestibular suppressants (betahistine, prochlorperazine, cinnarizine)'],
    ['poly', '5 or more regular medicines'],
    ['none', 'None'],
  ),
  falls: o(['none', 'No falls'], ['near', 'Near-falls'], ['one', '1 fall'], ['multiple', '2 or more falls']),
  aid: o(['none', 'No walking aid'], ['stick', 'Stick / walker'], ['wheelchair', 'Wheelchair']),
  fun: o(['work', 'Reduced or off work'], ['driving', 'Stopped driving'], ['avoids', 'Avoids going out'], ['none', 'None']),

  // condition-specific clues
  pppdS: o(
    ['mostDays', 'Symptoms most days, waxing and waning'],
    ['motion', 'Worse with own movement or passive motion (car, lift, escalator)'],
    ['trigger', 'Began after an acute dizzy episode, illness or stress (e.g. BPPV, neuritis, migraine, panic attack, head injury, fainting)'],
    ['stiff', 'Walks stiffly / watches the ground / very aware of balance'],
    ['distracted', 'Better when distracted or busy'],
    ['visual', 'Worse with moving or complex visual patterns'],
    ['upright', 'Worse when upright'],
    ['onOff', 'At first on and off, then constant'],
    ['distress', 'Causes distress or problems with daily life'],
    ['none', 'None of these'],
  ),
  syncS: o(
    ['loc', 'Blacked out / lost consciousness'],
    ['greying', 'Greying or tunnel vision first'],
    ['warning', 'Warm, sweaty or nauseous first (warning signs)'],
    ['reflexTrig', 'After standing long, heat, pain or the sight of blood'],
    ['exertionLying', 'During exercise or while lying down (blackout or near-blackout)'],
    ['palpitations', 'Palpitations just before'],
    ['quickRecovery', 'Quick recovery, alert afterwards'],
    ['injured', 'Injured in the fall'],
    ['seizureSigns', 'Tongue biting, jerking or confusion afterwards'],
    ['familySCD', 'Family history of sudden death / heart disease when young'],
    ['presyncope', 'Nearly fainted but did not black out (presyncope)'],
    ['visionDims', 'Vision dims, blurs or greys out; sounds go distant'],
    ['settlesLying', 'Has to sit or lie down; settles within minutes of doing so'],
    ['onStanding', 'Within 3 min of standing up, or while standing still'],
    ['hrRises', 'Heart races on standing (rise of 30+ beats per minute)'],
    ['meals', 'After meals, hot bath or shower, alcohol or dehydration'],
    ['situational', 'While coughing, straining, passing urine or swallowing (situational)'],
    ['headTurn', 'On turning the head, a tight collar or shaving'],
    ['foggyUpright', 'Weak, tired or foggy thinking when upright'],
    ['none', 'None of these'],
  ),
  vsS: o(
    ['progressiveUni', 'Hearing loss in one ear, slowly worse over months–years'],
    ['tinnitusUni', 'Tinnitus in one ear only'],
    ['speechUni', 'Speech sounds unclear in one ear (e.g. on the phone)'],
    ['gradualImbalance', 'Gradual imbalance rather than spinning attacks'],
    ['facial', 'Facial numbness, tingling or twitching'],
    ['none', 'None of these'],
  ),
  plfS: o(
    ['pop', 'Popping sound in the ear at onset'],
    ['event', 'Started with flying, diving, heavy lifting, straining or a blow to the ear'],
    ['pressure', 'Dizziness with sneezing, coughing, straining or ear pressure'],
    ['hlAfter', 'Hearing loss or tinnitus that began after that event'],
    ['fullness', 'Fullness in the ear since the event'],
    ['none', 'None of these'],
  ),
  msS: o(
    ['passenger', 'Sick / dizzy as a passenger in a car, bus, boat or plane'],
    ['screens', 'Sick with screens, VR, films or scrolling (visually induced)'],
    ['sameTriggers', 'Same triggers bring it on every time'],
    ['noHabituation', 'Does not get better with repeated exposure'],
    ['avoids', 'Avoids travel or screens because of it'],
    ['normalBetween', 'Normal between exposures'],
    ['none', 'None of these'],
  ),
  childS: o(
    ['recurrent', 'Recurrent spells of vertigo lasting minutes to hours'],
    ['pale', 'Looks pale, frightened or unsteady during spells'],
    ['migraine', 'Headache, light or sound sensitivity with spells'],
    ['family', 'Family history of migraine'],
    ['normalBetween', 'Normal between spells'],
    ['motionSick', 'Motion sickness'],
    ['none', 'None of these'],
  ),
  innerS: o(
    ['headBlow', 'Dizziness or hearing change began straight after a head blow'],
    ['vesicles', 'Ear pain with blisters or rash on or in the ear'],
    ['facialPalsy', 'One-sided facial weakness with the ear pain or rash'],
    ['bilatProgressive', 'Hearing worsening in both ears over weeks to months'],
    ['bilatFluct', 'Hearing fluctuates in both ears'],
    ['eyesAutoimmune', 'Red, painful eyes or a known autoimmune disease'],
    ['longDeaf', 'Long-standing deafness in one ear; vertigo attacks began years later'],
    ['otosclerosis', 'Otosclerosis diagnosed, or family history of otosclerosis'],
    ['childhoodDrops', 'Hearing loss since childhood that drops after minor head knocks'],
    ['ototoxicSymptoms', 'Hearing loss or high-pitched tinnitus during / after ototoxic treatment'],
    ['none', 'None of these'],
  ),
  centralS: o(
    ['lifelongAttacks', 'Attacks of vertigo with unsteadiness or slurred speech lasting hours, since a young age'],
    ['ea2Triggers', 'Attacks brought on by stress, exercise or alcohol; similar attacks in the family'],
    ['canvas', 'Numbness or burning in the feet, imbalance and a long-standing dry cough'],
    ['epilepsy', 'Brief vertigo with an odd smell or taste, déjà vu, staring or jerking'],
    ['none', 'None of these'],
  ),
  systS: o(
    ['hypo', 'Shaky, sweaty and dizzy when meals are missed (diabetes treatment)'],
    ['anaemia', 'Tired, pale, breathless (possible anaemia)'],
    ['thyroid', 'Weight change, feeling cold or hot, thyroid problems'],
    ['dehydration', 'Not drinking enough, vomiting, diarrhoea or heat exposure'],
    ['wernicke', 'Heavy alcohol use or poor nutrition with confusion, double vision and unsteady walking'],
    ['none', 'None of these'],
  ),
  vbiS: o(
    ['recovered', 'Spell lasted minutes, then fully recovered'],
    ['hourPlus', 'Spell lasted 1 hour or more'],
    ['within48h', 'Last spell within the past 48 hours'],
    ['weakness', 'One-sided weakness during the spell'],
    ['speech', 'Slurred speech or word-finding trouble during the spell (no weakness)'],
    ['brainstem', 'Double vision, numbness or clumsiness during the spell'],
    ['drop', 'Legs suddenly gave way without blacking out (drop attack)'],
    ['vision', 'Vision dimmed or lost in both eyes / part of the visual field'],
    ['headTurn', 'Brought on by turning the head or tipping it back (looking up, reversing the car, hair washing)'],
    ['armUse', 'Brought on by using one arm (overhead work); that arm tires or feels cold'],
    ['crescendo', 'Spells getting more frequent (crescendo)'],
    ['af', 'Atrial fibrillation / irregular heartbeat'],
    ['none', 'None of these'],
  ),
  vmS: o(
    ['severity', 'Dizziness is moderate or severe (interferes with, or stops, daily activities)'],
    ['halfEpisodes', 'At least half of the dizzy episodes come with a migraine feature'],
    ['unilateral', 'Headache: one-sided'],
    ['pulsating', 'Headache: pulsating / throbbing'],
    ['modSevere', 'Headache: moderate or severe'],
    ['activity', 'Headache: worse with routine activity (walking, stairs)'],
    ['photoPhono', 'Both light AND sound sensitivity during episodes'],
    ['aura', 'Visual aura during episodes'],
    ['ichd', 'Migraine headaches meeting ICHD criteria (attacks of 4–72 h with nausea, or light and sound sensitivity)'],
    ['headMotion', 'Head-motion dizziness with nausea during episodes'],
    ['none', 'None of these'],
  ),
  mdS: o(
    ['spontaneous', 'Attacks come on their own (spontaneous)'],
    ['fluctuating', 'Hearing, tinnitus or fullness in the affected ear fluctuate (change with attacks)'],
    ['roaring', 'Low-pitched, roaring tinnitus'],
    ['fullness', 'Fullness or muffled hearing builds before or during attacks'],
    ['twoAttacks', 'Two or more attacks of 20 minutes to 12 hours'],
    ['upTo24h', 'Attacks of up to 24 hours (probable range)'],
    ['none', 'None of these'],
  ),
  vpS: o(
    ['stereotyped', 'Attacks are stereotyped (the same every time)'],
    ['earSymptoms', 'Tinnitus or hearing change in one ear during attacks'],
    ['pressure', 'Pressure or numbness around one ear during attacks'],
    ['carbamazepine', 'Improved on carbamazepine or oxcarbazepine'],
    ['unsteady', 'Unsteady or "drunk" feeling with the attacks'],
    ['hemifacial', 'Twitching of the face on the same side as the ear symptoms (hemifacial spasm)'],
    ['persisting', 'Hearing loss or tinnitus that stays between attacks'],
    ['increasing', 'Attacks getting more frequent over time'],
    ['none', 'None of these'],
  ),
  scdS: o(
    ['pulsatile', 'Pulsatile tinnitus (whooshing in time with the heartbeat)'],
    ['tullio', 'Sound-induced vertigo or oscillopsia that starts and stops with the sound (Tullio)'],
    ['hennebert', 'Pressure-induced vertigo or oscillopsia with cough, sneeze, straining, nose-blowing or pressing on the ear, time-locked to it (Hennebert)'],
    ['tuningFork', 'Hears a tuning fork placed on the ankle or knee in the ear'],
    ['none', 'None of these'],
  ),
  mddsS: o(
    ['rocking', 'Rocking, bobbing or swaying present all or most of the day (not spinning)'],
    ['after48h', 'Began within 48 hours after getting off a boat, plane, train or car (or waterbed, treadmill, swaying building)'],
    ['betterMoving', 'Feels better while riding in a car or other passive motion'],
    ['over48h', 'Has lasted more than 48 hours'],
    ['over1m', 'Has lasted more than 1 month (persistent)'],
    ['spontaneous', 'Began without any motion trigger (spontaneous)'],
    ['associated', 'Also: spatial disorientation, visual motion intolerance, fatigue, worse headaches or anxiety'],
    ['none', 'None of these'],
  ),
} as const satisfies Record<string, readonly Opt[]>;

export type HistoryField = keyof typeof HISTORY_OPTIONS;
type IdOf<F extends HistoryField> = (typeof HISTORY_OPTIONS)[F][number][0];

export const SINGLE_FIELDS = ['onset', 'course', 'dur', 'freq', 'nEp', 'between', 'hearSide', 'hearPat', 'falls', 'aid'] as const;
export type SingleField = (typeof SINGLE_FIELDS)[number];
export type MultiField = Exclude<HistoryField, SingleField>;

export type CaseHistory = {
  [F in SingleField]?: IdOf<F>;
} & {
  [F in MultiField]?: IdOf<F>[];
} & {
  age?: number;
  complaint?: string;
};

/** Question groups as shown to the clinician, in order. */
export const HISTORY_SECTIONS: readonly { title: string; fields: readonly { field: HistoryField; label: string; hint?: string }[] }[] = [
  {
    title: 'The dizziness',
    fields: [
      { field: 'feel', label: 'What does it feel like?', hint: 'Select all that apply' },
      { field: 'onset', label: 'Onset' },
      { field: 'course', label: 'Overall pattern' },
      { field: 'dur', label: 'How long does one episode last?', hint: 'Timing is the single most useful question' },
      { field: 'freq', label: 'How often?' },
      { field: 'nEp', label: 'How many episodes so far?' },
      { field: 'between', label: 'Between episodes' },
    ],
  },
  { title: 'Triggers', fields: [{ field: 'trig', label: 'What brings it on?', hint: 'Select all that apply' }] },
  {
    title: 'Ears and hearing',
    fields: [
      { field: 'ear', label: 'Ear symptoms' },
      { field: 'hearSide', label: 'Which ear?' },
      { field: 'hearPat', label: 'Hearing change was…' },
    ],
  },
  {
    title: 'Neurological red flags',
    fields: [{ field: 'neuro', label: 'Any of these with the dizziness?', hint: 'Any one of these means urgent medical review' }],
  },
  {
    title: 'Migraine and other symptoms',
    fields: [
      { field: 'mig', label: 'Migraine features' },
      { field: 'auto', label: 'During attacks' },
    ],
  },
  {
    title: 'Background',
    fields: [
      { field: 'pre', label: 'Just before it started' },
      { field: 'med', label: 'Medical history' },
      { field: 'meds', label: 'Medicines' },
    ],
  },
  {
    title: 'Function and falls',
    fields: [
      { field: 'falls', label: 'Falls (last 12 months)' },
      { field: 'aid', label: 'Walking aid' },
      { field: 'fun', label: 'Impact' },
    ],
  },
  {
    title: 'Condition-specific clues',
    fields: [
      { field: 'pppdS', label: 'Persistent postural-perceptual dizziness (PPPD)' },
      { field: 'syncS', label: 'Fainting, near-fainting and blackouts' },
      { field: 'vbiS', label: 'Brief spells with brainstem symptoms (TIA / vertebrobasilar)' },
      { field: 'vsS', label: 'Vestibular schwannoma' },
      { field: 'plfS', label: 'Perilymph fistula' },
      { field: 'msS', label: 'Motion sickness / visually induced motion sickness' },
      { field: 'childS', label: 'Children (under 18)' },
      { field: 'innerS', label: 'Inner ear' },
      { field: 'centralS', label: 'Central' },
      { field: 'systS', label: 'General medical' },
    ],
  },
  {
    title: 'Bárány criteria details',
    fields: [
      { field: 'vmS', label: 'Vestibular migraine (Lempert 2012, update 2022)' },
      { field: 'mdS', label: "Ménière's disease (Lopez-Escamez 2015)" },
      { field: 'vpS', label: 'Vestibular paroxysmia (Strupp 2016)' },
      { field: 'scdS', label: 'Superior canal dehiscence (Ward 2021)' },
      { field: 'mddsS', label: 'Mal de débarquement (Cha 2020)' },
    ],
  },
];

export function isSingleField(f: HistoryField): f is SingleField {
  return (SINGLE_FIELDS as readonly string[]).includes(f);
}

export function labelOf(field: HistoryField, id: string): string {
  return HISTORY_OPTIONS[field].find(([i]) => i === id)?.[1] ?? id;
}

/** Ids that mean "none of these" and clear the other answers in a multi-choice field. */
export const EXCLUSIVE_IDS: readonly string[] = ['none', 'unsure', 'na'];

/** Applies a click on an option, keeping "none" answers exclusive. Returns the new value. */
export function toggleAnswer(h: CaseHistory, field: HistoryField, id: string): CaseHistory {
  const next: Record<string, unknown> = { ...h };
  if (isSingleField(field)) {
    next[field] = (h as Record<string, unknown>)[field] === id ? undefined : id;
  } else {
    const cur = ((h as Record<string, unknown>)[field] as string[] | undefined) ?? [];
    let v: string[];
    if (cur.includes(id)) v = cur.filter((x) => x !== id);
    else if (EXCLUSIVE_IDS.includes(id)) v = [id];
    else v = [...cur.filter((x) => !EXCLUSIVE_IDS.includes(x)), id];
    next[field] = v.length ? v : undefined;
  }
  return next as CaseHistory;
}

// ---------------------------------------------------------------------------
// Rule context

/** Outside findings (audiology, imaging, bedside and functional tests) a caller can feed into the differential. */
export interface ExtraEvidence {
  condition: string;
  weight: number;
  why: string;
}

export interface Ctx {
  has<F extends MultiField>(f: F, id: IdOf<F>): boolean;
  is<F extends SingleField>(f: F, id: IdOf<F>): boolean;
  age: number | undefined;
  /** Number of vascular risk factors (BP, diabetes, cholesterol, smoking, heart disease, previous stroke). */
  vr: number;
  /** Neurological symptoms that count as red flags (not fainting). */
  neuroReal: string[];
  hl: boolean;
  kid: boolean;
  adult: boolean;
  /** Adult, or age unknown with no childhood clues answered: the childhood criteria do not apply. */
  notChild: boolean;
}

type Rule = readonly [when: boolean, weight: number, why: string];

const NEURO_RED = ['diplopia', 'dysarthria', 'dysphagia', 'numbWeak', 'ataxia', 'cannotStand', 'headache', 'neckPain', 'visionLoss', 'drop'];

export function context(h: CaseHistory): Ctx {
  const arr = (f: string) => ((h as Record<string, unknown>)[f] as string[] | undefined) ?? [];
  const age = typeof h.age === 'number' && Number.isFinite(h.age) ? h.age : undefined;
  return {
    has: (f, id) => arr(f).includes(id),
    is: (f, id) => (h as Record<string, unknown>)[f] === id,
    age,
    vr: ['htn', 'diabetes', 'chol', 'smoker', 'heart', 'stroke'].filter((x) => arr('med').includes(x)).length,
    neuroReal: arr('neuro').filter((x) => NEURO_RED.includes(x)).map((x) => labelOf('neuro', x)),
    hl: arr('ear').includes('hl'),
    kid: age !== undefined && age < 18,
    adult: age !== undefined && age >= 18,
    notChild: (age !== undefined && age >= 18) || (age === undefined && !arr('childS').some((x) => x !== 'none')),
  };
}

// ---------------------------------------------------------------------------
// Tests that conditions call for

export const TEST_CATALOG = {
  urgent: 'URGENT emergency referral (stroke / acute neurology pathway)',
  hints: 'HINTS+ bedside exam (head impulse, nystagmus, test of skew, hearing): trained clinicians only',
  oto: 'Otoscopy',
  pta: 'Pure-tone audiometry (air + bone) & speech',
  tymp: 'Tympanometry & acoustic reflexes (incl. reflex decay)',
  spont: 'Spontaneous & gaze-evoked nystagmus (with and without fixation)',
  hit: 'Head impulse test / vHIT',
  hsn: 'Head-shake nystagmus',
  pos: 'Positional tests → BPPV protocol',
  posm: 'Modified positional tests (side-lying, log-roll) → BPPV protocol',
  cal: 'Caloric test (VNG)',
  vemp: 'cVEMP / oVEMP',
  ecochg: 'Electrocochleography (ECochG)',
  rot: 'Rotary chair',
  dva: 'Dynamic visual acuity',
  bal: 'Balance: Romberg, mCTSIB / foam, Fukuda',
  gait: 'Gait & falls risk (TUG, DGI / FGA)',
  bp: 'Lying–standing blood pressure & heart rate (lying 5 min, then standing 1, 3 and up to 10 min)',
  ecg: '12-lead ECG via GP / physician (every blackout)',
  tilt: 'Head-up tilt test / carotid sinus massage (syncope or falls clinic)',
  fist: 'Fistula / Hennebert / Tullio tests',
  hv: 'Hyperventilation-induced nystagmus',
  abr: 'ABR',
  q: 'Questionnaires (DHI, Niigata PPPD, HADS)',
  diary: 'Symptom & headache diary',
  ent: 'ENT referral',
  neuro: 'Neurology referral',
  mri: 'MRI (via ENT / neurology)',
  ct: 'High-resolution CT temporal bone (via ENT)',
  gp: 'GP / cardiology referral (ECG)',
  physio: 'Vestibular / neck physiotherapy referral',
  medrev: 'Medication review with doctor / pharmacist',
  blood: 'Blood tests via GP (glucose, blood count, thyroid, B12 / thiamine)',
  eeg: 'EEG (via neurology)',
  ncs: 'Nerve conduction studies (via neurology)',
  ophth: 'Ophthalmology review',
  otoMon: 'Ototoxicity monitoring audiometry (incl. high frequencies)',
  gene: 'Genetic testing (via neurology / ENT)',
  tiaurg: 'Same-day TIA clinic / stroke team assessment',
  vasc: 'Vascular imaging of the neck and brain (CTA / MRA) via the stroke team',
} as const;
export type TestId = keyof typeof TEST_CATALOG;

// ---------------------------------------------------------------------------
// Conditions

export type ConditionGroup =
  | 'Urgent'
  | 'Peripheral'
  | 'Bárány-classified'
  | 'Inner ear'
  | 'Central & systemic'
  | 'Syncope & presyncope'
  | 'Chronic'
  | 'Other';

export interface Condition {
  id: string;
  name: string;
  group: ConditionGroup;
  urgent?: boolean;
  /** Needs specialist referral when it is on the list. */
  refer?: boolean;
  tests: readonly TestId[];
  note?: string;
  /** Points to the BPPV positional protocol. */
  opensPositional?: boolean;
  /** When false the condition is not listed at all (e.g. childhood criteria for an adult). */
  eligible?(c: Ctx): boolean;
  rules(c: Ctx): Rule[];
}

const episodic5to72 = (c: Ctx) => c.is('dur', 'min1to20') || c.is('dur', 'min20to12h') || c.is('dur', 'h12to3d');
const continuous = (c: Ctx) => c.is('dur', 'days') || c.is('dur', 'constant');
const acuteLong = (c: Ctx) => c.is('course', 'single') || c.is('dur', 'h12to3d') || c.is('dur', 'days');
const oneEar = (c: Ctx) => c.is('hearSide', 'R') || c.is('hearSide', 'L');

export const CONDITIONS: readonly Condition[] = [
  {
    id: 'stroke',
    name: 'Posterior-circulation stroke',
    group: 'Urgent',
    urgent: true,
    tests: ['urgent', 'hints'],
    rules: (c) => [
      [c.neuroReal.length > 0, 6, 'Neurological symptoms: ' + c.neuroReal.join(', ')],
      [c.has('neuro', 'headache'), 2, 'Sudden severe headache'],
      [c.has('neuro', 'neckPain'), 2, 'New neck pain: think vertebral artery dissection'],
      [c.has('neuro', 'cannotStand'), 4, 'Cannot stand or walk without support: central sign, mostly stroke'],
      [c.vr >= 2, 2, `${c.vr} vascular risk factors`],
      [(c.age ?? 0) >= 60, 1, 'Age 60 or over'],
      [c.is('course', 'single') && c.is('onset', 'sudden') && c.hl && c.is('hearPat', 'sudden'), 2, 'Sudden hearing loss with acute vertigo can be an inner-ear (AICA) stroke'],
      [c.is('dur', 'min1to20') && c.has('trig', 'spontaneous') && c.vr >= 2, 3, 'Brief spontaneous spells with vascular risk factors (possible TIA)'],
      [c.has('neuro', 'none'), -2, 'No neurological symptoms reported'],
      [c.is('course', 'chronic') && c.is('onset', 'gradual'), -4, 'Gradual, chronic course: less like stroke'],
      [c.has('vbiS', 'recovered') && !c.is('course', 'single'), -4, 'Spells fully recovered: TIA rather than stroke'],
      [c.has('vbiS', 'hourPlus') && c.is('course', 'single'), 1, 'Lasting an hour or more'],
      [c.has('innerS', 'vesicles') && c.has('innerS', 'facialPalsy'), -4, 'Facial palsy with ear vesicles fits Ramsay Hunt (still urgent)'],
      [c.has('centralS', 'lifelongAttacks') && c.has('centralS', 'ea2Triggers'), -4, 'Lifelong stereotyped attacks: think episodic ataxia'],
    ],
  },
  {
    id: 'tia',
    name: 'Transient ischaemic attack (TIA), posterior circulation',
    group: 'Urgent',
    urgent: true,
    tests: ['tiaurg', 'vasc', 'hints'],
    rules: (c) => [
      [c.has('vbiS', 'recovered'), 3, 'Spells of minutes with full recovery'],
      [c.has('vbiS', 'weakness'), 4, 'One-sided weakness during the spell'],
      [c.has('vbiS', 'speech'), 3, 'Speech disturbance during the spell'],
      [c.has('vbiS', 'brainstem'), 4, 'Double vision, numbness or clumsiness'],
      [c.has('vbiS', 'drop'), 2, 'Drop attack'],
      [c.has('vbiS', 'vision'), 3, 'Vision loss in both eyes / field loss'],
      [c.has('vbiS', 'within48h'), 2, 'Within the past 48 hours (highest stroke risk)'],
      [c.has('vbiS', 'crescendo'), 2, 'Crescendo spells'],
      [c.has('vbiS', 'af'), 2, 'Atrial fibrillation'],
      [c.has('med', 'stroke'), 2, 'Previous stroke / TIA'],
      [c.vr >= 2, 2, `${c.vr} vascular risk factors`],
      [(c.age ?? 0) >= 60, 1, 'Age 60+'],
      [c.is('course', 'recurrent'), 1, 'Repeated spells'],
      [c.is('dur', 'min1to20'), 1, 'Minutes long'],
      [c.is('course', 'single') && continuous(c), -4, 'Ongoing / continuous: treat as stroke'],
      [c.is('dur', 'seconds') && c.has('trig', 'lying'), -3, 'Seconds-long, triggered by lying / rolling: BPPV pattern'],
      [c.is('course', 'chronic'), -3, 'Constant for months'],
      [c.age !== undefined && c.age < 40 && c.vr < 1, -2, 'Young, no vascular risk factors'],
    ],
  },
  {
    id: 'central',
    name: 'Other central cause (cerebellar, brainstem, MS, Chiari)',
    group: 'Central & systemic',
    refer: true,
    tests: ['neuro', 'mri', 'spont'],
    rules: (c) => [
      [c.neuroReal.length > 0, 2, 'Neurological symptoms'],
      [c.has('feel', 'unsteady') && c.is('onset', 'gradual') && c.is('course', 'chronic'), 1, 'Gradually progressive imbalance'],
      [c.neuroReal.length > 0 && c.is('course', 'chronic'), 3, 'Neurological signs with chronic imbalance'],
      [c.has('neuro', 'ataxia') && c.is('course', 'chronic'), 2, 'Progressive incoordination'],
      [c.has('neuro', 'cannotStand'), 2, 'Cannot stand unaided (central sign)'],
      [c.has('syncS', 'seizureSigns'), 3, 'Tongue biting / jerking / confusion: consider seizure'],
      [c.has('vsS', 'facial'), 1, 'Facial numbness / twitching'],
      [c.is('onset', 'gradual') && c.neuroReal.length > 0, 3, 'Neurological signs developing gradually'],
    ],
  },
  {
    id: 'cardiac',
    name: 'Cardiac syncope / presyncope (arrhythmia or structural heart disease)',
    group: 'Syncope & presyncope',
    urgent: true,
    tests: ['ecg', 'gp', 'bp'],
    rules: (c) => [
      [c.has('auto', 'chest'), 4, 'Chest pain / breathlessness'],
      [c.has('neuro', 'faint'), 3, 'Fainting / loss of consciousness'],
      [c.has('auto', 'palpitations'), 2, 'Palpitations'],
      [c.has('trig', 'exertion'), 2, 'Brought on by exertion'],
      [c.has('med', 'heart'), 2, 'Heart disease / arrhythmia'],
      [c.has('syncS', 'exertionLying'), 5, 'Blackout during exercise or lying down'],
      [c.has('syncS', 'palpitations'), 3, 'Palpitations before'],
      [c.has('syncS', 'familySCD'), 4, 'Family history of sudden death'],
      [c.has('syncS', 'injured') && !c.has('syncS', 'warning') && !c.has('syncS', 'greying'), 2, 'Injured, with no warning'],
      [c.has('syncS', 'exertionLying') && c.has('syncS', 'presyncope'), 1, 'Near-faint on exertion'],
    ],
  },
  {
    id: 'bppv',
    name: 'BPPV',
    group: 'Peripheral',
    opensPositional: true,
    tests: ['pos', 'spont', 'oto'],
    rules: (c) => [
      [c.is('dur', 'seconds'), 3, 'Spells last seconds'],
      [c.has('trig', 'lying'), 4, 'Lying down / rolling over in bed'],
      [c.has('trig', 'lookUp'), 2, 'Looking up / bending down'],
      [c.has('trig', 'lookUp') && !continuous(c), 1, 'Positional trigger (looking up / bending)'],
      [c.has('feel', 'spin'), 1, 'Spinning'],
      [c.is('course', 'recurrent'), 1, 'Recurrent'],
      [c.is('between', 'normal'), 1, 'Normal between spells'],
      [c.has('pre', 'headInjury'), 1, 'Head injury (a common cause)'],
      [c.has('pre', 'bedRest'), 1, 'Prolonged bed rest'],
      [c.has('med', 'bppv'), 2, 'Previous BPPV'],
      [continuous(c), -3, 'Continuous dizziness is not BPPV'],
      [c.hl && c.is('hearPat', 'sudden'), -1, 'Sudden hearing loss points elsewhere'],
      [c.has('trig', 'standing') && !c.has('trig', 'lying'), -2, 'Only on standing up: think blood pressure'],
      [c.has('vbiS', 'headTurn') && (c.has('vbiS', 'brainstem') || c.has('vbiS', 'drop') || c.has('vbiS', 'vision')), -2, 'Head-turn spells with brainstem symptoms: think vertebrobasilar'],
    ],
  },
  {
    id: 'vn',
    name: 'Vestibular neuritis (acute unilateral vestibulopathy)',
    group: 'Peripheral',
    tests: ['hints', 'spont', 'hit', 'hsn', 'cal', 'vemp', 'pta'],
    rules: (c) => [
      [c.is('course', 'single'), 3, 'Single long episode'],
      [c.is('dur', 'days'), 4, 'Continuous for days'],
      [c.is('onset', 'sudden'), 1, 'Sudden onset'],
      [c.has('pre', 'viral'), 2, 'Recent viral illness'],
      [c.has('feel', 'spin'), 1, 'Spinning'],
      [c.has('auto', 'nausea'), 1, 'Nausea / vomiting'],
      [!c.hl && c.has('ear', 'none'), 1, 'No hearing loss'],
      [c.hl, -2, 'Hearing loss: think labyrinthitis'],
      [c.neuroReal.length > 0, -2, 'Neurological signs: rule out stroke first'],
      [c.has('neuro', 'cannotStand'), -3, 'Cannot stand: not typical of neuritis'],
    ],
  },
  {
    id: 'lab',
    name: 'Labyrinthitis / sudden hearing loss with vertigo',
    group: 'Peripheral',
    tests: ['pta', 'tymp', 'oto', 'hints', 'spont', 'hit', 'ent'],
    note: 'Sudden sensorineural hearing loss needs ENT review within days (steroid window).',
    rules: (c) => [
      [c.is('course', 'single'), 2, 'Single long episode'],
      [c.is('dur', 'days'), 3, 'Continuous for days'],
      [c.hl && acuteLong(c), 3, 'Hearing loss with the acute vertigo'],
      [c.hl && !acuteLong(c), 1, 'Hearing loss'],
      [c.is('hearPat', 'sudden'), 2, 'Sudden hearing change'],
      [c.has('ear', 'tinnitus'), 1, 'Tinnitus'],
      [c.has('ear', 'infection') || c.has('pre', 'viral'), 2, 'Recent ear or viral infection'],
      [c.has('ear', 'pain'), 1, 'Ear pain / discharge'],
      [c.has('ear', 'none'), -3, 'No ear symptoms'],
      [c.has('innerS', 'vesicles'), -2, 'Ear vesicles point to Ramsay Hunt'],
    ],
  },
  {
    id: 'md',
    name: "Ménière's disease",
    group: 'Peripheral',
    tests: ['pta', 'tymp', 'ecochg', 'vemp', 'cal', 'hit', 'ent', 'mri'],
    rules: (c) => [
      [c.is('dur', 'min20to12h'), 4, 'Attacks of 20 min – 12 h'],
      [c.is('course', 'recurrent'), 1, 'Recurrent'],
      [c.hl, 2, 'Hearing loss'],
      [c.is('hearPat', 'fluct'), 3, 'Hearing fluctuates with attacks'],
      [c.has('ear', 'tinnitus'), 1, 'Tinnitus'],
      [c.has('ear', 'fullness'), 2, 'Ear fullness'],
      [oneEar(c), 1, 'One ear affected'],
      [c.has('trig', 'spontaneous'), 1, 'Spontaneous attacks'],
      [c.has('med', 'md'), 3, "Ménière's already diagnosed"],
      [c.is('dur', 'seconds'), -2, 'Seconds-long spells are too short'],
      [c.has('ear', 'none'), -3, 'No ear symptoms'],
      [c.has('innerS', 'longDeaf'), -2, 'Long-standing deafness first: think delayed hydrops'],
      [c.has('innerS', 'bilatProgressive') || c.has('innerS', 'bilatFluct'), -1, 'Both ears changing: consider autoimmune inner ear disease'],
      [c.has('mdS', 'spontaneous'), 1, 'Spontaneous attacks'],
      [c.has('mdS', 'fluctuating'), 3, 'Fluctuating aural symptoms'],
      [c.has('mdS', 'roaring'), 1, 'Low-pitched roaring tinnitus'],
      [c.has('mdS', 'fullness'), 1, 'Fullness builds with attacks'],
      [c.has('mdS', 'twoAttacks'), 2, '2 or more attacks of 20 min – 12 h'],
      [c.has('mdS', 'upTo24h'), 1, 'Attacks up to 24 h'],
    ],
  },
  {
    id: 'vm',
    name: 'Vestibular migraine',
    group: 'Bárány-classified',
    tests: ['pta', 'spont', 'pos', 'hit', 'diary', 'neuro'],
    rules: (c) => {
      const hc = (['unilateral', 'pulsating', 'modSevere', 'activity'] as const).filter((x) => c.has('vmS', x)).length;
      return [
        [episodic5to72(c), 2, 'Episodes within the 5 min – 72 h window'],
        [c.has('mig', 'history'), 4, 'History of migraine'],
        [c.has('mig', 'headache'), 2, 'Headache during attacks'],
        [c.has('mig', 'photo') || c.has('mig', 'phono'), 1, 'Light / sound sensitivity'],
        [c.has('mig', 'aura'), 1, 'Visual aura'],
        [c.has('mig', 'motionSick'), 1, 'Motion sickness'],
        [c.has('mig', 'family'), 1, 'Family history of migraine'],
        [c.has('trig', 'migraine'), 2, 'Migraine-type triggers'],
        [c.has('trig', 'visual'), 1, 'Visual motion sensitivity'],
        [c.is('nEp', '5to9') || c.is('nEp', '10plus'), 1, '5 or more episodes'],
        [c.is('hearPat', 'fluct'), -1, "Fluctuating hearing: consider Ménière's too"],
        [c.has('mig', 'none'), -3, 'No migraine features'],
        [c.kid, -5, 'Under 18: use the childhood criteria'],
        [c.has('vbiS', 'weakness') || c.has('vbiS', 'brainstem'), -1, 'Focal symptoms during spells'],
        [(c.age ?? 0) >= 60 && c.vr >= 2, -1, 'Older with vascular risk factors: exclude TIA first'],
        [c.has('vmS', 'severity'), 1, 'Moderate or severe episodes'],
        [c.has('vmS', 'halfEpisodes'), 3, 'Migraine features in at least half of episodes'],
        [hc >= 2, 2, 'Headache with 2 or more migraine characteristics'],
        [c.has('vmS', 'photoPhono'), 2, 'Light AND sound sensitivity'],
        [c.has('vmS', 'aura'), 1, 'Visual aura with episodes'],
        [c.has('vmS', 'ichd'), 2, 'Migraine meeting ICHD criteria'],
        [c.has('vmS', 'headMotion'), 1, 'Head-motion dizziness with nausea'],
      ];
    },
  },
  {
    id: 'pppd',
    name: 'Persistent postural-perceptual dizziness (PPPD)',
    group: 'Bárány-classified',
    tests: ['q', 'hit', 'cal', 'pos', 'bal', 'physio'],
    rules: (c) => [
      [c.is('course', 'chronic'), 4, 'Most days for 3+ months'],
      [c.has('feel', 'unsteady'), 2, 'Unsteadiness'],
      [c.has('feel', 'foggy'), 2, 'Non-spinning, foggy dizziness'],
      [c.has('feel', 'rock'), 1, 'Rocking'],
      [c.has('trig', 'upright'), 2, 'Worse upright, better lying'],
      [c.has('trig', 'visual'), 2, 'Worse in busy visual places'],
      [c.has('trig', 'headMove'), 1, 'Worse with movement'],
      [c.has('auto', 'anxiety'), 2, 'Anxiety'],
      [c.has('auto', 'fear'), 1, 'Fear of falling / avoidance'],
      [c.has('med', 'bppv') || c.has('med', 'vn') || c.has('pre', 'headInjury'), 1, 'Began after a vestibular illness or head injury'],
      [c.has('feel', 'spin') && !c.is('course', 'chronic'), -1, 'Spinning attacks suggest an episodic disorder'],
      [(c.has('feel', 'oscillopsia') || c.has('trig', 'dark')) && !c.has('trig', 'visual'), -1, 'Oscillopsia / worse in the dark: think bilateral vestibulopathy'],
      [c.has('pppdS', 'mostDays'), 2, 'Most days, waxing and waning'],
      [c.has('pppdS', 'motion'), 2, 'Worse with own or passive motion'],
      [c.has('pppdS', 'trigger'), 2, 'Began after an episode, illness or stress'],
      [c.has('pppdS', 'stiff'), 2, 'Stiff, watchful walking'],
      [c.has('pppdS', 'distracted'), 1, 'Better when distracted'],
      [c.has('pppdS', 'visual'), 2, 'Worse with moving / complex visual patterns'],
      [c.has('pppdS', 'upright'), 1, 'Worse upright'],
      [c.has('pppdS', 'onOff'), 1, 'On-off, then constant'],
      [c.has('pppdS', 'distress'), 2, 'Distress / functional impairment'],
      [c.has('pppdS', 'none'), -2, 'No PPPD features'],
    ],
  },
  {
    id: 'bvp',
    name: 'Bilateral vestibulopathy',
    group: 'Bárány-classified',
    tests: ['hit', 'cal', 'rot', 'dva', 'bal', 'gait', 'ent'],
    rules: (c) => [
      [c.has('feel', 'oscillopsia'), 4, 'Oscillopsia'],
      [c.has('trig', 'dark'), 3, 'Worse in the dark / on uneven ground'],
      [c.has('feel', 'unsteady'), 2, 'Unsteady walking'],
      [c.has('pre', 'ototoxic'), 4, 'Ototoxic medicine'],
      [c.is('course', 'chronic'), 1, 'Chronic'],
      [c.neuroReal.length > 0, -2, 'Neurological signs point to a central cause'],
    ],
  },
  {
    id: 'pvp',
    name: 'Presbyvestibulopathy / multisensory imbalance',
    group: 'Bárány-classified',
    tests: ['hit', 'cal', 'bal', 'gait', 'physio'],
    rules: (c) => [
      [(c.age ?? 0) >= 60, 2, 'Age 60 or over'],
      [c.has('feel', 'unsteady'), 2, 'Unsteadiness'],
      [c.is('course', 'chronic'), 1, 'Chronic'],
      [c.has('med', 'neuropathy'), 2, 'Peripheral neuropathy'],
      [c.has('med', 'vision'), 1, 'Poor vision'],
      [c.has('med', 'diabetes'), 1, 'Diabetes'],
      [c.is('falls', 'one') || c.is('falls', 'multiple'), 2, 'Falls'],
      [c.has('trig', 'dark'), 1, 'Worse in the dark'],
    ],
  },
  {
    id: 'uvh',
    name: 'Uncompensated unilateral vestibular loss',
    group: 'Chronic',
    tests: ['hit', 'hsn', 'cal', 'dva', 'bal', 'physio'],
    rules: (c) => [
      [c.has('med', 'vn'), 4, 'Previous vestibular neuritis'],
      [c.has('trig', 'headMove'), 2, 'Worse with quick head movements'],
      [c.is('between', 'dizzy'), 2, 'Unsteady between episodes'],
      [c.has('feel', 'oscillopsia'), 1, 'Oscillopsia'],
      [c.is('course', 'chronic'), 1, 'Chronic'],
    ],
  },
  {
    id: 'vp',
    name: 'Vestibular paroxysmia',
    group: 'Bárány-classified',
    tests: ['pta', 'hv', 'hit', 'cal', 'neuro', 'mri'],
    rules: (c) => [
      [c.is('dur', 'seconds'), 2, 'Very brief attacks'],
      [c.is('freq', 'manyDaily'), 3, 'Many attacks a day'],
      [c.is('nEp', '10plus'), 2, '10 or more attacks'],
      [c.has('trig', 'spontaneous'), 2, 'Spontaneous'],
      [c.has('trig', 'neck') || c.has('trig', 'headMove'), 1, 'Sometimes set off by head turning'],
      [c.has('ear', 'tinnitus'), 1, 'Tinnitus'],
      [c.has('trig', 'lying'), -2, 'Lying / rolling trigger: BPPV more likely'],
      [c.has('vpS', 'stereotyped'), 3, 'Stereotyped attacks'],
      [c.has('vpS', 'earSymptoms'), 1, 'Ear symptoms during attacks'],
      [c.has('vpS', 'pressure'), 1, 'Pressure / numbness around the ear'],
      [c.has('vpS', 'carbamazepine'), 4, 'Responds to carbamazepine / oxcarbazepine'],
      [c.has('vpS', 'unsteady'), 1, 'Unsteady / "drunk" feeling with attacks'],
      [c.has('vpS', 'hemifacial'), 3, 'Same-side facial twitching with ear symptoms: very likely nerve–vessel compression'],
      [c.has('vpS', 'persisting'), 1, 'Hearing loss / tinnitus persisting between attacks'],
      [c.has('vpS', 'increasing'), 1, 'Attack frequency increasing over time'],
      [c.is('dur', 'seconds') && c.has('trig', 'exertion'), 1, 'Sometimes worsened by physical activity'],
      [c.is('dur', 'seconds') && c.has('med', 'htn'), 1, 'High blood pressure (vessel elongation and stronger pulsation)'],
    ],
  },
  {
    id: 'scds',
    name: 'Superior canal dehiscence (third window)',
    group: 'Bárány-classified',
    tests: ['pta', 'tymp', 'vemp', 'fist', 'ent', 'ct'],
    rules: (c) => [
      [c.has('trig', 'sound'), 4, 'Sound-induced dizziness'],
      [c.has('trig', 'pressure'), 4, 'Pressure-induced dizziness'],
      [c.has('ear', 'autophony'), 4, 'Autophony'],
      [c.has('ear', 'hyperacusis'), 1, 'Sound sensitivity'],
      [c.has('ear', 'fullness'), 1, 'Ear fullness'],
      [c.has('ear', 'none'), -2, 'No ear symptoms'],
      [c.has('scdS', 'pulsatile'), 2, 'Pulsatile tinnitus'],
      [c.has('scdS', 'tullio'), 3, 'Sound-induced, time-locked'],
      [c.has('scdS', 'hennebert'), 3, 'Pressure-induced, time-locked'],
      [c.has('scdS', 'tuningFork'), 2, 'Hears tuning fork on ankle / knee'],
    ],
  },
  {
    id: 'plf',
    name: 'Perilymph fistula',
    group: 'Inner ear',
    tests: ['fist', 'pta', 'tymp', 'ent'],
    rules: (c) => [
      [c.has('pre', 'barotrauma'), 4, 'Pressure change before onset'],
      [c.has('pre', 'headInjury'), 2, 'Head injury'],
      [c.has('pre', 'earSurgery'), 3, 'Ear surgery'],
      [c.has('trig', 'pressure'), 2, 'Pressure-induced symptoms'],
      [c.hl && (c.is('hearPat', 'sudden') || c.is('hearPat', 'fluct')), 1, 'Sudden or fluctuating hearing loss'],
      [c.has('plfS', 'pop'), 3, 'Pop in the ear at onset'],
      [c.has('plfS', 'event'), 3, 'Started with barotrauma / straining'],
      [c.has('plfS', 'pressure'), 2, 'Pressure-induced dizziness'],
      [c.has('plfS', 'hlAfter'), 2, 'Hearing loss / tinnitus after the event'],
      [c.has('plfS', 'fullness'), 1, 'Ear fullness since the event'],
      [c.has('plfS', 'none'), -2, 'No fistula features'],
    ],
  },
  {
    id: 'ortho',
    name: 'Orthostatic hypotension (hemodynamic orthostatic dizziness)',
    group: 'Syncope & presyncope',
    tests: ['bp', 'ecg', 'gp', 'medrev'],
    rules: (c) => [
      [c.has('trig', 'standing'), 4, 'On standing up'],
      [c.has('feel', 'light'), 3, 'Lightheaded / faint'],
      [c.has('meds', 'bp'), 2, 'Blood-pressure tablets / diuretics'],
      [c.has('auto', 'presyncope'), 1, 'Pale, sweaty, about to faint'],
      [(c.age ?? 0) >= 65, 1, 'Age 65+'],
      [c.has('med', 'diabetes'), 1, 'Diabetes (autonomic)'],
      [c.has('trig', 'lying') && !c.has('trig', 'standing'), -2, 'Lying-down trigger: BPPV more likely'],
      [c.has('feel', 'spin') && !c.has('feel', 'light'), -1, 'True spinning is less typical'],
      [c.has('syncS', 'reflexTrig'), 1, 'Situational faintness'],
      [c.has('syncS', 'onStanding'), 4, 'Within 3 min of standing / while standing still'],
      [c.has('syncS', 'settlesLying'), 2, 'Settles on sitting or lying down'],
      [c.has('syncS', 'meals'), 2, 'After meals, heat, alcohol or dehydration'],
      [c.has('syncS', 'foggyUpright'), 1, 'Weak / foggy when upright'],
      [c.has('syncS', 'visionDims'), 1, 'Vision greys out'],
      [c.has('syncS', 'presyncope'), 1, 'Near-faint (presyncope)'],
      [c.has('syncS', 'hrRises') && c.age !== undefined && c.age < 45, -4, 'Racing heart on standing in a young person: think POTS'],
    ],
  },
  {
    id: 'sync',
    name: 'Reflex syncope / presyncope (vasovagal, situational)',
    group: 'Syncope & presyncope',
    tests: ['bp', 'ecg', 'gp'],
    rules: (c) => [
      [c.has('syncS', 'loc') || c.has('neuro', 'faint'), 3, 'Loss of consciousness'],
      [c.has('syncS', 'greying') || c.has('syncS', 'warning'), 3, 'Warning symptoms before'],
      [c.has('syncS', 'reflexTrig'), 4, 'Typical reflex triggers'],
      [c.has('syncS', 'quickRecovery'), 2, 'Quick recovery'],
      [c.has('feel', 'light'), 2, 'Lightheaded / faint'],
      [c.has('auto', 'presyncope'), 1, 'Pale, sweaty'],
      [c.has('syncS', 'exertionLying') || c.has('syncS', 'familySCD'), -3, 'Cardiac features: see cardiac syncope'],
      [c.has('feel', 'spin') && !c.has('feel', 'light'), -2, 'True spinning is not syncope'],
      [c.has('syncS', 'none'), -3, 'No syncope features'],
      [c.has('syncS', 'presyncope') && (c.has('syncS', 'greying') || c.has('syncS', 'warning') || c.has('syncS', 'visionDims')), 2, 'Near-faint with warning symptoms'],
      [c.has('syncS', 'situational'), 4, 'Situational trigger (cough, straining, passing urine)'],
      [c.has('syncS', 'visionDims'), 1, 'Vision greys out first'],
      [c.has('syncS', 'headTurn'), -1, 'Head-turn trigger: think carotid sinus'],
    ],
  },
  {
    id: 'pots',
    name: 'Postural orthostatic tachycardia syndrome (POTS)',
    group: 'Syncope & presyncope',
    tests: ['bp', 'ecg', 'gp', 'q'],
    rules: (c) => [
      [c.has('syncS', 'hrRises'), 5, 'Heart races on standing'],
      [c.has('syncS', 'hrRises') && c.has('syncS', 'onStanding'), 2, 'Racing heart within minutes of standing'],
      [c.has('trig', 'upright'), 1, 'Worse upright, better lying'],
      [c.has('syncS', 'onStanding'), 1, 'Symptoms on standing'],
      [c.has('syncS', 'foggyUpright'), 1, 'Weak / foggy when upright'],
      [c.has('syncS', 'presyncope'), 1, 'Near-faint'],
      [c.has('auto', 'palpitations'), 1, 'Palpitations'],
      [c.age !== undefined && c.age >= 12 && c.age <= 45, 1, 'Age 12–45'],
      [(c.age ?? 0) >= 60, -2, 'Older age: orthostatic hypotension more likely'],
    ],
  },
  {
    id: 'csh',
    name: 'Carotid sinus hypersensitivity (reflex syncope / presyncope on head turning)',
    group: 'Syncope & presyncope',
    tests: ['tilt', 'ecg', 'gp'],
    rules: (c) => [
      [c.has('syncS', 'headTurn'), 6, 'Faint / near-faint on head turning, tight collar or shaving'],
      [(c.age ?? 0) >= 60, 1, 'Age 60+'],
      [c.has('syncS', 'loc') || c.has('syncS', 'presyncope'), 1, 'Blackout / near-blackout'],
      [c.has('trig', 'neck'), 1, 'Neck movement trigger'],
      [c.age !== undefined && c.age < 40, -3, 'Rare under 40'],
    ],
  },
  {
    id: 'vbi',
    name: 'Vertebrobasilar insufficiency (incl. rotational vertebral artery syndrome, subclavian steal)',
    group: 'Central & systemic',
    refer: true,
    tests: ['vasc', 'tiaurg'],
    rules: (c) => [
      [c.has('vbiS', 'headTurn'), 5, 'Brought on by head rotation / extension'],
      [c.has('vbiS', 'armUse'), 4, 'Brought on by arm use (subclavian steal)'],
      [c.has('vbiS', 'drop'), 2, 'Drop attacks'],
      [c.has('vbiS', 'brainstem'), 2, 'Double vision, numbness or clumsiness'],
      [c.has('vbiS', 'vision'), 2, 'Visual loss'],
      [c.has('vbiS', 'recovered'), 1, 'Brief, fully resolving spells'],
      [c.has('trig', 'neck'), 2, 'Neck movement / position trigger'],
      [c.has('trig', 'lookUp'), 1, 'Looking up'],
      [c.has('med', 'neck'), 1, 'Cervical spondylosis'],
      [c.vr >= 2, 2, `${c.vr} vascular risk factors`],
      [(c.age ?? 0) >= 60, 1, 'Age 60+'],
      [c.is('dur', 'seconds') && c.has('trig', 'lying') && !c.has('vbiS', 'headTurn'), -3, 'Seconds-long, lying / rolling trigger: BPPV pattern'],
      [c.age !== undefined && c.age < 40 && c.vr < 1, -2, 'Young, no vascular risk factors'],
    ],
  },
  {
    id: 'cervico',
    name: 'Cervicogenic dizziness (diagnosis of exclusion)',
    group: 'Other',
    opensPositional: true,
    tests: ['posm', 'physio'],
    rules: (c) => [
      [c.has('trig', 'neck'), 4, 'Neck movement / position'],
      [c.has('med', 'neck'), 2, 'Neck pain / spondylosis'],
      [c.has('pre', 'headInjury'), 1, 'Whiplash / head injury'],
      [c.has('feel', 'unsteady'), 1, 'Unsteadiness'],
    ],
  },
  {
    id: 'mdds',
    name: 'Mal de débarquement syndrome',
    group: 'Bárány-classified',
    tests: ['spont', 'pos', 'neuro'],
    rules: (c) => [
      [c.has('feel', 'rock'), 2, 'Rocking / swaying'],
      [c.has('trig', 'travel'), 4, 'Began after travel'],
      [c.has('trig', 'betterMoving'), 3, 'Better while moving'],
      [c.is('course', 'chronic'), 1, 'Persistent'],
      [c.has('mddsS', 'rocking'), 2, 'Rocking / bobbing / swaying most of the day'],
      [c.has('mddsS', 'after48h'), 4, 'Began within 48 h after passive motion'],
      [c.has('mddsS', 'betterMoving'), 3, 'Better during passive motion'],
      [c.has('mddsS', 'over48h'), 1, 'Over 48 hours'],
      [c.has('mddsS', 'over1m'), 1, 'Persistent (over 1 month)'],
      [c.has('mddsS', 'associated'), 1, 'Associated symptoms'],
      [c.has('mddsS', 'spontaneous'), -3, 'No motion trigger: outside the Bárány MdDS criteria'],
    ],
  },
  {
    id: 'schw',
    name: 'Vestibular schwannoma / retrocochlear lesion',
    group: 'Inner ear',
    refer: true,
    tests: ['pta', 'tymp', 'abr', 'ent', 'mri'],
    rules: (c) => [
      [c.hl && oneEar(c), 2, 'One-sided hearing loss'],
      [c.is('hearPat', 'progressive') && oneEar(c), 3, 'Slowly worsening hearing in one ear'],
      [c.is('hearPat', 'progressive') && !oneEar(c), 1, 'Slowly worsening hearing'],
      [c.has('ear', 'tinnitus'), 1, 'Tinnitus'],
      [c.has('feel', 'unsteady'), 1, 'Unsteadiness'],
      [c.is('onset', 'gradual'), 1, 'Gradual onset'],
      [c.has('ear', 'none'), -3, 'No ear symptoms'],
      [c.is('hearSide', 'both'), -3, 'Both ears affected: less typical of a schwannoma'],
      [c.has('vsS', 'progressiveUni'), 3, 'One-sided, slowly worsening hearing'],
      [c.has('vsS', 'tinnitusUni'), 2, 'One-sided tinnitus'],
      [c.has('vsS', 'speechUni'), 2, 'Poor speech clarity in one ear'],
      [c.has('vsS', 'gradualImbalance'), 1, 'Gradual imbalance'],
      [c.has('vsS', 'facial'), 2, 'Facial numbness / twitching'],
      [c.has('vsS', 'none'), -2, 'No schwannoma features'],
    ],
  },
  {
    id: 'anx',
    name: 'Anxiety / panic-related dizziness',
    group: 'Other',
    tests: ['q', 'gp'],
    rules: (c) => [
      [c.has('auto', 'anxiety'), 3, 'Anxiety / panic'],
      [c.has('auto', 'palpitations'), 1, 'Palpitations'],
      [c.has('auto', 'presyncope'), 1, 'Sweating'],
      [c.has('med', 'anxDep'), 2, 'Anxiety / depression history'],
      [c.has('trig', 'visual'), 1, 'Situational / visual triggers'],
    ],
  },
  {
    id: 'drug',
    name: 'Medication-related dizziness',
    group: 'Other',
    tests: ['medrev'],
    rules: (c) => [
      [c.has('meds', 'sedatives'), 3, 'Sedatives'],
      [c.has('meds', 'cnsDrugs'), 2, 'Anticonvulsants / antidepressants'],
      [c.has('meds', 'poly'), 2, '5 or more medicines'],
      [c.has('pre', 'newMed'), 3, 'New medication before onset'],
      [c.has('meds', 'suppressants') && c.is('course', 'chronic'), 1, 'Long-term vestibular suppressants can delay recovery'],
      [c.has('pre', 'newMed') && (c.has('meds', 'sedatives') || c.has('meds', 'cnsDrugs')), 2, 'Started after a new sedating medicine'],
    ],
  },
  {
    id: 'ome',
    name: 'Middle-ear / ear infection',
    group: 'Other',
    tests: ['oto', 'tymp', 'pta', 'ent'],
    rules: (c) => [
      [c.has('ear', 'pain'), 3, 'Ear pain / discharge'],
      [c.has('ear', 'infection'), 3, 'Recent ear infection'],
      [c.has('ear', 'fullness'), 1, 'Ear fullness'],
      [c.has('ear', 'pain') && c.has('ear', 'infection'), 2, 'Ear pain / discharge with a recent infection'],
      [c.has('ear', 'none'), -2, 'No ear symptoms'],
      [c.has('ear', 'infection') && c.has('pre', 'viral'), 1, 'Ear infection after a cold / fever'],
    ],
  },
  {
    id: 'ms',
    name: 'Motion sickness / visually induced motion sickness',
    group: 'Bárány-classified',
    tests: ['q', 'diary', 'physio'],
    rules: (c) => [
      [c.has('msS', 'passenger'), 4, 'Sick as a passenger'],
      [c.has('msS', 'screens'), 4, 'Sick with screens / VR (visually induced)'],
      [c.has('msS', 'sameTriggers'), 2, 'Same triggers every time'],
      [c.has('msS', 'noHabituation'), 2, 'No improvement with repeated exposure'],
      [c.has('msS', 'avoids'), 2, 'Avoidance: fits a motion sickness disorder'],
      [c.has('msS', 'normalBetween'), 1, 'Normal between exposures'],
      [c.has('mig', 'motionSick'), 2, 'Motion sickness since childhood'],
      [c.has('msS', 'none'), -3, 'No motion sickness features'],
    ],
  },
  {
    id: 'vmc',
    name: 'Vestibular migraine of childhood (incl. probable)',
    group: 'Bárány-classified',
    eligible: (c) => !c.notChild,
    tests: ['pta', 'spont', 'pos', 'hit', 'diary', 'neuro'],
    rules: (c) => [
      [c.kid, 2, 'Under 18'],
      [c.has('childS', 'recurrent'), 2, 'Recurrent spells'],
      [c.has('childS', 'migraine'), 3, 'Migraine features with spells'],
      [c.has('childS', 'family') || c.has('mig', 'family'), 2, 'Family history of migraine'],
      [c.has('mig', 'history'), 3, 'Migraine history'],
      [episodic5to72(c), 2, 'Episodes within 5 min – 72 h'],
      [c.is('nEp', '5to9') || c.is('nEp', '10plus'), 1, '5 or more episodes'],
      [c.has('vmS', 'halfEpisodes'), 2, 'Migraine features in at least half of episodes'],
      [c.has('vmS', 'ichd'), 1, 'Migraine (ICHD)'],
    ],
  },
  {
    id: 'rvc',
    name: 'Recurrent vertigo of childhood',
    group: 'Bárány-classified',
    eligible: (c) => !c.notChild,
    tests: ['pta', 'spont', 'pos', 'hit', 'neuro'],
    rules: (c) => [
      [c.kid, 2, 'Under 18'],
      [c.has('childS', 'recurrent'), 3, 'Recurrent spells'],
      [c.has('childS', 'pale'), 1, 'Pale / frightened during spells'],
      [c.has('childS', 'normalBetween'), 1, 'Normal between spells'],
      [episodic5to72(c), 1, 'Episodes within 1 min – 72 h'],
      [c.has('childS', 'migraine') || c.has('mig', 'history'), -2, 'Migraine features point to vestibular migraine of childhood'],
      [c.has('vmS', 'halfEpisodes'), -2, 'Migraine features: see vestibular migraine of childhood'],
    ],
  },
  {
    id: 'lconc',
    name: 'Labyrinthine concussion or post-traumatic vestibular dysfunction',
    group: 'Inner ear',
    tests: ['pta', 'tymp', 'pos', 'hit', 'vemp', 'bal', 'ent', 'physio'],
    rules: (c) => [
      [c.has('pre', 'headInjury'), 3, 'Head injury'],
      [c.has('innerS', 'headBlow'), 4, 'Symptoms began straight after a head blow'],
      [c.hl, 1, 'Hearing change'],
      [c.is('between', 'dizzy'), 1, 'Dizzy between episodes'],
      [c.has('feel', 'unsteady'), 1, 'Unsteadiness'],
    ],
  },
  {
    id: 'rhs',
    name: 'Ramsay Hunt syndrome',
    group: 'Inner ear',
    tests: ['oto', 'pta', 'hit', 'ent'],
    note: 'Urgent same-day ENT / doctor review: early treatment matters.',
    rules: (c) => [
      [c.has('innerS', 'vesicles'), 5, 'Ear pain with blisters / rash'],
      [c.has('innerS', 'facialPalsy'), 5, 'One-sided facial weakness'],
      [c.has('innerS', 'vesicles') && c.has('innerS', 'facialPalsy'), 3, 'Ear vesicles with facial palsy'],
      [c.hl, 1, 'Hearing loss'],
      [c.has('feel', 'spin'), 1, 'Vertigo'],
    ],
  },
  {
    id: 'aied',
    name: "Autoimmune inner ear disease, including Cogan's syndrome",
    group: 'Inner ear',
    tests: ['pta', 'tymp', 'hit', 'cal', 'ent', 'ophth'],
    rules: (c) => [
      [c.has('innerS', 'bilatProgressive'), 4, 'Hearing worsening in both ears over weeks–months'],
      [c.has('innerS', 'bilatFluct'), 3, 'Fluctuating hearing in both ears'],
      [c.has('innerS', 'eyesAutoimmune'), 3, 'Red, painful eyes / autoimmune disease'],
      [c.is('hearSide', 'both'), 1, 'Both ears'],
      [c.has('med', 'autoimmune'), 2, 'Thyroid / autoimmune history'],
    ],
  },
  {
    id: 'deh',
    name: 'Delayed endolymphatic hydrops',
    group: 'Inner ear',
    tests: ['pta', 'ecochg', 'vemp', 'cal', 'ent', 'mri'],
    rules: (c) => [
      [c.has('innerS', 'longDeaf'), 6, 'Long-standing deafness in one ear, attacks began years later'],
      [c.has('innerS', 'longDeaf') && c.is('dur', 'min20to12h'), 3, 'Hydrops-type attacks in a long-deaf ear'],
      [c.is('dur', 'min20to12h'), 2, 'Attacks of 20 min – 12 h'],
      [c.is('course', 'recurrent'), 1, 'Recurrent'],
    ],
  },
  {
    id: 'otos',
    name: 'Otosclerosis with vestibular symptoms',
    group: 'Inner ear',
    tests: ['pta', 'tymp', 'vemp', 'ent', 'ct'],
    rules: (c) => [
      [c.has('innerS', 'otosclerosis'), 6, 'Otosclerosis diagnosed / family history'],
      [c.has('innerS', 'otosclerosis') && c.is('hearPat', 'progressive'), 2, 'Slowly progressive loss'],
      [c.hl, 1, 'Hearing loss'],
      [c.has('feel', 'unsteady') || c.has('feel', 'spin'), 1, 'Imbalance / vertigo'],
    ],
  },
  {
    id: 'eva',
    name: 'Enlarged vestibular aqueduct syndrome',
    group: 'Inner ear',
    tests: ['pta', 'tymp', 'vemp', 'abr', 'ent', 'ct'],
    rules: (c) => [
      [c.has('innerS', 'childhoodDrops'), 5, 'Childhood hearing loss that drops after head knocks'],
      [c.has('innerS', 'childhoodDrops') && c.is('hearPat', 'fluct'), 2, 'Fluctuating childhood loss'],
      [c.age !== undefined && c.age < 30, 1, 'Young age'],
    ],
  },
  {
    id: 'oto',
    name: 'Ototoxicity',
    group: 'Inner ear',
    tests: ['pta', 'otoMon', 'hit', 'cal', 'dva', 'ent'],
    rules: (c) => [
      [c.has('pre', 'ototoxic'), 5, 'Ototoxic medicine'],
      [c.has('innerS', 'ototoxicSymptoms'), 4, 'Hearing loss / tinnitus during or after treatment'],
      [c.has('pre', 'ototoxic') && (c.has('innerS', 'ototoxicSymptoms') || c.has('feel', 'oscillopsia')), 4, 'Hearing / balance symptoms after ototoxic treatment'],
      [c.has('feel', 'oscillopsia'), 1, 'Oscillopsia'],
      [c.is('hearSide', 'both') && c.has('ear', 'tinnitus'), 2, 'Both ears, with tinnitus'],
    ],
  },
  {
    id: 'ea2',
    name: 'Episodic ataxia type 2',
    group: 'Central & systemic',
    refer: true,
    tests: ['spont', 'neuro', 'mri', 'gene'],
    rules: (c) => [
      [c.has('centralS', 'lifelongAttacks'), 5, 'Lifelong attacks of vertigo with ataxia / slurred speech'],
      [c.has('centralS', 'ea2Triggers'), 4, 'Stress / exercise / alcohol triggers; family history'],
      [c.is('dur', 'min20to12h'), 1, 'Attacks last hours'],
      [c.age !== undefined && c.age < 30, 1, 'Young age'],
    ],
  },
  {
    id: 'canvas',
    name: 'CANVAS (cerebellar ataxia, neuropathy and vestibular areflexia syndrome)',
    group: 'Central & systemic',
    refer: true,
    tests: ['hit', 'cal', 'spont', 'neuro', 'ncs', 'gene'],
    rules: (c) => [
      [c.has('centralS', 'canvas'), 6, 'Feet numbness / burning, imbalance and chronic cough'],
      [c.has('centralS', 'canvas') && c.has('feel', 'oscillopsia'), 2, 'With oscillopsia'],
      [c.has('med', 'neuropathy'), 2, 'Peripheral neuropathy'],
      [c.has('feel', 'oscillopsia'), 1, 'Oscillopsia'],
      [c.has('feel', 'unsteady'), 1, 'Unsteadiness'],
      [(c.age ?? 0) >= 50, 1, 'Age 50+'],
    ],
  },
  {
    id: 'vepi',
    name: 'Vestibular epilepsy',
    group: 'Central & systemic',
    refer: true,
    tests: ['neuro', 'eeg', 'mri'],
    rules: (c) => [
      [c.has('centralS', 'epilepsy'), 6, 'Brief vertigo with smell / taste change, déjà vu, staring or jerking'],
      [c.has('syncS', 'seizureSigns'), 2, 'Tongue biting / jerking'],
      [c.is('dur', 'seconds') || c.is('dur', 'min1to20'), 1, 'Brief spells'],
    ],
  },
  {
    id: 'meta',
    name: "Metabolic and general medical causes (low blood sugar, anaemia, thyroid disease, dehydration, Wernicke's encephalopathy)",
    group: 'Central & systemic',
    tests: ['blood', 'gp'],
    rules: (c) => [
      [c.has('systS', 'hypo'), 4, 'Low blood sugar pattern'],
      [c.has('systS', 'hypo') && c.has('med', 'diabetes'), 2, 'On diabetes treatment'],
      [c.has('systS', 'anaemia'), 4, 'Possible anaemia'],
      [c.has('systS', 'thyroid'), 4, 'Possible thyroid disease'],
      [c.has('systS', 'dehydration'), 4, 'Possible dehydration'],
      [c.has('systS', 'wernicke'), 6, "Possible Wernicke's encephalopathy"],
      [c.has('feel', 'light'), 1, 'Lightheaded'],
      [c.has('systS', 'none'), -2, 'No general medical clues'],
    ],
  },
];

export const CONDITION_BY_ID: ReadonlyMap<string, Condition> = new Map(CONDITIONS.map((c) => [c.id, c]));

// ---------------------------------------------------------------------------
// Differential

export interface RankedCondition {
  id: string;
  name: string;
  group: ConditionGroup;
  urgent: boolean;
  refer: boolean;
  score: number;
  band: 'urgent' | 'strong' | 'likely' | 'possible';
  pro: string[];
  con: string[];
  tests: TestId[];
  note?: string;
  opensPositional: boolean;
}

/** Score threshold for a condition to be listed (v85: 3). */
export const SHOW_AT = 3;

export function bandOf(score: number, urgent: boolean): RankedCondition['band'] {
  if (urgent) return 'urgent';
  return score >= 9 ? 'strong' : score >= 6 ? 'likely' : 'possible';
}

export function differential(h: CaseHistory, extra: readonly ExtraEvidence[] = []): RankedCondition[] {
  const c = context(h);
  const out: RankedCondition[] = [];
  for (const cond of CONDITIONS) {
    if (cond.eligible && !cond.eligible(c)) continue;
    const fired: Rule[] = cond.rules(c).filter((r) => r[0]);
    for (const e of extra) if (e.condition === cond.id && e.weight !== 0) fired.push([true, e.weight, e.why]);
    const score = fired.reduce((s, r) => s + r[1], 0);
    if (score < SHOW_AT) continue;
    out.push({
      id: cond.id,
      name: cond.name,
      group: cond.group,
      urgent: !!cond.urgent,
      refer: !!cond.refer,
      score,
      band: bandOf(score, !!cond.urgent),
      pro: dedupe(fired.filter((r) => r[1] > 0).map((r) => r[2])),
      con: dedupe(fired.filter((r) => r[1] < 0).map((r) => r[2])),
      tests: [...cond.tests],
      note: cond.note,
      opensPositional: !!cond.opensPositional,
    });
  }
  return out.sort((a, b) => b.score - a.score || Number(b.urgent) - Number(a.urgent));
}

function dedupe(a: string[]): string[] {
  return [...new Set(a)];
}

// ---------------------------------------------------------------------------
// Syndrome layer (Bárány classification of vestibular syndromes)

export type Syndrome = 'red' | 'avs' | 'tevs' | 'sevs' | 'cvs' | 'episodic' | null;

export const SYNDROMES = {
  avs: { name: 'Acute vestibular syndrome', what: 'Continuous for days', think: 'Neuritis · labyrinthitis · stroke' },
  tevs: { name: 'Triggered episodes', what: 'Set off by position / pressure / sound', think: 'BPPV · orthostatic · third window · central positional' },
  sevs: { name: 'Spontaneous episodes', what: 'Come out of the blue', think: "Ménière's · vestibular migraine · TIA · paroxysmia" },
  cvs: { name: 'Chronic (> 3 months)', what: 'Most days', think: 'PPPD · bilateral / unilateral loss · presbyvestibulopathy · MdDS' },
} as const;

const TRIGGERING = ['lying', 'lookUp', 'standing', 'headMove', 'neck', 'sound', 'pressure', 'exertion'];

export function syndrome(h: CaseHistory): Syndrome {
  const c = context(h);
  if (c.neuroReal.length) return 'red';
  if (c.is('course', 'single') || c.is('dur', 'days')) return 'avs';
  if (c.is('course', 'chronic') || c.is('dur', 'constant')) return 'cvs';
  if (c.is('course', 'recurrent') || (h.dur && !c.is('dur', 'days'))) {
    const trig = h.trig ?? [];
    if (TRIGGERING.some((t) => trig.includes(t as never)) && !trig.includes('spontaneous')) return 'tevs';
    return trig.filter((t) => t !== 'unsure').length ? 'sevs' : 'episodic';
  }
  return null;
}

// ---------------------------------------------------------------------------
// Ask next

export const KEY_QUESTIONS: readonly (readonly [HistoryField, string])[] = [
  ['feel', 'What does it feel like?'],
  ['course', 'Overall pattern'],
  ['dur', 'How long does one episode last?'],
  ['trig', 'What brings it on?'],
  ['neuro', 'Any neurological symptoms?'],
  ['ear', 'Hearing & ear symptoms'],
  ['mig', 'Migraine features'],
  ['auto', 'Other symptoms during attacks'],
  ['pre', 'What happened before it started?'],
  ['med', 'Medical history'],
  ['falls', 'Falls'],
];

/** Which clue group to ask when a condition is in the top five. */
const CLUES: readonly (readonly [condition: string, field: HistoryField, label: string])[] = [
  ['pppd', 'pppdS', 'PPPD clues'],
  ['sync', 'syncS', 'Fainting / near-fainting details'],
  ['cardiac', 'syncS', 'Fainting / near-fainting details'],
  ['ortho', 'syncS', 'Fainting / near-fainting details'],
  ['pots', 'syncS', 'Fainting / near-fainting details'],
  ['csh', 'syncS', 'Fainting / near-fainting details'],
  ['tia', 'vbiS', 'Brief spells with brainstem symptoms'],
  ['vbi', 'vbiS', 'Brief spells with brainstem symptoms'],
  ['stroke', 'vbiS', 'Brief spells with brainstem symptoms'],
  ['schw', 'vsS', 'Schwannoma clues'],
  ['plf', 'plfS', 'Fistula clues'],
  ['ms', 'msS', 'Motion sickness clues'],
  ['vmc', 'childS', 'Childhood vertigo clues'],
  ['rvc', 'childS', 'Childhood vertigo clues'],
  ...(['lconc', 'rhs', 'aied', 'deh', 'otos', 'eva', 'oto'] as const).map((id) => [id, 'innerS', 'Inner-ear clues'] as const),
  ...(['ea2', 'canvas', 'vepi'] as const).map((id) => [id, 'centralS', 'Central clues'] as const),
  ['meta', 'systS', 'General medical clues'],
  ['vm', 'vmS', 'Vestibular migraine features'],
  ['vmc', 'vmS', 'Vestibular migraine features'],
  ['md', 'mdS', "Ménière's attack features"],
  ['vp', 'vpS', 'Vestibular paroxysmia features'],
  ['scds', 'scdS', 'Superior canal dehiscence symptoms'],
  ['mdds', 'mddsS', 'Mal de débarquement features'],
];

export interface AskNext {
  field: HistoryField;
  question: string;
  answered: number;
  of: number;
}

function answered(h: CaseHistory, f: HistoryField): boolean {
  const v = (h as Record<string, unknown>)[f];
  return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== '';
}

export function askNext(h: CaseHistory, d: readonly RankedCondition[] = differential(h)): AskNext | null {
  const pending = KEY_QUESTIONS.filter(([f]) => !answered(h, f));
  const of = KEY_QUESTIONS.length;
  const done = of - pending.length;
  const first = pending[0];
  if (first) return { field: first[0], question: first[1], answered: done, of };
  const c = context(h);
  if (c.kid && !answered(h, 'childS')) return { field: 'childS', question: 'Childhood vertigo clues (patient is under 18)', answered: done, of };
  for (const cond of d.slice(0, 5)) {
    const m = CLUES.find((x) => x[0] === cond.id && !answered(h, x[1]));
    if (m) return { field: m[1], question: `${m[2]} (${cond.name.split(' (')[0]} is on the list)`, answered: done, of };
  }
  return null;
}

/**
 * Fields that do not apply given other answers (v85 "updDeps"): hearing side and pattern
 * when there are no hearing symptoms, frequency and between-episodes for a single or constant course.
 */
export function notApplicable(h: CaseHistory): Partial<Record<HistoryField, string>> {
  const c = context(h);
  const ear = h.ear ?? [];
  const noHearing = c.has('ear', 'none') || (ear.length > 0 && !ear.some((x) => x === 'hl' || x === 'tinnitus' || x === 'fullness'));
  const notEpisodic = c.is('course', 'single') || c.is('course', 'chronic');
  const r: Partial<Record<HistoryField, string>> = {};
  if (noHearing) r.hearSide = 'na';
  if (noHearing || (ear.length > 0 && !c.has('ear', 'hl'))) r.hearPat = 'na';
  if (notEpisodic) {
    r.freq = 'na';
    r.between = 'na';
  }
  return r;
}

/** Tests suggested by the top five conditions, each with the conditions asking for it. */
export function testPlan(d: readonly RankedCondition[]): { id: TestId; label: string; for: string[] }[] {
  const out: { id: TestId; label: string; for: string[] }[] = [];
  for (const c of d.slice(0, 5)) {
    for (const t of c.tests) {
      let e = out.find((x) => x.id === t);
      if (!e) out.push((e = { id: t, label: TEST_CATALOG[t], for: [] }));
      const n = c.name.split(' (')[0] ?? c.name;
      if (!e.for.includes(n)) e.for.push(n);
    }
  }
  return out;
}
