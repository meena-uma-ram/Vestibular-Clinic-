// Visit report (simple / detailed / full) and plain-language patient letter.
// Ported from v85 clinReport2() and ptLetter2(). The engine returns a structured document
// (plain strings only, no HTML), so the browser can render it safely, print it to PDF and copy
// it as text, and so it can be tested.
import { MANEUVERS, PRECAUTIONS, type ManeuverKey } from './bppv.ts';
import { SYNDROMES, labelOf, type HistoryField } from './history.ts';
import { carePlan, EXERCISES, URGENCY, type PlanInput } from './plan.ts';
import type { VisitEvaluation } from './visit.ts';
import * as _pf from './proforma.ts';

export type ReportLevel = 'simple' | 'detailed' | 'full';
export type ReportKind = 'clinical' | 'letter';

export type Block =
  | { k: 'p'; text: string; strong?: string }
  | { k: 'list'; items: string[]; ordered?: boolean; abnormal?: boolean }
  | { k: 'kv'; rows: [string, string][] }
  | { k: 'table'; head: string[]; rows: string[][] }
  | { k: 'alert'; text: string }
  | { k: 'note'; text: string }
  | { k: 'h'; text: string };

export interface ReportSection {
  title: string;
  blocks: Block[];
}

export interface ReportDoc {
  kind: ReportKind;
  level: ReportLevel;
  org: string;
  orgLine: string;
  title: string;
  date: string;
  /** patient and visit details shown under the heading */
  meta: [string, string][];
  /** summary box at the top (clinical report) */
  summary: Block[];
  urgent: boolean;
  sections: ReportSection[];
  signature: { name: string; line: string; date: string; signed: boolean };
  footer: string;
}

export interface ReportContext {
  clinic: { name: string; address?: string; phone?: string };
  clinician: { name: string; qualification?: string; regNo?: string };
  patient: { name: string; dob?: string; mrn?: string; sex?: string };
  visitDate: string;
  signed: boolean;
  /** referrer and copy-to, for the letter */
  referrer?: string;
}

export interface ReportInput extends PlanInput {
  complaint?: string;
  notes?: string;
  vog?: { test: string; present: boolean; horizontal: 'R' | 'L' | null; vertical: 'up' | 'down' | null; peakSpv: number }[];
}

const SIDE = { R: 'right', L: 'left' } as const;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ageOf = (dob: string | undefined, on: string) => {
  if (!dob) return undefined;
  const b = new Date(dob);
  const d = new Date(on);
  let a = d.getFullYear() - b.getFullYear();
  if (d.getMonth() < b.getMonth() || (d.getMonth() === b.getMonth() && d.getDate() < b.getDate())) a--;
  return a;
};
const labels = (f: HistoryField, v: unknown) => {
  const ids = (Array.isArray(v) ? v : v ? [v] : []).filter((x) => x !== 'none' && x !== 'unsure' && x !== 'na') as string[];
  return ids.map((id) => labelOf(f, id)).join('; ');
};
const kv = (rows: [string, string | undefined | false][]): Block | null => {
  const r = rows.filter((x): x is [string, string] => !!x[1]);
  return r.length ? { k: 'kv', rows: r } : null;
};
const sec = (title: string, ...blocks: (Block | null | false | undefined)[]): ReportSection | null => {
  const b = blocks.filter((x): x is Block => !!x);
  return b.length ? { title, blocks: b } : null;
};

const SAFETY_NET =
  'Safety-netting: seek urgent medical help for sudden severe headache, double vision, slurred speech, facial or limb weakness or numbness, inability to walk, fainting or chest pain.';

