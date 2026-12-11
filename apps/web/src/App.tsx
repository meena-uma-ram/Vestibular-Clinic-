import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { api, ApiError, type Me } from './api.ts';
import { Login } from './pages/Login.tsx';
import { Patients } from './pages/Patients.tsx';
import { Patient } from './pages/Patient.tsx';
import { Visit } from './pages/Visit.tsx';
import { Clinic } from './pages/Clinic.tsx';
import { Report } from './pages/Report.tsx';
import { takeToken } from './patientToken.ts';
import { ResetPassword } from './pages/ResetPassword.tsx';

const Learn = lazy(() => import('./pages/Learn.tsx').then((m) => ({ default: m.Learn })));
const PatientApp = lazy(() => import('./pages/PatientApp.tsx').then((m) => ({ default: m.PatientApp })));
const Account = lazy(() => import('./pages/Account.tsx').then((m) => ({ default: m.Account })));
const MfaSetup = lazy(() => import('./pages/Account.tsx').then((m) => ({ default: m.MfaSetup })));
const loading = <div className="center muted">Loading…</div>;

/** Tiny hash router: #/patients, #/patients/:id, #/visits/:id, #/visits/:id/report, #/clinic */
function useRoute() {
  const [hash, setHash] = useState(location.hash || '#/patients');
  useEffect(() => {
    const on = () => setHash(location.hash || '#/patients');
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash.slice(1).split('/').filter(Boolean);
}

export const go = (path: string) => {
  location.hash = path;
};

export function App() {
  const route = useRoute();
  if (route[0] === 'p') {
    takeToken(route[1]);
    return (
      <Suspense fallback={loading}>
        <PatientApp />
      </Suspense>
    );
  }
  if (route[0] === 'reset' && route[1]) return <ResetPassword token={route[1]} />;
  return <ClinicApp route={route} />;
}

function ClinicApp({ route }: { route: string[] }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const load = useCallback(() => {
    api
      .get<Me>('/api/me')
      .then(setMe)
      .catch((e) => (e instanceof ApiError && e.status === 401 ? setMe(null) : setMe(null)));
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    addEventListener('vcp:mfa-setup', load);
    return () => removeEventListener('vcp:mfa-setup', load);
  }, [load]);
  const signOut = async () => {
    await api.post('/api/auth/logout');
    setMe(null);
  };

  if (me === undefined) return <div className="center muted">Loading…</div>;
  if (me === null) return <Login onDone={load} />;
  if (me.mfaSetupNeeded)
    return (
      <div className="center">
        <div className="card stack" style={{ width: 440 }}>
          <div>
            <h1>Two-step sign-in is required</h1>
            <p className="muted small" style={{ margin: 0 }}>
              {me.clinics.find((c) => c.id === me.clinicId)?.name} requires a code from your phone at every sign-in, to protect patient records.
            </p>
          </div>
          <Suspense fallback={<div className="muted">Loading…</div>}>
            <MfaSetup onDone={load} />
          </Suspense>
          <button className="btn ghost small" onClick={signOut}>Sign out</button>
        </div>
      </div>
    );

  const clinic = me.clinics.find((c) => c.id === me.clinicId);
  const [section, id, sub] = route;
  let page;
  if (section === 'patients' && id) page = <Patient id={id} me={me} />;
  else if (section === 'visits' && id && sub === 'report') page = <Report id={id} />;
  else if (section === 'visits' && id) page = <Visit id={id} me={me} />;
  else if (section === 'clinic') page = <Clinic me={me} />;
  else if (section === 'account') page = <Account me={me} onChange={load} />;
  else if (section === 'learn') page = <Learn section={id?.split('?')[0]} />;
  else page = <Patients me={me} />;

  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        Skip to content
      </a>
      <header className="top">
        <a className="brand" href="#/patients">
          <span className="logo" aria-hidden>◎</span> Vestibular Clinic
        </a>
        <nav>
          <a href="#/patients" className={!['clinic', 'learn', 'account'].includes(section ?? '') ? 'on' : ''}>Patients</a>
          <a href="#/learn" className={section === 'learn' ? 'on' : ''}>Learn</a>
          <a href="#/clinic" className={section === 'clinic' ? 'on' : ''}>Clinic</a>
        </nav>
        <div className="who">
          {me.clinics.length > 1 ? (
            <select
              aria-label="Clinic"
              value={me.clinicId}
              onChange={async (e) => {
                await api.post('/api/auth/switch-clinic', { clinicId: e.target.value });
                go('/patients');
                load();
              }}
            >
              {me.clinics.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : (
            <span>{clinic?.name}</span>
          )}
          {me.clinicKind === 'teaching' && <span className="tag teach">Teaching</span>}
          <a className={`muted acct${section === 'account' ? ' on' : ''}`} href="#/account" title="Your account and security">
            {me.user.name} · {me.role}
            {!me.user.mfa && me.clinicKind === 'clinical' && <span className="tag warn" style={{ marginLeft: 6 }}>2-step off</span>}
          </a>
          <button className="btn ghost" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>
      <main className="page" id="main" tabIndex={-1}>
        <Suspense fallback={<div className="muted">Loading…</div>}>{page}</Suspense>
      </main>
      <footer className="foot muted noprint">
        Decision support for trained clinicians. It does not replace clinical judgement. Red flags always mean medical assessment first.
      </footer>
    </div>
  );
}
