// Validation kit: runs every case in validation/cases/*.json through evaluateVisit (the same
// function the app and server use) and compares the result with the clinician-set expectation.
//   npx tsx validation/run.ts            print a summary
//   npx tsx validation/run.ts --report   also write docs/validation/report.md
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateVisit, type VisitInput, type VisitEvaluation } from '../src/visit.ts';

export interface Expect {
  /** working BPPV candidates, exactly (ids such as pccaR, lcgL, central) */
  bppv?: string[];
  /** primary maneuver key of the first candidate's plan */
  maneuver?: string | null;
  /** maneuver side */
  maneuverSide?: 'R' | 'L' | null;
  /** a maneuver that must not be the primary one */
  notManeuver?: string;
  /** referral needed (positional pattern or plan) */
  refer?: boolean;
  /** no maneuver plans at all (red flags) */
  noPlans?: boolean;
  /** HINTS+ result */
  hints?: 'central' | 'peripheral' | 'incomplete' | 'notStarted';
  hintsSide?: 'R' | 'L' | null;
  /** HINTS+ gate decision */
  gate?: string;
  /** history syndrome */
  syndrome?: string | null;
  /** first condition in the differential */
  topDx?: string;
  /** conditions that must be in the top three */
  inTop3?: string[];
  /** conditions that must not be in the top three */
  notInTop3?: string[];
  /** the differential flags an urgent condition (band urgent) */
  urgent?: boolean;
  /** text fragments that must appear in the alerts (case-insensitive) */
  alerts?: string[];
  /** no alerts at all */
  noAlerts?: boolean;
  /** test interpretation flags central signs */
  centralTests?: boolean;
  /** text fragments that must appear in the test findings */
  findings?: string[];
}

export interface Case {
  id: string;
  title: string;
  /** guideline or source the expectation follows */
  basis: string;
  /** who wrote or last reviewed the expectation */
  reviewedBy?: string;
  input: Partial<VisitInput>;
  expect: Expect;
}

export interface Outcome {
  file: string;
  case: Case;
  pass: boolean;
  failures: string[];
  actual: Record<string, unknown>;
}

const here = dirname(fileURLToPath(import.meta.url));
export const CASES_DIR = join(here, 'cases');

export function loadCases(dir = CASES_DIR): { file: string; case: Case }[] {
  const out: { file: string; case: Case }[] = [];
  for (const f of readdirSync(dir).filter((x: string) => x.endsWith('.json')).sort()) {
    const list = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Case[];
    for (const c of list) out.push({ file: f, case: c });
  }
  const ids = out.map((o) => o.case.id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup) throw new Error(`duplicate case id ${dup}`);
  return out;
}

export function fullInput(i: Partial<VisitInput>): VisitInput {
  return { precautions: [], redFlags: [], positional: { performed: [] }, history: {}, tests: {}, ...i } as VisitInput;
}

/** The parts of an evaluation that cases check, in plain values. */
export function summarise(ev: VisitEvaluation) {
  const plan = ev.bppv.plans[0]?.plan;
  return {
    bppv: ev.bppv.working.map((c) => c.id),
    maneuver: plan?.primary?.key ?? null,
    maneuverSide: plan?.primary?.side ?? null,
    refer: ev.bppv.working.some((c) => c.refer) || ev.bppv.plans.some((p) => p.plan.refer),
    plans: ev.bppv.plans.length,
    hints: ev.hints?.result.kind ?? null,
    hintsSide: ev.hints?.result.side ?? null,
    gate: ev.hints?.gate.kind ?? null,
    syndrome: ev.history.syndrome,
    top3: ev.history.differential.slice(0, 3).map((c) => `${c.id}:${c.score}`),
    urgent: ev.history.differential.some((c) => c.band === 'urgent'),
    alerts: ev.alerts,
    centralTests: ev.tests.central,
    findings: ev.tests.findings.map((f) => f.text),
  };
}

