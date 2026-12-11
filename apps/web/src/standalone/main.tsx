// Standalone edition: one HTML file, no server, nothing stored in the browser.
// The same clinical engine, guided workflow, full form, teaching cases, learning content,
// questionnaires and reports as the app. A record is kept by saving it as a file (optionally encrypted).
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { evaluateVisit, outcomeChange, report, DHI_MCID, TEACHING_CASES, scoreDhi, scoreAbc, type ReportLevel, type DhiAnswer } from '@vcp/engine';
import learnPacked from 'virtual:learn';
import { runtime } from '../runtime.ts';
import { Guided } from '../guided/Guided.tsx';
import { FullForm } from '../components/FullForm.tsx';
import { Outcomes, type OutcomeItem, type OutcomeStore } from '../components/Outcomes.tsx';
import { DocView } from '../pages/Report.tsx';
import { TeachingBanner } from '../components/TeachingBanner.tsx';
import { Learn } from '../pages/Learn.tsx';
import type { VisitData } from '../visitTypes.ts';
import { download, NeedsPassword, open as openRecord, seal, type StandaloneRecord, type Who } from './recordFile.ts';
import '../styles.css';

runtime.standalone = true;
let learnFiles: Promise<Record<string, string>> | null = null;
const unpackLearn = async () => {
  const bytes = Uint8Array.from(atob(learnPacked), (c) => c.charCodeAt(0));
  const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  return JSON.parse(text) as Record<string, string>;
};
runtime.learn = async (path) => {
  learnFiles ??= unpackLearn();
  const v = (await learnFiles)[decodeURIComponent(path)];
  if (v == null) throw new Error(`missing ${path}`);
  return v;
};

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const blankVisit = (): VisitData => ({ complaint: '', history: {}, tests: {}, precautions: [], redFlags: [], positional: { performed: [] }, vog: [], treatmentLog: [], notes: '' });
const blankWho = (who?: Who): Who => ({ patient: '', dob: '', mrn: '', clinician: who?.clinician ?? '', clinic: who?.clinic ?? '' });
const blankRecord = (who?: Who): StandaloneRecord => ({ format: 'vestibular-clinic-standalone', version: 1, savedAt: '', visitDate: today(), who: blankWho(who), data: blankVisit(), outcomes: [] });
const caseTitle = (name: string) => name.replace(/^TEACHING · /, '');

