// Complaint-based proformas (v85): acute vertigo, recurrent spontaneous vertigo, difficulty
// walking. Each is a structured interview and examination with its own scoring, a test list
// by profession and urgency, and management by profession. Ported from v85 with types; the
// answer values are the option labels, as in v85.
/* eslint-disable */

export type Who = 'aud' | 'ent' | 'neuro' | 'phys' | 'physio';
export type Urgency = 'em' | 'sd' | 'hr72' | 'wk' | 'rt';
export type ProformaId = 'avs' | 'rsv' | 'walk';
/** Answers keyed by question id; side questions use id_R / id_L, grids id_key, BP rows obp_row_p|s|d. */
export type A = Record<string, any>;
export interface Question {
  id: string;
  t: string;
  o: readonly string[] | null;
  who?: Who;
  m?: 1;
  side?: 1;
  grid?: [string, string][];
  num?: 1;
  txt?: 1;
  help?: string;
  show?: (a: A) => boolean;
  /** exam item: the first option is normal */
  ex?: 1;
  /** answers that count as positive */
  pos?: readonly string[];
  bp?: [string, string][];
}
export interface Proforma {
  n: string;
  d: string;
  syn: string;
  sym: string;
  sec: { t: string; items: Question[] }[];
}
export interface PfCondition {
  n: string;
  who: Who;
  u: Urgency;
  /** matching condition in the history differential */
  main: string | null;
  bc: string;
}
export interface PfScore {
  id: string;
  s: number;
  why: string[];
}
export interface PfTest {
  who: Who;
  u: Urgency;
  t: string;
  why: string;
}

