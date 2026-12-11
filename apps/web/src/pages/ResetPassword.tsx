import { useState } from 'react';
import { api, errText } from '../api.ts';

/** Opened from an administrator's reset link: #/reset/<token>. */
export function ResetPassword({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  if (done)
    return (
      <div className="center">
        <div className="card stack" style={{ width: 380 }}>
          <h1>Password changed</h1>
          <p className="small">You have been signed out on every device. Sign in with your new password.</p>
          <a className="btn primary" href="#/patients" onClick={() => setTimeout(() => location.reload())}>Sign in</a>
        </div>
      </div>
    );
  return (
    <div className="center">
      <form
        className="card stack"
        style={{ width: 380 }}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
          if (f.next !== f.again) return setErr('The passwords do not match');
          setErr('');
          try {
            await api.post('/api/auth/reset', { token, password: f.next });
            history.replaceState(null, '', '#/patients');
            setDone(true);
          } catch (x) {
            setErr(errText(x));
          }
        }}
      >
        <h1>Choose a new password</h1>
        <p className="muted small" style={{ margin: 0 }}>At least 12 characters. A few unrelated words works well. This link works once, for one hour.</p>
        <label className="f">
          New password
          <input name="next" type="password" required minLength={12} autoComplete="new-password" autoFocus />
        </label>
        <label className="f">
          New password again
          <input name="again" type="password" required minLength={12} autoComplete="new-password" />
        </label>
        {err && <div className="error" role="alert">{err}</div>}
        <button className="btn primary">Set password</button>
      </form>
    </div>
  );
}
