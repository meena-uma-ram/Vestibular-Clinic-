import { useEffect, useState } from 'react';
import { api, ApiError, download, errText, type Me } from '../api.ts';

interface Stats {
  patients: number;
  visitsLast30Days: number;
  diagnoses: { code: string; n: number }[];
}
interface Member {
  id: string;
  name: string;
  email: string;
  role: string;
  mfa: boolean;
  last_seen: string | null;
}
interface AuditRow {
  at: string;
  action: string;
  entity: string | null;
  entity_id: string | null;
  user_name: string | null;
  ip: string | null;
}

export function Clinic({ me }: { me: Me }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [err, setErr] = useState('');
  const admin = me.role === 'admin';
  const load = () => {
    api.get<Stats>('/api/clinic/stats').then(setStats);
    if (admin) {
      api.get<Member[]>('/api/clinic/members').then(setMembers);
      api.get<AuditRow[]>('/api/clinic/audit?limit=100').then(setAudit);
    }
  };
  useEffect(load, [me.clinicId]);
  const maxDx = Math.max(1, ...(stats?.diagnoses.map((d) => d.n) ?? []));

  return (
    <div className="stack">
      <h1>{me.clinics.find((c) => c.id === me.clinicId)?.name}</h1>
      {stats && (
        <div className="grid2">
          <div className="card">
            <div className="kpis">
              <div className="kpi">
                <b>{stats.patients}</b>
                <small>patients</small>
              </div>
              <div className="kpi">
                <b>{stats.visitsLast30Days}</b>
                <small>visits, last 30 days</small>
              </div>
            </div>
          </div>
          <div className="card">
            <h3>Working diagnoses (all visits)</h3>
            {stats.diagnoses.length === 0 && <p className="muted small">None yet.</p>}
            {stats.diagnoses.map((d) => (
              <div key={d.code} className="row small" style={{ gap: 8, margin: '3px 0' }}>
                <span style={{ width: 170 }}>{d.code}</span>
                <span style={{ flex: 1, background: '#eef2f5', borderRadius: 4, height: 10 }}>
                  <span style={{ display: 'block', width: `${(d.n / maxDx) * 100}%`, height: 10, background: '#0d6e8a', borderRadius: 4 }} />
                </span>
                <span style={{ width: 28, textAlign: 'right' }}>{d.n}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="grid2">
        <ProfileForm
          title="Your details for reports"
          fields={[
            ['qualification', 'Qualification / role', 'e.g. Audiologist, MSc'],
            ['regNo', 'Registration number', ''],
          ]}
          initial={me.user.profile ?? {}}
          url="/api/me/profile"
        />
        {admin && (
          <ProfileForm
            title="Clinic letterhead"
            fields={[
              ['address', 'Address', ''],
              ['phone', 'Phone', ''],
            ]}
            initial={me.clinicProfile ?? {}}
            url="/api/clinic/profile"
          />
        )}
      </div>
      {admin && (
        <div className="card stack">
          <h2>Team</h2>
          <RequireMfa me={me} members={members} />
          <table className="list members">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Two-step</th>
                <th>Last active</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <MemberRow key={m.id} m={m} self={m.id === me.user.id} onChange={load} />
              ))}
            </tbody>
          </table>
          <form
            className="row"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
              setErr('');
              try {
                await api.post('/api/clinic/members', { name: f.name, email: f.email, role: f.role, ...(f.password ? { password: f.password } : {}) });
                form.reset();
                load();
              } catch (x) {
                setErr(x instanceof ApiError ? x.message : 'Failed');
              }
            }}
          >
            <input name="name" placeholder="Name" aria-label="Name" required />
            <input name="email" type="email" placeholder="Email" aria-label="Email" required />
            <select name="role" defaultValue="clinician" aria-label="Role">
              <option value="clinician">Clinician</option>
              <option value="admin">Administrator</option>
              {me.clinicKind === 'teaching' && <option value="student">Student (read-only)</option>}
            </select>
            <input name="password" type="password" placeholder="Initial password (new users)" aria-label="Initial password (new users)" minLength={12} autoComplete="new-password" />
            <button className="btn primary">Add</button>
            {err && <span className="error">{err}</span>}
          </form>
        </div>
      )}
      {admin && <RecordsAndData me={me} />}
      {admin && (
        <div className="card" style={{ padding: 0 }}>
          <h2 style={{ padding: '14px 18px 0' }}>Audit log</h2>
          <p className="muted small" style={{ padding: '0 18px' }}>
            Every sign-in, every opening and change of a patient record, and every AI assistant request.
          </p>
          <table className="list small">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Action</th>
                <th>Record</th>
              </tr>
            </thead>
            <tbody>
              {audit.map((a, i) => (
                <tr key={i}>
                  <td>{new Date(a.at).toLocaleString()}</td>
                  <td>{a.user_name ?? '—'}</td>
                  <td>{a.action}</td>
                  <td className="muted">{a.entity ? `${a.entity} ${a.entity_id?.slice(0, 8) ?? ''}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ProfileForm({ title, fields, initial, url }: { title: string; fields: [string, string, string][]; initial: Record<string, string | undefined>; url: string }) {
  const [msg, setMsg] = useState('');
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const body = Object.fromEntries(Object.entries(f).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, v.trim()]));
        try {
          await api.put(url, body);
          setMsg('Saved');
        } catch (x) {
          setMsg(x instanceof ApiError ? x.message : 'Failed');
        }
      }}
    >
      <h3 style={{ margin: 0 }}>{title}</h3>
      {fields.map(([k, l, ph]) => (
        <label key={k} className="field">
          <span>{l}</span>
          <input name={k} defaultValue={initial[k] ?? ''} placeholder={ph} maxLength={k === 'address' ? 300 : 120} />
        </label>
      ))}
      <div className="row">
        <button className="btn">Save</button>
        {msg && <span className="small muted" role="status">{msg}</span>}
      </div>
    </form>
  );
}

function RequireMfa({ me, members }: { me: Me; members: Member[] }) {
  const [on, setOn] = useState(me.requireMfa);
  const [err, setErr] = useState('');
  const without = members.filter((m) => !m.mfa).length;
  return (
    <div className={on ? 'small' : 'callout'}>
      <label className="row" style={{ gap: 8 }}>
        <input
          type="checkbox"
          checked={on}
          onChange={async (e) => {
            const v = e.target.checked;
            setErr('');
            try {
              await api.put('/api/clinic/security', { requireMfa: v });
              setOn(v);
            } catch (x) {
              setErr(errText(x));
            }
          }}
        />
        <b>Require two-step sign-in for everyone in this clinic</b>
      </label>
      <div className="small" style={{ marginTop: 4 }}>
        {on
          ? `Members without it must set it up at their next request. ${without ? `${without} member(s) have not set it up yet.` : 'Everyone has set it up.'}`
          : me.clinicKind === 'clinical'
            ? 'Strongly recommended for clinics with real patient records. Turn it on for your own account first (your account page).'
            : 'Optional for teaching clinics.'}
      </div>
      {err && <div className="error" role="alert">{err}</div>}
    </div>
  );
}

function MemberRow({ m, self, onChange }: { m: Member; self: boolean; onChange: () => void }) {
  const [link, setLink] = useState('');
  const [msg, setMsg] = useState('');
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setMsg('');
    try {
      await fn();
      setMsg(done);
      onChange();
    } catch (x) {
      setMsg(errText(x));
    }
  };
  return (
    <>
      <tr>
        <td>{m.name}{self && <span className="muted"> (you)</span>}</td>
        <td>{m.email}</td>
        <td>{m.role}</td>
        <td>{m.mfa ? <span className="tag ok">On</span> : <span className="tag warn">Off</span>}</td>
        <td className="small muted">{m.last_seen ? new Date(m.last_seen).toLocaleString() : 'Never'}</td>
        <td>
          {!self && (
            <div className="row">
              <button
                className="btn ghost small"
                onClick={() =>
                  act(async () => {
                    const r = await api.post<{ token: string }>(`/api/clinic/members/${m.id}/reset-link`);
                    setLink(`${location.origin}${location.pathname}#/reset/${r.token}`);
                  }, '')
                }
              >
                Password reset link
              </button>
              {m.mfa && (
                <button className="btn ghost small" onClick={() => confirm(`Turn off two-step sign-in for ${m.name}? Use this when they have lost their phone and recovery codes.`) && act(() => api.post(`/api/clinic/members/${m.id}/reset-mfa`), 'Two-step sign-in reset')}>
                  Reset two-step
                </button>
              )}
              <button className="btn ghost small" onClick={() => act(() => api.post(`/api/clinic/members/${m.id}/sign-out`), 'Signed out')}>
                Sign out
              </button>
              <button className="btn ghost small" onClick={() => confirm(`Remove ${m.name} from this clinic?`) && act(() => api.del(`/api/clinic/members/${m.id}`), 'Removed')}>
                Remove
              </button>
            </div>
          )}
          {msg && <div className="small" role="status">{msg}</div>}
        </td>
      </tr>
      {link && (
        <tr>
          <td colSpan={6}>
            <div className="small">
              Give this link to {m.name} privately (in person or a secure message). It works once, for one hour. It is not shown again.
            </div>
            <div className="row" style={{ marginTop: 4 }}>
              <span className="linkbox" style={{ flex: 1 }}>{link}</span>
              <button className="btn small" onClick={() => navigator.clipboard?.writeText(link)}>Copy</button>
              <button className="btn ghost small" onClick={() => setLink('')}>Hide</button>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

interface Due {
  id: string;
  name: string;
  synthetic: boolean;
  lastActivity: string;
}

function RecordsAndData({ me }: { me: Me }) {
  const [ret, setRet] = useState<{ years: number; due: Due[] } | null>(null);
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState<'' | 'export' | 'erase' | 'close'>('');
  const clinicName = me.clinics.find((c) => c.id === me.clinicId)?.name ?? '';
  const load = () => {
    api.get<{ years: number; due: Due[] }>('/api/clinic/retention').then((r) => {
      setRet(r);
      setPick(new Set());
    });
  };
  useEffect(load, [me.clinicId]);
  const form = (e: React.FormEvent<HTMLFormElement>) => Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;

  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>Records and data</h2>
      {ret && (
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api.put('/api/clinic/retention', { years: Number(form(e).years) });
              setMsg('Retention period saved');
              load();
            } catch (x) {
              setMsg(errText(x));
            }
          }}
        >
          <label className="row small" style={{ gap: 8 }}>
            Review records with no activity for
            <input name="years" type="number" min={1} max={100} defaultValue={ret.years} style={{ width: 70 }} />
            years
          </label>
          <button className="btn small">Save</button>
          <span className="small muted">Set this to your local legal minimum for keeping clinical records (often 8 years for adults; longer for children).</span>
        </form>
      )}
      {ret && (
        <div>
          {ret.due.length === 0 ? (
            <p className="small muted" style={{ margin: 0 }}>No records are past the retention period.</p>
          ) : (
            <>
              <p className="small" style={{ margin: '0 0 6px' }}>
                {ret.due.length} record(s) have had no activity for over {ret.years} years. Review them, then erase the ones you no longer need to keep.
              </p>
              <table className="list small">
                <thead>
                  <tr>
                    <th />
                    <th>Patient</th>
                    <th>Last activity</th>
                  </tr>
                </thead>
                <tbody>
                  {ret.due.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Select ${d.name}`}
                          checked={pick.has(d.id)}
                          onChange={(e) => {
                            const n = new Set(pick);
                            if (e.target.checked) n.add(d.id);
                            else n.delete(d.id);
                            setPick(n);
                          }}
                        />
                      </td>
                      <td>
                        <a href={`#/patients/${d.id}`}>{d.name}</a> {d.synthetic && <span className="tag teach">Synthetic</span>}
                      </td>
                      <td>{d.lastActivity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button className="btn small" disabled={!pick.size} onClick={() => setOpen('erase')}>
                Erase {pick.size || ''} selected…
              </button>
            </>
          )}
        </div>
      )}
      <div className="row">
        <button className="btn" onClick={() => setOpen(open === 'export' ? '' : 'export')}>Export the whole clinic…</button>
        <button className="btn ghost danger" onClick={() => setOpen(open === 'close' ? '' : 'close')}>Close this clinic…</button>
      </div>
      {open === 'export' && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setMsg('Preparing export…');
            try {
              setMsg(`Saved ${await download('/api/clinic/export', { password: form(e).password })}`);
              setOpen('');
            } catch (x) {
              setMsg(errText(x));
            }
          }}
        >
          <p className="small" style={{ margin: 0 }}>
            One file with every patient, visit, questionnaire and home program, decrypted, plus the team and audit log. Use it to move to another system. Store
            it encrypted and delete it when done.
          </p>
          <label className="f">
            Your password
            <input name="password" type="password" required autoComplete="current-password" />
          </label>
          <div>
            <button className="btn primary">Download export</button>
          </div>
        </form>
      )}
      {open === 'erase' && (
        <form
          className="stack card danger"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const r = await api.post<{ erased: number }>('/api/patients/erase', { ids: [...pick], password: form(e).password });
              setMsg(`Erased ${r.erased} record(s)`);
              setOpen('');
              load();
            } catch (x) {
              setMsg(errText(x));
            }
          }}
        >
          <p className="small" style={{ margin: 0 }}>
            Permanently erase {pick.size} record(s), with all their visits, questionnaires and home programs. Copies remain in backups until they expire.
          </p>
          <label className="f">
            Your password
            <input name="password" type="password" required autoComplete="current-password" />
          </label>
          <div className="row">
            <button className="btn danger">Erase permanently</button>
            <button type="button" className="btn ghost" onClick={() => setOpen('')}>Cancel</button>
          </div>
        </form>
      )}
      {open === 'close' && (
        <form
          className="stack card danger"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = form(e);
            try {
              await api.post('/api/clinic/close', { password: f.password, confirm: f.confirm });
              location.hash = '#/patients';
              location.reload();
            } catch (x) {
              setMsg(errText(x));
            }
          }}
        >
          <h3 style={{ margin: 0 }}>Close {clinicName}</h3>
          <p className="small" style={{ margin: 0 }}>
            Permanently deletes this clinic: every patient record, visit, questionnaire, home program and patient link, and removes everyone's access. Export the
            clinic first. Copies remain in backups until they expire.
          </p>
          <label className="f">
            Type the clinic name: <b>{clinicName}</b>
            <input name="confirm" required autoComplete="off" />
          </label>
          <label className="f">
            Your password
            <input name="password" type="password" required autoComplete="current-password" />
          </label>
          <div className="row">
            <button className="btn danger">Close clinic permanently</button>
            <button type="button" className="btn ghost" onClick={() => setOpen('')}>Cancel</button>
          </div>
        </form>
      )}
      {msg && <div className="small" role="status">{msg}</div>}
    </div>
  );
}