export const PFW: Record<Who, { n: string; c: string }> = {aud:{n:'Audiologist',c:'var(--p-aud)'},ent:{n:'ENT',c:'var(--p-ent)'},neuro:{n:'Neurologist',c:'var(--p-neuro)'},phys:{n:'Physician / emergency',c:'var(--p-phys)'},physio:{n:'Physiotherapist',c:'var(--p-physio)'}};
export const PFU: Record<Urgency, { n: string; c: string }> = {em:{n:'Emergency, now',c:'bad'},sd:{n:'Same day',c:'bad'},hr72:{n:'Within 72 h',c:'warn'},wk:{n:'Within 1–2 weeks',c:'warn'},rt:{n:'Routine',c:'ok'}};
const YN: readonly string[] = ['Yes','No'],YNU=['Yes','No','Not sure'],NA_=['Yes','No','Not applicable'],TOL=['No problem','Gets headache / dizziness / unwell','Avoids it'];
const NYO=['None','Right-beating','Left-beating','Up-beating','Down-beating','Torsional'],RNG=['Full','Limited'],ACC=['Normal','Hypometric','Hypermetric'],TRK=['Smooth','Saccadic','Nystagmic intrusions'];
const Q=(id: string, t: string, o: readonly string[] | null, x: Partial<Question> = {}): Question => Object.assign({ id, t, o }, x);
const CONVH='How to test: near target, then look to each side; watch the eyes AND the pupils. Spasm of the near reflex = bursts of excess convergence with small pupils (miosis) and blurred vision: it looks like a VI-nerve (abduction) palsy, but abduction is full when each eye is tested with the other covered, and the pupils constrict as the eye "fails". Why it matters: usually functional (functional / persistent postural-perceptual dizziness, anxiety, after minor head injury), so it must not be mistaken for a stroke sign or a VI palsy; rarely organic (midbrain lesion, Chiari / posterior fossa, trauma), so other neurological signs still need imaging. Convergence–retraction nystagmus on up-gaze is different: a dorsal-midbrain (Parinaud) sign, urgent.';
const ACTH='How to test: the patient looks at a distant target (then a near one). Cover one eye for 2–3 s, then move the cover quickly to the other eye; repeat several times and watch the eye you have just UNCOVERED. No movement = eyes aligned. Horizontal re-fixation = latent or manifest squint (eso / exo): usually long-standing; a decompensating phoria can cause eye strain, blurred or double vision and visual dizziness (orthoptic review). Vertical re-fixation = vertical misalignment: in acute vertigo this is SKEW DEVIATION, a central (brainstem / cerebellar) sign and part of HINTS; other causes are a IV-nerve palsy or an old squint (check old photos for a head tilt). Head tilt toward the lower eye with it = ocular tilt reaction. Why it matters: it unmasks a deviation that is invisible when both eyes are open.';
const ACTQ=()=>[Q('act','Alternating cover test',['No refixation movement','Horizontal refixation only (eso / exo: latent squint)','Vertical refixation, new','Vertical refixation, long-standing (known squint / head tilt in old photos)'],{who:'aud',ex:1,help:ACTH}),Q('actEye','Vertical refixation: which eye is higher (moves down when uncovered)?',['Right eye higher','Left eye higher'],{who:'aud',show:a=>String(a.act||'').startsWith('Vertical')}),Q('actTilt','Head tilt toward the lower eye (ocular tilt reaction)?',['No','Yes'],{who:'aud',ex:1,show:a=>String(a.act||'').startsWith('Vertical')})];
const CONVQ=(_sfx?: string)=>[Q('conv','Convergence spasm (spasm of the near reflex)',['Absent','Present: eyes over-converge with small pupils (miosis)','Convergence–retraction nystagmus on up-gaze'],{who:'aud',ex:1,help:CONVH}),Q('convMono','With convergence spasm: abduction of each eye with the other eye covered',['Full (spasm, not a nerve palsy)','Limited (true abduction weakness: VI nerve)'],{who:'aud',ex:1,show:a=>String(a.conv||'').startsWith('Present')})];
// x: who, m (multi), side (R/L), grid [[key,label]], num, txt, help, show(a), ex (exam item: first option = normal), pos [values that count as positive for history]
export const PF: Record<ProformaId, Proforma> = {
 avs:{n:'Acute vertigo',d:'Sudden vertigo or dizziness that is continuous now (hours to days): stroke vs neuritis vs ear causes.',syn:'Acute vestibular syndrome (continuous)',sym:'Vertigo / dizziness: spontaneous, continuous',sec:[
  {t:'Patient',items:[Q('name','Name',null,{txt:1,who:'aud'}),Q('age','Age (years)',null,{num:1,who:'aud'}),Q('gender','Gender',['Male','Female','Other'],{who:'aud'}),Q('mrn','MRN / ID',null,{txt:1,who:'aud'})]},
  {t:'General condition and vitals',items:[Q('alert','Alert and conscious?',YN,{who:'phys',pos:['No'],help:'Drowsiness or confusion with vertigo is a red flag (brainstem, haemorrhage, hypoglycaemia).'}),Q('pulse','Pulse (beats / min)',null,{num:1,who:'phys'}),Q('bp','Blood pressure (e.g. 130/80)',null,{txt:1,who:'phys'})]},
  {t:'Voice, speech and cranial nerves',items:[Q('voice','Voice',['Normal','Hypernasal','Hoarse'],{who:'neuro',ex:1,help:'Hoarse / nasal voice = lower cranial nerves (lateral medulla, PICA).'}),Q('speech','Speech',['Normal','Dysarthria'],{who:'neuro',ex:1}),Q('face','Facial movements',['Normal','Right side weak','Left side weak'],{who:'neuro',ex:1,help:'Facial weakness: AICA stroke, Ramsay Hunt, cerebellopontine angle lesion.'}),Q('tongue','Tongue protrusion',['Normal','Deviated right','Deviated left'],{who:'neuro',ex:1}),Q('palate','Soft palate mobility',['Normal elevation','Deviates right','Deviates left'],{who:'neuro',ex:1})]},
  {t:'Ears (otoscopy) and hearing',items:[Q('canal','Canals',['Normal','Wax','Discharge','Swelling'],{side:1,who:'ent',ex:1}),Q('tm','Tympanic membrane',['Normal','Perforation','Retraction','Congested / bulging','Vesicles'],{side:1,who:'ent',ex:1,help:'Vesicles + facial weakness = Ramsay Hunt.'}),Q('attic','Attic',['Normal','Retraction pocket','Cholesteatoma / crust'],{side:1,who:'ent',ex:1}),Q('mastoid','Mastoid',['Normal','Tender','Swelling'],{side:1,who:'ent',ex:1}),Q('hear','Hearing (finger rub / tuning fork)',['Normal','Reduced (long-standing)','New loss'],{side:1,who:'aud',ex:1,help:'New one-sided loss with acute vertigo: labyrinthitis or AICA stroke, urgent audiogram.'})]},
  {t:'Eyes',items:[Q('conj','Conjugacy of movement',['Conjugate','Dysconjugate'],{who:'aud',ex:1}),Q('conjTx','If dysconjugate, describe',null,{txt:1,who:'aud',show:a=>a.conj==='Dysconjugate'}),...CONVQ(),Q('hit','Head impulse',['Normal','Rightward impaired','Leftward impaired','Both impaired'],{who:'aud',ex:1,help:'In continuous vertigo with nystagmus a NORMAL impulse is the dangerous finding.'}),Q('skew','Skew deviation (alternate cover)',['No deviation','Vertical skew'],{who:'aud',ex:1}),...ACTQ(),Q('pupils','Pupils',['Equal','Unequal'],{who:'neuro',ex:1}),Q('pupTx','If unequal, describe',null,{txt:1,who:'neuro',show:a=>a.pupils==='Unequal'}),
   Q('nys','Nystagmus',['No nystagmus','Nystagmus seen'],{who:'aud',ex:1}),Q('nyg','Nystagmus in each gaze position',NYO,{grid:[['up','Up gaze'],['right','Right gaze'],['center','Centre gaze'],['left','Left gaze'],['down','Down gaze']],who:'aud',show:a=>a.nys==='Nystagmus seen',help:'Peripheral: same direction in every gaze, strongest toward the fast phase. Central: changes direction, or vertical / pure torsional.'}),
   Q('sacR','Saccades: range',RNG,{grid:[['hr','Horizontal rightward'],['hl','Horizontal leftward'],['vu','Vertical upward'],['vd','Vertical downward']],who:'aud'}),Q('sacA','Saccades: accuracy',ACC,{grid:[['hr','Horizontal rightward'],['hl','Horizontal leftward'],['vu','Vertical upward'],['vd','Vertical downward']],who:'aud'}),
   Q('purR','Pursuit: range',RNG,{grid:[['hr','Horizontal rightward'],['hl','Horizontal leftward'],['vu','Vertical upward'],['vd','Vertical downward']],who:'aud'}),Q('purT','Pursuit: tracking',TRK,{grid:[['hr','Horizontal rightward'],['hl','Horizontal leftward'],['vu','Vertical upward'],['vd','Vertical downward']],who:'aud'}),
   Q('dip','Diplopia charting',['Single','Double'],{grid:[['up','Up gaze'],['right','Right gaze'],['center','Centre gaze'],['left','Left gaze'],['down','Down gaze']],who:'neuro'})]},
  {t:'Two-two-two test (sensation)',items:[Q('ffine','Face: fine touch',['Normal','Impaired'],{side:1,who:'neuro',ex:1}),Q('fpain','Face: temperature or pain',['Normal','Impaired'],{side:1,who:'neuro',ex:1}),Q('bfine','Body: fine touch',['Normal','Impaired'],{side:1,who:'neuro',ex:1}),Q('bpain','Body: temperature or pain',['Normal','Impaired'],{side:1,who:'neuro',ex:1,help:'Pain / temperature loss on one side of the face and the OTHER side of the body = lateral medullary (Wallenberg) syndrome.'})]},
  {t:'Cerebellar tests and stance',items:[Q('fn','Finger–nose test',['Normal','Impaired'],{side:1,who:'neuro',ex:1}),Q('ddk','Dysdiadochokinesia',['Normal','Abnormal'],{side:1,who:'neuro',ex:1}),Q('stand','Stand up with eyes open',['Normal','Stands with minimal support','Stands with moderate support','Cannot stand: grossly unsteady','Cannot stand: severe pulsion'],{who:'physio',ex:1,help:'Cannot stand unaided is a central sign, mostly stroke: emergency pathway. Needing moderate support also suggests a central cause.'}),Q('pulsDir','Direction of pulsion',['Right','Left','Backward','Forward'],{who:'physio',show:a=>a.stand==='Cannot stand: severe pulsion'})]},
  {t:'BPPV screen (only if everything above is normal)',items:[Q('roll','McClure–Pagnini supine roll test',['Negative','Geotropic (stronger right)','Geotropic (stronger left)','Apogeotropic (weaker right)','Apogeotropic (weaker left)'],{who:'aud',ex:1,show:a=>!pfCentral(a).length}),Q('dhR','Right Dix–Hallpike',['Negative','Upbeat-torsional (typical)','Down-beating','Other'],{who:'aud',ex:1,show:a=>!pfCentral(a).length}),Q('dhL','Left Dix–Hallpike',['Negative','Upbeat-torsional (typical)','Down-beating','Other'],{who:'aud',ex:1,show:a=>!pfCentral(a).length})]}]},
 rsv:{n:'Recurrent spontaneous vertigo',d:'Repeated spontaneous attacks, normal or near normal between them: vestibular migraine, Ménière\'s, TIA, paroxysmia, CSF pressure.',syn:'Episodic vestibular syndrome (spontaneous)',sym:'Vertigo: spontaneous, episodic',sec:[
  {t:'Timeline',items:[Q('healthy','Do you know a time up to which you were perfectly healthy (needing no doctor)?',null,{txt:1,who:'aud'}),Q('last','When was your last episode?',null,{txt:1,who:'aud'}),Q('first','When was the first episode?',null,{txt:1,who:'aud'}),Q('dur','How long do the episodes last?',['Seconds','Minutes (under 20 min)','20 min – 12 h','12 – 24 h','1 – 3 days','Variable'],{m:1,who:'aud',help:'Seconds: paroxysmia. 20 min–12 h: Ménière\'s. 5 min–72 h: vestibular migraine. Minutes in an older vascular patient: TIA.'}),Q('count','How many episodes so far?',['1','2 – 4','5 or more'],{who:'aud',help:'Ménière\'s needs 2 or more; vestibular migraine needs 5 or more; vestibular paroxysmia needs 10 or more (probable: 5).'})]},
  {t:'Migraine pointers · family history',items:[Q('fh1','Do you remember your mother, father, uncle or aunt suffering with headache, tying a towel around the head?',YNU,{who:'aud',pos:['Yes']}),Q('fh2','On family trips in childhood, did anyone in the family have vomiting or headache?',YNU,{who:'aud',pos:['Yes']}),Q('fh3','Do your children have motion sickness or headaches?',['Yes','No','No children / not sure'],{who:'aud',pos:['Yes']})]},
  {t:'Migraine pointers · personal history',items:[Q('ph1','In school, did you like or dislike the drums during the drills?',['Liked','Disliked','Don\'t remember'],{who:'aud',pos:['Disliked']}),Q('ph2','Did you fall any time during your school prayer / assembly?',YNU,{who:'aud',pos:['Yes']}),Q('ph3','Do you get visual blackouts / tunnelling of vision?',YNU,{who:'aud',pos:['Yes']}),Q('ph4','Did you come back from school, miss a class, or sleep off in class for any health problem?',YNU,{who:'aud',pos:['Yes']}),Q('ph5','How do you tolerate a head bath?',TOL,{who:'aud',pos:TOL.slice(1)}),Q('ph6','How do you tolerate missing a meal?',TOL,{who:'aud',pos:TOL.slice(1)}),Q('ph7','How do you tolerate going out in the sun?',TOL,{who:'aud',pos:TOL.slice(1)}),Q('ph8','How do you tolerate travel?',TOL,{who:'aud',pos:TOL.slice(1)}),Q('ph9','If you miss sleep, how is your next day?',['Fine','Headache / dizzy / unwell'],{who:'aud',pos:['Headache / dizzy / unwell']}),Q('ph10','If you are stressed, do you get acidity or headache?',['Neither','Acidity','Headache','Both'],{who:'aud',pos:['Acidity','Headache','Both']}),Q('ph11','Do you get acidity, and if so, is it associated with headache?',['No acidity','Acidity without headache','Acidity with headache'],{who:'aud',pos:['Acidity with headache']}),Q('ph12','How do you tolerate travelling in a vehicle?',TOL,{who:'aud',pos:TOL.slice(1)}),Q('ph13','Do some smells make you uncomfortable?',YNU,{who:'aud',pos:['Yes']})]},
  {t:'Habits',items:[Q('hb1','Do you use eucalyptus in any form (Vicks, Amrutanjan, roll-on)?',YN,{who:'aud',pos:['Yes']}),Q('hb2','Do you do pooja? Do you use camphor or agarbathi?',['No','Yes, occasionally','Yes, daily'],{who:'aud',pos:['Yes, daily']}),Q('hb3','Do you know any particular food that could have triggered an attack?',YNU,{who:'aud',pos:['Yes']}),Q('hb3t','Which food?',null,{txt:1,who:'aud',show:a=>a.hb3==='Yes'})]},
  {t:'Menstrual',items:[Q('mn1','Do you get headaches during your periods?',NA_,{who:'aud',pos:['Yes'],show:a=>a.gender!=='Male'}),Q('mn2','Do you feel irritable during your periods?',NA_,{who:'aud',pos:['Yes'],show:a=>a.gender!=='Male'})]},
  {t:'During the attack',items:[Q('at1','Do you tolerate being in light?',['Yes','No: prefer the dark'],{who:'aud',pos:['No: prefer the dark']}),Q('at2','Do you tolerate sounds?',['Yes','No: sounds bother me'],{who:'aud',pos:['No: sounds bother me']}),Q('at3','Do you tolerate head movements?',['Yes','No: worse with head movement'],{who:'aud',pos:['No: worse with head movement']}),Q('at4','Any visual complaints during the attack?',['None','Zig-zag lines / flashing (aura)','Blurring','Double vision','Other'],{who:'aud',pos:['Zig-zag lines / flashing (aura)','Blurring','Double vision','Other']})]},
  {t:'Ménière pointers',items:[Q('tin','Tinnitus',YN,{who:'aud'}),Q('tinP','Tinnitus pattern',['Only during attacks','Constant, no fluctuation','Constant, fluctuates with the spinning attacks','Constant, fluctuates but not with the attacks'],{who:'aud',show:a=>a.tin==='Yes'}),Q('tinE','Tinnitus ear',['Right','Left','Both'],{who:'aud',show:a=>a.tin==='Yes'}),Q('hl','Hearing loss',YN,{who:'aud'}),Q('hlE','Hearing loss ear',['Right','Left','Both'],{who:'aud',show:a=>a.hl==='Yes'}),Q('hlP','Hearing loss timing',['Only during attacks','Constant'],{who:'aud',show:a=>a.hl==='Yes'}),Q('ful','Ear fullness',YN,{who:'aud'}),Q('fulE','Fullness ear',['Right','Left','Both'],{who:'aud',show:a=>a.ful==='Yes'}),Q('fulP','Fullness timing',['Only during attacks','Constant'],{who:'aud',show:a=>a.ful==='Yes'})]},
  {t:'Transient ischaemic attack pointers',items:[Q('tia','With the attacks, any of these?',['Diplopia','Dysarthria','Perioral tingling / numbness','Hoarseness','Excessive sleepiness','None of these'],{m:1,who:'neuro'})]},
  {t:'CSF pressure change pointers (IIH / intracranial hypotension)',items:[Q('csf','Any of these?',['Transient visual obscurations','Tinnitus changing with head posture','Waking up with headache in the middle of the night','None of these'],{m:1,who:'neuro'})]},
  {t:'Medications',items:[Q('med1','All medications currently used',null,{txt:1,who:'phys'}),Q('med2','All supplements',null,{txt:1,who:'phys'}),Q('med3','All cosmetics / fragrances',null,{txt:1,who:'aud'})]},
  {t:'Examination',items:[Q('cgn','Centre-gaze nystagmus',['None','Horizontal','Vertical (up / down-beat)','Torsional'],{who:'aud',ex:1}),Q('egn','Eccentric-gaze nystagmus',['None','End-point only (physiological)','Gaze-evoked, direction-changing'],{who:'aud',ex:1}),...ACTQ(),...CONVQ()]}]},
 walk:{n:'Difficulty in walking',d:'Unsteadiness or falls rather than spinning: vestibular, sensory, cerebellar, extrapyramidal, pyramidal, orthostatic, muscular, joint and cognitive causes.',syn:'Chronic syndrome / gait disorder',sym:'Postural symptoms: unsteadiness when standing and walking',sec:[
  {t:'Start',items:[Q('name','Name',null,{txt:1,who:'aud'}),Q('age','Age (years)',null,{num:1,who:'aud'}),Q('gender','Gender',['Male','Female','Other'],{who:'aud'}),Q('pulse1','Pulse, one full minute (beats / min)',null,{num:1,who:'phys'}),Q('reg','Tell the names of three objects and five numerals in sequence; ask to repeat and remember them (recall at the end)',['Repeats all','Repeats some','Cannot repeat'],{who:'neuro',ex:1})]},
  {t:'Lying and standing pulse and BP (10 min supine, then 1, 3, 5, 10 min standing)',items:[Q('obp','Pulse and BP',null,{bp:[['sup','After 10 min lying'],['s1','1 min standing'],['s3','3 min standing'],['s5','5 min standing'],['s10','10 min standing']],who:'phys',help:'Enter pulse and systolic / diastolic BP. The result is calculated automatically.'})]},
  {t:'Eye movements and head impulse',items:[Q('em','Any limitation of range?',['Full range','Limited'],{grid:[['sh','Saccades: horizontal'],['sv','Saccades: vertical'],['ph','Pursuit: horizontal'],['pv','Pursuit: vertical'],['rh','Reflexive (doll\'s eye): horizontal'],['rv','Reflexive (doll\'s eye): vertical']],who:'aud',help:'Vertical saccades limited but reflexive (doll\'s eye) vertical movements full = supranuclear gaze palsy (PSP).'}),Q('hitw','Head impulse test',['Normal','Corrective saccade'],{side:1,who:'aud',ex:1}),...ACTQ(),...CONVQ()]},
  {t:'Vibration sense (128 Hz tuning fork)',items:[Q('vibM','Medial malleolus',['Normal','Reduced','Absent'],{side:1,who:'neuro',ex:1}),Q('vibL','Lateral malleolus',['Normal','Reduced','Absent'],{side:1,who:'neuro',ex:1})]},
  {t:'Range of motion (passive and active), limb length',items:[Q('rom','Range of motion',['Full','Limited','Painful'],{grid:[['ankR','Ankle right'],['ankL','Ankle left'],['kneeR','Knee right'],['kneeL','Knee left'],['hipR','Hip right'],['hipL','Hip left'],['trR','Trunk rotation right'],['trL','Trunk rotation left']],who:'physio'}),Q('llR','ASIS to medial malleolus, right (cm)',null,{num:1,who:'physio'}),Q('llL','ASIS to medial malleolus, left (cm)',null,{num:1,who:'physio'})]},
  {t:'Muscle strength (MRC 0–5)',items:[Q('ms','Muscle strength',['5','4','3','2','1','0'],{grid:[['apfR','Ankle plantarflexors R'],['apfL','Ankle plantarflexors L'],['adfR','Ankle dorsiflexors R'],['adfL','Ankle dorsiflexors L'],['kfR','Knee flexors R'],['kfL','Knee flexors L'],['keR','Knee extensors R'],['keL','Knee extensors L'],['hfR','Hip flexors R'],['hfL','Hip flexors L'],['heR','Hip extensors R'],['heL','Hip extensors L'],['haddR','Hip adductors R'],['haddL','Hip adductors L'],['habR','Hip abductors R'],['habL','Hip abductors L']],who:'physio'})]},
  {t:'Reflexes and coordination',items:[Q('kj','Knee jerk',['Normal','Brisk','Reduced','Absent'],{side:1,who:'neuro',ex:1}),Q('aj','Ankle jerk',['Normal','Brisk','Reduced','Absent'],{side:1,who:'neuro',ex:1}),Q('tap','Rapid finger tapping',['Normal','Slow, getting smaller (decrement)','Irregular'],{side:1,who:'neuro',ex:1}),Q('fnw','Finger–nose test',['Normal','Impaired'],{side:1,who:'neuro',ex:1}),Q('ram','Rapid alternating hand movements',['Normal','Abnormal'],{side:1,who:'neuro',ex:1}),Q('kh','Knee–heel test',['Normal','Impaired'],{side:1,who:'neuro',ex:1})]},
  {t:'Standing: escalating sensory denial',items:[Q('sd','Standing',['Stable','Sways','Falls / unable'],{grid:[['eof','Eyes open, firm ground'],['ecf','Eyes closed, firm ground'],['eofo','Eyes open, on foam'],['ecfo','Eyes closed, on foam']],who:'aud',help:'Cannot stand even with eyes open on firm ground = central sign, mostly stroke (if new). Stable eyes open, falls eyes closed on firm ground = proprioceptive (Romberg). Falls only eyes closed on foam = vestibular.'})]},
  {t:'Standing with eyes open: escalating motor complexity',items:[Q('mc','Task',['Normal','Difficult','Unable'],{grid:[['ft','Feet together'],['ts','Tandem standing'],['sl','Single-leg standing'],['tw','Tandem walking']],who:'physio'})]},
  {t:'Pronator drift and pull test',items:[Q('pd','Pronator drift',['None','Right arm drifts','Left arm drifts'],{who:'neuro',ex:1}),Q('pull','Retropulsive pull test',['Normal (≤ 2 steps)','More than 2 steps, recovers','Would fall'],{who:'neuro',ex:1})]},
  {t:'BPPV screen',items:[Q('dhRw','Dix–Hallpike right',['Negative','Positive'],{who:'aud',ex:1}),Q('dhLw','Dix–Hallpike left',['Negative','Positive'],{who:'aud',ex:1}),Q('rollw','McClure–Pagnini supine roll test',['Negative','Positive'],{who:'aud',ex:1})]},
  {t:'Recall',items:[Q('rec','Ask to repeat the three objects and the five-number sequence',['Full recall','Partial recall','No recall'],{who:'neuro',ex:1})]}]}};
