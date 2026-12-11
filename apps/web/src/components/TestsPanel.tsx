import { useState } from 'react';
import { findings as fx, type VisitEvaluation } from '@vcp/engine';
import type { VisitData } from '../visitTypes.ts';

type T = fx.TestResults;
type Sub = 'audio' | 'vest' | 'fn' | 'img';
const SUBS: [Sub, string][] = [
  ['audio', 'Audiology'],
  ['vest', 'Vestibular & balance'],
  ['fn', 'Functional tests'],
  ['img', 'Imaging'],
];

/** Parses a number input; empty or invalid clears the value. */
const num = (s: string): number | undefined => {
  if (s.trim() === '') return undefined;
  const v = Number(s);
  return Number.isFinite(v) ? v : undefined;
};
/** Sets or clears a key without leaving undefined values behind. */
function put<O extends object, K extends keyof O>(o: O | undefined, k: K, v: O[K] | undefined): O {
  const next = { ...(o ?? {}) } as O;
  if (v === undefined || (Array.isArray(v) && v.length === 0)) delete next[k];
  else next[k] = v;
  return next;
}

/** only: the guided workflow passes the test areas the differential asks for. */
export function TestsPanel({ data, set, readOnly, ev, only }: { data: VisitData; set: (d: VisitData) => void; readOnly: boolean; ev: VisitEvaluation; only?: readonly Sub[] }) {
  const subs = only?.length ? SUBS.filter(([k]) => only.includes(k)) : SUBS;
  const [sub, setSub] = useState<Sub>(subs[0]?.[0] ?? 'audio');
  const t = data.tests;
  const setT = (n: T) => set({ ...data, tests: n });
  return (
    <div className="stack">
      <div className="subtabs" role="tablist" aria-label="Test area">
        {subs.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={sub === k} className="chip" onClick={() => setSub(k)}>
            {l}
          </button>
        ))}
      </div>
      {sub === 'audio' && (
        <>
          <AudiogramCard t={t} setT={setT} readOnly={readOnly} ev={ev} />
          {fx.AU_SECTIONS.slice(0, 3).map((s) => (
            <AuSection key={s.title} title={s.title} items={s.items} t={t} setT={setT} readOnly={readOnly} ev={ev} />
          ))}
        </>
      )}
      {sub === 'vest' && (
        <>
          <NumbersCard t={t} setT={setT} readOnly={readOnly} ev={ev} />
          {fx.AU_SECTIONS.slice(3).map((s) => (
            <AuSection key={s.title} title={s.title} items={s.items} t={t} setT={setT} readOnly={readOnly} ev={ev} />
          ))}
          <StandCard t={t} setT={setT} readOnly={readOnly} ev={ev} />
        </>
      )}
      {sub === 'fn' && <FunctionalCards t={t} setT={setT} readOnly={readOnly} />}
      {sub === 'img' && <ImagingCard t={t} setT={setT} readOnly={readOnly} />}
    </div>
  );
}

interface P {
  t: T;
  setT: (t: T) => void;
  readOnly: boolean;
  ev: VisitEvaluation;
}

// ---------------------------------------------------------------------------

