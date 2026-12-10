import { useEffect, useState } from 'react';
import { api, type Me, type PatientListItem } from '../api.ts';
import { go } from '../App.tsx';
import { PatientForm } from '../components/PatientForm.tsx';

export function Patients({ me }: { me: Me }) {
  const [list, setList] = useState<PatientListItem[] | null>(null);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const load = () => api.get<PatientListItem[]>('/api/patients').then(setList);
  useEffect(() => {
    load();
  }, []);
  const needle = q.trim().toLowerCase();
  const shown = (list ?? []).filter((p) => !needle || p.identity.name.toLowerCase().includes(needle) || p.identity.mrn?.toLowerCase().includes(needle));
  const canWrite = me.role !== 'student';

  return (
    <div className="stack">
      <div className="row">
        <div>
          <h1>Patients</h1>
          <p className="muted" style={{ margin: 0 }}>
            {me.clinicKind === 'teaching' ? 'Teaching clinic: synthetic cases only.' : 'Patient details are stored encrypted. Every opening of a record is logged.'}
          </p>
        </div>
        <div className="row" style={{ marginLeft: 'auto' }}>
          <input placeholder="Search name or MRN" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search patients" />
          {canWrite && (
            <button className="btn primary" onClick={() => setAdding(true)}>
              New patient
            </button>
          )}
        </div>
      </div>
      {adding && (
        <div className="card">
          <h2>New patient</h2>
          <PatientForm
            onCancel={() => setAdding(false)}
            onSave={async (identity) => {
              const r = await api.post<{ id: string }>('/api/patients', identity);
              go(`/patients/${r.id}`);
            }}
          />
        </div>
      )}
      {list && list.length === 0 && me.clinicKind === 'teaching' && me.role === 'admin' && (
        <div className="banner info">
          <b>No cases yet.</b>
          <span>
            Load six synthetic teaching cases (posterior canal, neck precautions, lateral canal, peripheral and central acute vestibular syndrome, pure downbeat).{' '}
            <button className="btn small" onClick={() => api.post('/api/teaching/seed').then(load)}>
              Load teaching cases
            </button>
          </span>
        </div>
      )}
      <div className="card" style={{ padding: 0 }}>
        <table className="list">
          <thead>
            <tr>
              <th>Patient</th>
              <th>MRN</th>
              <th>Last visit</th>
              <th>Working diagnosis</th>
            </tr>
          </thead>
          <tbody>
            {list === null && (
              <tr>
                <td colSpan={4} className="muted">
                  Loading…
                </td>
              </tr>
            )}
            {list && shown.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  No patients{needle ? ' match' : ' yet'}.
                </td>
              </tr>
            )}
            {shown.map((p) => (
              <tr key={p.id} className="click" onClick={() => go(`/patients/${p.id}`)}>
                <td>
                  <a href={`#/patients/${p.id}`} onClick={(e) => e.stopPropagation()}>
                    {p.identity.name}
                  </a>
                </td>
                <td className="muted">{p.identity.mrn ?? '—'}</td>
                <td>{p.lastVisit ?? <span className="muted">—</span>}</td>
                <td>
                  <SummaryTags s={p.lastSummary} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SummaryTags({ s }: { s: PatientListItem['lastSummary'] }) {
  if (!s) return <span className="muted">—</span>;
  return (
    <span className="row" style={{ gap: 6 }}>
      {s.alert && <span className="tag bad">Alert</span>}
      {s.dx.map((d) => (
        <span key={d} className={`tag ${d.startsWith('pc') ? 'pc' : d.startsWith('lc') ? 'lc' : d.startsWith('ac') ? 'ac' : d === 'Refer' ? 'bad' : ''}`}>
          {d}
        </span>
      ))}
      {s.hints && <span className={`tag ${s.hints === 'central' ? 'bad' : s.hints === 'peripheral' ? 'ok' : 'warn'}`}>HINTS+ {s.hints}</span>}
      {!s.dx.length && !s.hints && !s.alert && <span className="muted">—</span>}
    </span>
  );
}
