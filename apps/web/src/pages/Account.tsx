import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api, errText, type Me } from '../api.ts';

interface Security {
  mfa: boolean;
  recoveryCodesLeft: number;
  passwordChangedAt: string;
  requiredBy: string[];
}
interface Session {
  id: string;
  clinic: string;
  created_at: string;
  last_seen: string;
  ip: string | null;
  user_agent: string | null;
  mfa: boolean;
  current: boolean;
}

/** A short device description from a user-agent string. */
export function device(ua: string | null) {
  if (!ua) return 'Unknown device';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const br = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${br} on ${os}`;
}

export function Account({ me, onChange }: { me: Me; onChange: () => void }) {
  const [sec, setSec] = useState<Security | null>(null);
  const load = () => {
    api.get<Security>('/api/me/security').then(setSec);
  };
  useEffect(load, []);
  return (
    <div className="stack">
      <h1>Your account</h1>
      <p className="muted" style={{ marginTop: -8 }}>
        {me.user.name} · {me.user.email}
      </p>
      <div className="grid2">
        {sec && <TwoStep sec={sec} onChange={() => { load(); onChange(); }} />}
        <ChangePassword changedAt={sec?.passwordChangedAt} />
      </div>
      <Sessions />
    </div>
  );
}

/** Set up an authenticator app: QR code, confirm with a code, then show recovery codes once. */
export function MfaSetup({ onDone }: { onDone: () => void }) {
  const [setup, setSetup] = useState<{ secret: string; uri: string; qr: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [err, setErr] = useState('');
  const start = async () => {
    setErr('');
    try {
      const s = await api.post<{ secret: string; uri: string }>('/api/me/mfa/setup');
      setSetup({ ...s, qr: await QRCode.toDataURL(s.uri, { margin: 1, width: 200 }) });
    } catch (x) {
      setErr(errText(x));
    }
  };
  if (codes) return <RecoveryCodes codes={codes} onDone={onDone} />;
  if (!setup)
    return (
      <div className="stack">
        <p className="small">
          Use an authenticator app on your phone (for example Google Authenticator, Microsoft Authenticator, 1Password or Aegis). After your password, you will
          type the 6-digit code it shows.
        </p>
        <div>
          <button className="btn primary" onClick={start}>Set up two-step sign-in</button>
        </div>
        {err && <div className="error" role="alert">{err}</div>}
      </div>
    );
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const code = String(new FormData(e.currentTarget).get('code') ?? '');
        setErr('');
        try {
          const r = await api.post<{ recoveryCodes: string[] }>('/api/me/mfa/enable', { code });
          setCodes(r.recoveryCodes);
        } catch (x) {
          setErr(errText(x));
        }
      }}
    >
      <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
        <li>In your authenticator app, add an account and scan this code.</li>
        <li>Type the 6-digit code the app shows.</li>
      </ol>
      <img src={setup.qr} width={200} height={200} alt="QR code for your authenticator app" style={{ border: '1px solid var(--line, #dde3e8)', borderRadius: 8 }} />
      <details className="small">
        <summary>Can't scan? Enter this key instead</summary>
        <code style={{ wordBreak: 'break-all', userSelect: 'all' }}>{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code>
      </details>
      <label className="f">
        6-digit code
        <input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} autoFocus />
      </label>
      {err && <div className="error" role="alert">{err}</div>}
      <div>
        <button className="btn primary">Turn on</button>
      </div>
    </form>
  );
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <div className="stack">
      <div className="callout">
        <b>Save these recovery codes now.</b> Each one signs you in once if you lose your phone. They will not be shown again.
      </div>
      <pre className="codes" aria-label="Recovery codes">{codes.join('\n')}</pre>
      <div className="row">
        <button className="btn" type="button" onClick={() => navigator.clipboard?.writeText(codes.join('\n'))}>Copy</button>
        <button
          className="btn"
          type="button"
          onClick={() => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([`Vestibular Clinic recovery codes\n\n${codes.join('\n')}\n`], { type: 'text/plain' }));
            a.download = 'vestibular-clinic-recovery-codes.txt';
            a.click();
          }}
        >
          Download
        </button>
      </div>
      <label className="row small">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I have saved my recovery codes somewhere safe
      </label>
      <div>
        <button className="btn primary" disabled={!saved} onClick={onDone}>Done</button>
      </div>
    </div>
  );
}

function TwoStep({ sec, onChange }: { sec: Security; onChange: () => void }) {
  const [mode, setMode] = useState<'' | 'off' | 'codes'>('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [err, setErr] = useState('');
  if (codes) return <div className="card"><h3>New recovery codes</h3><RecoveryCodes codes={codes} onDone={() => { setCodes(null); setMode(''); onChange(); }} /></div>;
  return (
    <div className="card stack">
      <h3 style={{ margin: 0 }}>
        Two-step sign-in <span className={`tag ${sec.mfa ? 'ok' : 'warn'}`}>{sec.mfa ? 'On' : 'Off'}</span>
      </h3>
      {!sec.mfa && <MfaSetup onDone={onChange} />}
      {sec.mfa && (
        <>
          <p className="small" style={{ margin: 0 }}>
            {sec.recoveryCodesLeft} of 10 recovery codes left.
            {sec.requiredBy.length > 0 && <> Required by {sec.requiredBy.join(', ')}.</>}
          </p>
          <div className="row">
            <button className="btn" onClick={() => setMode(mode === 'codes' ? '' : 'codes')}>New recovery codes</button>
            {sec.requiredBy.length === 0 && <button className="btn ghost" onClick={() => setMode(mode === 'off' ? '' : 'off')}>Turn off</button>}
          </div>
          {mode && (
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
                setErr('');
                try {
                  if (mode === 'codes') setCodes((await api.post<{ recoveryCodes: string[] }>('/api/me/mfa/recovery-codes', { password: f.password })).recoveryCodes);
                  else {
                    await api.post('/api/me/mfa/disable', { password: f.password, code: f.code });
                    setMode('');
                    onChange();
                  }
                } catch (x) {
                  setErr(errText(x));
                }
              }}
            >
              <label className="f">
                Your password
                <input name="password" type="password" required autoComplete="current-password" />
              </label>
              {mode === 'off' && (
                <label className="f">
                  Code from your app
                  <input name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} />
                </label>
              )}
              {err && <div className="error" role="alert">{err}</div>}
              <div>
                <button className="btn primary">{mode === 'off' ? 'Turn off two-step sign-in' : 'Make new codes (old ones stop working)'}</button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}

function ChangePassword({ changedAt }: { changedAt?: string }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
        if (f.next !== f.again) return setMsg({ ok: false, text: 'The new passwords do not match' });
        try {
          await api.post('/api/me/password', { current: f.current, next: f.next });
          form.reset();
          setMsg({ ok: true, text: 'Password changed. Your other devices have been signed out.' });
        } catch (x) {
          setMsg({ ok: false, text: errText(x) });
        }
      }}
    >
      <h3 style={{ margin: 0 }}>Password</h3>
      {changedAt && <p className="small muted" style={{ margin: 0 }}>Last changed {new Date(changedAt).toLocaleDateString()}</p>}
      <label className="f">
        Current password
        <input name="current" type="password" required autoComplete="current-password" />
      </label>
      <label className="f">
        New password (12+ characters; a few unrelated words works well)
        <input name="next" type="password" required minLength={12} autoComplete="new-password" />
      </label>
      <label className="f">
        New password again
        <input name="again" type="password" required minLength={12} autoComplete="new-password" />
      </label>
      {msg && <div className={msg.ok ? 'small' : 'error'} role="status">{msg.text}</div>}
      <div>
        <button className="btn">Change password</button>
      </div>
    </form>
  );
}

function Sessions() {
  const [list, setList] = useState<Session[]>([]);
  const load = () => {
    api.get<Session[]>('/api/me/sessions').then(setList);
  };
  useEffect(load, []);
  const others = list.filter((s) => !s.current).length;
  return (
    <div className="card" style={{ padding: 0 }}>
      <div className="row" style={{ padding: '14px 18px 0', justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>Where you're signed in</h3>
        {others > 0 && (
          <button className="btn small" onClick={async () => { await api.post('/api/me/sessions/revoke-others'); load(); }}>
            Sign out everywhere else
          </button>
        )}
      </div>
      <table className="list small">
        <thead>
          <tr>
            <th>Device</th>
            <th>Clinic</th>
            <th>Signed in</th>
            <th>Last active</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {list.map((s) => (
            <tr key={s.id}>
              <td>
                {device(s.user_agent)} {s.ip && <span className="muted">· {s.ip}</span>} {s.mfa && <span className="tag ok">2-step</span>}
              </td>
              <td>{s.clinic}</td>
              <td>{new Date(s.created_at).toLocaleString()}</td>
              <td>{new Date(s.last_seen).toLocaleString()}</td>
              <td>
                {s.current ? (
                  <span className="muted">This device</span>
                ) : (
                  <button className="btn ghost small" onClick={async () => { await api.del(`/api/me/sessions/${s.id}`); load(); }}>
                    Sign out
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