// conditions (with the matching condition in the main differential, if any)
export const PFC: Record<string, PfCondition> = {stroke:{n:'Posterior-circulation stroke / central acute vestibular syndrome',who:'neuro',u:'em',main:'stroke',bc:'Vascular vertigo and dizziness (Bárány 2022); GRACE-3 / HINTS+'},
 vn:{n:'Vestibular neuritis (acute unilateral vestibulopathy)',who:'ent',u:'hr72',main:'vn',bc:'Acute unilateral vestibulopathy / vestibular neuritis (Bárány 2022)'},
 lab:{n:'Labyrinthitis / sudden hearing loss with vertigo',who:'ent',u:'sd',main:'lab',bc:'Sudden SNHL with vertigo (clinical); exclude AICA stroke'},
 ome:{n:'Middle-ear disease with vertigo (suppurative labyrinthitis, fistula, cholesteatoma)',who:'ent',u:'sd',main:'ome',bc:'Otological (clinical, CT temporal bone)'},
 rhs:{n:'Ramsay Hunt syndrome',who:'ent',u:'sd',main:'rhs',bc:'Clinical (vesicles, facial palsy, VIII involvement)'},
 bppv:{n:'BPPV',who:'aud',u:'rt',main:'bppv',bc:'BPPV (Bárány 2015)'},
 cardio:{n:'Cardiovascular cause (arrhythmia / hypotension)',who:'phys',u:'em',main:'cardiac',bc:'Clinical / ECG'},
 vm:{n:'Vestibular migraine',who:'neuro',u:'rt',main:'vm',bc:'Vestibular migraine (Bárány / IHS 2012, updated 2022)'},
 md:{n:'Ménière\'s disease',who:'ent',u:'wk',main:'md',bc:'Ménière\'s disease (Bárány 2015)'},
 tia:{n:'Vertebrobasilar TIA',who:'neuro',u:'em',main:'tia',bc:'Vascular vertigo and dizziness (Bárány 2022)'},
 vp:{n:'Vestibular paroxysmia',who:'neuro',u:'wk',main:'vp',bc:'Vestibular paroxysmia (Bárány 2016)'},
 csf:{n:'CSF pressure disorder (idiopathic intracranial hypertension / spontaneous intracranial hypotension)',who:'neuro',u:'sd',main:null,bc:'ICHD-3 (IIH, SIH)'},
 centr:{n:'Central cause (gaze-evoked or vertical / torsional nystagmus)',who:'neuro',u:'wk',main:'central',bc:'Central ocular-motor signs'},
 oh:{n:'Orthostatic hypotension',who:'phys',u:'wk',main:'ortho',bc:'Haemodynamic orthostatic dizziness / vertigo (Bárány 2019)'},
 noh:{n:'Neurogenic orthostatic hypotension (autonomic failure)',who:'neuro',u:'wk',main:'noh',bc:'Haemodynamic orthostatic dizziness / vertigo (Bárány 2019)'},
 pots:{n:'Postural orthostatic tachycardia syndrome',who:'phys',u:'wk',main:'pots',bc:'Haemodynamic orthostatic dizziness / vertigo (Bárány 2019)'},
 sens:{n:'Sensory ataxia / peripheral neuropathy',who:'neuro',u:'wk',main:'sensataxia',bc:'Clinical, nerve conduction'},
 cereb:{n:'Cerebellar ataxia',who:'neuro',u:'wk',main:'central',bc:'Clinical, MRI'},
 park:{n:'Parkinsonism',who:'neuro',u:'wk',main:'pd',bc:'MDS clinical criteria'},
 psp:{n:'Progressive supranuclear palsy',who:'neuro',u:'wk',main:'psp',bc:'MDS-PSP criteria'},
 bvl:{n:'Bilateral vestibulopathy',who:'aud',u:'wk',main:'bvp',bc:'Bilateral vestibulopathy (Bárány 2017)'},
 uvl:{n:'Unilateral vestibular hypofunction (uncompensated)',who:'aud',u:'rt',main:'uvh',bc:'Vestibular testing (vHIT / caloric)'},
 pyr:{n:'Pyramidal / myelopathy (upper motor neuron signs)',who:'neuro',u:'sd',main:null,bc:'Clinical, MRI spine / brain'},
 weak:{n:'Muscle weakness / sarcopenia',who:'physio',u:'rt',main:'sarco',bc:'AWGS 2019'},
 msk:{n:'Musculoskeletal (joint restriction, limb-length difference)',who:'physio',u:'rt',main:null,bc:'Clinical'},
 func:{n:'Spasm of the near reflex (convergence spasm): functional ocular-motor sign',who:'neuro',u:'wk',main:null,bc:'Clinical (full monocular abduction, miosis); consider functional dizziness / PPPD (Bárány 2017)'},
 cog:{n:'Cognitive impairment (consider normal-pressure hydrocephalus)',who:'neuro',u:'wk',main:null,bc:'Clinical, MRI'}};
