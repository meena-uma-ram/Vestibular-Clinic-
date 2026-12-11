/**
 * BPPV canal finder and treatment planner.
 *
 * Ported from Vestibular Clinic Protocol v85 (single-file app). The finder is a
 * constraint matcher: every candidate (canal × side × mechanism) declares, for each
 * positional test, the patterns of findings it allows. A candidate stays in play while
 * every recorded finding fits one of its allowed patterns. The finder also proposes the
 * next field or test that would split the remaining candidates.
 *
 * Sources: Bárány Society ICVD BPPV criteria (von Brevern et al. 2015),
 * AAO-HNS clinical practice guideline for BPPV (Bhattacharyya et al. 2017).
 */

export type Side = 'R' | 'L';
export const OPP: Record<Side, Side> = { R: 'L', L: 'R' };
export const SIDE_NAME: Record<Side, string> = { R: 'right', L: 'left' };

export type DhTestKey = 'dhR' | 'dhL' | 'slR' | 'slL' | 'hang';
export type TestKey = DhTestKey | 'roll' | 'bow';

export type DhDir = 'none' | 'upT' | 'downT' | 'pureDown' | 'horiz';
export type Torsion = 'R' | 'L' | 'unclear';
export type YesNo = 'yes' | 'no';
export type Duration = 'lt60' | 'gt60';
export type RollDir = 'none' | 'geo' | 'apo';
export type Strength = 'R' | 'L' | 'eq';
export type BowDir = 'R' | 'L' | 'none';

export interface DhFinding {
  dir?: DhDir;
  tor?: Torsion;
  lat?: YesNo;
  dur?: Duration;
  /** measured values, informational */
  latencySec?: number;
  durationSec?: number;
}
export interface RollFinding {
  dir?: RollDir;
  str?: Strength;
  dur?: Duration;
}
export interface BowFinding {
  bow?: BowDir;
  lean?: BowDir;
}

export interface PositionalFindings {
  /** tests performed, in the order done */
  performed: TestKey[];
  dhR?: DhFinding;
  dhL?: DhFinding;
  slR?: DhFinding;
  slL?: DhFinding;
  hang?: DhFinding;
  roll?: RollFinding;
  bow?: BowFinding;
  /** vertigo in any position (matters when no nystagmus is seen) */
  vertigo?: YesNo;
}

type FieldName = 'dir' | 'tor' | 'lat' | 'dur' | 'str' | 'bow' | 'lean';
type Entered = Partial<Record<FieldName, string>>;
type Pattern = Partial<Record<FieldName, readonly string[]>>;

export interface TestDef {
  key: TestKey;
  type: 'dh' | 'roll' | 'bow';
  name: string;
  sub: string;
  /** needs neck extension or rotation */
  neckRisk?: boolean;
  /** modified test for limited neck movement */
  modified?: boolean;
}

export const TESTS: readonly TestDef[] = [
  { key: 'dhR', type: 'dh', name: 'Dix-Hallpike RIGHT', sub: 'right ear down', neckRisk: true },
  { key: 'dhL', type: 'dh', name: 'Dix-Hallpike LEFT', sub: 'left ear down', neckRisk: true },
  { key: 'slR', type: 'dh', name: 'Side-lying test RIGHT', sub: 'modified · no neck extension', modified: true },
  { key: 'slL', type: 'dh', name: 'Side-lying test LEFT', sub: 'modified · no neck extension', modified: true },
  { key: 'roll', type: 'roll', name: 'Supine roll / log-roll test', sub: 'right & left · log-roll if neck limited', neckRisk: true },
  { key: 'hang', type: 'dh', name: 'Straight head-hanging / couch tilt', sub: 'anterior canal · couch tilt if neck limited', neckRisk: true },
  { key: 'bow', type: 'bow', name: 'Bow-and-lean test', sub: 'finds the lateral-canal side', neckRisk: true },
];

export const testDef = (k: TestKey): TestDef => {
  const t = TESTS.find((x) => x.key === k);
  if (!t) throw new Error(`Unknown positional test: ${k}`);
  return t;
};

const notNone = (d?: string) => !!d && d !== 'none';

export interface FieldDef {
  field: FieldName;
  label: string;
  options: readonly (readonly [string, string])[];
  /** shown only when this returns true for the test's direction */
  shownWhen?: (dir: string | undefined) => boolean;
}

