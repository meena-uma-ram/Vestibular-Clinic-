import { useEffect, useRef, useState } from 'react';
import { EyesPlayer } from '../components/EyesPlayer.tsx';

// Learning content from v85. The criteria, concepts, mind map and maneuver step figures are
// static files in /learn, generated from v85 by tools/extract-learning.cjs and sanitised there
// (fixed tag list, no scripts, no event attributes). They hold no user data.
type Section = 'criteria' | 'eyes' | 'maneuvers' | 'concepts' | 'map';
const SECTIONS: [Section, string, string][] = [
  ['criteria', 'Diagnostic criteria', 'Bárány Society classifications, paraphrased. Check exact wording against the originals.'],
  ['eyes', 'Reading the eyes', 'Animated nystagmus patterns as you see them facing the patient, with a VNG-style trace.'],
  ['maneuvers', 'Tests & maneuvers', 'Positional tests, repositioning maneuvers and home programs: step figures, hold times and a guided timer.'],
  ['concepts', 'Concepts & analogies', 'The few ideas that explain every test and maneuver.'],
  ['map', 'Mind map', 'From history to treatment, read left to right.'],
];

export function Learn({ section = 'criteria' }: { section?: string }) {
  const s = (SECTIONS.find((x) => x[0] === section)?.[0] ?? 'criteria') as Section;
  const meta = SECTIONS.find((x) => x[0] === s)!;
  return (
    <div className="stack learn">
      <div className="tabs" role="tablist" aria-label="Learning sections">
        {SECTIONS.map(([k, l]) => (
          <a key={k} role="tab" aria-selected={k === s} href={`#/learn/${k}`}>
            {l}
          </a>
        ))}
      </div>
      <div>
        <h1 style={{ marginBottom: 2 }}>{meta[1]}</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          {meta[2]}
        </p>
      </div>
      {s === 'eyes' ? <EyesPlayer /> : s === 'maneuvers' ? <Maneuvers /> : <StaticPage key={s} name={s} />}
    </div>
  );
}

const cache = new Map<string, string>();
function StaticPage({ name }: { name: string }) {
  const [html, setHtml] = useState(cache.get(name) ?? '');
  useEffect(() => {
    if (cache.has(name)) return setHtml(cache.get(name)!);
    fetch(`/learn/${name}.html`)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((t) => {
        cache.set(name, t);
        setHtml(t);
      })
      .catch(() => setHtml('<p class="error">Could not load this page.</p>'));
  }, [name]);
  if (!html) return <p className="muted">Loading…</p>;
  // eslint-disable-next-line react/no-danger -- static, sanitised content shipped with the app
  return <div className={`stack${name === 'map' ? ' treewrap' : ''}`}>{name === 'map' ? <div className="tree" dangerouslySetInnerHTML={{ __html: html }} /> : <div className="stack" dangerouslySetInnerHTML={{ __html: html }} />}</div>;
}

interface ManIndex {
  key: string;
  name: string;
  kind: 'test' | 'tx' | 'home';
  canal: string | null;
  mod: boolean;
  sided: boolean;
  for: string;
}
interface ManStep {
  t: string;
  hold: string;
  secs: number;
  x: string;
  svg: string;
}
interface ManFull extends Omit<ManIndex, 'key'> {
  notes: string[];
  steps: Record<string, ManStep[]>;
}

const GROUPS: [string, (m: ManIndex) => boolean][] = [
  ['Positional tests', (m) => m.kind === 'test' && !m.mod],
  ['Modified tests', (m) => m.kind === 'test' && m.mod],
  ['Treatment maneuvers', (m) => m.kind === 'tx' && !m.mod],
  ['Modified maneuvers', (m) => m.kind === 'tx' && m.mod],
  ['Home programs', (m) => m.kind === 'home'],
];
const CANAL: Record<string, string> = { pc: 'posterior', lc: 'lateral', ac: 'anterior' };