/** Impression lines, most important first. */
function impression(p: ReportInput, ev: VisitEvaluation): string[] {
  const L: string[] = [];
  for (const w of ev.bppv.working) L.push(w.refer ? `${w.label}: positional findings need medical review` : `${w.label} on positional testing`);
  if (ev.hints && ev.hints.result.kind === 'central') L.push(`HINTS+ central pattern (${ev.hints.result.central.map((c) => c[0]).join(', ')})`);
  if (ev.hints && ev.hints.result.kind === 'peripheral') L.push(`HINTS+ peripheral pattern${ev.hints.result.side ? ` (abnormal head impulse to the ${SIDE[ev.hints.result.side]})` : ''}`);
  for (const f of ev.tests.findings) if (f.level === 'bad' || f.level === 'warn') L.push(f.text.replace(/\.$/, ''));
  const d = ev.history.differential.filter((c) => c.score >= 6).slice(0, 3);
  for (const c of d) L.push(`${c.name}: ${c.band} on history and findings`);
  const dhi = p.tests.fn?.dhi;
  if (dhi != null) L.push(`Self-reported handicap: DHI ${dhi}/100 (${dhi >= 54 ? 'severe' : dhi >= 36 ? 'moderate' : dhi >= 16 ? 'mild' : 'minimal'})`);
  return [...new Set(L)];
}