export const FIELDS: Record<TestDef['type'], readonly FieldDef[]> = {
  dh: [
    {
      field: 'dir',
      label: 'Fast phase',
      options: [
        ['none', 'No nystagmus'],
        ['upT', 'Upbeat + torsional'],
        ['downT', 'Downbeat ± small torsion'],
        ['pureDown', 'Pure downbeat, no torsion'],
        ['horiz', 'Horizontal'],
      ],
    },
    {
      field: 'tor',
      label: 'Upper pole jerked toward',
      options: [
        ['R', "Patient's RIGHT ear"],
        ['L', "Patient's LEFT ear"],
        ['unclear', 'Not seen / unclear'],
      ],
      shownWhen: (d) => d === 'upT' || d === 'downT',
    },
    { field: 'lat', label: 'Latency', options: [['yes', 'Yes, a few seconds'], ['no', 'No, immediate']], shownWhen: notNone },
    { field: 'dur', label: 'Duration', options: [['lt60', 'Under 1 minute'], ['gt60', 'Over 1 minute']], shownWhen: notNone },
  ],
  roll: [
    {
      field: 'dir',
      label: 'Nystagmus',
      options: [
        ['none', 'None either side'],
        ['geo', 'Geotropic both sides (toward floor)'],
        ['apo', 'Apogeotropic both sides (toward ceiling)'],
      ],
    },
    {
      field: 'str',
      label: 'Stronger with the turn to the',
      options: [['R', 'RIGHT'], ['L', 'LEFT'], ['eq', 'About equal']],
      shownWhen: (d) => d === 'geo' || d === 'apo',
    },
    {
      field: 'dur',
      label: 'Duration',
      options: [['lt60', 'Under 1 minute'], ['gt60', 'Over 1 minute']],
      shownWhen: (d) => d === 'geo' || d === 'apo',
    },
  ],
  bow: [
    { field: 'bow', label: 'Head BOWED: fast phase toward', options: [['R', 'Right'], ['L', 'Left'], ['none', 'No nystagmus']] },
    { field: 'lean', label: 'Head LEANED back: fast phase toward', options: [['R', 'Right'], ['L', 'Left'], ['none', 'No nystagmus']] },
  ],
};

export const fieldsOf = (k: TestKey) => FIELDS[testDef(k).type];

export const visibleFields = (f: PositionalFindings, k: TestKey) => {
  const dir = (f[k] as Entered | undefined)?.dir;
  return fieldsOf(k).filter((fd) => !fd.shownWhen || fd.shownWhen(dir));
};

const isDH = (k: TestKey) => k === 'dhR' || k === 'dhL' || k === 'slR' || k === 'slL';

export type Canal = 'pc' | 'lc' | 'ac' | 'central' | 'none';

export interface Candidate {
  id: string;
  canal: Canal;
  side: Side | '?' | '';
  mech: string;
  label: string;
  code: string;
  status: 'Established' | 'Emerging' | 'Recognised variant' | 'Find the side' | 'Caution' | 'Red flag';
  keyFeatures: string[];
  /** needs referral instead of repositioning */
  refer?: boolean;
  caution?: boolean;
  /** allowed values of "vertigo in any position" */
  vert?: YesNo[];
  need?: (f: PositionalFindings) => boolean;
  /** allowed patterns for each test; undefined = any finding is compatible */
  exp: (k: TestKey) => readonly Pattern[] | undefined;
}

const NONE: Pattern = { dir: ['none'] };
const BOWNONE: readonly Pattern[] = [{ bow: ['none'], lean: ['none'] }];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const dirsOf = (f: PositionalFindings) =>
  f.performed.map((k) => (f[k] as Entered | undefined)?.dir).filter((d): d is string => !!d);

