import { Suspense, lazy, useState, type ReactNode } from 'react';
import type { VisitEvaluation } from '@vcp/engine';
import type { VisitData } from '../visitTypes.ts';
import { BppvResult, PositionalPanel } from './PositionalPanel.tsx';
import { HintsPanel, HintsResult } from './HintsPanel.tsx';
import { HistoryPanel, HistoryResult } from './HistoryPanel.tsx';
import { TestsPanel, TestsResult } from './TestsPanel.tsx';
import { ProformaPanel, ProformaResult } from './ProformaPanel.tsx';
import { PlanPanel, PlanResult } from './PlanPanel.tsx';

const VideoPanel = lazy(() => import('./VideoPanel.tsx').then((m) => ({ default: m.VideoPanel })));

const BASE_TABS: [string, string][] = [
  ['history', 'Case history'],
  ['proforma', 'Complaint proforma'],
  ['tests', 'Tests & imaging'],
  ['positional', 'Positional tests (BPPV)'],
  ['hints', 'Acute dizziness (HINTS+)'],
  ['video', 'Video nystagmus'],
  ['plan', 'Plan & rehab'],
  ['notes', 'Notes'],
];

/** Every form of the visit as tabs, with the live result beside it. Shared by the app and the standalone file. */
export function FullForm({
  data,
  set,
  readOnly,
  ev,
  visitId,
  extraTabs = [],
  notesHint,
}: {
  data: VisitData;
  set: (d: VisitData) => void;
  readOnly: boolean;
  ev: VisitEvaluation;
  visitId?: string;
  /** Tabs only one host has: the AI assistant in the app, questionnaires in the standalone file. */
  extraTabs?: [key: string, label: string, node: ReactNode][];
  notesHint?: string;
}) {
  const [tab, setTab] = useState('history');
  const [focus, setFocus] = useState<string | null>(null);
  const tabs: [string, string][] = [...BASE_TABS, ...extraTabs.map(([k, l]) => [k, l] as [string, string])];
  return (
    <div className="split">
      <div>
        <div className="tabs" role="tablist">
          {tabs.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
        {tab === 'history' && <HistoryPanel data={data} set={set} readOnly={readOnly} focus={focus} />}
        {tab === 'proforma' && <ProformaPanel data={data} set={set} readOnly={readOnly} />}
        {tab === 'tests' && <TestsPanel data={data} set={set} readOnly={readOnly} ev={ev} />}
        {tab === 'positional' && <PositionalPanel data={data} set={set} readOnly={readOnly} />}
        {tab === 'hints' && <HintsPanel data={data} set={set} readOnly={readOnly} />}
        {tab === 'plan' && <PlanPanel visitId={visitId} data={data} set={set} readOnly={readOnly} ev={ev} />}
        {tab === 'video' && (
          <Suspense fallback={<div className="muted">Loading eye tracker…</div>}>
            <VideoPanel data={data} set={set} readOnly={readOnly} />
          </Suspense>
        )}
        {extraTabs.map(([k, , node]) => tab === k && <div key={k}>{node}</div>)}
        {tab === 'notes' && (
          <div className="card stack">
            <label className="f">
              Notes
              <textarea disabled={readOnly} style={{ minHeight: 160 }} value={data.notes} onChange={(e) => set({ ...data, notes: e.target.value })} />
            </label>
            {notesHint && (
              <p className="muted small" style={{ margin: 0 }}>
                {notesHint}
              </p>
            )}
          </div>
        )}
      </div>
      <aside className="stack sticky" aria-live="polite">
        {data.redFlags.length > 0 && (
          <div className="banner bad">
            <b>Red flags: medical assessment first</b>
            <ul className="tight small">
              {data.redFlags.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        )}
        {tab === 'history' ? (
          <HistoryResult
            data={data}
            extra={ev.tests.evidence}
            onAsk={(f) => {
              setFocus(null);
              requestAnimationFrame(() => setFocus(f));
            }}
            onOpenPositional={() => setTab('positional')}
          />
        ) : tab === 'plan' ? (
          <PlanResult data={data} ev={ev} />
        ) : tab === 'proforma' ? (
          <ProformaResult data={data} />
        ) : tab === 'tests' ? (
          <TestsResult ev={ev} />
        ) : (
          <>
            {ev.alerts
              .filter((a) => a.startsWith('Imaging'))
              .map((a) => (
                <div key={a} className="banner warn small">
                  {a}
                </div>
              ))}
            <HintsResult data={data} />
            <BppvResult data={data} set={set} readOnly={readOnly} />
          </>
        )}
      </aside>
    </div>
  );
}