function useHash() {
  const [h, setH] = useState(location.hash);
  useEffect(() => {
    const f = () => setH(location.hash);
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return h.replace(/^#\/?/, '');
}

function Standalone() {
  const route = useHash();
  const [section, sub] = route.split('/');
  const [rec, setRec] = useState<StandaloneRecord>(() => blankRecord());
  const [caseNo, setCaseNo] = useState<number | null>(null);
  const [mode, setMode] = useState<'guided' | 'full'>('guided');
  const [n, setN] = useState(0); // remounts the workflow when a different record is loaded
  const [saved, setSaved] = useState(() => JSON.stringify(blankRecord()));
  const [panel, setPanel] = useState<null | 'save' | { open: string }>(null);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const data = rec.data;
  const set = (d: VisitData) => setRec((r) => ({ ...r, data: d }));
  const setWho = (w: Partial<Who>) => setRec((r) => ({ ...r, who: { ...r.who, ...w } }));
  const ev = useMemo(() => evaluateVisit(data), [data]);
  const dirty = JSON.stringify(rec) !== saved;

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const load = (r: StandaloneRecord, teaching: number | null) => {
    setRec(r);
    setSaved(JSON.stringify(r));
    setCaseNo(teaching);
    setN((x) => x + 1);
    location.hash = '#/assess';
  };
  const confirmDiscard = () => !dirty || confirm('Discard the unsaved answers for the current patient?');

  const outcomeStore = useMemo<OutcomeStore>(
    () => ({
      id: `${n}`,
      load: async () => {
        const series = (m: 'DHI' | 'ABC') => rec.outcomes.filter((o) => o.measure === m).map((o) => ({ date: o.taken_on, value: o.value }));
        return {
          items: [...rec.outcomes].sort((a, b) => a.taken_on.localeCompare(b.taken_on)),
          change: { DHI: outcomeChange(series('DHI'), DHI_MCID, true), ABC: outcomeChange(series('ABC'), 10, false) },
        };
      },
      save: async (measure, takenOn, answers) => {
        const value = measure === 'DHI' ? scoreDhi(answers as Record<number, DhiAnswer>).total : scoreAbc(answers as (number | null)[]).percent;
        setRec((r) => ({ ...r, outcomes: [...r.outcomes, { id: crypto.randomUUID(), measure, value, taken_on: takenOn }] }));
      },
    }),
    [rec.outcomes, n],
  );

  const doc = useMemo(() => {
    const w = rec.who;
    const ctx = {
      clinic: { name: w.clinic || 'Vestibular clinic' },
      clinician: { name: w.clinician || '—' },
      patient: { name: w.patient || 'Patient', ...(w.dob ? { dob: w.dob } : {}), ...(w.mrn ? { mrn: w.mrn } : {}) },
      visitDate: rec.visitDate,
      signed: false,
    };
    return (level: ReportLevel, kind: 'clinical' | 'letter') => (kind === 'letter' ? report.buildLetter(data, ev, ctx) : report.buildReport(data, ev, ctx, level));
  }, [data, ev, rec.who, rec.visitDate]);

  const fileName = () => `${(rec.who.patient || 'patient').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}-${rec.visitDate}.vcp.json`;

  const page =
    section === 'learn' ? (
      <Learn section={sub} />
    ) : section === 'cases' ? (
      <Cases
        onOpen={(i) => {
          if (!confirmDiscard()) return;
          const c = TEACHING_CASES[i]!;
          load(
            {
              ...blankRecord(rec.who),
              visitDate: daysAgo(c.daysAgo),
              who: { ...blankWho(rec.who), patient: caseTitle(c.identity.name) },
              data: { ...blankVisit(), ...(c.visit as Partial<VisitData>) },
              outcomes: (c.dhi ?? []).map(([d, v], k) => ({ id: `t${k}`, measure: 'DHI' as const, value: v, taken_on: daysAgo(d) })),
            },
            i + 1,
          );
        }}
      />
    ) : section === 'about' ? (
      <About />
    ) : section === 'report' ? (
      <ReportView build={doc} who={rec.who} setWho={setWho} />
    ) : (
      <div className="stack">
        <div className="card compact noprint">
          <div className="row small">
            <label className="row" style={{ gap: 6 }}>
              Patient <input value={rec.who.patient} onChange={(e) => setWho({ patient: e.target.value })} placeholder="Name" style={{ width: 180 }} />
            </label>
            <label className="row" style={{ gap: 6 }}>
              Date of birth <input type="date" value={rec.who.dob} onChange={(e) => setWho({ dob: e.target.value })} />
            </label>
            <label className="row" style={{ gap: 6 }}>
              Record no. <input value={rec.who.mrn} onChange={(e) => setWho({ mrn: e.target.value })} style={{ width: 110 }} />
            </label>
            <label className="row" style={{ gap: 6 }}>
              Visit <input type="date" value={rec.visitDate} onChange={(e) => setRec((r) => ({ ...r, visitDate: e.target.value }))} />
            </label>
          </div>
        </div>
        {caseNo && <TeachingBanner n={caseNo} />}
        <div className="row noprint">
          <div className="mode-switch" role="group" aria-label="Layout">
            <button type="button" aria-pressed={mode === 'guided'} onClick={() => setMode('guided')}>
              Guided
            </button>
            <button type="button" aria-pressed={mode === 'full'} onClick={() => setMode('full')}>
              Full form
            </button>
          </div>
          <span className="muted small">{mode === 'guided' ? 'Only the steps this patient needs.' : 'Every form, including questionnaires and video demo recordings.'}</span>
          <a className="btn small" href="#/report" style={{ marginLeft: 'auto' }}>
            Report &amp; letter
          </a>
        </div>
        {mode === 'guided' ? (
          <Guided
            key={n}
            data={data}
            set={set}
            readOnly={false}
            ev={ev}
            actions={
              <>
                <a className="btn primary" href="#/report">
                  Report &amp; letter
                </a>
                <button className="btn" onClick={() => setMode('full')}>
                  Open the full form (questionnaires, video demo, notes…)
                </button>
              </>
            }
          />
        ) : (
          <FullForm
            key={n}
            data={data}
            set={set}
            readOnly={false}
            ev={ev}
            extraTabs={[['outcomes', 'Questionnaires (DHI, ABC)', <Outcomes store={outcomeStore} canWrite />]]}
            notesHint="Notes are kept only in this page and in the file you save."
          />
        )}
      </div>
    );

  return (
    <>
      <header className="top noprint">
        <a className="brand" href="#/assess">
          ◎ Vestibular Clinic
        </a>
        <nav>
          {(
            [
              ['assess', 'Assessment'],
              ['cases', 'Teaching cases'],
              ['learn', 'Learn'],
              ['about', 'About this file'],
            ] as const
          ).map(([k, l]) => (
            <a key={k} href={`#/${k}`} className={(section || 'assess') === k || (k === 'assess' && section === 'report') ? 'on' : ''}>
              {l}
            </a>
          ))}
        </nav>
        <div className="row" style={{ marginLeft: 'auto' }}>
          <span className="saved small" role="status">
            {msg || (dirty ? 'Not saved' : rec.savedAt ? 'Saved to file' : '')}
          </span>
          <button className="btn small" onClick={() => confirmDiscard() && fileRef.current?.click()}>
            Open…
          </button>
          <button className="btn small" onClick={() => setPanel('save')}>
            Save…
          </button>
          <button
            className="btn small"
            onClick={() => {
              if (!confirmDiscard()) return;
              load(blankRecord(rec.who), null);
              setSaved(JSON.stringify(blankRecord(rec.who)));
            }}
          >
            New patient
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            aria-label="Open a saved record"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const text = await f.text();
              try {
                const r = await openRecord(text);
                load(r, null);
                setSaved(JSON.stringify(r));
                setMsg(`Opened ${f.name}`);
              } catch (x) {
                if (x instanceof NeedsPassword) setPanel({ open: text });
                else alert((x as Error).message);
              }
            }}
          />
        </div>
      </header>
      {panel && (
        <FilePanel
          kind={panel === 'save' ? 'save' : 'open'}
          onCancel={() => setPanel(null)}
          onSubmit={async (password) => {
            if (panel === 'save') {
              const r = { ...rec, savedAt: new Date().toISOString() };
              download(fileName(), await seal(r, password));
              setRec(r);
              setSaved(JSON.stringify(r));
              setMsg(password ? 'Saved (encrypted)' : 'Saved');
            } else {
              const r = await openRecord(panel.open, password);
              load(r, null);
              setSaved(JSON.stringify(r));
              setMsg('Opened');
            }
            setPanel(null);
          }}
        />
      )}
      <main className="page stack" id="main">
        {page}
        <footer className="muted small noprint" style={{ textAlign: 'center' }}>
          Decision support for trained clinicians. It does not replace clinical judgement. Red flags always mean medical assessment first.
        </footer>
      </main>
    </>
  );
}

/** Password for saving (optional) or for opening an encrypted record. */
function FilePanel({ kind, onSubmit, onCancel }: { kind: 'save' | 'open'; onSubmit: (password: string) => Promise<void>; onCancel: () => void }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const mismatch = kind === 'save' && pw !== pw2;
  return (
    <div className="page noprint" style={{ paddingBottom: 0 }}>
      <form
        className="card stack compact"
        style={{ maxWidth: 560 }}
        onSubmit={async (e) => {
          e.preventDefault();
          setErr('');
          try {
            await onSubmit(pw);
          } catch (x) {
            setErr((x as Error).message);
          }
        }}
      >
        <b>{kind === 'save' ? 'Save this record as a file on your computer' : 'This record is encrypted'}</b>
        {kind === 'save' && (
          <span className="muted small">
            With a password the file is encrypted (AES-256). Without one it is plain text: anyone who gets the file can read it. There is no way to recover a forgotten password.
          </span>
        )}
        <label className="f">
          {kind === 'save' ? 'Password (optional, recommended for real patients)' : 'Password'}
          <input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        </label>
        {kind === 'save' && pw && (
          <label className="f">
            Repeat password
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
          </label>
        )}
        {err && <span className="error small">{err}</span>}
        <div className="row">
          <button className="btn primary" disabled={(kind === 'save' && !!pw && mismatch) || (kind === 'open' && !pw)}>
            {kind === 'save' ? (pw ? 'Save encrypted file' : 'Save without encryption') : 'Open'}
          </button>
          <button type="button" className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

function Cases({ onOpen }: { onOpen: (i: number) => void }) {
  return (
    <div className="stack">
      <div>
        <h1 style={{ marginBottom: 2 }}>Teaching cases</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          Ten synthetic patients. Open one, work through it in the guided workflow or the full form, then reveal the expected answer. Every name is fictional.
        </p>
      </div>
      <div className="cases">
        {TEACHING_CASES.map((c, i) => (
          <div key={c.identity.name} className="card compact stack" style={{ gap: 6 }}>
            <span className="eyebrow">Case {i + 1}</span>
            <b>{caseTitle(c.identity.name).replace(/^Case \d+ · /, '')}</b>
            <span className="small">{c.visit.complaint}</span>
            <span className="muted small">
              {c.visit.age} years · {c.identity.sex}
            </span>
            <div>
              <button className="btn small primary" onClick={() => onOpen(i)}>
                Open case
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReportView({ build, who, setWho }: { build: (level: ReportLevel, kind: 'clinical' | 'letter') => ReturnType<typeof report.buildReport>; who: Who; setWho: (w: Partial<Who>) => void }) {
  const [kind, setKind] = useState<'clinical' | 'letter'>('clinical');
  const [level, setLevel] = useState<ReportLevel>('detailed');
  const [copied, setCopied] = useState(false);
  const doc = build(level, kind);
  return (
    <div className="stack">
      <div className="row noprint">
        <a className="btn ghost small" href="#/assess">
          ← Back to the assessment
        </a>
        <div className="chips" role="group" aria-label="Document">
          <button type="button" className="chip" aria-pressed={kind === 'clinical'} onClick={() => setKind('clinical')}>
            Clinical report
          </button>
          <button type="button" className="chip" aria-pressed={kind === 'letter'} onClick={() => setKind('letter')}>
            Letter to the patient
          </button>
        </div>
        {kind === 'clinical' && (
          <div className="chips" role="group" aria-label="Level of detail">
            {(['simple', 'detailed', 'full'] as const).map((l) => (
              <button key={l} type="button" className="chip" aria-pressed={level === l} onClick={() => setLevel(l)}>
                {l === 'simple' ? 'Summary' : l === 'detailed' ? 'Detailed' : 'Full'}
              </button>
            ))}
          </div>
        )}
        <div className="row" style={{ marginLeft: 'auto' }}>
          <button
            className="btn ghost"
            onClick={async () => {
              await navigator.clipboard.writeText(report.reportText(doc));
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? 'Copied' : 'Copy as text'}
          </button>
          <button className="btn" onClick={() => window.print()}>
            Print / save as PDF
          </button>
        </div>
      </div>
      <div className="row small noprint">
        <span className="muted">Letterhead:</span>
        <label className="row" style={{ gap: 6 }}>
          Clinic <input value={who.clinic} onChange={(e) => setWho({ clinic: e.target.value })} style={{ width: 200 }} />
        </label>
        <label className="row" style={{ gap: 6 }}>
          Clinician <input value={who.clinician} onChange={(e) => setWho({ clinician: e.target.value })} style={{ width: 200 }} />
        </label>
        <span className="muted">Kept for the next patient until the page is closed.</span>
      </div>
      <DocView doc={doc} />
    </div>
  );
}

function About() {
  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <h1 style={{ marginBottom: 0 }}>About this file</h1>
      <p style={{ marginTop: 0 }}>The standalone edition of Vestibular Clinic: the same clinical engine as the full app, in one HTML file that works without a server or an internet connection.</p>
      <div className="card compact">
        <h3>In this file</h3>
        <ul className="tight small">
          <li>Guided workflow: triage, then only the steps the patient's pattern needs</li>
          <li>Full form: case history, complaint proformas, tests and imaging, positional tests, HINTS+, plan and rehabilitation, notes</li>
          <li>DHI and ABC questionnaires with trend and meaningful-change flags</li>
          <li>Video nystagmus analysis with demonstration recordings</li>
          <li>Clinical report (three levels) and letter to the patient: print, save as PDF or copy</li>
          <li>Ten teaching cases with expected answers</li>
          <li>Learning: diagnostic criteria, animated eye movements, tests and maneuvers with step figures and a timer, concepts, mind map</li>
        </ul>
      </div>
      <div className="card compact">
        <h3>Keeping records</h3>
        <p className="small" style={{ margin: 0 }}>
          Nothing is stored in the browser: closing or reloading the page clears it, and the page warns you first if there are unsaved answers. <b>Save…</b> writes the record to a file on your
          computer, encrypted if you give a password; <b>Open…</b> reads it back. One file holds one patient's visit and questionnaires. Keep files where your clinic keeps patient records.
        </p>
      </div>
      <div className="card compact">
        <h3>Only in the full app (needs a server)</h3>
        <ul className="tight small">
          <li>Patient list with every visit, signed (locked) visits and an audit log</li>
          <li>Clinics, user accounts, roles, two-step sign-in, teaching clinics for students</li>
          <li>Camera eye tracking (the tracking model is too large for one file)</li>
          <li>Patient home-program app with diary and adherence</li>
          <li>AI assistant</li>
          <li>Encrypted server storage, backups, export and erasure</li>
        </ul>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Standalone />
  </StrictMode>,
);