function buildCandidates(): Candidate[] {
  const C: Candidate[] = [];
  (['R', 'L'] as const).forEach((s) => {
    const n = SIDE_NAME[s];
    const o = OPP[s];
    (['ca', 'cu'] as const).forEach((m) => {
      const P: Pattern = { dir: ['upT'], tor: [s, 'unclear'], lat: m === 'ca' ? ['yes'] : ['no'], dur: m === 'ca' ? ['lt60'] : ['gt60'] };
      const weak: Pattern = { dir: ['upT'], tor: [s, 'unclear'] };
      C.push({
        id: `pc${m}${s}`,
        canal: 'pc',
        side: s,
        mech: m,
        label: `${cap(n)} posterior canal · ${m === 'ca' ? 'canalolithiasis' : 'cupulolithiasis'}`,
        code: `pc-BPPV${m === 'cu' ? '-cu' : ''} (${s})`,
        status: m === 'ca' ? 'Established' : 'Emerging',
        keyFeatures: [
          `Upbeat + torsional with the ${n} ear down`,
          `Upper pole toward the ${n} ear`,
          m === 'ca' ? 'Latency, fades within 1 minute' : 'Starts at once, lasts over 1 minute',
        ],
        exp: (k) => (isDH(k) ? (k.endsWith(s) ? [P] : [NONE, weak]) : k === 'roll' ? [NONE] : k === 'hang' ? [NONE, weak] : k === 'bow' ? BOWNONE : undefined),
      });
    });
    C.push({
      id: `ac${s}`,
      canal: 'ac',
      side: s,
      mech: 'ca',
      label: `${cap(n)} anterior canal · canalolithiasis`,
      code: `ac-BPPV (${s})`,
      status: 'Emerging',
      caution: true,
      keyFeatures: ['Downbeat with a small torsion', `Torsion toward the ${n} ear (often unclear)`, 'Latency, fades within 1 minute'],
      exp: (k) => {
        const P: Pattern = { dir: ['downT'], tor: [s, 'unclear'], lat: ['yes'], dur: ['lt60'] };
        return isDH(k) ? [P, NONE] : k === 'hang' ? [P] : k === 'roll' ? [NONE] : k === 'bow' ? BOWNONE : undefined;
      },
    });
    C.push({
      id: `lcg${s}`,
      canal: 'lc',
      side: s,
      mech: 'geo',
      label: `${cap(n)} lateral canal · geotropic (canalolithiasis)`,
      code: `lc-BPPV-ca (${s})`,
      status: 'Established',
      keyFeatures: ['Geotropic with the head turned either way', `Stronger with the turn to the ${n}`, 'Affected = STRONGER side'],
      exp: (k) =>
        isDH(k) || k === 'hang'
          ? [NONE, { dir: ['horiz'] }]
          : k === 'roll'
            ? [{ dir: ['geo'], str: [s], dur: ['lt60'] }]
            : k === 'bow'
              ? [{ bow: [s, 'none'], lean: [o, 'none'] }]
              : undefined,
    });
    (['cu', 'ca'] as const).forEach((m) =>
      C.push({
        id: `lca${m}${s}`,
        canal: 'lc',
        side: s,
        mech: 'apo' + m,
        label: `${cap(n)} lateral canal · apogeotropic (${m === 'cu' ? 'cupulolithiasis' : 'anterior-arm debris'})`,
        code: m === 'cu' ? `lc-BPPV-cu (${s})` : `lc-BPPV-ca apogeotropic (${s})`,
        status: m === 'cu' ? 'Established' : 'Recognised variant',
        keyFeatures: [
          'Apogeotropic with the head turned either way',
          `WEAKER with the turn to the ${n}: affected = weaker side`,
          m === 'cu' ? 'Lasts over 1 minute' : 'Fades within 1 minute',
        ],
        exp: (k) =>
          isDH(k) || k === 'hang'
            ? [NONE, { dir: ['horiz'] }]
            : k === 'roll'
              ? [{ dir: ['apo'], str: [o], dur: [m === 'cu' ? 'gt60' : 'lt60'] }]
              : k === 'bow'
                ? [{ bow: [o, 'none'], lean: [s, 'none'] }]
                : undefined,
      }),
    );
  });
  C.push({
    id: 'lcgq',
    canal: 'lc',
    side: '?',
    mech: 'geo',
    label: 'Lateral canal · geotropic, side undetermined',
    code: 'lc-BPPV-ca (?)',
    status: 'Find the side',
    keyFeatures: ['Both turns look equally strong', 'Use bow-and-lean, the head-centred supine nystagmus, and the history'],
    exp: (k) => (isDH(k) || k === 'hang' ? [NONE, { dir: ['horiz'] }] : k === 'roll' ? [{ dir: ['geo'], str: ['eq'] }] : undefined),
  });
  C.push({
    id: 'lcaq',
    canal: 'lc',
    side: '?',
    mech: 'apo',
    label: 'Lateral canal · apogeotropic, side undetermined',
    code: 'lc-BPPV (?)',
    status: 'Find the side',
    keyFeatures: ['Both turns look equally strong', 'Use bow-and-lean to decide'],
    exp: (k) => (isDH(k) || k === 'hang' ? [NONE, { dir: ['horiz'] }] : k === 'roll' ? [{ dir: ['apo'], str: ['eq'] }] : undefined),
  });
  C.push({
    id: 'acp',
    canal: 'ac',
    side: '?',
    mech: 'cu',
    refer: true,
    label: 'Persistent downbeat: anterior cupulolithiasis or central',
    code: 'ac-BPPV-cu? / central?',
    status: 'Caution',
    keyFeatures: ['Downbeat that starts at once and does not fade', 'A central (cerebellar) cause must be excluded first'],
    need: (f) => !dirsOf(f).length || dirsOf(f).includes('downT'),
    exp: (k) => (isDH(k) || k === 'hang' ? [{ dir: ['downT'], lat: ['no'], dur: ['gt60'] }, NONE] : undefined),
  });
  C.push({
    id: 'central',
    canal: 'central',
    side: '',
    mech: '',
    refer: true,
    label: 'Possible central positional nystagmus',
    code: 'Refer',
    status: 'Red flag',
    keyFeatures: ['Pure vertical downbeat, no torsion', 'Does not fit a single canal'],
    need: (f) => !dirsOf(f).length || dirsOf(f).includes('pureDown'),
    exp: () => undefined,
  });
  C.push({
    id: 'poss',
    canal: 'none',
    side: '',
    mech: '',
    label: 'Possible BPPV (no visible nystagmus)',
    code: 'Possible BPPV',
    status: 'Emerging',
    vert: ['yes'],
    keyFeatures: ['Positional vertigo, but no nystagmus seen', 'Naked-eye testing misses mild nystagmus'],
    need: (f) => f.performed.length > 0,
    exp: (k) => (k === 'bow' ? BOWNONE : [NONE]),
  });
  C.push({
    id: 'prob',
    canal: 'none',
    side: '',
    mech: '',
    label: 'Probable BPPV, resolved (if history typical)',
    code: 'Probable BPPV',
    status: 'Emerging',
    vert: ['no'],
    keyFeatures: ['No vertigo or nystagmus today', 'If the history was not typical, look for other causes'],
    need: (f) => f.performed.length > 0,
    exp: (k) => (k === 'bow' ? BOWNONE : [NONE]),
  });
  return C;
}