/* ================= PROFORMA module · logic: scoring, guided questions, tests, holistic management, structured report ================= */
const pfAge=(a:A)=>+(a.age||0);
export const pfHas=(a: A, k: string, v: string)=>Array.isArray(a[k])?a[k].includes(v):a[k]===v;
export const pfAny=(a: A, keys: string[], vals: string[])=>keys.some(k=>vals.includes(a[k]));
// ---------- central signs (acute vertigo) ----------
export function pfCentral(a: A): { t: string; w: number }[] {const r: { t: string; w: number }[]=[],add=(c: unknown,t: string,w?: number)=>{if(c)r.push({t,w:w||6})},g=(k: string)=>a['nyg_'+k];
 add(a.alert==='No','Not alert / drowsy');add(a.voice&&a.voice!=='Normal','Voice '+String(a.voice).toLowerCase());add(a.speech==='Dysarthria','Dysarthria');
 add(a.face&&a.face!=='Normal','Facial weakness ('+a.face+')',3);add(a.tongue&&a.tongue!=='Normal','Tongue '+String(a.tongue).toLowerCase());add(a.palate&&a.palate!=='Normal elevation','Palate '+String(a.palate).toLowerCase());
 add(a.conj==='Dysconjugate'&&!(String(a.conv||'').startsWith('Present')&&a.convMono==='Full (spasm, not a nerve palsy)'),'Dysconjugate eye movements');add(a.conv==='Convergence–retraction nystagmus on up-gaze','Convergence–retraction nystagmus (dorsal midbrain)',8);add(a.convMono==='Limited (true abduction weakness: VI nerve)','True abduction weakness (VI nerve palsy)',6);add(a.skew==='Vertical skew'||a.act==='Vertical refixation, new','Vertical skew deviation'+(a.act==='Vertical refixation, new'?' on alternating cover test'+(a.actEye?' ('+a.actEye.toLowerCase()+')':''):''),8);add(a.actTilt==='Yes'&&a.act==='Vertical refixation, new','Ocular tilt reaction',3);add(a.pupils==='Unequal','Unequal pupils (Horner?)',3);
 if(a.nys==='Nystagmus seen'){add(a.hit==='Normal','Normal head impulse in a patient with nystagmus',8);add(['Up-beating','Down-beating','Torsional'].includes(g('center')),'Vertical / pure torsional nystagmus in centre gaze',8);
  add(g('right')==='Right-beating'&&g('left')==='Left-beating','Direction-changing gaze-evoked nystagmus',8);add(g('up')==='Up-beating'||g('down')==='Down-beating','Vertical gaze-evoked nystagmus',3);
  add((a.hit==='Rightward impaired'&&g('center')==='Right-beating')||(a.hit==='Leftward impaired'&&g('center')==='Left-beating'),'Nystagmus beats toward the impaired impulse side (not the neuritis pattern)',3)}
 add(a.hit==='Both impaired','Head impulse impaired on both sides (not one-sided neuritis)',2);
 ['up','right','center','left','down'].some(k=>a['dip_'+k]==='Double')&&add(true,'Diplopia');
 add(['hr','hl','vu','vd'].some(k=>a['sacA_'+k]&&a['sacA_'+k]!=='Normal'),'Saccades hypometric / hypermetric',3);add(['hr','hl','vu','vd'].some(k=>a['sacR_'+k]==='Limited'),'Saccade range limited',3);
 add(['hr','hl','vu','vd'].some(k=>a['purR_'+k]==='Limited'),'Pursuit range limited',2);add(['hr','hl','vu','vd'].filter(k=>a['purT_'+k]&&a['purT_'+k]!=='Smooth').length>=2,'Pursuit saccadic / nystagmic in several directions',2);
 const imp=(k: string)=>a[k+'_R']==='Impaired'||a[k+'_L']==='Impaired';
 add(imp('ffine')||imp('fpain')||imp('bfine')||imp('bpain'),((a.fpain_R==='Impaired'&&a.bpain_L==='Impaired')||(a.fpain_L==='Impaired'&&a.bpain_R==='Impaired'))?'Crossed sensory loss: face one side, body the other (lateral medulla)':'Sensory loss (two-two-two test)',4);
 add(imp('fn'),'Finger–nose impaired',4);add(a.ddk_R==='Abnormal'||a.ddk_L==='Abnormal','Dysdiadochokinesia',3);
 add(String(a.stand||'').startsWith('Cannot stand'),'Cannot stand unaided'+(a.pulsDir?' (pulsion '+a.pulsDir.toLowerCase()+')':'')+': central sign, mostly stroke',9);add(a.stand==='Stands with moderate support','Needs moderate support to stand: suggests a central cause',3);
 add(a.hear_R==='New loss'||a.hear_L==='New loss','New one-sided hearing loss (AICA stroke possible)',2);
 return r}
// ---------- orthostatic calculation (walking proforma) ----------
export function pfOBP(a: A){const row=(k: string)=>{const p=+a['obp_'+k+'_p'],s=+a['obp_'+k+'_s'],d=+a['obp_'+k+'_d'];return{p:p||null,s:s||null,d:d||null}};const sup=row('sup');if(!sup.s)return null;
 const st=['s1','s3','s5','s10'].map(k=>({k,...row(k)})).filter(x=>x.s);if(!st.length)return null;
 const drop=(x: { s: number | null; d: number | null; p: number | null })=>({ds:sup.s!-x.s!,dd:(sup.d&&x.d)?sup.d-x.d:0,dh:(sup.p&&x.p)?x.p-sup.p:null}),hit=(x: { s: number | null; d: number | null; p: number | null })=>{const q=drop(x);return q.ds>=20||q.dd>=10};
 const early=st.filter(x=>x.k==='s1'||x.k==='s3'),late=st.filter(x=>x.k==='s5'||x.k==='s10');const oh=early.some(hit),del=!oh&&late.some(hit);
 const hr=st.map(x=>drop(x).dh).filter(x=>x!=null),maxHr=hr.length?Math.max(...hr):null;const hit1=st.find(hit);const dh1=hit1?drop(hit1).dh:null;
 const neuro=(oh||del)&&dh1!=null&&dh1<10,pots=!oh&&!del&&maxHr!=null&&maxHr>=30;
 const worst=st.reduce<{ ds: number; dd: number; k?: string }>((m,x)=>{const q=drop(x);return q.ds>m.ds?{...q,k:x.k}:m},{ds:-999,dd:0});
 const txt=oh?`Orthostatic hypotension: systolic fall ${worst.ds} mmHg${worst.dd?` / diastolic ${worst.dd}`:''} within 3 min`:del?'Delayed orthostatic hypotension (after 3 min)':pots?`Pulse rose ${maxHr}/min without a BP fall (POTS range)`:'No orthostatic hypotension';
 return{oh,del,neuro,pots,maxHr,dh1,txt}}