function Maneuvers() {
  const [idx, setIdx] = useState<ManIndex[]>([]);
  const [key, setKey] = useState<string>(() => new URLSearchParams(location.hash.split('?')[1] ?? '').get('m') ?? 'dh');
  const [side, setSide] = useState<'R' | 'L'>('R');
  const [m, setM] = useState<ManFull | null>(null);
  useEffect(() => {
    fetch('/learn/maneuvers.json')
      .then((r) => r.json())
      .then(setIdx);
  }, []);
  useEffect(() => {
    setM(null);
    fetch(`/learn/m/${encodeURIComponent(key)}.json`)
      .then((r) => r.json())
      .then(setM);
  }, [key]);
  const steps = m ? (m.sided ? m.steps[side] : m.steps.x) ?? [] : [];
  return (
    <div className="mlayout">
      <nav className="mlist" aria-label="Tests and maneuvers">
        {GROUPS.map(([g, f]) => {
          const items = idx.filter(f);
          if (!items.length) return null;
          return (
            <div key={g}>
              <span className="eyebrow">{g}</span>
              {items.map((x) => (
                <button key={x.key} type="button" className={x.key === key ? 'on' : ''} aria-current={x.key === key} onClick={() => setKey(x.key)}>
                  {x.canal && CANAL[x.canal] && <i className="dot" style={{ background: `var(--${x.canal})` }} aria-hidden="true" />}
                  {x.name}
                </button>
              ))}
            </div>
          );
        })}
      </nav>
      <div>
        {!m ? (
          <p className="muted">Loading…</p>
        ) : (
          <div className="stack">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h2 style={{ margin: 0 }}>
                  {m.name}
                  {m.sided ? ` · ${side === 'R' ? 'RIGHT' : 'LEFT'}` : ''}
                </h2>
                <p className="muted" style={{ margin: 0 }}>
                  {m.for}
                </p>
              </div>
              {m.sided && (
                <div className="chips" role="group" aria-label="Side">
                  {(['R', 'L'] as const).map((s) => (
                    <button key={s} type="button" className="chip" aria-pressed={side === s} onClick={() => setSide(s)}>
                      {s === 'R' ? 'Right' : 'Left'}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <StepTimer key={`${key}-${side}`} steps={steps} />
            {m.notes.length > 0 && (
              <div className="tip">
                <ul className="tight">
                  {m.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function StepTimer({ steps }: { steps: ManStep[] }) {
  const [cur, setCur] = useState(-1);
  const [left, setLeft] = useState(0);
  const tick = useRef(0);
  useEffect(() => () => clearInterval(tick.current), []);
  const go = (i: number) => {
    clearInterval(tick.current);
    setCur(i);
    const secs = steps[i]?.secs ?? 0;
    setLeft(secs);
    if (secs > 0)
      tick.current = window.setInterval(() => {
        setLeft((l) => {
          if (l <= 1) {
            clearInterval(tick.current);
            try {
              navigator.vibrate?.(200);
            } catch {
              /* not supported */
            }
            return 0;
          }
          return l - 1;
        });
      }, 1000);
  };
  const st = steps[cur];
  return (
    <>
      <div className="runner" role="timer" aria-live="polite">
        <div className="clock">{cur < 0 ? '–' : st?.secs ? `${left}s` : '✓'}</div>
        <div className="what">
          <b>{cur < 0 ? 'Guided timer' : `Step ${cur + 1}: ${st?.t}`}</b>
          <br />
          <small className="muted">
            {cur < 0 ? 'Press Start when the patient is in position 1. Advance with Next when the nystagmus has stopped.' : left === 0 && st?.secs ? 'Time is up: move on when the nystagmus has stopped.' : st?.hold}
          </small>
        </div>
        <div className="row">
          <button type="button" className="btn small primary" onClick={() => go(0)}>
            Start
          </button>
          <button type="button" className="btn small" disabled={cur < 0 || cur >= steps.length - 1} onClick={() => go(cur + 1)}>
            Next step
          </button>
          <button
            type="button"
            className="btn small ghost"
            onClick={() => {
              clearInterval(tick.current);
              setCur(-1);
            }}
          >
            Reset
          </button>
        </div>
      </div>
      <div className="steps">
        {steps.map((s, i) => (
          <div key={i} className={`mstep${i === cur ? ' cur' : ''}`}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="n">
                STEP {i + 1} / {steps.length}
              </span>
              <span className="hold">{s.hold}</span>
            </div>
            <h4 style={{ margin: 0 }}>{s.t}</h4>
            {/* static, sanitised step figure shipped with the app */}
            <div dangerouslySetInnerHTML={{ __html: s.svg }} />
            <p style={{ margin: 0, fontSize: 14 }}>{s.x}</p>
          </div>
        ))}
      </div>
    </>
  );
}
