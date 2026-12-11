import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api.ts';

const linkOf = (token: string) => `${location.origin}/#/p/${token}`;

function LinkBox({ token, expiresAt }: { token: string; expiresAt: string }) {
  const [copied, setCopied] = useState(false);
  const url = linkOf(token);
  return (
    <div className="banner ok stack" style={{ gap: 6 }}>
      <b>Patient link (shown once)</b>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input readOnly value={url} aria-label="Patient link" onFocus={(e) => e.target.select()} style={{ flex: 1, minWidth: 0 }} />
        <button
          className="btn small"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <span className="small">
        Send it to the patient by a channel you trust, or let them open it on their phone now. Anyone with the link can see the exercises (not the patient's name). It
        expires on {expiresAt.slice(0, 10)}; you can withdraw it at any time.
      </span>
    </div>
  );
}

/** On the Plan & rehab tab: share the chosen exercises with the patient. */
export function ShareProgram({ visitId, exercises, readOnly }: { visitId: string; exercises: number; readOnly: boolean }) {
  const [note, setNote] = useState('');
  const [link, setLink] = useState<{ token: string; expiresAt: string } | null>(null);
  const [err, setErr] = useState('');
  return (
    <section className="card stack">
      <h3 style={{ margin: 0 }}>Share with the patient</h3>
      <p className="muted small" style={{ margin: 0 }}>
        The patient gets the {exercises} chosen exercises on their phone, with timers, a symptom diary and questionnaires. You see their adherence on the patient page.
        Sharing again replaces the previous program.
      </p>
      <label className="field">
        <span>Note to the patient (optional)</span>
        <input value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Start with the sitting versions" />
      </label>
      <div className="row">
        <button
          className="btn primary"
          disabled={readOnly || exercises === 0}
          onClick={async () => {
            setErr('');
            try {
              setLink(await api.post(`/api/visits/${visitId}/home-program`, note.trim() ? { note: note.trim() } : {}));
            } catch (e) {
              setErr(e instanceof ApiError ? e.message : 'Failed');
            }
          }}
        >
          Create patient link
        </button>
        {exercises === 0 && <span className="small muted">Choose exercises first.</span>}
        {err && <span className="error small">{err}</span>}
      </div>
      {link && <LinkBox {...link} />}
    </section>
  );
}

interface HomeResp {
  programs: { id: string; active: boolean; createdAt: string; exercises: string[]; link: { expiresAt: string; revoked: boolean; lastUsed: string | null } | null }[];
  days: { date: string; sessions: number; minutes: number; dizziness: number | null }[];
  diary: { at: string; dizziness: number; falls: boolean; note?: string }[];
  adherence: { activeDays28: number; percent: number };
}

/** On the patient page: adherence, diary and link management. */
export function HomeProgramCard({ patientId, canWrite }: { patientId: string; canWrite: boolean }) {
  const [h, setH] = useState<HomeResp | null>(null);
  const [link, setLink] = useState<{ token: string; expiresAt: string } | null>(null);
  const load = useCallback(() => {
    api.get<HomeResp>(`/api/patients/${patientId}/home`).then(setH);
  }, [patientId]);
  useEffect(load, [load]);
  if (!h || h.programs.length === 0) return null;
  const cur = h.programs[0]!;
  const maxMin = Math.max(5, ...h.days.map((d) => d.minutes));
  const linkLive = cur.active && cur.link && !cur.link.revoked && new Date(cur.link.expiresAt) > new Date();
  return (
    <div className="card stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>Home program</h2>
        <span className={`tag ${h.adherence.percent >= 60 ? 'ok' : h.adherence.percent >= 30 ? 'warn' : 'bad'}`}>
          Active {h.adherence.activeDays28} of 28 days
        </span>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Shared {cur.createdAt.slice(0, 10)} · {cur.exercises.length} exercises ·{' '}
        {linkLive ? `link valid until ${cur.link!.expiresAt.slice(0, 10)}${cur.link!.lastUsed ? `, last opened ${cur.link!.lastUsed.slice(0, 10)}` : ', not opened yet'}` : 'link withdrawn or expired'}
      </p>
      <div className="adh" role="img" aria-label={`Exercise minutes per day over 28 days; ${h.adherence.activeDays28} active days`}>
        {h.days.map((d) => (
          <div key={d.date} title={`${d.date}: ${d.sessions} sessions, ${d.minutes} min${d.dizziness != null ? `, dizziness ${d.dizziness}/10` : ''}`}>
            <i style={{ height: `${(d.minutes / maxMin) * 100}%` }} />
            {d.dizziness != null && <b style={{ bottom: `${d.dizziness * 10}%` }} />}
          </div>
        ))}
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Bars: exercise minutes per day (last 28 days). Dots: the patient's dizziness score (0–10).
      </p>
      {h.diary.length > 0 && (
        <details>
          <summary className="small">Diary ({h.diary.length})</summary>
          <ul className="tight small">
            {h.diary.map((e) => (
              <li key={e.at}>
                {e.at.slice(0, 10)} · dizziness {e.dizziness}/10{e.falls ? ' · fall or near-fall' : ''}
                {e.note ? ` · “${e.note}”` : ''}
              </li>
            ))}
          </ul>
        </details>
      )}
      {canWrite && (
        <div className="row">
          <button className="btn small" onClick={async () => setLink(await api.post(`/api/home-programs/${cur.id}/link`))}>
            {linkLive ? 'Issue a new link' : 'Re-activate with a new link'}
          </button>
          {linkLive && (
            <button
              className="btn small ghost"
              onClick={async () => {
                if (!confirm('Withdraw the patient link? The patient will no longer be able to open the program.')) return;
                await api.post(`/api/home-programs/${cur.id}/revoke`);
                setLink(null);
                load();
              }}
            >
              Withdraw link
            </button>
          )}
        </div>
      )}
      {link && <LinkBox {...link} />}
    </div>
  );
}