// ---------- scoring ----------
export function pfScore(cx: ProformaId, a: A): PfScore[] {const R: Record<string, PfScore>={},add=(id: string,w: number,why?: string)=>{if(!w)return;R[id]=R[id]||{id,s:0,why:[]};R[id].s+=w;if(why)R[id].why.push((w>0?'':'− ')+why)};
 if(cx==='avs'){const C=pfCentral(a);C.forEach(c=>add('stroke',c.w,c.t));
  const hs=a.hit==='Rightward impaired'?'R':a.hit==='Leftward impaired'?'L':null,ctr=a['nyg_center'],away=(hs==='R'&&ctr==='Left-beating')||(hs==='L'&&ctr==='Right-beating'),major=C.filter(c=>c.w>=3&&!/hearing/.test(c.t));
  if(hs&&!major.length){if(a.nys==='Nystagmus seen'&&away)add('vn',8,`Peripheral pattern: impulse impaired to the ${hs==='R'?'right':'left'}, nystagmus beating away from it, no central sign`);else add('vn',4,`Head impulse impaired to the ${hs==='R'?'right':'left'}`)}
  if(a.skew==='No deviation'&&hs)add('vn',1,'No skew');
  const nl=(s: string)=>a['hear_'+s]==='New loss';if(hs&&nl(hs))add('lab',7,'New hearing loss on the side of the impaired impulse');else if(nl('R')||nl('L'))add('lab',4,'New one-sided hearing loss');if(nl('R')||nl('L'))add('vn',-3,'Hearing loss points away from pure neuritis');
  ['R','L'].forEach(s=>{if(['Perforation','Congested / bulging'].includes(a['tm_'+s]))add('ome',4,'Tympanic membrane: '+a['tm_'+s].toLowerCase()+' ('+s+')');if(a['canal_'+s]==='Discharge')add('ome',3,'Ear discharge ('+s+')');if(a['attic_'+s]&&a['attic_'+s]!=='Normal')add('ome',4,'Attic: '+a['attic_'+s].toLowerCase()+' ('+s+')');if(a['mastoid_'+s]&&a['mastoid_'+s]!=='Normal')add('ome',3,'Mastoid '+a['mastoid_'+s].toLowerCase()+' ('+s+')');if(a['tm_'+s]==='Vesicles')add('rhs',6,'Vesicles ('+s+')')});
  if(a.face&&a.face!=='Normal'&&(a.tm_R==='Vesicles'||a.tm_L==='Vesicles'))add('rhs',4,'Facial weakness with vesicles');
  const dhPos=[a.dhR,a.dhL].some(x=>x==='Upbeat-torsional (typical)'),rollPos=a.roll&&a.roll!=='Negative';
  if((dhPos||rollPos)&&!major.length)add('bppv',a.nys==='Nystagmus seen'?4:8,dhPos?'Typical Dix–Hallpike':'Positive supine roll test ('+a.roll+')');
  if([a.dhR,a.dhL].includes('Down-beating'))add('centr',3,'Down-beating positional nystagmus: central or apogeotropic posterior canal');
  const pu=+a.pulse,bp=String(a.bp||'').match(/(\d{2,3})\s*\/\s*(\d{2,3})/),sys=bp?+bp[1]!:null;if(pu&&(pu<45||pu>120))add('cardio',5,'Pulse '+pu+'/min');if(sys&&sys<90)add('cardio',4,'Systolic BP '+sys);if(sys&&sys>=200)add('stroke',1,'Very high BP');
  if(a.nys==='No nystagmus'&&!major.length&&!dhPos&&!rollPos&&a.hit&&a.hit!=='Not done')add('vn',-2,'No nystagmus seen');}
 if(cx==='rsv'){const mig=['fh1','fh2','fh3','ph1','ph2','ph3','ph4','ph5','ph6','ph7','ph8','ph9','ph10','ph11','ph12','ph13','hb1','hb2','hb3','mn1','mn2'];const items=PF.rsv.sec.flatMap(s=>s.items),pos=(k: string)=>{const q=items.find(x=>x.id===k);return q&&q.pos&&q.pos.includes(a[k])};
  const mp=mig.filter(pos).length,fh=['fh1','fh2','fh3'].filter(pos).length;if(mp>=6)add('vm',6,mp+' migraine pointers');else if(mp>=3)add('vm',3,mp+' migraine pointers');if(fh)add('vm',2,'Family history pointers ('+fh+')');
  if(pos('at1')&&pos('at2'))add('vm',3,'Light and sound intolerance in attacks');else if(pos('at1')||pos('at2'))add('vm',2,'Light or sound intolerance in attacks');if(a.at4==='Zig-zag lines / flashing (aura)')add('vm',2,'Visual aura');
  const du=a.dur||[];if(['Minutes (under 20 min)','20 min – 12 h','12 – 24 h','1 – 3 days'].some(x=>du.includes(x)))add('vm',1,'Attacks of minutes to days');if(a.count==='5 or more')add('vm',2,'5 or more episodes');if(a.count==='1')add('vm',-2,'Only one episode so far');
  if(['Only during attacks','Constant, fluctuates with the spinning attacks'].includes(a.tinP))add('md',4,'Tinnitus linked to attacks');if(a.hl==='Yes')add('md',a.hlP==='Only during attacks'?4:2,'Hearing loss '+(a.hlP==='Only during attacks'?'during attacks (fluctuating)':'present'));if(a.ful==='Yes')add('md',2,'Aural fullness');
  if(du.includes('20 min – 12 h'))add('md',3,'Attacks of 20 min – 12 h');if(a.count&&a.count!=='1')add('md',1,'2 or more attacks');else if(a.count==='1')add('md',-3,'Only one attack');if(['Right','Left'].includes(a.hlE)||['Right','Left'].includes(a.tinE))add('md',1,'One-sided ear symptoms');
  const tia=((a.tia||[]) as string[]).filter(x=>x!=='None of these');tia.forEach(x=>add('tia',3,x));if(tia.length&&pfAge(a)>=60)add('tia',1,'Age 60+');if(tia.length&&du.includes('Minutes (under 20 min)'))add('tia',1,'Minutes-long attacks');
  if(du.includes('Seconds'))add('vp',4,'Attacks last seconds');if(du.includes('Seconds')&&a.count==='5 or more')add('vp',1,'Many short attacks');
  ((a.csf||[]) as string[]).filter(x=>x!=='None of these').forEach(x=>add('csf',3,x));
  if(['Vertical (up / down-beat)','Torsional'].includes(a.cgn))add('centr',5,'Centre-gaze '+a.cgn.toLowerCase()+' nystagmus');if(a.egn==='Gaze-evoked, direction-changing')add('centr',5,'Gaze-evoked nystagmus');}
 if(cx==='walk'){const g=(k: string)=>a[k],sd=(k: string,v: string)=>g(k+'_R')===v||g(k+'_L')===v,both=(k: string,v: string)=>g(k+'_R')===v&&g(k+'_L')===v;
  const p1=+g('pulse1');if(p1&&(p1<50||p1>100))add('cardio',2,'Resting pulse '+p1+'/min');
  if(g('reg')&&g('reg')!=='Repeats all')add('cog',2,'Registration: '+g('reg').toLowerCase());if(g('rec')==='Partial recall')add('cog',3,'Partial recall');if(g('rec')==='No recall')add('cog',5,'No recall');
  const ob=pfOBP(a);if(ob){if(ob.oh)add('oh',6,ob.txt);if(ob.del)add('oh',4,ob.txt);if(ob.neuro)add('noh',5,'Pulse rose only '+ob.dh1+'/min with the BP fall');if(ob.pots)add('pots',6,ob.txt)}
  if(g('em_sv')==='Limited'&&g('em_rv')==='Full range')add('psp',6,'Vertical saccades limited, reflexive vertical full (supranuclear gaze palsy)');else if(g('em_sv')==='Limited')add('cereb',2,'Vertical saccades limited');if(g('em_ph')==='Limited'||g('em_pv')==='Limited')add('cereb',1,'Pursuit limited');
  const hr=g('hitw_R')==='Corrective saccade',hl=g('hitw_L')==='Corrective saccade';if(hr&&hl)add('bvl',6,'Head impulse abnormal both sides');else if(hr||hl)add('uvl',4,'Head impulse abnormal '+(hr?'right':'left'));
  const vb=['vibM_R','vibM_L','vibL_R','vibL_L'].filter(k=>g(k)&&g(k)!=='Normal').length,va=['vibM_R','vibM_L','vibL_R','vibL_L'].filter(k=>g(k)==='Absent').length;if(vb)add('sens',Math.min(6,vb*2)+(va?1:0),'Vibration reduced / absent at '+vb+' site'+(vb>1?'s':''));
  const rl=['ankR','ankL','kneeR','kneeL','hipR','hipL','trR','trL'].filter(k=>g('rom_'+k)&&g('rom_'+k)!=='Full').length;if(rl)add('msk',Math.min(6,rl*2),rl+' joint movement'+(rl>1?'s':'')+' limited / painful');if((g('rom_trR')==='Limited'||g('rom_trL')==='Limited'))add('park',1,'Trunk rotation limited');
  const lr=+g('llR'),ll=+g('llL');if(lr&&ll&&Math.abs(lr-ll)>=1.5)add('msk',3,'Limb-length difference '+Math.abs(lr-ll).toFixed(1)+' cm');
  const ms: [string, number][]=(PF.walk.sec.find(s=>/Muscle/.test(s.t))!.items[0]!.grid ?? []).map(([k])=>[k,g('ms_'+k)] as [string, unknown]).filter(x=>x[1]!=null).map(([k,v])=>[k,+(v as number)]);if(ms.length){const mn=Math.min(...ms.map(x=>x[1]));if(mn<=3)add('weak',4,'Muscle grade '+mn+'/5');else if(mn===4)add('weak',2,'Muscle grade 4/5');
   const pr=[...new Set(ms.map(([k])=>k.slice(0,-1)))].filter(b=>{const R=ms.find(x=>x[0]===b+'R'),L=ms.find(x=>x[0]===b+'L');return R&&L&&Math.abs(R[1]-L[1])>=1});if(pr.length>=2)add('pyr',2,'One-sided weakness pattern');if(ms.some(([k,v])=>/^(hf|hab|he)/.test(k)&&v<=4))add('weak',1,'Proximal (hip) weakness')}
  if(sd('kj','Brisk')||sd('aj','Brisk'))add('pyr',3,'Brisk reflexes');if(both('aj','Absent'))add('sens',3,'Ankle jerks absent');else if(sd('aj','Reduced')||sd('aj','Absent'))add('sens',1,'Ankle jerk reduced');
  if(sd('tap','Slow, getting smaller (decrement)'))add('park',4,'Slow, decrementing finger taps'+(g('tap_R')!==g('tap_L')?' (asymmetric)':''));if(sd('tap','Irregular'))add('cereb',2,'Irregular finger taps');
  if(sd('fnw','Impaired'))add('cereb',3,'Finger–nose impaired');if(sd('ram','Abnormal'))add('cereb',2,'Dysdiadochokinesia');if(sd('kh','Impaired'))add('cereb',3,'Knee–heel impaired');
  const S_=(k: string)=>g('sd_'+k);if(S_('eof')==='Stable'&&S_('ecf')==='Falls / unable')add('sens',4,'Falls with eyes closed on firm ground (Romberg positive)');else if(S_('eof')==='Stable'&&S_('ecf')==='Sways')add('sens',2,'Sways with eyes closed on firm ground');
  if(S_('eof')&&S_('eof')!=='Stable')add('cereb',3,'Unsteady even with eyes open on firm ground');if(S_('ecfo')==='Falls / unable'&&S_('ecf')!=='Falls / unable')add('bvl',3,'Falls only with eyes closed on foam (vestibular)');
  if(g('mc_tw')==='Unable')add('cereb',2,'Cannot tandem walk');if(g('mc_ts')==='Unable')add('cereb',1,'Cannot tandem stand');if(g('mc_sl')==='Unable'&&pfAge(a)&&pfAge(a)<70)add('weak',1,'Cannot stand on one leg');
  if(g('pd')&&g('pd')!=='None')add('pyr',4,'Pronator drift ('+g('pd').toLowerCase()+')');
  if(g('pull')==='More than 2 steps, recovers')add('park',3,'Retropulsion (> 2 steps)');if(g('pull')==='Would fall')(add('park',3,'Would fall on pull test'),add('psp',2,'Early postural instability'));
  if(['dhRw','dhLw','rollw'].some(k=>g(k)==='Positive'))add('bppv',6,'Positive positional test');}
 const cs=String(a.conv||'').startsWith('Present');if(cs&&a.convMono==='Full (spasm, not a nerve palsy)')add('func',6,'Spasm of the near reflex: apparent abduction weakness with miosis, full abduction one eye at a time');else if(cs&&!a.convMono)add('func',3,'Convergence spasm (check abduction with the other eye covered)');
 if(cx==='walk'&&(a.sd_eof==='Falls / unable'||a.mc_ft==='Unable'))add('stroke',8,'Cannot stand unaided (eyes open, firm ground): central sign, mostly stroke, if new');
 if(cx!=='avs'){if(a.act==='Vertical refixation, new')add('centr',5,'New vertical refixation on alternating cover test (skew deviation)'+(a.actTilt==='Yes'?' with head tilt':''));if(a.conv==='Convergence–retraction nystagmus on up-gaze')add('centr',8,'Convergence–retraction nystagmus (dorsal midbrain)');if(a.convMono==='Limited (true abduction weakness: VI nerve)')add('centr',5,'True abduction weakness (VI nerve palsy)')}
 return Object.values(R).filter(r=>r.s>0).sort((x,y)=>y.s-x.s||(Number(PFC[y.id]!.u==='em')-Number(PFC[x.id]!.u==='em')))}
