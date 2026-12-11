import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { evaluateVisit } from '@vcp/engine';
import { api, ApiError, type Me } from '../api.ts';
import type { VisitData } from '../visitTypes.ts';
import { AssistantPanel } from '../components/AssistantPanel.tsx';

import { Guided } from '../guided/Guided.tsx';
import { FullForm } from '../components/FullForm.tsx';
import { TeachingBanner, teachingCaseNo } from '../components/TeachingBanner.tsx';

interface VisitResp {
  id: string;
  patientId: string;
  date: string;
  status: 'open' | 'signed';
  updatedAt: string;
  data: VisitData;
  patient?: { name: string; dob?: string; mrn?: string; synthetic: boolean };
}

const ageOf = (dob?: string) => {
  if (!dob) return undefined;
  const d = new Date(dob);
  const n = new Date();
  return n.getFullYear() - d.getFullYear() - (n < new Date(n.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0);
};

export function Visit({ id, me }: { id: string; me: Me }) {
  const [v, setV] = useState<VisitResp | null>(null);
  const [data, setData] = useState<VisitData | null>(null);
  // Guided is the default; the preference (not patient data) is remembered on this device.
  const [mode, setModeState] = useState<'guided' | 'full'>(() => (localStorage.getItem('vcp.visitMode') === 'full' ? 'full' : 'guided'));
  const setMode = (m: 'guided' | 'full') => {
    localStorage.setItem('vcp.visitMode', m);
    setModeState(m);
  };
  const [save, setSave] = useState<'saved' | 'saving' | 'dirty' | string>('saved');
  const base = useRef<string>('');
  const timer = useRef<number>(0);
  const pending = useRef<VisitData | null>(null);
  const inflight = useRef<Promise<void> | null>(null);

  useEffect(() => {
    api.get<VisitResp>(`/api/visits/${id}`).then((r) => {
      setV(r);
      setData(r.data);
      base.current = r.updatedAt;
    });
  }, [id]);

  const readOnly = me.role === 'student' || v?.status === 'signed';

  // one save at a time, so each request carries the version stamp of the previous one
  const flush = useCallback(async (): Promise<void> => {
    clearTimeout(timer.current);
    if (inflight.current) await inflight.current;
    const d = pending.current;
    if (!d) return;
    pending.current = null;
    setSave('saving');
    inflight.current = (async () => {
      try {
        const r = await api.put<{ updatedAt: string }>(`/api/visits/${id}`, {
          data: d,
          baseUpdatedAt: base.current,
        });
        base.current = r.updatedAt;
        setSave(pending.current ? 'dirty' : 'saved');
      } catch (e) {
        pending.current = pending.current ?? d;
        setSave(e instanceof ApiError ? `Not saved: ${e.message}` : 'Not saved: offline?');
      } finally {
        inflight.current = null;
      }
    })();
    await inflight.current;
    if (pending.current) timer.current = window.setTimeout(flush, 700);
  }, [id]);

  // save on leave
  useEffect(() => {
    const on = (e: BeforeUnloadEvent) => {
      if (pending.current) {
        void flush();
        e.preventDefault();
      }
    };
    addEventListener('beforeunload', on);
    return () => {
      removeEventListener('beforeunload', on);
      void flush();
    };
  }, [flush]);

  const set = (d: VisitData) => {
    if (readOnly) return;
    setData(d);
    pending.current = d;
    setSave('dirty');
    clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 700);
  };

  const ev = useMemo(() => (data ? evaluateVisit(data) : null), [data]);

  if (!v || !data || !ev) return <div className="muted">Loading…</div>;

  return (
    <div className="stack">
      <div className="row">
        <div>
          <a href={`#/patients/${v.patientId}`} className="small">
            ← Patient
          </a>
          <h1>Visit · {v.date}</h1>
          {v.patient && (
            <div className="patient-banner" aria-label="Patient">
              <strong>{v.patient.name}</strong>
              {[
                ageOf(v.patient.dob) != null ? `${ageOf(v.patient.dob)} y` : null,
                v.patient.dob ? `DOB ${v.patient.dob}` : null,
                v.patient.mrn ? `MRN ${v.patient.mrn}` : null,
                v.patient.synthetic ? 'Synthetic case' : null,
              ]
                .filter(Boolean)
                .map((t) => (
                  <span key={t} className="muted small">
                    {' '}
                    · {t}
                  </span>
                ))}
            </div>
          )}
        </div>
        <div className="row" style={{ marginLeft: 'auto' }}>
          <div className="mode-switch" role="group" aria-label="Layout">
            <button type="button" aria-pressed={mode === 'guided'} onClick={() => setMode('guided')}>
              Guided
            </button>
            <button type="button" aria-pressed={mode === 'full'} onClick={() => setMode('full')}>
              Full form
            </button>
          </div>
          <span className="saved" role="status">
            {v.status === 'signed' ? (
              'Signed: read-only'
            ) : save === 'saved' ? (
              'All changes saved'
            ) : save === 'saving' ? (
              'Saving…'
            ) : save === 'dirty' ? (
              'Editing…'
            ) : (
              <span className="error">{save}</span>
            )}
          </span>
          <button
            className="btn ghost"
            onClick={async () => {
              await flush();
              location.hash = `#/visits/${id}/report`;
            }}
          >
            Report &amp; letter
          </button>
          {v.status === 'open' && me.role !== 'student' && (
            <button
              className="btn"
              onClick={async () => {
                if (!confirm('Sign this visit? It can no longer be edited afterwards.')) return;
                await flush();
                await api.post(`/api/visits/${id}/sign`);
                setV({ ...v, status: 'signed' });
              }}
            >
              Sign visit
            </button>
          )}
        </div>
      </div>
      {v.patient?.synthetic && teachingCaseNo(v.patient.name) && <TeachingBanner n={teachingCaseNo(v.patient.name)!} />}
      {mode === 'guided' ? (
        <Guided
          data={data}
          set={set}
          readOnly={readOnly}
          ev={ev}
          visitId={id}
          actions={
            <>
              <button
                className="btn primary"
                onClick={async () => {
                  await flush();
                  location.hash = `#/visits/${id}/report`;
                }}
              >
                Report &amp; letter
              </button>
              <button className="btn" onClick={() => setMode('full')}>
                Open the full form (video, AI assistant, notes…)
              </button>
            </>
          }
        />
      ) : (
        <FullForm
          data={data}
          set={set}
          readOnly={readOnly}
          ev={ev}
          visitId={id}
          extraTabs={[['assistant', 'AI assistant', <AssistantPanel visitId={id} enabled={me.assistant} flush={flush} />]]}
          notesHint="Free text stays in the encrypted record and is never sent to the AI assistant."
        />
      )}
    </div>
  );
}