function AudiogramCard({ t, setT, readOnly, ev }: P) {
  const a = t.audiogram ?? {};
  const setVal = (ear: fx.Ear, kind: 'ac' | 'bc', f: fx.Freq, v: number | undefined) => {
    const e = a[ear] ?? {};
    const k = put(e[kind], f, v);
    const ne = put(e, kind, Object.keys(k).length ? k : undefined);
    setT(put(t, 'audiogram', put(a, ear, Object.keys(ne).length ? ne : undefined)));
  };
  const sum = ev.tests.derived.audiogram;
  return (
    <div className="card stack">
      <h3 style={{ margin: 0 }}>Audiogram (dB HL)</h3>
      <div className="audio-grid">
        <table className="list compact">
          <thead>
            <tr>
              <th scope="col">Hz</th>
              {fx.FREQS.map((f) => (
                <th key={f} scope="col">
                  {f >= 1000 ? `${f / 1000}k` : f}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['R', 'ac', 'Right air'],
                ['R', 'bc', 'Right bone'],
                ['L', 'ac', 'Left air'],
                ['L', 'bc', 'Left bone'],
              ] as const
            ).map(([ear, kind, label]) => (
              <tr key={ear + kind}>
                <th scope="row" className={ear === 'R' ? 'ear-r' : 'ear-l'}>
                  {label}
                </th>
                {fx.FREQS.map((f) => (
                  <td key={f}>
                    <input
                      className="cell"
                      type="number"
                      step={5}
                      min={-10}
                      max={120}
                      disabled={readOnly}
                      aria-label={`${label} ${f} Hz`}
                      value={a[ear]?.[kind]?.[f] ?? ''}
                      onChange={(e) => setVal(ear, kind, f, num(e.target.value))}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <AudiogramChart a={a} />
      </div>
      <div className="kpis">
        {fx.EARS.map((e) => {
          const s = sum[e];
          return (
            <div className="kpi" key={e}>
              <small>{e === 'R' ? 'Right' : 'Left'} PTA4</small>
              <b>{s?.pta4 !== undefined ? `${s.pta4} dB` : '—'}</b>
              <small>{s?.deg ? fx.auLabel('deg', s.deg) : 'Enter 0.5, 1, 2 and 4 kHz'}</small>
            </div>
          );
        })}
        <div className="kpi">
          <small>Asymmetry</small>
          <b className="kpi-s">{ev.tests.au.asym ? fx.auLabel('asym', ev.tests.au.asym).replace(' (significant asymmetry)', '') : '—'}</b>
        </div>
        <div className="kpi">
          <small>Ménière's criterion</small>
          <b className="kpi-s">{ev.tests.au.mdaud === 'uni' || ev.tests.au.mdaud === 'bi' ? 'Met' : ev.tests.au.mdaud ? 'Not met' : '—'}</b>
        </div>
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        Degree: WHO 2021 grades from the 0.5–4 kHz average. Type from the 0.5–2 kHz air-bone gap (≥ 15 dB). Asymmetry: ≥ 15 dB between ears at two adjacent frequencies. Ménière's: Bárány 2015 low–mid frequency criterion. The
        answers below fill in from these numbers unless you choose otherwise.
      </p>
    </div>
  );
}

/** Standard audiogram: frequency on a log axis, hearing level downwards; right ear O (red), left ear X (blue). */
function AudiogramChart({ a }: { a: fx.Audiogram }) {
  const W = 300;
  const H = 220;
  const x = (i: number) => 34 + (i * (W - 46)) / (fx.FREQS.length - 1);
  const y = (db: number) => 14 + ((db + 10) / 130) * (H - 28);
  const line = (ear: fx.Ear, kind: 'ac' | 'bc') =>
    fx.FREQS.map((f, i) => [i, a[ear]?.[kind]?.[f]] as const).filter((p): p is readonly [number, number] => p[1] !== undefined);
  return (
    <svg className="audiogram" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Audiogram chart">
      {[-10, 0, 20, 40, 60, 80, 100, 120].map((d) => (
        <g key={d}>
          <line x1={34} x2={W - 12} y1={y(d)} y2={y(d)} className={d === 20 ? 'grid-strong' : 'grid'} />
          <text x={28} y={y(d) + 3} textAnchor="end">
            {d}
          </text>
        </g>
      ))}
      {fx.FREQS.map((f, i) => (
        <g key={f}>
          <line x1={x(i)} x2={x(i)} y1={y(-10)} y2={y(120)} className="grid" />
          <text x={x(i)} y={H - 2} textAnchor="middle">
            {f >= 1000 ? `${f / 1000}k` : f}
          </text>
        </g>
      ))}
      {(['R', 'L'] as const).map((ear) => {
        const ac = line(ear, 'ac');
        const bc = line(ear, 'bc');
        const cls = ear === 'R' ? 'ear-r' : 'ear-l';
        return (
          <g key={ear} className={cls}>
            <polyline fill="none" points={ac.map(([i, d]) => `${x(i)},${y(d)}`).join(' ')} />
            {ac.map(([i, d]) =>
              ear === 'R' ? (
                <circle key={i} cx={x(i)} cy={y(d)} r={4.5} fill="none" />
              ) : (
                <path key={i} d={`M${x(i) - 4},${y(d) - 4}l8,8m0,-8l-8,8`} />
              ),
            )}
            {bc.map(([i, d]) => (
              <text key={'b' + i} x={x(i) + (ear === 'R' ? -9 : 9)} y={y(d) + 4} textAnchor="middle" className="bc">
                {ear === 'R' ? '<' : '>'}
              </text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------------------

function AuSection({ title, items, t, setT, readOnly, ev }: P & { title: string; items: readonly (readonly [fx.AuKey, string])[] }) {
  const manual = (t.au ?? {}) as Record<string, unknown>;
  const eff = ev.tests.au as Record<string, unknown>;
  const setAu = (k: fx.AuKey, v: unknown) => setT(put(t, 'au', put(t.au ?? {}, k as keyof fx.AuAnswers, v as never)));
  return (
    <div className="card">
      <h3>{title}</h3>
      {items.map(([k, label]) => {
        const opts = fx.AU_OPTIONS[k] as readonly (readonly [string, string])[];
        if (fx.isPerEar(k)) {
          const m = (manual[k] as Partial<Record<fx.Ear, string>> | undefined) ?? {};
          const e = (eff[k] as Partial<Record<fx.Ear, string>> | undefined) ?? {};
          return (
            <div className="field" key={k}>
              <span>{label}</span>
              <div className="stack" style={{ gap: 6 }}>
                {fx.EARS.map((ear) => (
                  <div className="row" key={ear} style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                    <span className={`ear-tag ${ear === 'R' ? 'ear-r' : 'ear-l'}`}>{ear}</span>
                    <ChoiceRow
                      label={`${label}, ${ear === 'R' ? 'right' : 'left'} ear`}
                      opts={opts}
                      manual={m[ear]}
                      effective={e[ear]}
                      disabled={readOnly}
                      onPick={(v) => {
                        const next = put(m, ear, v);
                        setAu(k, Object.keys(next).length ? next : undefined);
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          );
        }
        return (
          <div className="field" key={k}>
            <span>{label}</span>
            <ChoiceRow label={label} opts={opts} manual={manual[k] as string | undefined} effective={eff[k] as string | undefined} disabled={readOnly} onPick={(v) => setAu(k, v)} />
          </div>
        );
      })}
    </div>
  );
}

/** Chips where a value derived from the numbers shows with a dashed outline until the clinician picks one. */
function ChoiceRow({ label, opts, manual, effective, disabled, onPick }: { label: string; opts: readonly (readonly [string, string])[]; manual?: string; effective?: string; disabled: boolean; onPick: (v: string | undefined) => void }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {opts.map(([id, l]) => {
        const derived = manual === undefined && effective === id;
        return (
          <button
            key={id}
            type="button"
            disabled={disabled}
            className={`chip${derived ? ' derived' : ''}`}
            aria-pressed={manual === id}
            title={derived ? 'Worked out from the numbers you entered' : undefined}
            onClick={() => onPick(manual === id ? undefined : id)}
          >
            {l}
            {derived && <span className="sr-only"> (from the numbers)</span>}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------

function NumField({ label, value, onChange, disabled, step = 'any', suffix }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void; disabled: boolean; step?: string | number; suffix?: string }) {
  return (
    <label className="f num">
      {label}
      <span className="row" style={{ flexWrap: 'nowrap', gap: 6 }}>
        <input type="number" step={step} disabled={disabled} value={value ?? ''} onChange={(e) => onChange(num(e.target.value))} />
        {suffix && <span className="muted small">{suffix}</span>}
      </span>
    </label>
  );
}

function NumbersCard({ t, setT, readOnly, ev }: P) {
  const g = t.vhitGains ?? {};
  const c = t.caloric ?? {};
  const cs = ev.tests.derived.caloric;
  const vs = ev.tests.derived.vhit;
  return (
    <div className="card stack">
      <h3 style={{ margin: 0 }}>vHIT gains and caloric velocities</h3>
      <div className="numgrid">
        {(
          [
            ['latR', 'Right lateral'],
            ['latL', 'Left lateral'],
            ['antR', 'Right anterior'],
            ['antL', 'Left anterior'],
            ['postR', 'Right posterior'],
            ['postL', 'Left posterior'],
          ] as const
        ).map(([k, l]) => (
          <NumField key={k} label={`${l} gain`} step={0.01} value={g[k]} disabled={readOnly} onChange={(v) => setT(put(t, 'vhitGains', put(g, k, v)))} />
        ))}
      </div>
      {vs.low.length > 0 && <p className="small" style={{ margin: 0 }}>Below norm: {vs.low.join(', ')}.</p>}
      <div className="numgrid">
        {(
          [
            ['rw', 'Right warm'],
            ['rc', 'Right cool'],
            ['lw', 'Left warm'],
            ['lc', 'Left cool'],
          ] as const
        ).map(([k, l]) => (
          <NumField key={k} label={`${l} peak SPV`} suffix="°/s" value={c[k]} disabled={readOnly} onChange={(v) => setT(put(t, 'caloric', put(c, k, v)))} />
        ))}
      </div>
      {cs.sumR !== undefined && (
        <div className="kpis">
          <div className="kpi">
            <small>Unilateral weakness</small>
            <b>{cs.uw !== undefined ? `${Math.abs(cs.uw)}%${Math.abs(cs.uw) >= fx.CALORIC_UW ? (cs.uw > 0 ? ' R' : ' L') : ''}` : '—'}</b>
          </div>
          <div className="kpi">
            <small>Directional preponderance</small>
            <b>{cs.dp !== undefined ? `${Math.abs(cs.dp)}%` : '—'}</b>
          </div>
          <div className="kpi">
            <small>Bithermal sums R / L</small>
            <b>
              {cs.sumR} / {cs.sumL}
            </b>
          </div>
        </div>
      )}
      <p className="muted small" style={{ margin: 0 }}>
        vHIT: lateral gain &lt; 0.8 and vertical &lt; 0.7 counted as reduced; use your laboratory's norms if they differ. Calorics: Jongkees UW ≥ {fx.CALORIC_UW}%, DP ≥ {fx.CALORIC_DP}%; bithermal sum &lt; 6°/s on each side is the bilateral
        vestibulopathy range (Bárány 2017).
      </p>
    </div>
  );
}

function StandCard({ t, setT, readOnly, ev }: P) {
  const s = t.stand ?? {};
  const rows = [
    ['lying', 'Lying (after 5 min)'],
    ['min1', 'Standing 1 min'],
    ['min3', 'Standing 3 min'],
    ['min10', 'Standing 10 min'],
  ] as const;
  const d = ev.tests.derived.stand;
  return (
    <div className="card stack">
      <h3 style={{ margin: 0 }}>Active stand test</h3>
      <table className="list compact">
        <thead>
          <tr>
            <th />
            <th>Systolic</th>
            <th>Diastolic</th>
            <th>Heart rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([k, l]) => (
            <tr key={k}>
              <th scope="row">{l}</th>
              {(['sys', 'dia', 'hr'] as const).map((f) => (
                <td key={f}>
                  <input
                    className="cell wide"
                    type="number"
                    disabled={readOnly}
                    aria-label={`${l} ${f === 'sys' ? 'systolic' : f === 'dia' ? 'diastolic' : 'heart rate'}`}
                    value={s[k]?.[f] ?? ''}
                    onChange={(e) => {
                      const r = put(s[k], f, num(e.target.value));
                      setT(put(t, 'stand', put(s, k, Object.keys(r).length ? r : undefined)));
                    }}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <label className="row small">
        <input type="checkbox" disabled={readOnly} checked={!!s.symptoms} onChange={(e) => setT(put(t, 'stand', put(s, 'symptoms', e.target.checked || undefined)))} />
        Presyncope or syncope during the test
      </label>
      {d.bp && (
        <p className="small" style={{ margin: 0 }}>
          <b>{fx.auLabel('bp', d.bp)}</b>
          {d.maxSysDrop !== undefined && ` · largest fall ${d.maxSysDrop}/${d.maxDiaDrop} mmHg · heart-rate rise ${d.maxHrRise} bpm`}
          {d.neurogenic && ' · neurogenic pattern'}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function FunctionalCards({ t, setT, readOnly }: Omit<P, 'ev'>) {
  const fn = t.fn ?? {};
  const setFn = <K extends keyof fx.FnAnswers>(k: K, v: fx.FnAnswers[K] | undefined) => setT(put(t, 'fn', put(fn, k, v)));
  return (
    <>
      {fx.FN_SECTIONS.map((s) => (
        <div className="card" key={s.title}>
          <h3>{s.title}</h3>
          {s.items.map((k) => {
            if (fx.isFnChoice(k)) {
              const opts = fx.FN_CHOICES[k] as readonly (readonly [string, string])[];
              const label = s.labels?.[k] ?? k;
              return (
                <div className="field" key={k}>
                  <span>{label}</span>
                  <ChoiceRow label={label} opts={opts} manual={fn[k]} disabled={readOnly} onPick={(v) => setFn(k, v as never)} />
                </div>
              );
            }
            const [label, min, max] = fx.FN_NUMBERS[k];
            const tag = fx.fnTag(k, fn[k], fn);
            return (
              <div className="field" key={k}>
                <span>{label}</span>
                <div className="row">
                  <input type="number" step="any" min={min} max={max} disabled={readOnly} aria-label={label} style={{ width: 100 }} value={fn[k] ?? ''} onChange={(e) => setFn(k, num(e.target.value))} />
                  {tag && <span className={`tag ${tag[1] === 'info' ? '' : tag[1]}`}>{tag[0]}</span>}
                </div>
              </div>
            );
          })}
        </div>
      ))}
      <p className="muted small">{fx.FN_CUTOFF_NOTE}</p>
    </>
  );
}

function ImagingCard({ t, setT, readOnly }: Omit<P, 'ev'>) {
  const im = t.imaging ?? {};
  const setIm = <K extends keyof fx.ImagingAnswers>(k: K, v: fx.ImagingAnswers[K] | undefined) => setT(put(t, 'imaging', put(im, k, v)));
  const multi = <K extends 'done' | 'find'>(k: K, id: string) => {
    const cur = (im[k] ?? []) as string[];
    const exclusive = id === 'none' || id === 'normal';
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : exclusive ? [id] : [...cur.filter((x) => x !== 'none' && x !== 'normal'), id];
    setIm(k, next as never);
  };
  return (
    <div className="card">
      <h3>Imaging</h3>
      <div className="field">
        <span>Studies done</span>
        <div className="chips" role="group" aria-label="Studies done">
          {fx.IMAGING_OPTIONS.done.map(([id, l]) => (
            <button key={id} type="button" className="chip" disabled={readOnly} aria-pressed={(im.done ?? []).includes(id)} onClick={() => multi('done', id)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>
          Reported findings<small className="hint">"Normal" clears the others</small>
        </span>
        <div className="chips" role="group" aria-label="Reported findings">
          {fx.IMAGING_OPTIONS.find.map(([id, l]) => (
            <button key={id} type="button" className="chip" disabled={readOnly} aria-pressed={(im.find ?? []).includes(id)} onClick={() => multi('find', id)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Side of the main finding</span>
        <ChoiceRow label="Side of the main finding" opts={fx.IMAGING_OPTIONS.side} manual={im.side} disabled={readOnly} onPick={(v) => setIm('side', v as never)} />
      </div>
      <div className="field">
        <span>Date of imaging</span>
        <input type="date" disabled={readOnly} value={im.date ?? ''} onChange={(e) => setIm('date', e.target.value || undefined)} style={{ width: 180 }} />
      </div>
      <div className="banner info small">Cervical spondylosis adds neck precautions to the treatment plan; vertebral / basilar stenosis or an acute infarct stops positional maneuvers until cleared.</div>
    </div>
  );
}

// ---------------------------------------------------------------------------

const LEVEL: Record<fx.Level, string> = { ok: 'ok', info: '', warn: 'warn', bad: 'bad' };

export function TestsResult({ ev }: { ev: VisitEvaluation }) {
  const f = ev.tests.findings;
  const next = fx.nextTest(ev.tests.au, ev.history.differential);
  const testEvidence = ev.history.differential.slice(0, 5).map((c) => ({ c, why: c.pro.filter((p) => p.startsWith('Test:') || p.startsWith('Imaging:') || p.startsWith('Positional:')) }));
  return (
    <>
      {next && (
        <div className="card guide">
          <span className="eyebrow">Suggested next test</span>
          <h3 style={{ margin: '4px 0 2px' }}>{next.test === 'pta' ? 'Pure-tone audiometry' : fx.AU_SECTIONS.flatMap((s) => s.items).find(([k]) => k === next.key)?.[1]}</h3>
          <small className="muted">for {next.for}</small>
        </div>
      )}
      <div className="card">
        <h3>Findings</h3>
        {f.length === 0 ? (
          <p className="muted small">Enter results to see them interpreted here.</p>
        ) : (
          <ul className="findings">
            {f.map((x, i) => (
              <li key={i} className={LEVEL[x.level]}>
                {x.text}
              </li>
            ))}
          </ul>
        )}
      </div>
      {testEvidence.some((x) => x.why.length) && (
        <div className="card">
          <h3>How the results move the differential</h3>
          <ul className="tight small">
            {testEvidence
              .filter((x) => x.why.length)
              .map(({ c, why }) => (
                <li key={c.id}>
                  <b>{c.name}</b>: {why.map((w) => w.replace(/^(Test|Imaging|Positional): /, '')).join('; ')}
                </li>
              ))}
          </ul>
        </div>
      )}
    </>
  );
}
