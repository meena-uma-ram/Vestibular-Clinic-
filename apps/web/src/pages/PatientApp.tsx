import { useCallback, useEffect, useRef, useState } from 'react';
import { ABC_ITEMS, DHI_ITEMS, type DhiAnswer } from '@vcp/engine';

// The patient's own app: opened from the private link the clinic shares (#/p/<token>).
// The token is kept on this device only and sent as a bearer token, never in URLs.
const KEY = 'vcp_patient_token';

interface Exercise {
  key: string;
  name: string;
  cat: string;
  how: string[];
  progress: string[];
  seconds: number;
  safety?: string;
}
interface Program {
  clinicName: string;
  createdAt: string;
  note?: string;
  exercises: Exercise[];
  habituationMoves: string[];
  gaze: { frequency?: string; total: string; weeks: string } | null;
  balance: { total: string; weeks: string } | null;
  advice: string[];
}
interface State {
  program: Program;
  doneToday: Record<string, number>;
  streak: number;
  activeDays28: number;
  diary: { date: string; dizziness: number }[];
}

class LinkError extends Error {}
async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const token = localStorage.getItem(KEY);
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${token ?? ''}`, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (res.status === 401) throw new LinkError(data?.error ?? 'This link is not valid any more.');
  if (!res.ok) throw new Error(data?.error ?? res.statusText);
  return data as T;
}

/** Called by the router with the token from the link; stores it and removes it from the address bar. */
export function takeToken(token: string | undefined) {
  if (token && /^[A-Za-z0-9_-]{20,100}$/.test(token)) {
    localStorage.setItem(KEY, token);
    history.replaceState(null, '', '#/p');
  }
}

function useInstall() {
  useEffect(() => {
    if (!document.querySelector('link[rel=manifest]')) {
      const l = document.createElement('link');
      l.rel = 'manifest';
      l.href = '/patient.webmanifest';
      document.head.appendChild(l);
    }
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    document.title = 'My balance exercises';
  }, []);
}

type Tab = 'today' | 'diary' | 'questions' | 'help';

export function PatientApp() {
  useInstall();
  const [s, setS] = useState<State | null>(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>('today');
  const load = useCallback(() => {
    call<State>('GET', '/api/p/program')
      .then((x) => {
        setS(x);
        setErr('');
      })
      .catch((e) => setErr(e instanceof LinkError ? e.message : 'Could not load your program. Check your internet connection and try again.'));
  }, []);
  useEffect(load, [load]);

  if (err)
    return (
      <div className="papp">
        <div className="pcard">
          <h1>My balance exercises</h1>
          <p>{err}</p>
          <button className="btn" onClick={load}>
            Try again
          </button>
        </div>
      </div>
    );
  if (!s) return <div className="papp center muted">Loading…</div>;
  const p = s.program;
  const done = p.exercises.filter((e) => s.doneToday[e.key]).length;

  return (
    <div className="papp">
      <header className="phead">
        <div>
          <small>{p.clinicName}</small>
          <h1>My balance exercises</h1>
        </div>
        <div className="pstat" aria-label={`${s.streak} day streak`}>
          <b>{s.streak}</b>
          <small>day streak</small>
        </div>
      </header>
      <nav className="ptabs" role="tablist">
        {(
          [
            ['today', 'Today'],
            ['diary', 'Diary'],
            ['questions', 'Questionnaires'],
            ['help', 'Help'],
          ] as [Tab, string][]
        ).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </nav>
      {tab === 'today' && (
        <>
          <div className="pcard">
            <div className="pprog" aria-label={`${done} of ${p.exercises.length} exercises done today`}>
              <i style={{ width: `${(done / Math.max(1, p.exercises.length)) * 100}%` }} />
            </div>
            <p style={{ margin: '8px 0 0' }}>
              <b>
                {done} of {p.exercises.length}
              </b>{' '}
              exercises done today · active on {s.activeDays28} of the last 28 days
            </p>
            {p.gaze && (
              <p className="small" style={{ margin: '6px 0 0' }}>
                Eye exercises: {p.gaze.frequency}, {p.gaze.total}, for {p.gaze.weeks}.
              </p>
            )}
            {p.balance && (
              <p className="small" style={{ margin: '4px 0 0' }}>
                Balance and walking: {p.balance.total}, for {p.balance.weeks}.
              </p>
            )}
            {p.note && (
              <p className="pnote">
                <b>From your clinician:</b> {p.note}
              </p>
            )}
          </div>
          {p.exercises.map((e) => (
            <ExerciseCard key={e.key} e={e} moves={e.key === 'hab' ? p.habituationMoves : []} count={s.doneToday[e.key] ?? 0} onDone={load} />
          ))}
        </>
      )}
      {tab === 'diary' && <Diary s={s} onSaved={load} />}
      {tab === 'questions' && <Questionnaires />}
      {tab === 'help' && (
        <div className="pcard">
          <h2>Safety</h2>
          <ul>
            {p.advice.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          <p className="small muted">This program was set by {p.clinicName}. Contact them if you have questions or the exercises make you much worse.</p>
          <button
            className="btn ghost"
            onClick={() => {
              if (confirm('Remove your program from this device? You will need the link from your clinic again.')) {
                localStorage.removeItem(KEY);
                location.reload();
              }
            }}
          >
            Remove from this device
          </button>
        </div>
      )}
    </div>
  );
}

function ExerciseCard({ e, moves, count, onDone }: { e: Exercise; moves: string[]; count: number; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(e.seconds);
  const [running, setRunning] = useState(false);
  const [ask, setAsk] = useState(false);
  const [symptom, setSymptom] = useState(2);
  const [busy, setBusy] = useState(false);
  const started = useRef(0);
  const tick = useRef(0);
  useEffect(() => () => clearInterval(tick.current), []);
  const start = () => {
    started.current = started.current || Date.now();
    setRunning(true);
    tick.current = window.setInterval(() => {
      setLeft((l) => {
        if (l <= 1) {
          clearInterval(tick.current);
          setRunning(false);
          setAsk(true);
          try {
            navigator.vibrate?.([200, 100, 200]);
          } catch {
            /* not supported */
          }
          return 0;
        }
        return l - 1;
      });
    }, 1000);
  };
  const pause = () => {
    clearInterval(tick.current);
    setRunning(false);
  };
  const save = async () => {
    setBusy(true);
    const secs = e.seconds ? e.seconds - left : started.current ? Math.round((Date.now() - started.current) / 1000) : 60;
    try {
      await call('POST', '/api/p/session', { exercise: e.key, seconds: Math.max(0, Math.min(7200, secs || 60)), symptom });
      setAsk(false);
      setLeft(e.seconds);
      started.current = 0;
      onDone();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`pcard pex${count ? ' done' : ''}`}>
      <button className="pexhead" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          <small>{e.cat}</small>
          <b>{e.name}</b>
        </span>
        {count > 0 && <span className="tag ok">Done{count > 1 ? ` ×${count}` : ''}</span>}
      </button>
      {open && (
        <>
          {e.safety && <p className="pwarn">⚠ {e.safety}</p>}
          <ol>
            {e.how.map((h) => (
              <li key={h}>{h}</li>
            ))}
            {moves.length > 0 && <li>Your movements: {moves.join('; ')}.</li>}
          </ol>
          <p className="small muted">When it is easy: {e.progress.join(' → ')}</p>
        </>
      )}
      {!ask ? (
        <div className="row">
          {e.seconds > 0 ? (
            <>
              <span className="ptimer" aria-live="polite">
                {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
              </span>
              {running ? (
                <button className="btn" onClick={pause}>
                  Pause
                </button>
              ) : (
                <button className="btn primary" onClick={start}>
                  {left < e.seconds ? 'Resume' : 'Start timer'}
                </button>
              )}
              {left < e.seconds && !running && (
                <button className="btn ghost" onClick={() => setAsk(true)}>
                  Finish
                </button>
              )}
            </>
          ) : (
            <button
              className="btn primary"
              onClick={() => {
                started.current = started.current || Date.now() - 60_000;
                setAsk(true);
              }}
            >
              I did this
            </button>
          )}
        </div>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          <label>
            How dizzy did it make you? <b>{symptom}</b> / 10
            <input type="range" min={0} max={10} value={symptom} onChange={(x) => setSymptom(Number(x.target.value))} style={{ width: '100%' }} />
          </label>
          <div className="row">
            <button className="btn primary" disabled={busy} onClick={save}>
              Save
            </button>
            <button className="btn ghost" onClick={() => setAsk(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Diary({ s, onSaved }: { s: State; onSaved: () => void }) {
  const [dizzy, setDizzy] = useState(3);
  const [falls, setFalls] = useState(false);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const last = s.diary.slice(-14);
  return (
    <>
      <div className="pcard stack">
        <h2>How are you today?</h2>
        <label>
          Dizziness today: <b>{dizzy}</b> / 10 <small className="muted">(0 = none, 10 = worst)</small>
          <input type="range" min={0} max={10} value={dizzy} onChange={(e) => setDizzy(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <label className="row" style={{ gap: 8 }}>
          <input type="checkbox" checked={falls} onChange={(e) => setFalls(e.target.checked)} /> I fell or nearly fell today
        </label>
        <label>
          Anything else? <small className="muted">(optional)</small>
          <textarea value={note} maxLength={500} rows={3} onChange={(e) => setNote(e.target.value)} style={{ width: '100%' }} />
        </label>
        <div className="row">
          <button
            className="btn primary"
            onClick={async () => {
              await call('POST', '/api/p/diary', { dizziness: dizzy, falls, ...(note.trim() ? { note: note.trim() } : {}) });
              setNote('');
              setMsg('Saved. Thank you.');
              onSaved();
            }}
          >
            Save
          </button>
          {msg && <span className="small" role="status">{msg}</span>}
        </div>
      </div>
      {last.length > 0 && (
        <div className="pcard">
          <h2>Your last two weeks</h2>
          <div className="pchart" role="img" aria-label={`Dizziness scores: ${last.map((d) => `${d.date} ${d.dizziness}`).join(', ')}`}>
            {last.map((d, i) => (
              <div key={i} title={`${d.date}: ${d.dizziness}/10`}>
                <i style={{ height: `${d.dizziness * 10}%` }} />
                <small>{d.date.slice(8)}</small>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function Questionnaires() {
  const [which, setWhich] = useState<'DHI' | 'ABC' | null>(null);
  const [dhi, setDhi] = useState<Record<number, DhiAnswer>>({});
  const [abc, setAbc] = useState<(number | null)[]>(Array(16).fill(null));
  const [result, setResult] = useState('');
  if (!which)
    return (
      <div className="pcard stack">
        <h2>Questionnaires</h2>
        <p>Your clinic uses these to see how you are improving. Fill one in when they ask you to, or every 2–4 weeks.</p>
        <button className="btn" onClick={() => setWhich('DHI')}>
          Dizziness Handicap Inventory (25 questions)
        </button>
        <button className="btn" onClick={() => setWhich('ABC')}>
          Balance Confidence scale (16 questions)
        </button>
        {result && <p role="status">{result}</p>}
      </div>
    );
  const complete = which === 'DHI' ? Object.keys(dhi).length === DHI_ITEMS.length : abc.every((x) => x != null);
  return (
    <div className="pcard stack">
      <h2>{which === 'DHI' ? 'Dizziness Handicap Inventory' : 'Activities-specific Balance Confidence'}</h2>
      <p className="small muted">
        {which === 'DHI'
          ? 'Answer each question about the effect of your dizziness or unsteadiness.'
          : 'How confident are you that you will not lose your balance or become unsteady? 0% = no confidence, 100% = completely confident.'}
      </p>
      {which === 'DHI'
        ? DHI_ITEMS.map((q) => (
            <fieldset key={q.n} className="pq">
              <legend>
                {q.n}. {q.text}
              </legend>
              <div className="chips">
                {(['yes', 'sometimes', 'no'] as const).map((a) => (
                  <button key={a} type="button" className="chip" aria-pressed={dhi[q.n] === a} onClick={() => setDhi({ ...dhi, [q.n]: a })}>
                    {a === 'yes' ? 'Yes' : a === 'sometimes' ? 'Sometimes' : 'No'}
                  </button>
                ))}
              </div>
            </fieldset>
          ))
        : ABC_ITEMS.map((t, i) => (
            <fieldset key={t} className="pq">
              <legend>
                {i + 1}. {t}
              </legend>
              <select
                aria-label={t}
                value={abc[i] ?? ''}
                onChange={(e) => {
                  const n = [...abc];
                  n[i] = e.target.value === '' ? null : Number(e.target.value);
                  setAbc(n);
                }}
              >
                <option value="">Choose…</option>
                {Array.from({ length: 11 }, (_, k) => k * 10).map((v) => (
                  <option key={v} value={v}>
                    {v}%
                  </option>
                ))}
              </select>
            </fieldset>
          ))}
      <div className="row">
        <button
          className="btn primary"
          disabled={!complete}
          onClick={async () => {
            const r = await call<{ value: number }>('POST', '/api/p/questionnaire', which === 'DHI' ? { measure: 'DHI', answers: dhi } : { measure: 'ABC', answers: abc });
            setResult(`Sent to your clinic. Your ${which} score is ${Math.round(r.value)}${which === 'ABC' ? '%' : ''}.`);
            setWhich(null);
            setDhi({});
            setAbc(Array(16).fill(null));
          }}
        >
          Send to my clinic
        </button>
        <button className="btn ghost" onClick={() => setWhich(null)}>
          Cancel
        </button>
        {!complete && <span className="small muted">Answer every question to send.</span>}
      </div>
    </div>
  );
}