export const pfLevel=(s: number)=>s>=8?'Probable':s>=4?'Possible':'Consider';
// ---------- tests to perform ----------
export function pfTests(cx: ProformaId, a: A, sc: PfScore[]): PfTest[] {const T: PfTest[]=[],add=(who: Who,u: Urgency,t: string,why: string)=>{if(!T.some(x=>x.t===t))T.push({who,u,t,why})},has=(id: string)=>sc.some(r=>r.id===id&&r.s>=4);
 if(cx==='avs'){const C=pfCentral(a).filter(c=>c.w>=3);
  add('phys',C.length||has('cardio')?'em':'sd','Vitals, capillary glucose, 12-lead ECG','Physician first: miss these and the rest does not matter.');
  add('aud','em','Bedside HINTS+ (head impulse, nystagmus, skew, finger rub) and gait grade','Only with continuous vertigo and nystagmus; opens H+ Acute dizziness · HINTS+.');
  if(C.length){add('neuro','em','Emergency stroke pathway: MRI brain with diffusion (thin posterior-fossa slices) and CTA / MRA','Central sign: '+C.map(c=>c.t).join('; ')+'. CT alone does not exclude a posterior-circulation stroke; repeat MRI at 48–72 h if doubt persists.');add('aud','em','STOP: no positional tests or maneuvers','Central signs present.')}
  if(has('vn')||has('lab')){add('aud','hr72','vHIT (all six canals) and / or caloric test','Confirms the side; superior vs inferior nerve.');add('aud','wk','cVEMP and oVEMP','Inferior (cVEMP) vs superior (oVEMP) vestibular nerve.')}
  add('aud',(a.hear_R==='New loss'||a.hear_L==='New loss')?'sd':'hr72','Pure-tone and speech audiometry, tympanometry, acoustic reflexes','Documents hearing; new loss changes the diagnosis (labyrinthitis / AICA).');
  if(has('lab'))(add('ent','sd','Sudden hearing-loss protocol: steroids as early as possible (oral / intratympanic)','Best results within the first days.'),add('ent','wk','MRI internal auditory meatus with contrast','Retrocochlear lesion; AICA territory.'));
  if(has('ome')||has('rhs'))add('ent','sd','Otomicroscopy, CT temporal bone, fistula test, swab','Middle-ear disease with vertigo can spread to the labyrinth.');
  if(has('rhs'))add('ent','sd','Antivirals with steroids within 72 h; facial nerve grading (House–Brackmann)','Ramsay Hunt syndrome.');
  if(has('bppv'))add('aud','rt','Positional tests on video goggles, then the repositioning maneuver','Opens the BPPV protocol.');
  if(has('cardio'))add('phys','em','ECG monitoring, lying–standing BP, echo if indicated','Arrhythmia or hypotension.');}
 if(cx==='rsv'){add('aud','wk','Pure-tone audiometry during or soon after an attack and between attacks; tympanometry','Low-frequency or fluctuating sensorineural loss points to Ménière\'s.');
  add('aud','wk','VNG (oculomotor, gaze, positional), vHIT, cVEMP / oVEMP','Usually normal between attacks in vestibular migraine; asymmetry in Ménière\'s.');
  if(has('md'))(add('aud','wk','ECochG (SP / AP ratio), VEMP frequency tuning (500 vs 1000 Hz), caloric vs vHIT comparison','Supports endolymphatic hydrops (caloric weak with normal vHIT).'),add('ent','wk','MRI IAC with contrast (exclude schwannoma); delayed-gadolinium hydrops MRI where available','Ménière\'s work-up.'));
  if(has('vm'))(add('neuro','rt','Headache and trigger diary; migraine assessment; MRI only if atypical','Vestibular migraine is a diagnosis after the dangerous causes are excluded.'),add('aud','rt','Video recording of an attack (phone), symptom diary','Documents nystagmus during an attack.'));
  if(has('tia'))add('neuro','em','Same-day TIA pathway: CTA / MRA of the vertebrobasilar arteries, ECG, glucose, lipids','Brainstem symptoms with attacks.');
  if(has('vp'))(add('neuro','wk','MRI with CISS / FIESTA sequences (neurovascular compression of VIII)','Vestibular paroxysmia.'),add('aud','rt','Hyperventilation test on video goggles','May provoke nystagmus in paroxysmia (up to 70%).'),add('aud','rt','Pure-tone audiogram; vHIT / calorics','Paroxysmia: some hearing loss may be present; vestibular hypofunction can develop over time.'));
  if(has('csf'))add('neuro','sd','Fundoscopy for papilloedema (ophthalmology); MRI brain with MRV, or contrast MRI for low pressure','CSF pressure pointers.');
  if(has('centr'))add('neuro','wk','MRI brain; full ocular-motor examination','Central nystagmus.');}
 if(cx==='walk'){const ob=pfOBP(a);if(ob&&(ob.oh||ob.del||ob.pots))add('phys','wk','Medication review, ECG, autonomic tests; fluids and salt advice','Orthostatic result: '+ob.txt);
  add('aud','wk','CTSIB / posturography (foam, eyes closed), dynamic visual acuity','Measures which senses the patient relies on; baseline for rehabilitation.');
  add('aud','wk','vHIT (all canals) and caloric test'+(has('bvl')?' with rotary chair':''),has('bvl')?'Bilateral vestibulopathy: Bárány criteria need vHIT gain < 0.6 both sides, caloric sum < 6 °/s, or rotary chair gain < 0.1.':'Vestibular contribution to the imbalance.');
  add('aud','rt','Hearing test','Hearing loss raises falls risk; amplification can help balance confidence.');
  if(has('bvl'))add('neuro','wk','Causes of bilateral loss: ototoxic drugs (gentamicin), B12, CANVAS screen, MRI','Bilateral vestibulopathy.');
  if(has('sens'))add('neuro','wk','Nerve conduction studies, B12, HbA1c, thyroid; MRI spine if myelopathy','Sensory ataxia.');
  if(has('cereb'))add('neuro','wk','MRI brain; ataxia work-up','Cerebellar signs.');
  if(has('park')||has('psp'))add('neuro','wk','Movement-disorder assessment; MRI (midbrain atrophy in PSP)','Extrapyramidal signs.');
  if(has('pyr'))add('neuro','sd','MRI cervical spine / brain','Upper motor neuron signs.');
  if(has('weak'))(add('physio','rt','Grip strength, 5 chair stands, gait speed, calf circumference','Sarcopenia screen.'),add('phys','rt','Vitamin D, B12, thyroid, nutrition review','Causes of weakness.'));
  if(has('msk'))add('physio','rt','Orthopaedic / joint assessment; X-ray if indicated','Joint restriction or limb-length difference.');
  if(has('cog'))add('neuro','wk','Cognitive screen (e.g. MoCA); MRI for normal-pressure hydrocephalus with tap test if gait + memory + bladder','Memory problems with a gait disorder.');
  if(has('bppv'))add('aud','rt','Positional tests, then the repositioning maneuver','Opens the BPPV protocol.');}
 if(cx==='walk'&&has('stroke'))(add('neuro','em','New inability to stand: emergency stroke pathway (MRI with diffusion, CTA / MRA)','Cannot stand unaided is a central sign, mostly stroke.'),add('aud','em','STOP: no positional tests or maneuvers','Central sign present.'));
 if(String(a.conv||'').startsWith('Present')){add('aud','rt','Video-record the episode: eyes cross, pupils constrict; test abduction one eye at a time','Separates spasm of the near reflex from a true VI-nerve palsy.');add('neuro','wk','Neuro-ophthalmology review; MRI only if abduction is truly limited, other neurological signs, head injury or persistent symptoms','Usually functional, rarely organic (midbrain, Chiari, trauma).')}
 if(a.act==='Vertical refixation, new')add('neuro',cx==='avs'?'em':'sd','Neuro-ophthalmology: skew vs IV-nerve palsy (Parks three-step, ocular torsion), MRI brain','New vertical misalignment on alternating cover test.');if(a.act==='Horizontal refixation only (eso / exo: latent squint)'||a.act==='Vertical refixation, long-standing (known squint / head tilt in old photos)')add('aud','rt','Refer to orthoptist / ophthalmologist for the squint','A decompensating squint can cause eye strain, blurred or double vision and visual dizziness.');
 if(a.conv==='Convergence–retraction nystagmus on up-gaze')add('neuro','sd','MRI brain (dorsal midbrain: pineal region, hydrocephalus, stroke)','Convergence–retraction nystagmus is a central sign.');
 const ord: Record<Urgency, number>={em:0,sd:1,hr72:2,wk:3,rt:4};return T.sort((x,y)=>ord[x.u]-ord[y.u])}
