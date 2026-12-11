import { useEffect, useState } from 'react';
import { api, download, errText, type Identity, type Me, type Summary } from '../api.ts';
import { go } from '../App.tsx';
import { PatientForm } from '../components/PatientForm.tsx';
import { Outcomes } from '../components/Outcomes.tsx';
import { HomeProgramCard } from '../components/HomeProgram.tsx';
import { SummaryTags } from './Patients.tsx';

interface PatientDetail {
  id: string;
  synthetic: boolean;
  identity: Identity;
  visits: { id: string; date: string; status: string; summary: Summary }[];
}

const ageOf = (dob?: string) => {
  if (!dob) return undefined;
  const d = new Date(dob);
  const n = new Date();
  return n.getFullYear() - d.getFullYear() - (n < new Date(n.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0);
};

export function Patient({ id, me }: { id: string; me: Me }) {
  const [p, setP] = useState<PatientDetail | null>(null);
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [msg, setMsg] = useState('');
  const load = () =>
    api
      .get<PatientDetail>(`/api/patients/${id}`)
      .then(setP)
      .catch((e) => setErr(e.message));
  useEffect(() => {
    load();
  }, [id]);
  if (err) return <div className="banner bad">{err}</div>;
  if (!p) return <div className="muted">Loading…</div>;
  const canWrite = me.role !== 'student';
  const age = ageOf(p.identity.dob);

  return (
    <div className="stack">
      <div className="row">
        <div>
          <a href="#/patients" className="small">
            ← Patients
          </a>
          <h1>
            {p.identity.name} {p.synthetic && <span className="tag teach">Synthetic</span>}
          </h1>
          <div className="muted">
            {[age != null ? `${age} y` : null, p.identity.sex, p.identity.mrn ? `MRN ${p.identity.mrn}` : null].filter(Boolean).join(' · ') || 'No details recorded'}
          </div>
        </div>
        {canWrite && (
          <div className="row" style={{ marginLeft: 'auto' }}>
            <button className="btn" onClick={() => setEditing(!editing)}>
              Edit details
            </button>
            <button
              className="btn ghost"
              title="Everything held about this patient, as a file (for access or transfer requests)"
              onClick={() => download(`/api/patients/${id}/export`).then((n) => setMsg(`Saved ${n}`), (x) => setMsg(errText(x)))}
            >
              Export record
            </button>
            {me.role === 'admin' && (
              <button className="btn ghost" onClick={() => setErasing(!erasing)}>
                Erase…
              </button>
            )}
            <button
              className="btn primary"
              onClick={async () => {
                const r = await api.post<{ id: string }>(`/api/patients/${id}/visits`, {
                  date: new Date().toISOString().slice(0, 10),
                  data: { ...(age != null ? { age } : {}) },
                });
                go(`/visits/${r.id}`);
              }}
            >
              New visit
            </button>
          </div>
        )}
      </div>
      {msg && <div className="small muted" role="status">{msg}</div>}
      {erasing && (
        <form
          className="card stack danger"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
            if (f.confirm?.trim() !== p.identity.name) return setMsg('Type the patient\'s name exactly to confirm');
            try {
              await api.post('/api/patients/erase', { ids: [id], password: f.password });
              go('/patients');
            } catch (x) {
              setMsg(errText(x));
            }
          }}
        >
          <h3 style={{ margin: 0 }}>Erase this patient's record</h3>
          <p className="small" style={{ margin: 0 }}>
            Permanently removes the patient, every visit, questionnaire, home program and diary entry. It cannot be undone, and copies remain in backups until they
            expire. Check your legal duty to keep clinical records first, and export the record if it may be needed.
          </p>
          <label className="f">
            Type the patient's name: <b>{p.identity.name}</b>
            <input name="confirm" required autoComplete="off" />
          </label>
          <label className="f">
            Your password
            <input name="password" type="password" required autoComplete="current-password" />
          </label>
          <div className="row">
            <button className="btn danger">Erase permanently</button>
            <button type="button" className="btn ghost" onClick={() => setErasing(false)}>Cancel</button>
          </div>
        </form>
      )}
      {editing && (
        <div className="card">
          <PatientForm
            initial={p.identity}
            onCancel={() => setEditing(false)}
            onSave={async (identity) => {
              await api.put(`/api/patients/${id}`, identity);
              setEditing(false);
              load();
            }}
          />
        </div>
      )}
      <div className="split">
        <div className="card" style={{ padding: 0 }}>
          <h2 style={{ padding: '14px 18px 0' }}>Visits</h2>
          <table className="list">
            <thead>
              <tr>
                <th>Date</th>
                <th>Findings</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {p.visits.length === 0 && (
                <tr>
                  <td colSpan={3} className="muted">
                    No visits yet.
                  </td>
                </tr>
              )}
              {p.visits.map((v) => (
                <tr key={v.id} className="click" onClick={() => go(`/visits/${v.id}`)}>
                  <td>
                    <a href={`#/visits/${v.id}`} onClick={(e) => e.stopPropagation()}>
                      {v.date}
                    </a>
                  </td>
                  <td>
                    <SummaryTags s={v.summary} />
                  </td>
                  <td>{v.status === 'signed' ? <span className="tag ok">Signed</span> : <span className="tag">Open</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <HomeProgramCard patientId={id} canWrite={canWrite} />
        <Outcomes patientId={id} canWrite={canWrite} />
      </div>
    </div>
  );
}
