// Standalone guided assessment: one HTML file, no server, nothing stored.
// Same clinical engine and workflow as the full app; the record lives only in this page's memory.
import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { evaluateVisit, report, type ReportLevel } from '@vcp/engine';
import { Guided } from '../guided/Guided.tsx';
import { DocView } from '../pages/Report.tsx';
import type { VisitData } from '../visitTypes.ts';
import '../styles.css';

const blank = (): VisitData => ({ complaint: '', history: {}, tests: {}, precautions: [], redFlags: [], positional: { performed: [] }, vog: [], treatmentLog: [], notes: '' });
const today = () => new Date().toISOString().slice(0, 10);

function Standalone() {
  const [data, setData] = useState<VisitData>(blank);
  const [view, setView] = useState<'guided' | 'report'>('guided');
  const [who, setWho] = useState({ patient: '', clinician: '', clinic: '' });
  const [kind, setKind] = useState<'clinical' | 'letter'>('clinical');
  const [level, setLevel] = useState<ReportLevel>('detailed');
  const [n, setN] = useState(0); // remounts the workflow on a new patient
  const ev = useMemo(() => evaluateVisit(data), [data]);
  const dirty = JSON.stringify(data) !== JSON.stringify(blank());

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const doc = useMemo(() => {
    const ctx = { clinic: { name: who.clinic || 'Vestibular clinic' }, clinician: { name: who.clinician || '—' }, patient: { name: who.patient || 'Patient' }, visitDate: today(), signed: false };
    return kind === 'letter' ? report.buildLetter(data, ev, ctx) : report.buildReport(data, ev, ctx, level);
  }, [data, ev, who, kind, level]);

  return (
    <>
      <header className="top noprint">
        <b className="brand">◎ Vestibular Clinic · Guided assessment</b>
        <span className="tag warn">Standalone: nothing is saved</span>
        <div className="row" style={{ marginLeft: 'auto' }}>
          <button
            className="btn small"
            onClick={() => {
              if (dirty && !confirm('Start a new patient? The current answers will be cleared.')) return;
              setData(blank());
              setWho({ ...who, patient: '' });
              setView('guided');
              setN(n + 1);
            }}
          >
            New patient
          </button>
        </div>
      </header>
      <main className="page stack" id="main">
        <div className="row noprint small">
          <label className="row" style={{ gap: 6 }}>
            Patient
            <input value={who.patient} onChange={(e) => setWho({ ...who, patient: e.target.value })} placeholder="Name (for the report)" />
          </label>
          <label className="row" style={{ gap: 6 }}>
            Clinician
            <input value={who.clinician} onChange={(e) => setWho({ ...who, clinician: e.target.value })} />
          </label>
          <label className="row" style={{ gap: 6 }}>
            Clinic
            <input value={who.clinic} onChange={(e) => setWho({ ...who, clinic: e.target.value })} />
          </label>
        </div>
        {view === 'guided' ? (
          <Guided
            key={n}
            data={data}
            set={setData}
            readOnly={false}
            ev={ev}
            actions={
              <>
                <button className="btn primary" onClick={() => setView('report')}>
                  Report &amp; letter
                </button>
                <span className="muted small">Close or reload the page and everything is gone: print or copy the report first.</span>
              </>
            }
          />
        ) : (
          <div className="stack">
            <div className="row noprint">
              <button className="btn ghost small" onClick={() => setView('guided')}>
                ← Back to the assessment
              </button>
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
                <button className="btn ghost" onClick={() => navigator.clipboard.writeText(report.reportText(doc))}>
                  Copy as text
                </button>
                <button className="btn" onClick={() => window.print()}>
                  Print / save as PDF
                </button>
              </div>
            </div>
            <DocView doc={doc} />
          </div>
        )}
        <footer className="muted small noprint" style={{ textAlign: 'center' }}>
          Decision support for trained clinicians. It does not replace clinical judgement. Red flags always mean medical assessment first.
        </footer>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Standalone />
  </StrictMode>,
);