export const CANDIDATES: readonly Candidate[] = buildCandidates();
export const candidateById = (id: string) => CANDIDATES.find((c) => c.id === id);

function entered(f: PositionalFindings, k: TestKey): Entered {
  const t = (f[k] ?? {}) as Entered;
  const o: Entered = {};
  for (const fd of fieldsOf(k)) {
    const v = t[fd.field];
    if (v != null) o[fd.field] = v;
  }
  return o;
}

const compatible = (e: Entered, ps: readonly Pattern[] | undefined) =>
  !ps || ps.some((p) => Object.entries(e).every(([field, v]) => !p[field as FieldName] || p[field as FieldName]!.includes(v as string)));

export function matches(c: Candidate, f: PositionalFindings): boolean {
  if (c.need && !c.need(f)) return false;
  if (c.vert && f.vertigo && !c.vert.includes(f.vertigo)) return false;
  return f.performed.every((k) => compatible(entered(f, k), c.exp(k)));
}

export const remaining = (f: PositionalFindings) => CANDIDATES.filter((c) => matches(c, f));

function withValue(f: PositionalFindings, k: TestKey | 'vertigo', field: FieldName | null, v: string): PositionalFindings {
  const n: PositionalFindings = structuredClone(f);
  if (k === 'vertigo') {
    n.vertigo = v as YesNo;
    return n;
  }
  if (!n.performed.includes(k)) n.performed.push(k);
  const t = { ...((n[k] ?? {}) as Entered), [field as FieldName]: v };
  (n as unknown as Record<string, unknown>)[k] = t;
  return n;
}

export type NextStep = { kind: 'field'; test: TestKey; field: FieldName } | { kind: 'test'; test: TestKey } | { kind: 'vertigo' };