export function buildReport(p: ReportInput, ev: VisitEvaluation, ctx: ReportContext, level: ReportLevel = 'detailed'): ReportDoc {
  const simple = level === 'simple';
  const full = level === 'full';
  const cp = carePlan(p, ev);
  const h = p.history;
  const age = p.age ?? ageOf(ctx.patient.dob, ctx.visitDate);
  const urgentRefs = cp.referrals.filter((r) => r.urgency === 3);
  const imp = impression(p, ev);
  const nextSteps = cp.recommendations
    .filter((r) => r.group !== 'Follow-up' && !r.id.startsWith('bppv-dx'))
    .slice(0, 4)
    .map((r) => r.text.split(/\.\s|;\s/)[0]!.replace(/\.$/, ''));

  const summary: Block[] = [];
  if (urgentRefs.length) summary.push({ k: 'alert', text: `URGENT: ${urgentRefs.map((r) => `${r.to} (${r.why.slice(0, 2).join('; ')})`).join(' · ')}` });
  summary.push({ k: 'p', strong: 'Impression', text: '' });
  summary.push({ k: 'list', items: (imp.length ? imp : ['No abnormality recorded on the tests performed so far']).slice(0, simple ? 4 : 6) });
  if (!simple && nextSteps.length) {
    summary.push({ k: 'p', strong: 'Next steps', text: '' });
    summary.push({ k: 'list', items: nextSteps, ordered: true });
  }

  const falls = ev.tests.fallRisk || h.falls === 'multiple';
  const prec = PRECAUTIONS.filter(([id]) => p.precautions.includes(id)).map((x) => x[1]);
  const safety = sec(
    'Safety alerts',
    kv([
      ['Falls risk', falls ? 'Yes' : 'Not identified'],
      ['Red flags', [...p.redFlags, ...(h.neuro ?? []).filter((x) => x !== 'none').map((x) => labelOf('neuro', x))].join('; ') || 'None recorded'],
      ['Precautions', prec.join('; ') || undefined],
      ['Alerts', ev.alerts.join(' ') || undefined],
    ]),
  );

  const syn = ev.history.syndrome;
  const history = sec(
    'History',
    kv([
      ['Presenting complaint', p.complaint ? `“${p.complaint}”` : undefined],
      ['Symptom type', labels('feel', h.feel)],
      ['Syndrome', syn === 'red' ? 'Neurological red flags' : syn && syn !== 'episodic' ? SYNDROMES[syn].name : syn === 'episodic' ? 'Episodic vestibular syndrome' : undefined],
      ['Onset', labels('onset', h.onset)],
      ['Pattern', labels('course', h.course)],
      ['Episode length', labels('dur', h.dur)],
      ['How often', labels('freq', h.freq)],
      ['Triggers', labels('trig', h.trig)],
      ['Ear symptoms', labels('ear', h.ear)],
      ['Neurological', labels('neuro', h.neuro)],
      ['Migraine features', labels('mig', h.mig)],
    ]),
    full && { k: 'h', text: 'Background' },
    full &&
      kv([
        ['Medical history', labels('med', h.med)],
        ['Medicines', labels('meds', h.meds)],
        ['Falls', labels('falls', h.falls)],
        ['Walking aid', labels('aid', h.aid)],
        ['Effect on daily life', labels('fun', h.fun)],
      ]),
  );

  // results
  const abnormal = ev.tests.findings.filter((f) => f.level === 'bad' || f.level === 'warn').map((f) => f.text);
  const results: (Block | null | false)[] = [];
  if (simple) {
    results.push(abnormal.length ? { k: 'list', items: abnormal, abnormal: true } : { k: 'p', text: 'All recorded results were within the reference range.' });
    results.push({ k: 'note', text: 'Only results outside the reference range are listed. Full results are in the detailed report.' });
  } else {
    if (ev.hints && ev.hints.result.kind !== 'notStarted') {
      results.push({ k: 'h', text: 'Bedside acute dizziness exam (HINTS+)' });
      results.push({
        k: 'p',
        text: `${ev.hints.result.kind === 'central' ? 'Central pattern' : ev.hints.result.kind === 'peripheral' ? 'Peripheral pattern' : 'Incomplete'}${ev.hints.result.central.length ? `: ${ev.hints.result.central.map((c) => c[0]).join(', ')}` : ''}.`,
      });
    }
    if (p.positional.performed.length) {
      results.push({ k: 'h', text: 'Positional tests' });
      results.push({
        k: 'p',
        text: ev.bppv.working.length ? `Consistent with ${ev.bppv.working.map((w) => w.label).join('; ')}.` : 'No positional nystagmus pattern identified on the tests performed.',
      });
    }
    const audio = (['R', 'L'] as const)
      .map((e) => {
        const s = ev.tests.derived.audiogram[e];
        return s?.pta4 != null ? [SIDE[e], `${s.pta4} dB HL`, s.deg ?? '', s.type ?? '', s.abg != null ? `${s.abg} dB` : ''] : null;
      })
      .filter((x): x is string[] => !!x);
    if (audio.length) {
      results.push({ k: 'h', text: 'Pure-tone audiometry' });
      results.push({ k: 'table', head: ['Ear', 'PTA (0.5–4 kHz)', 'Degree', 'Type', 'Air-bone gap'], rows: audio });
    }
    if (ev.tests.findings.length) {
      results.push({ k: 'h', text: 'Findings' });
      results.push({ k: 'list', items: ev.tests.findings.map((f) => `${f.level === 'bad' || f.level === 'warn' ? '▲ ' : ''}${f.text}`) });
    }
    if (full && p.vog?.length) {
      results.push({ k: 'h', text: 'Video-oculography (webcam, fixation not removed)' });
      results.push({
        k: 'table',
        head: ['Test', 'Nystagmus', 'Peak slow-phase velocity'],
        rows: p.vog.map((v) => [v.test, v.present ? [v.horizontal && `beating ${SIDE[v.horizontal]}`, v.vertical && `${v.vertical}beat`].filter(Boolean).join(', ') || 'present' : 'none', `${v.peakSpv.toFixed(1)} °/s`]),
      });
    }
    if (full && p.proforma) {
      const sc = _pf.pfScore(p.proforma.cx, p.proforma.a).slice(0, 3);
      if (sc.length) {
        results.push({ k: 'h', text: `Proforma: ${_pf.PF[p.proforma.cx].n}` });
        results.push({ k: 'list', items: sc.map((s) => `${_pf.PFC[s.id]?.n}: ${_pf.pfLevel(s.s).toLowerCase()} (${s.why.slice(0, 3).join('; ')})`) });
      }
    }
    if (!results.length) results.push({ k: 'p', text: 'No tests recorded.' });
    results.push({ k: 'note', text: '▲ outside the reference range.' });
  }

  const ddx = ev.history.differential.slice(0, simple ? 3 : 5);
  const impressionSec = sec(
    'Working impression',
    ddx.length
      ? { k: 'table', head: ['Condition', 'Likelihood', 'Supporting findings'], rows: ddx.map((c) => [c.name, c.band, c.pro.slice(0, simple ? 2 : 4).join('; ')]) }
      : { k: 'p', text: 'Not enough information for a differential yet.' },
    { k: 'note', text: 'Decision-support ranking from the history and findings; the diagnosis is the clinician’s.' },
  );

  const refSec = sec(
    'Referrals',
    cp.referrals.length ? { k: 'table', head: ['Refer to', 'Urgency', 'Reason'], rows: cp.referrals.map((r) => [r.to, URGENCY[r.urgency].label, r.why.join('; ')]) } : null,
  );

  const proc = sec(
    'Procedures performed',
    (p.treatmentLog ?? []).length
      ? {
          k: 'list',
          items: p.treatmentLog!.map(
            (t) => `${MANEUVERS[t.maneuver as ManeuverKey]?.name ?? t.maneuver}${t.side ? ` (${SIDE[t.side]})` : ''}${t.result ? `, retest: ${t.result === 'same' ? 'no change' : t.result}` : ''}`,
          ),
        }
      : null,
  );

  const recs = sec(
    'Recommendations',
    { k: 'table', head: ['Area', 'Recommendation'], rows: cp.recommendations.filter((r) => r.group !== 'Referral').map((r) => [r.group, r.text]) },
    full && cp.rehab.exercises.length > 0 && { k: 'h', text: 'Home exercise program' },
    full &&
      cp.rehab.exercises.length > 0 && {
        k: 'table',
        head: ['Exercise', 'Category'],
        rows: cp.rehab.exercises.map((k) => [EXERCISES[k]!.name, EXERCISES[k]!.cat]),
      },
    full && cp.rehab.measures.length > 0 && { k: 'h', text: 'Outcome measures (baseline; re-test at 4–6 weeks)' },
    full &&
      cp.rehab.measures.length > 0 && {
        k: 'table',
        head: ['Measure', 'Result', 'Interpretation'],
        rows: cp.rehab.measures.map((m) => {
          const fn = p.tests.fn as Record<string, number | string | undefined> | undefined;
          const v = m.key === 'msq' ? (cp.rehab.msq.any ? cp.rehab.msq.msq.toFixed(1) : undefined) : fn?.[m.key];
          return [m.name, v != null ? String(v) : 'Not yet done', m.note];
        }),
      },
  );

  const advice: string[] = [];
  if ((p.treatmentLog ?? []).length) advice.push('BPPV explained; no posture restrictions after repositioning; return if positional vertigo recurs.');
  if (cp.rehab.exercises.length) advice.push('Written home exercise program provided, with doses and stop rules.');
  advice.push(SAFETY_NET);

  const sections = [
    safety,
    !simple ? history : null,
    sec(simple ? 'Key results' : 'Examination and test results', ...results),
    impressionSec,
    refSec,
    !simple ? proc : null,
    recs,
    !simple ? sec('Information and advice given', { k: 'list', items: advice }) : null,
    full && p.notes ? sec('Additional notes', { k: 'p', text: p.notes }) : null,
  ].filter((x): x is ReportSection => !!x);

  return {
    kind: 'clinical',
    level,
    org: ctx.clinic.name,
    orgLine: [ctx.clinic.address, ctx.clinic.phone].filter(Boolean).join(' · '),
    title: 'Vestibular and balance assessment report',
    date: ctx.visitDate,
    meta: metaOf(ctx, age),
    summary,
    urgent: urgentRefs.length > 0,
    sections,
    signature: signatureOf(ctx),
    footer:
      'This report is produced with a clinical decision-support tool. It supports, and does not replace, the judgement of the clinician who signed it. Signs outside the clinician’s scope of practice are referred to the appropriate specialist.',
  };
}