export function check(c: Case): { pass: boolean; failures: string[]; actual: ReturnType<typeof summarise> } {
  const a = summarise(evaluateVisit(fullInput(c.input)));
  const e = c.expect;
  const f: string[] = [];
  const top = a.top3.map((x) => x.split(':')[0]!);
  const eq = (name: string, want: unknown, got: unknown) => {
    if (JSON.stringify(want) !== JSON.stringify(got)) f.push(`${name}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };
  if (e.bppv) eq('BPPV candidates', e.bppv, a.bppv);
  if (e.maneuver !== undefined) eq('maneuver', e.maneuver, a.maneuver);
  if (e.maneuverSide !== undefined) eq('maneuver side', e.maneuverSide, a.maneuverSide);
  if (e.notManeuver && a.maneuver === e.notManeuver) f.push(`maneuver must not be ${e.notManeuver}`);
  if (e.refer !== undefined) eq('referral', e.refer, a.refer);
  if (e.noPlans) eq('maneuver plans', 0, a.plans);
  if (e.hints) eq('HINTS+', e.hints, a.hints);
  if (e.hintsSide !== undefined) eq('HINTS+ side', e.hintsSide, a.hintsSide);
  if (e.gate) eq('HINTS+ gate', e.gate, a.gate);
  if (e.syndrome !== undefined) eq('syndrome', e.syndrome, a.syndrome);
  if (e.topDx) eq('top diagnosis', e.topDx, top[0]);
  for (const id of e.inTop3 ?? []) if (!top.includes(id)) f.push(`${id} should be in the top three (got ${top.join(', ')})`);
  for (const id of e.notInTop3 ?? []) if (top.includes(id)) f.push(`${id} should not be in the top three (got ${top.join(', ')})`);
  if (e.urgent !== undefined) eq('urgent condition', e.urgent, a.urgent);
  const al = a.alerts.join(' | ').toLowerCase();
  for (const t of e.alerts ?? []) if (!al.includes(t.toLowerCase())) f.push(`alerts should mention "${t}"`);
  if (e.noAlerts && a.alerts.length) f.push(`expected no alerts, got: ${a.alerts.join(' | ')}`);
  if (e.centralTests !== undefined) eq('central signs on testing', e.centralTests, a.centralTests);
  const fi = a.findings.join(' | ').toLowerCase();
  for (const t of e.findings ?? []) if (!fi.includes(t.toLowerCase())) f.push(`findings should mention "${t}"`);
  return { pass: f.length === 0, failures: f, actual: a };
}

export function runAll(dir = CASES_DIR): Outcome[] {
  return loadCases(dir).map(({ file, case: c }) => ({ file, case: c, ...check(c) }));
}

function report(outcomes: Outcome[]): string {
  const rev = (() => {
    try {
      return execSync('git rev-parse --short HEAD', { cwd: here }).toString().trim();
    } catch {
      return 'unknown';
    }
  })();
  const pass = outcomes.filter((o) => o.pass).length;
  const byFile = new Map<string, Outcome[]>();
  for (const o of outcomes) byFile.set(o.file, [...(byFile.get(o.file) ?? []), o]);
  const L: string[] = [];
  L.push('# Clinical validation report', '');
  L.push(`Generated ${new Date().toISOString().slice(0, 10)} from commit \`${rev}\` by \`npm run validate -w @vcp/engine -- --report\`.`, '');
  L.push(`**${pass} of ${outcomes.length} cases pass.**`, '');
  L.push(
    'Each case is a clinical scenario with the outcome a vestibular clinician expects, set from the guideline named in its basis. The scenario is run through the same rule engine the app and server use. A pass means the engine agrees with the stated expectation; it does not by itself show the expectation is right. That is what the review below is for.',
    '',
  );
  for (const [file, list] of byFile) {
    L.push(`## ${file.replace(/\.json$/, '').replace(/^\d+-/, '')}`, '');
    L.push('| Case | Result | Basis |', '|---|---|---|');
    for (const o of list) L.push(`| **${o.case.id}** ${o.case.title} | ${o.pass ? 'Pass' : `**Fail**: ${o.failures.join('; ')}`} | ${o.case.basis} |`);
    L.push('');
  }
  L.push('## Clinical review and sign-off', '');
  L.push(
    'A clinician who did not write the rules reviews each failing case and a sample of passing cases (at least one per section), checks the expectation against the source guideline, and records any disagreement as a new or corrected case.',
    '',
  );
  L.push('| Reviewer | Profession and registration | Cases reviewed | Disagreements raised | Date | Signature |', '|---|---|---|---|---|---|', '| | | | | | |', '| | | | | | |', '');
  return L.join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const outcomes = runAll();
  for (const o of outcomes) console.log(`${o.pass ? '✓' : '✗'} ${o.case.id}  ${o.case.title}${o.pass ? '' : `\n    ${o.failures.join('\n    ')}`}`);
  if (process.argv.includes('--actual')) for (const o of outcomes) console.log(o.case.id, JSON.stringify(o.actual));
  const failed = outcomes.filter((o) => !o.pass).length;
  console.log(`\n${outcomes.length - failed} of ${outcomes.length} cases pass`);
  if (process.argv.includes('--report')) {
    const out = join(here, '../../../docs/validation/report.md');
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, report(outcomes));
    console.log(`wrote ${out}`);
  }
  if (failed) process.exitCode = 1;
}