export interface FinderOptions {
  /** neck precautions: prefer side-lying tests to Dix-Hallpike */
  neck?: boolean;
}

/** The single most useful next thing to record, or null if nothing would narrow the list. */
export function nextStep(f: PositionalFindings, opts: FinderOptions = {}): NextStep | null {
  const rem = remaining(f);
  const N = rem.length;
  if (N <= 1) return null;
  for (const t of TESTS) {
    if (!f.performed.includes(t.key)) continue;
    for (const fd of visibleFields(f, t.key)) {
      if ((f[t.key] as Entered | undefined)?.[fd.field] != null) continue;
      const counts = fd.options.map(([v]) => remaining(withValue(f, t.key, fd.field, v)).length);
      if (counts.some((n) => n > 0 && n < N)) return { kind: 'field', test: t.key, field: fd.field };
    }
  }
  const order: TestKey[] = opts.neck ? ['slR', 'slL', 'roll', 'hang', 'bow'] : ['dhR', 'dhL', 'roll', 'hang', 'bow', 'slR', 'slL'];
  const pool = rem.some((c) => c.canal !== 'none') ? rem.filter((c) => c.canal !== 'none') : rem;
  const PN = pool.length;
  for (const k of order) {
    if (f.performed.includes(k)) continue;
    const first = fieldsOf(k)[0]!;
    const after = first.options.map(([v]) => remaining(withValue(f, k, first.field, v)));
    // useful if it splits the canal candidates, or if a result could rule them in or out
    // (v85 only checked the first: a negative head-hanging test was never proposed to exclude anterior canal)
    const splitsPool = after.map((r) => r.filter((x) => pool.includes(x)).length).some((n) => n > 0 && n < PN);
    const splitsAll = after.map((r) => r.length).some((n) => n > 0 && n < N);
    if (splitsPool || splitsAll) return { kind: 'test', test: k };
  }
  if (f.vertigo == null && rem.some((c) => c.vert)) {
    const counts = (['yes', 'no'] as const).map((v) => remaining(withValue(f, 'vertigo', null, v)).length);
    if (counts.some((n) => n > 0 && n < N)) return { kind: 'vertigo' };
  }
  return null;
}

/** Findings that fit more than one canal at once (multi-canal BPPV). Returns one candidate group per canal. */
export function multiCanal(f: PositionalFindings): Candidate[][] | null {
  const get = (k: TestKey) => (f[k] ?? {}) as Entered;
  const pcK = f.performed.filter((k) => isDH(k) && ['upT', 'none'].includes(get(k).dir ?? ''));
  const acK = f.performed.filter((k) => (isDH(k) || k === 'hang') && get(k).dir === 'downT');
  const lcK = f.performed.filter((k) => k === 'roll' || k === 'bow');
  const sub = (keys: TestKey[]): PositionalFindings => ({ ...structuredClone(f), performed: keys });
  const out: Candidate[][] = [];
  if (pcK.some((k) => get(k).dir === 'upT')) {
    const both = CANDIDATES.filter((c) => c.canal === 'pc' && matches(c, sub(pcK)));
    if (both.length) out.push(both);
    else {
      // no single posterior canal explains every Dix-Hallpike: each positive test may be its
      // own side (bilateral posterior canal BPPV, typical after head injury)
      const seen = new Set<string>();
      for (const k of pcK.filter((x) => get(x).dir === 'upT')) {
        const g = CANDIDATES.filter((c) => c.canal === 'pc' && matches(c, sub([k])));
        if (g.length && !seen.has(g[0]!.id)) {
          seen.add(g[0]!.id);
          out.push(g);
        }
      }
    }
  }
  if (f.performed.includes('roll') && ['geo', 'apo'].includes(get('roll').dir ?? ''))
    out.push(CANDIDATES.filter((c) => c.canal === 'lc' && matches(c, sub(lcK))));
  if (acK.length) out.push(CANDIDATES.filter((c) => c.canal === 'ac' && c.id !== 'acp' && matches(c, sub(acK))));
  const groups = out.filter((g) => g.length);
  return groups.length >= 2 ? groups : null;
}

export interface FinderResult {
  remaining: Candidate[];
  /** the diagnosis when the findings single one out, or one per canal for multi-canal BPPV */
  working: Candidate[];
  multiCanal: boolean;
  /** recorded findings fit no single candidate and no multi-canal combination */
  unexplained: boolean;
  next: NextStep | null;
}