function metaOf(ctx: ReportContext, age: number | undefined): [string, string][] {
  return [
    ['Patient', ctx.patient.name],
    ['Age / DOB', [age != null ? `${age} y` : '', ctx.patient.dob ?? ''].filter(Boolean).join(' · ') || '—'],
    ...(ctx.patient.sex && ctx.patient.sex !== 'unknown' ? ([['Sex', cap(ctx.patient.sex)]] as [string, string][]) : []),
    ...(ctx.patient.mrn ? ([['Record no.', ctx.patient.mrn]] as [string, string][]) : []),
    ['Visit date', ctx.visitDate],
    ['Clinician', ctx.clinician.name],
  ];
}
function signatureOf(ctx: ReportContext) {
  return {
    name: ctx.clinician.name,
    line: [ctx.clinician.qualification, ctx.clinician.regNo && `Reg. no. ${ctx.clinician.regNo}`].filter(Boolean).join(' · '),
    date: ctx.visitDate,
    signed: ctx.signed,
  };
}

// ---------------------------------------------------------------------------
// Patient letter (plain language; Academy of Medical Royal Colleges "Please, write to me")

export const LAY: Record<string, string> = {
  bppv: 'Tiny chalk crystals from the balance part of your inner ear have moved into one of the balance tubes. When you move your head, they shift and cause short spins. It is common, not dangerous, and usually settles with a simple head-positioning treatment.',
  vn: 'The balance nerve on one side has become inflamed, often after a viral infection. The brain gradually learns to make up for it, and exercises speed this up.',
  lab: 'The inner ear on one side has become inflamed, affecting both hearing and balance. Early treatment and balance exercises help recovery.',
  uvh: 'One of your two balance organs is working less well than the other, and the brain has not yet fully adjusted. Targeted exercises help the brain adapt.',
  md: "Your symptoms fit Ménière's disease, a condition of the inner ear fluid that causes attacks of spinning with changes in hearing, ringing and fullness in one ear. Treatment aims to reduce attacks and protect hearing.",
  vm: 'Your dizziness is linked to migraine. Migraine can cause dizzy spells with or without a headache. Treating the migraine usually reduces the dizzy spells.',
  pppd: 'Your balance system has become over-alert after an earlier dizzy episode. It is a real and common condition, not imagined. It improves with gradual exercises, explanation and sometimes medicine or talking therapy.',
  bvp: 'The balance organs in both ears are working less well than normal. This makes you unsteady, especially in the dark or on uneven ground. Exercises and safety steps help you rely on other senses.',
  pvp: 'Your balance organs have weakened a little with age, which adds to unsteadiness. Balance and strength exercises reduce your risk of falls.',
  vp: 'Very short, repeated spinning spells can come from a blood vessel touching the balance nerve. A medicine often helps.',
  scds: 'There may be a tiny gap in the bone over one of the balance tubes, which lets sound and pressure affect your balance. A scan confirms it; most people manage without surgery.',
  plf: 'A small leak of inner ear fluid may have followed pressure or strain. Rest and avoiding straining often help; an ENT doctor will advise.',
  ortho: 'Your blood pressure drops when you stand up, so less blood reaches the brain for a short time. Standing up slowly, fluids and reviewing medicines usually help.',
  pots: 'Your heart speeds up a lot when you stand, causing light-headedness. Fluids, exercise and medical advice help.',
  cervico: 'Your neck may be adding to the dizziness. Neck physiotherapy can help once other causes are ruled out.',
  mdds: 'A rocking feeling has continued after travel. It is a known condition and usually improves with time and specialist exercises.',
  schw: 'The hearing difference between your ears needs a scan to rule out a slow-growing, non-cancerous growth on the hearing nerve. This is a precaution.',
  anx: 'Anxiety and dizziness can feed each other. Breathing techniques, exercises and support help break this cycle.',
};