// ---------- holistic management protocols ----------
export const PFM: Record<string, Partial<Record<Who, string[]>>> = {
 stroke:{aud:['Stop the examination; no positional tests; stay with the patient','Document HINTS+ findings and timings for the stroke team','Later: vestibular rehabilitation and hearing review once stable'],ent:['Not first line; review only if ear findings coexist'],neuro:['Emergency stroke pathway now: MRI DWI, CTA / MRA, thrombolysis / thrombectomy decision','Secondary prevention (antiplatelet, statin, BP, diabetes, AF)'],phys:['Vitals, glucose, ECG; ambulance transfer; nil by mouth until swallow checked'],physio:['Early mobilisation and balance retraining after the acute phase']},
 vn:{aud:['Audiogram to confirm no hearing loss; vHIT / caloric and VEMPs to grade the deficit','Start vestibular rehabilitation early (gaze stabilisation, habituation, balance) once vomiting settles','Repeat vHIT at 6–12 weeks; screen for secondary BPPV and PPPD'],ent:['Consider a short course of steroids within 72 h (doctor\'s decision)','Anti-sickness / vestibular suppressants for 1–3 days only'],neuro:['Only if any central sign, atypical course or no improvement in 1–2 weeks'],phys:['Hydration; safety-net: return at once for new weakness, speech or vision problems, or severe headache'],physio:['Graded walking and balance programme; falls prevention']},
 lab:{aud:['Urgent audiogram (baseline and follow-up), speech discrimination; tinnitus counselling','Hearing aid / CROS fitting if the loss persists; vestibular rehabilitation'],ent:['Sudden-SNHL protocol: oral or intratympanic steroids as early as possible','MRI IAC with contrast; treat infection if bacterial'],neuro:['If MRI or exam suggests AICA stroke'],phys:['Glucose, BP, vascular risk factors'],physio:['Balance retraining']},
 ome:{aud:['Audiogram (conductive / mixed / sensorineural component); fistula sign on video goggles','Do not do positional maneuvers until ENT clears'],ent:['Otomicroscopy, CT temporal bone; antibiotics; surgery for cholesteatoma / fistula'],neuro:['If meningitis or intracranial complication suspected'],phys:['Fever, sepsis screen'],physio:['Rehabilitation after treatment']},
 rhs:{aud:['Audiogram and tympanometry; vestibular tests when fit','Hearing and tinnitus management'],ent:['Antivirals with steroids within 72 h; eye care for facial palsy; facial nerve follow-up'],neuro:['If other cranial nerves involved'],phys:['Pain control, diabetes / immune review'],physio:['Facial exercises, vestibular rehabilitation']},
 bppv:{aud:['Identify the canal and side; repositioning maneuver (BPPV protocol); retest at 1–2 weeks','Teach self-maneuver for recurrences; residual dizziness → habituation exercises'],ent:['Refer if atypical, persistent after 3–4 maneuvers, or with hearing loss'],neuro:['Down-beating or non-fatiguing positional nystagmus without vertigo → neurology (central positional)'],phys:['Vitamin D check if recurrent'],physio:['Falls prevention in older adults']},
 cardio:{aud:['Stop vestibular tests; lie the patient flat; record what you saw'],ent:['—'],neuro:['—'],phys:['ECG, monitoring, emergency care for arrhythmia / hypotension; medication review'],physio:['—']},
 vm:{aud:['Explain the diagnosis; trigger and headache diary; vestibular rehabilitation for interictal dizziness and motion sensitivity','Audiogram to exclude Ménière\'s overlap; counsel on noise / light sensitivity'],ent:['Exclude Ménière\'s and other ear disease'],neuro:['Acute attack treatment; prophylaxis if attacks are frequent (e.g. propranolol, amitriptyline, flunarizine, topiramate: doctor\'s choice)','MRI only if atypical'],phys:['Sleep, regular meals, hydration, caffeine, stress; menstrual migraine review'],physio:['Graded aerobic exercise; neck and posture work if needed']},
 md:{aud:['Serial audiograms (fluctuation), ECochG / VEMP; hearing aid and tinnitus management; attack diary','Vestibular rehabilitation between attacks if there is a fixed deficit'],ent:['Salt reduction, betahistine or diuretic (doctor\'s choice); intratympanic steroid; intratympanic gentamicin or surgery for intractable vertigo','MRI IAC to exclude schwannoma'],neuro:['If migraine features overlap (vestibular migraine)'],phys:['BP, kidney, diabetes review if diuretics'],physio:['Balance work for chronic imbalance']},
 tia:{aud:['Do not continue vestibular testing; send the patient to the emergency / stroke service today'],ent:['—'],neuro:['Same-day TIA assessment: CTA / MRA, antiplatelet, statin, BP control; stenting if indicated'],phys:['ECG (AF), glucose, lipids, BP'],physio:['—']},
 vp:{aud:['Attack diary (seconds-long, often >30 a day); hyperventilation test; audiogram'],ent:['MRI with CISS for vascular loop'],neuro:['Trial of carbamazepine or oxcarbazepine (diagnostic and therapeutic)'],phys:['—'],physio:['—']},
 csf:{aud:['Note pulsatile / postural tinnitus and visual obscurations; refer'],ent:['—'],neuro:['Fundoscopy, MRI / MRV, lumbar pressure; acetazolamide / weight loss for IIH; blood patch for low pressure'],phys:['Weight, BP, medicines (e.g. tetracyclines, vitamin A)'],physio:['—']},
 centr:{aud:['Document nystagmus on video; no maneuvers for central positional nystagmus'],ent:['—'],neuro:['MRI brain; treat the cause (drugs, cerebellar, brainstem); 4-aminopyridine for downbeat (doctor\'s choice)'],phys:['Medication review (anticonvulsants, lithium, alcohol)'],physio:['Balance and gait programme']},
 oh:{aud:['Explain the postural (orthostatic) cause; no vestibular rehabilitation needed for OH itself'],ent:['—'],neuro:['If neurogenic signs'],phys:['Medication review (alpha-blockers, diuretics, nitrates, antihypertensives), fluids 2–2.5 L, salt if allowed, compression stockings, head-up bed tilt'],physio:['Calf-pump exercises, slow staged rising, leg crossing']},
 noh:{aud:['Falls-risk counselling'],ent:['—'],neuro:['Autonomic work-up (Parkinson\'s, MSA, diabetes, pure autonomic failure); midodrine / fludrocortisone / droxidopa (doctor\'s choice)'],phys:['Stop BP-lowering drugs where possible; treat supine hypertension'],physio:['Counter-manoeuvres, compression, staged rising']},
 pots:{aud:['Explain; avoid vestibular suppressants'],ent:['—'],neuro:['If autonomic neuropathy suspected'],phys:['Fluids, salt, compression; beta-blocker / ivabradine (doctor\'s choice)'],physio:['Graded recumbent exercise programme']},
 sens:{aud:['Vestibular rehabilitation emphasising vision and vestibular substitution; good lighting, night lights'],ent:['—'],neuro:['Nerve conduction; treat cause (B12, diabetes, alcohol, CANVAS)'],phys:['B12, HbA1c, thyroid'],physio:['Balance with eyes open, walking aid if needed, footwear, home safety']},
 cereb:{aud:['Document oculomotor signs (VNG); balance testing'],ent:['—'],neuro:['MRI brain; causes (stroke, MS, drugs, degenerative, alcohol)'],phys:['Medication and alcohol review'],physio:['Coordination and gait training, walking aid']},
 park:{aud:['Falls-risk counselling; hearing check'],ent:['—'],neuro:['Movement-disorder assessment; levodopa trial (doctor\'s choice); stop drugs that cause parkinsonism (flunarizine, cinnarizine, prochlorperazine, metoclopramide)'],phys:['Medication review; orthostatic BP'],physio:['Big-amplitude gait training, cueing for freezing, falls prevention']},
 psp:{aud:['Falls counselling; backward falls risk'],ent:['—'],neuro:['Confirm PSP; supportive care; swallowing and speech review'],phys:['—'],physio:['Falls prevention, walking aid, home safety']},
 bvl:{aud:['Bárány criteria testing (vHIT, caloric, rotary chair); counsel about oscillopsia and darkness / uneven ground','Vestibular rehabilitation (substitution: vision, proprioception); never drive at night if severe'],ent:['Exclude ear causes; stop ototoxic drugs'],neuro:['Causes: gentamicin, B12, CANVAS, autoimmune'],phys:['Medication review'],physio:['Balance and gait programme, walking aid at night']},
 uvl:{aud:['Vestibular rehabilitation: gaze stabilisation (VOR x1), habituation, balance progression; retest at 6–12 weeks'],ent:['Look for the cause (old neuritis, Ménière\'s, schwannoma: MRI if asymmetric hearing)'],neuro:['—'],phys:['Avoid long-term vestibular suppressants'],physio:['Gait and dual-task training']},
 pyr:{aud:['Refer; do not attribute the gait problem to the ear'],ent:['—'],neuro:['MRI spine / brain; treat myelopathy or stroke'],phys:['—'],physio:['After diagnosis: strength and gait training']},
 weak:{aud:['Falls-risk counselling; include strength work in balance rehabilitation'],ent:['—'],neuro:['If neuromuscular disease suspected'],phys:['Protein and vitamin D, treat causes (thyroid, diabetes, steroids)'],physio:['Progressive resistance training 2–3 times a week, calf raises (calf pump), sit-to-stand']},
 msk:{aud:['Note joint limits when choosing maneuvers (neck, hips, back)'],ent:['—'],neuro:['—'],phys:['Analgesia, orthopaedic referral'],physio:['Joint mobility, heel raise for limb-length difference, walking aid']},
 func:{aud:['Explain that the eye nerves and muscles work (show full abduction one eye at a time); avoid labelling it a nerve palsy','Screen for functional dizziness / PPPD (e.g. Niigata PPPD questionnaire, DHI); vestibular rehabilitation with habituation and gaze tasks','Document the episodes on video for the team'],ent:['—'],neuro:['Neuro-ophthalmology confirmation; imaging only if there are other neurological signs, a true abduction deficit, or head injury'],phys:['Psychological support / CBT for functional symptoms, stress, sleep'],physio:['Graded activity and relaxation; treat neck or posture contributors']},
 cog:{aud:['Simple written instructions; involve a carer; hearing test (hearing loss is linked to cognitive decline)'],ent:['—'],neuro:['Cognitive assessment; MRI; NPH: tap test, shunt if responsive'],phys:['B12, thyroid, medication review (anticholinergics, sedatives)'],physio:['Supervised exercise, falls prevention']}};