export function findCanal(f: PositionalFindings, opts: FinderOptions = {}, chosenId?: string): FinderResult {
  const rem = remaining(f);
  if (!f.performed.length) return { remaining: rem, working: [], multiCanal: false, unexplained: false, next: nextStep(f, opts) };
  if (rem.length === 1) return { remaining: rem, working: rem, multiCanal: false, unexplained: false, next: null };
  if (rem.length === 0) {
    const m = multiCanal(f);
    return { remaining: rem, working: m ? m.map((g) => g[0]!) : [], multiCanal: !!m, unexplained: !m, next: null };
  }
  const chosen = rem.find((c) => c.id === chosenId);
  return { remaining: rem, working: chosen ? [chosen] : [], multiCanal: false, unexplained: false, next: nextStep(f, opts) };
}

/* ---------------------------------------------------------------- treatment planner */

export type Precaution =
  | 'neck'
  | 'neckInj'
  | 'vasc'
  | 'cardiac'
  | 'back'
  | 'mobility'
  | 'osteo'
  | 'eye'
  | 'preg'
  | 'anx'
  | 'trauma'
  | 'recur'
  | 'csh';

export const PRECAUTIONS: readonly (readonly [Precaution, string])[] = [
  ['neck', 'Neck pain, cervical spondylosis or limited neck movement'],
  ['neckInj', 'Recent neck injury / whiplash, neck surgery, RA or atlanto-axial instability'],
  ['vasc', 'Carotid / vertebral artery disease, previous stroke or TIA'],
  ['cardiac', 'Severe heart disease or uncontrolled blood pressure'],
  ['back', 'Low-back or hip problems, recent back surgery'],
  ['mobility', 'Limited mobility, frailty, obesity or walking aid'],
  ['osteo', 'Osteoporosis / high fall risk'],
  ['eye', 'Recent eye surgery (e.g. retinal detachment)'],
  ['preg', 'Pregnancy'],
  ['anx', 'Severe anxiety, nausea or vomiting'],
  ['trauma', 'Started after a head injury'],
  ['recur', 'Recurrent BPPV'],
  ['csh', 'Carotid sinus hypersensitivity'],
];

export interface PatientFactors {
  precautions: Precaution[];
  age?: number;
  /** recurrent falls / unable to rise from the floor */
  severeFalls?: boolean;
}

export interface Flags {
  P: Set<Precaution>;
  neck: boolean;
  mob: boolean;
  preg: boolean;
  anx: boolean;
  age?: number;
}

export function flagsOf(pf: PatientFactors): Flags {
  const P = new Set(pf.precautions);
  const age = pf.age;
  return {
    P,
    neck: P.has('neck') || P.has('neckInj') || P.has('vasc') || P.has('csh'),
    mob: P.has('mobility') || P.has('back') || P.has('osteo') || (age != null && age >= 80) || !!pf.severeFalls,
    preg: P.has('preg'),
    anx: P.has('anx'),
    age,
  };
}

export type ManeuverKey =
  | 'epley'
  | 'semont'
  | 'mepley'
  | 'selfEpley'
  | 'selfSemont'
  | 'gufoniGeo'
  | 'appGuf'
  | 'casani'
  | 'bbq'
  | 'fpp'
  | 'yacovino'
  | 'myac'
  | 'brandt'
  | 'bowlean';

export const MANEUVERS: Record<ManeuverKey, { name: string; sided: boolean }> = {
  epley: { name: 'Epley maneuver', sided: true },
  semont: { name: 'Semont maneuver', sided: true },
  mepley: { name: 'Modified Epley (tilted couch)', sided: true },
  selfEpley: { name: 'Self-Epley (home)', sided: true },
  selfSemont: { name: 'Self-Semont (home)', sided: true },
  gufoniGeo: { name: 'Gufoni maneuver (geotropic)', sided: true },
  appGuf: { name: 'Appiani → Gufoni sequence', sided: true },
  casani: { name: 'Casani maneuver', sided: true },
  bbq: { name: 'Barbecue (Lempert) roll', sided: true },
  fpp: { name: 'Forced prolonged positioning', sided: true },
  yacovino: { name: 'Yacovino (deep head-hanging)', sided: false },
  myac: { name: 'Modified Yacovino (tilted couch)', sided: false },
  brandt: { name: 'Brandt-Daroff exercises (home)', sided: false },
  bowlean: { name: 'Bow-and-lean test', sided: false },
};

