import { useState } from 'react';
import { api, ApiError } from '../api.ts';

export function Login({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'login' | 'create'>('login');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setErr('');
    setBusy(true);
    try {
      if (mode === 'login') await api.post('/api/auth/login', { email: f.email, password: f.password });
      else await api.post('/api/auth/register-clinic', { clinicName: f.clinicName, kind: f.kind, name: f.name, email: f.email, password: f.password });
      onDone();
    } catch (x) {
      setErr(x instanceof ApiError ? (x.issues?.map((i) => `${i.path}: ${i.message}`).join('; ') || x.message) : 'Could not reach the server');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="center">
      <form className="card stack" style={{ width: 380 }} onSubmit={submit}>
        <div>
          <h1>Vestibular Clinic</h1>
          <p className="muted small" style={{ margin: 0 }}>Assessment, diagnosis, treatment and follow-up for dizzy patients.</p>
        </div>
        {mode === 'create' && (
          <>
            <label className="f">
              Clinic name
              <input name="clinicName" required minLength={2} />
            </label>
            <label className="f">
              Clinic type
              <select name="kind" defaultValue="clinical">
                <option value="clinical">Clinical: real patients</option>
                <option value="teaching">Teaching: synthetic cases only, students allowed</option>
              </select>
            </label>
            <label className="f">
              Your name
              <input name="name" required />
            </label>
          </>
        )}
        <label className="f">
          Email
          <input name="email" type="email" required autoComplete="username" />
        </label>
        <label className="f">
          Password
          <input name="password" type="password" required minLength={mode === 'create' ? 12 : 1} autoComplete={mode === 'create' ? 'new-password' : 'current-password'} />
        </label>
        {err && <div className="error" role="alert">{err}</div>}
        <button className="btn primary" disabled={busy}>
          {mode === 'login' ? 'Sign in' : 'Create clinic'}
        </button>
        <button type="button" className="btn ghost small" onClick={() => setMode(mode === 'login' ? 'create' : 'login')}>
          {mode === 'login' ? 'New here? Create a clinic' : 'I have an account'}
        </button>
      </form>
    </div>
  );
}