// ---------- helpers: items ----------
/** v85 asked for name and record number on each proforma; the patient record holds them, so they are not asked or stored here. */
export const PF_IDENTIFIERS: readonly string[] = ['name', 'mrn'];
export function pfItems(cx: ProformaId, a: A, w?: Who | 'all'){const out: (Question & { sec: string; si: number })[]=[];(PF[cx]||{sec:[]}).sec.forEach((s,si)=>s.items.forEach(q=>{if(PF_IDENTIFIERS.includes(q.id))return;if(q.show&&!q.show(a))return;if(w&&w!=='all'&&q.who!==w)return;out.push({...q,sec:s.t,si})}));return out}
export function pfAnswered(q: Question, a: A){if(q.side)return a[q.id+'_R']!=null&&a[q.id+'_L']!=null;if(q.grid)return q.grid.every(([k])=>a[q.id+'_'+k]!=null);if(q.bp)return !!(a['obp_sup_s']&&(a['obp_s1_s']||a['obp_s3_s']));if(q.m)return (a[q.id]||[]).length>0;const v=a[q.id];return v!=null&&v!==''}
export function pfIsAbn(q: Question, v: unknown){if(v==null||v==='')return false;const pos=q.pos;if(pos)return Array.isArray(v)?v.some(x=>pos.includes(x)):pos.includes(v as string);if(q.ex&&q.o)return v!==q.o[0];if(q.m)return ((v||[]) as string[]).some(x=>!/^None/.test(x));if(q.o&&YN===q.o)return v==='Yes';return false}

// ---------------------------------------------------------------------------
// Additions for the web app

export interface ProformaState {
  cx: ProformaId;
  a: A;
}

/** v85: a probable proforma condition adds 3 points to its match in the history differential (8 when emergent), a possible one 1. */
export function proformaEvidence(p: ProformaState | undefined): { condition: string; weight: number; why: string }[] {
  if (!p) return [];
  const out: { condition: string; weight: number; why: string }[] = [];
  for (const r of pfScore(p.cx, p.a)) {
    const c = PFC[r.id];
    if (!c?.main) continue;
    if (r.s >= 8) out.push({ condition: c.main, weight: c.u === 'em' ? 8 : 3, why: `Proforma: probable ${c.n.toLowerCase()}` });
    else if (r.s >= 4) out.push({ condition: c.main, weight: 1, why: `Proforma: possible ${c.n.toLowerCase()}` });
  }
  return out;
}

/** The next question still to answer, for the one-question-at-a-time mode. */
export function pfNext(cx: ProformaId, a: A, w?: Who | 'all', skip: Record<string, boolean> = {}) {
  return pfItems(cx, a, w).find((q) => !skip[q.id] && !pfAnswered(q, a)) ?? null;
}

export function pfProgress(cx: ProformaId, a: A, w?: Who | 'all') {
  const items = pfItems(cx, a, w);
  return { done: items.filter((q) => pfAnswered(q, a)).length, of: items.length };
}

/** Which complaint proforma fits the history best. */
export function suggestProforma(h: { course?: string; dur?: string; feel?: string[]; trig?: string[] }): ProformaId | null {
  if (h.course === 'single' || h.dur === 'days') return 'avs';
  if ((h.feel ?? []).includes('unsteady') && (h.course === 'chronic' || h.dur === 'constant')) return 'walk';
  if (h.course === 'recurrent' && (h.trig ?? []).includes('spontaneous')) return 'rsv';
  return null;
}