export interface ManeuverChoice {
  key: ManeuverKey;
  name: string;
  side: Side | null;
  why: string;
  /** needs modified equipment (tilting couch) */
  modified?: boolean;
}

export interface TreatmentPlan {
  primary: ManeuverChoice | null;
  alternatives: ManeuverChoice[];
  avoid: { what: string; why: string }[];
  modifications: string[];
  notes: string[];
  refer: boolean;
}

export function planFor(c: Candidate, pf: PatientFactors): TreatmentPlan {
  const F = flagsOf(pf);
  const P = F.P;
  const s = c.side === 'R' || c.side === 'L' ? c.side : null;
  const o: TreatmentPlan = { primary: null, alternatives: [], avoid: [], modifications: [], notes: [], refer: false };
  const add = (key: ManeuverKey, why: string, modified?: boolean): ManeuverChoice => ({
    key,
    name: MANEUVERS[key].name,
    side: MANEUVERS[key].sided ? s : null,
    why,
    ...(modified ? { modified } : {}),
  });

  if (c.refer) {
    o.refer = true;
    o.notes.push('Do not treat as BPPV today. Refer to ENT / neurology; same day if there are neurological signs.');
    return o;
  }
  if (c.canal === 'none') {
    o.notes.push('Repeat the positional tests while symptoms are active, recorded on video.', 'Consider referral for video-goggle testing.', 'Review in 1–4 weeks.');
    o.alternatives.push(add('brandt', 'Optional home habituation if positional dizziness persists; less effective than a repositioning maneuver.'));
    return o;
  }
  if (c.side === '?') {
    o.notes.push(
      'Find the affected side before treating: repeat the roll / log-roll test on video, watch the head-centred supine nystagmus, do the bow-and-lean test, and use the history (which side is worse rolling over).',
    );
    o.alternatives.push(add('bowlean', 'Helps decide the side'));
    return o;
  }
  if (c.canal === 'pc') {
    if (c.mech === 'cu') {
      o.primary = F.mob
        ? F.neck
          ? add('mepley', "No neck extension and log-rolled by an assistant: Semont's brisk swing is hard with these mobility limits.", true)
          : add('epley', 'Controlled, slower movements suit the mobility limits; repeat as needed.')
        : add('semont', 'The brisk deceleration may free debris stuck to the cupula. No neck extension needed.');
      if (o.primary.key !== 'semont') o.alternatives.push(add('semont', 'If tolerated: the fast swing helps with cupulolithiasis.'));
      o.notes.push('Cupulolithiasis may convert to canalolithiasis: retest and repeat.');
    } else if (F.neck && F.mob) {
      o.primary = add('mepley', 'Couch tilt replaces neck extension, and an assistant log-rolls the patient: suits both neck and mobility limits.', true);
      o.alternatives.push(add('semont', 'Only if the patient can manage a quick side-to-side swing.'));
      o.avoid.push({ what: 'Standard Epley', why: 'Needs about 20° neck extension plus 90° head turns.' });
    } else if (F.neck) {
      o.primary = add('semont', 'No neck extension: the head is turned only 45° and held still while the body moves.');
      o.alternatives.push(add('mepley', 'If a tilting couch is available.', true));
      o.avoid.push({ what: 'Standard Epley / self-Epley', why: 'Need neck extension over the end of the couch or a pillow.' });
    } else if (F.mob) {
      o.primary = add('epley', 'Slow, controlled transfers with an assistant suit limited mobility.');
      o.alternatives.push(add('mepley', 'If transfers are hard, a tilting couch reduces lifting.', true));
      o.avoid.push({ what: 'Semont (use with care)', why: 'The quick 180° swing is demanding with back, hip or mobility problems.' });
    } else {
      o.primary = add('epley', 'First-line canalith repositioning (AAO-HNS).');
      o.alternatives.push(add('semont', 'Equally effective alternative.'));
    }
    if (P.has('recur'))
      o.alternatives.push(
        F.neck ? add('selfSemont', 'Teach the Self-Semont for future recurrences (no neck extension).') : add('selfEpley', 'Teach for future recurrences.'),
      );
  }
  if (c.canal === 'lc' && c.mech === 'geo') {
    if (F.neck && (F.mob || F.preg)) {
      o.primary = add('fpp', 'No head movement at all: lie on the healthy side for several hours / overnight.');
      o.alternatives.push(add('gufoniGeo', 'Only with a small, pain-free head turn.'));
      o.avoid.push({ what: 'BBQ roll', why: 'Face-down position is difficult or unsafe here.' });
    } else if (F.mob || F.preg) {
      o.primary = add('gufoniGeo', 'Two quick positions on the side, no face-down position.');
      o.alternatives.push(add('fpp', 'Home add-on: lie on the healthy side overnight.'));
      o.avoid.push({ what: 'BBQ roll', why: F.preg ? 'Avoid the face-down position in pregnancy.' : 'Rolling face-down is difficult with these limits.' });
    } else if (F.neck) {
      o.primary = add('bbq', 'Body and head roll together as one unit: no neck twisting.');
      o.alternatives.push(add('fpp', 'Gentlest option, no movement.'));
      o.avoid.push({ what: 'Gufoni (use with care)', why: 'Needs a quick 45° head turn while lying on the side.' });
    } else {
      o.primary = add(
        'gufoniGeo',
        'Geotropic canalolithiasis: head 45° toward the affected side, one fast drop onto the HEALTHY side (60 s), then turn the nose down (60 s).',
      );
      o.alternatives.push(add('bbq', 'Alternative: roll in 90° steps toward the healthy side.'), add('fpp', 'Home add-on.'));
    }
  }
  if (c.canal === 'lc' && c.mech.startsWith('apo')) {
    o.primary = add('appGuf', 'Apogeotropic: Appiani (AFFECTED side, nose UP) to turn it geotropic, then Gufoni (HEALTHY side, nose DOWN).');
    o.alternatives.push(add('casani', 'Alternative: affected side, then nose DOWN (Casani).'));
    if (F.neck) o.modifications.push('Turn the head only as far as is comfortable (support it with your hands); avoid vigorous head-shaking.');
    if (F.mob) o.modifications.push('The assistant controls the drop onto the side; use a wide couch.');
    o.notes.push('Retest with the roll / log-roll test: if it has become geotropic, treat with the Gufoni (geotropic) and update the findings.');
  }
  if (c.canal === 'ac') {
    if (F.neck) {
      o.primary = add('myac', 'Head-down couch tilt replaces the ≥ 30° neck extension.', true);
      o.avoid.push({ what: 'Standard Yacovino', why: 'Needs the head to hang at least 30° below horizontal.' });
      o.notes.push('If no tilting couch is available, refer to a centre with a mechanical repositioning chair.');
    } else {
      o.primary = add('yacovino', 'Does not need the side; sitting up straight from the hang may reduce slipping into the posterior canal.');
      o.alternatives.push(add('myac', 'If neck extension is uncomfortable.', true));
    }
  }
  if (P.has('vasc')) o.modifications.push('Medical clearance first; avoid combined neck extension and rotation.');
  if (P.has('cardiac')) o.modifications.push('Medical clearance first; move slowly and watch for symptoms.');
  if (P.has('eye')) o.modifications.push('Check with the eye surgeon before head-down positions.');
  if (F.preg) o.modifications.push('Keep time flat on the back short; avoid the face-down position; side positions are best tolerated.');
  if (F.anx)
    o.modifications.push('Explain each step, go slower, keep a bowl ready; the doctor may prescribe an anti-sickness tablet 30–60 min before.');
  if (F.mob || (F.age != null && F.age >= 75))
    o.modifications.push('Use an assistant and a wide couch, move the body as one unit, and let the patient sit for a few minutes before standing.');
  if (P.has('trauma'))
    o.modifications.push('After head injury BPPV may need several sessions and can be bilateral or multi-canal: retest every side.');
  if (P.has('recur')) o.modifications.push('Recurrent BPPV: teach the home maneuver and when to return; ask the doctor about checking vitamin D.');
  o.notes.push(
    'Retest after a short rest with the same (or modified) test.',
    'If still positive and tolerated, repeat the maneuver; repeating it in the same session is common practice.',
    'No post-maneuver posture restrictions (AAO-HNS).',
    'Repositioning is the first-line treatment; vestibular rehabilitation is an add-on, not a replacement (AAO-HNS 2017).',
  );
  return o;
}