const LAY_WHO: Record<string, string> = {
  'Emergency department / stroke team': 'the emergency department',
  'Cardiology / acute medical team': 'a heart specialist',
  Neurology: 'a neurologist (brain and nerve specialist)',
  ENT: 'an ENT (ear, nose and throat) doctor',
  'GP / physician': 'your doctor',
  'Vestibular physiotherapy (rehabilitation)': 'a balance physiotherapist',
  'Psychology / CBT': 'a psychologist or talking-therapy service',
  'Optometry / ophthalmology': 'an optician or eye doctor',
};
const WHEN: Record<number, string> = { 3: 'today', 2: 'within the next few days', 1: 'at a routine appointment', 0: 'if you wish' };

export function buildLetter(p: ReportInput, ev: VisitEvaluation, ctx: ReportContext): ReportDoc {
  const cp = carePlan(p, ev);
  const urgent = cp.referrals.filter((r) => r.urgency === 3);
  const au = ev.tests.au;
  const found: string[] = [];
  const vR = au.vhit?.R === 'reduced' || au.cal === 'uwR';
  const vL = au.vhit?.L === 'reduced' || au.cal === 'uwL';
  const bil = (au.vhit?.R === 'reduced' && au.vhit?.L === 'reduced') || au.cal === 'bilateral' || ['mild', 'severe', 'bedside'].includes(au.vorq ?? '');
  if (bil) found.push('both balance organs are responding less than normal');
  else if (vR || vL) found.push(`one of your balance organs (on the ${vR ? 'right' : 'left'}) is responding less than the other`);
  for (const e of ['R', 'L'] as const) {
    const g = au.deg?.[e];
    if (g && g !== 'normal' && g !== 'nd') found.push(`there is ${HISTORY_DEG[g] ?? g} hearing loss in your ${SIDE[e]} ear`);
  }
  const bppv = ev.bppv.working.some((w) => !w.refer);
  if (bppv) found.push('moving your head into certain positions brought on the dizziness, with the typical eye movements');

  const means: Block[] = [];
  if (bppv) means.push({ k: 'p', strong: 'Benign paroxysmal positional vertigo (BPPV).', text: LAY.bppv! });
  const top = ev.history.differential.filter((c) => c.score >= 6 && c.id !== 'bppv' && LAY[c.id] && !c.urgent).slice(0, 2);
  for (const c of top) means.push({ k: 'p', text: LAY[c.id]! });
  const med = cp.referrals.filter((r) => !/physio|Psychology|Optometry/.test(r.to));
  if (med.length)
    means.push({
      k: 'p',
      text: `Some of your symptoms or test results need to be checked by ${[...new Set(med.map((r) => LAY_WHO[r.to] ?? r.to))].join(' and ')}. They can find the cause and advise on treatment.`,
    });

  const next: string[] = cp.referrals.map((r) => `See ${LAY_WHO[r.to] ?? r.to}: ${WHEN[r.urgency]}.`);
  if ((p.treatmentLog ?? []).length) next.push('We treated you today with a head-positioning movement. If the spinning comes back, contact us: the treatment can be repeated.');
  if (cp.rehab.exercises.length && !urgent.length) next.push('Start your home balance exercises now. We will check your progress and repeat some tests in 4–6 weeks.');
  if (p.reviewDate) next.push(`Your review appointment: ${p.reviewDate}.`);

  const name = ctx.patient.name || 'patient';
  const sections: ReportSection[] = [
    { title: '', blocks: [{ k: 'p', text: `Dear ${name},` }, { k: 'p', text: `Thank you for coming to see us. This letter explains what we found and what happens next. A copy goes to ${ctx.referrer || 'your doctor'}.` }] },
    ...(urgent.length
      ? [{ title: '', blocks: [{ k: 'alert', text: `Please act today: see ${urgent.map((r) => LAY_WHO[r.to] ?? r.to).join(' and ')}. If your symptoms get worse, go to the nearest emergency department.` } as Block] }]
      : []),
    { title: 'Why you came', blocks: [{ k: 'p', text: p.complaint ? `You told us: “${p.complaint.trim().replace(/[.!?]+$/, '')}”.` : 'You came because of dizziness or balance problems.' }] },
    { title: 'What our tests showed', blocks: [{ k: 'p', text: found.length ? `The tests showed that ${found.join('; ')}.` : 'The tests we did today did not show a problem with your inner ears.' }] },
    { title: 'What this means', blocks: means.length ? means : [{ k: 'p', text: 'We have not found the cause yet; the next steps below will help.' }] },
    { title: 'What happens next', blocks: [next.length ? { k: 'list', items: next } : { k: 'p', text: 'We will review you if your symptoms continue.' }] },
    ...(cp.rehab.exercises.length && !urgent.length
      ? [
          {
            title: 'What you can do',
            blocks: [
              {
                k: 'p',
                text: 'Do your home exercises every day as shown on your exercise sheet or in the patient app. Mild dizziness during exercises is expected and should settle within 15–30 minutes. Do standing exercises next to a kitchen counter or in a corner, with a chair behind you.',
              } as Block,
            ],
          },
        ]
      : []),
    {
      title: 'When to get help urgently',
      blocks: [
        {
          k: 'p',
          text: 'Go to an emergency department or call an ambulance if you have a sudden severe headache, double vision, slurred speech, weakness or numbness of the face, arm or leg, cannot walk, faint, or have chest pain.',
        },
        { k: 'p', text: `If you have any questions, please contact us${ctx.clinic.phone ? ` on ${ctx.clinic.phone}` : ''}.` },
        { k: 'p', text: 'Yours sincerely,' },
      ],
    },
  ];
  return {
    kind: 'letter',
    level: 'simple',
    org: ctx.clinic.name,
    orgLine: [ctx.clinic.address, ctx.clinic.phone].filter(Boolean).join(' · '),
    title: 'Your hearing and balance assessment',
    date: ctx.visitDate,
    meta: [],
    summary: [],
    urgent: urgent.length > 0,
    sections,
    signature: signatureOf(ctx),
    footer: `Copy to: ${ctx.referrer || 'referring doctor'}`,
  };
}
const HISTORY_DEG: Record<string, string> = { mild: 'mild', moderate: 'moderate', modSevere: 'moderately severe', severe: 'severe', profound: 'profound' };

/** Plain text, for copying into another record system. */
export function reportText(d: ReportDoc): string {
  const out: string[] = [d.org, d.orgLine, '', d.title.toUpperCase(), d.date, ''];
  for (const [k, v] of d.meta) out.push(`${k}: ${v}`);
  const block = (b: Block) => {
    switch (b.k) {
      case 'p':
        out.push(b.strong ? `${b.strong}${b.text ? ` ${b.text}` : ''}` : b.text);
        break;
      case 'h':
        out.push('', b.text);
        break;
      case 'alert':
        out.push(`!! ${b.text}`);
        break;
      case 'note':
        out.push(`(${b.text})`);
        break;
      case 'list':
        b.items.forEach((x, i) => out.push(`${b.ordered ? `${i + 1}.` : '-'} ${x}`));
        break;
      case 'kv':
        for (const [k, v] of b.rows) out.push(`${k}: ${v}`);
        break;
      case 'table':
        out.push(b.head.join(' | '));
        for (const r of b.rows) out.push(r.join(' | '));
        break;
    }
  };
  if (d.summary.length) {
    out.push('');
    d.summary.forEach(block);
  }
  for (const s of d.sections) {
    out.push('');
    if (s.title) out.push(s.title.toUpperCase());
    s.blocks.forEach(block);
  }
  out.push('', d.signature.name, d.signature.line, d.signature.signed ? `Signed ${d.signature.date}` : 'Draft: not signed', '', d.footer);
  return out.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n');
}
