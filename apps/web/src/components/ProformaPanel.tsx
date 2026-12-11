import { useState } from 'react';
import { proforma as pf } from '@vcp/engine';
import type { VisitData } from '../visitTypes.ts';

type A = pf.A;
type Who = pf.Who;
const WHO: (Who | 'all')[] = ['all', 'aud', 'ent', 'neuro', 'phys', 'physio'];
const whoName = (w: Who | 'all') => (w === 'all' ? 'Everyone' : pf.PFW[w].n);

export function ProformaPanel({ data, set, readOnly }: { data: VisitData; set: (d: VisitData) => void; readOnly: boolean }) {
  const p = data.proforma;
  const [who, setWho] = useState<Who | 'all'>('all');
  const [mode, setMode] = useState<'guided' | 'full'>('guided');
  const suggested = pf.suggestProforma(data.history);

  if (!p) {
    return (
      <div className="card stack">
        <h3 style={{ margin: 0 }}>Choose the presenting complaint</h3>
        <p className="muted small" style={{ margin: 0 }}>
          Each proforma is a structured interview and examination with its own scoring, a list of tests by profession and urgency, and management for each profession.
        </p>
        <div className="stack" style={{ gap: 8 }}>
          {(Object.keys(pf.PF) as pf.ProformaId[]).map((cx) => (
            <button key={cx} className={`pf-pick${suggested === cx ? ' suggested' : ''}`} disabled={readOnly} onClick={() => set({ ...data, proforma: { cx, a: data.age != null ? { age: data.age } : {} } })}>
              <b>
                {pf.PF[cx].n}
                {suggested === cx && <span className="tag" style={{ marginLeft: 8 }}>Fits the history</span>}
              </b>
              <span className="small muted">{pf.PF[cx].d}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const a = p.a as A;
  const skip = (p as { skip?: Record<string, boolean> }).skip ?? {};
  const setA = (k: string, v: unknown) => {
    const next: A = { ...a };
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) delete next[k];
    else next[k] = v;
    set({ ...data, proforma: { ...p, a: next } });
  };
  const items = pf.pfItems(p.cx, a, who);
  const next = pf.pfNext(p.cx, a, who, skip);
  const prog = pf.pfProgress(p.cx, a, who);

  return (
    <div className="stack">
      <div className="card stack" style={{ gap: 10 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ margin: 0 }}>{pf.PF[p.cx].n}</h3>
            <span className="small muted">
              {pf.PF[p.cx].syn} · {prog.done} of {prog.of} answered
            </span>
          </div>
          {!readOnly && (
            <button
              className="btn small ghost"
              onClick={() => {
                if (Object.keys(a).length > 1 && !confirm('Change complaint? The answers on this proforma will be cleared.')) return;
                const { proforma: _p, ...rest } = data;
                set(rest);
              }}
            >
              Change complaint
            </button>
          )}
        </div>
        <div className="meter" aria-hidden="true">
          <i style={{ width: `${prog.of ? (prog.done / prog.of) * 100 : 0}%` }} />
        </div>
        <div className="row">
          <div className="chips" role="group" aria-label="Show questions for">
            {WHO.map((w) => (
              <button key={w} type="button" className="chip" aria-pressed={who === w} onClick={() => setWho(w)}>
                {whoName(w)}
              </button>
            ))}
          </div>
          <div className="chips" role="group" aria-label="Mode" style={{ marginLeft: 'auto' }}>
            <button type="button" className="chip" aria-pressed={mode === 'guided'} onClick={() => setMode('guided')}>
              One question at a time
            </button>
            <button type="button" className="chip" aria-pressed={mode === 'full'} onClick={() => setMode('full')}>
              Whole form
            </button>
          </div>
        </div>
      </div>

      {mode === 'guided' ? (
        next ? (
          <div className="card stack pf-guided">
            <span className="eyebrow">
              {next.sec} · {next.who ? pf.PFW[next.who].n : ''}
            </span>
            <QuestionView q={next} a={a} setA={setA} readOnly={readOnly} big />
            <div className="row">
              <button
                className="btn small ghost"
                disabled={readOnly}
                onClick={() => set({ ...data, proforma: { ...p, skip: { ...skip, [next.id]: true } } as typeof p })}
              >
                Skip
              </button>
            </div>
          </div>
        ) : (
          <div className="banner ok">
            <b>All {who === 'all' ? '' : whoName(who).toLowerCase() + ' '}questions answered or skipped.</b>
            <span className="small">Switch to the whole form to review or change answers.</span>
          </div>
        )
      ) : (
        pf.PF[p.cx].sec.map((s) => {
          const qs = items.filter((q) => q.sec === s.t);
          if (!qs.length) return null;
          return (
            <section className="card" key={s.t}>
              <h3>{s.t}</h3>
              {qs.map((q) => (
                <QuestionView key={q.id} q={q} a={a} setA={setA} readOnly={readOnly} />
              ))}
            </section>
          );
        })
      )}
    </div>
  );
}

function QuestionView({ q, a, setA, readOnly, big }: { q: pf.Question; a: A; setA: (k: string, v: unknown) => void; readOnly: boolean; big?: boolean }) {
  const [help, setHelp] = useState(false);
  const abn = (v: unknown) => pf.pfIsAbn(q, v);
  const chips = (key: string, label: string) => {
    const cur = a[key];
    return (
      <div className="chips" role="group" aria-label={label}>
        {(q.o ?? []).map((o) => {
          const on = q.m ? ((cur as string[] | undefined) ?? []).includes(o) : cur === o;
          return (
            <button
              key={o}
              type="button"
              disabled={readOnly}
              className={`chip${on && abn(q.m ? [o] : o) ? ' abn' : ''}`}
              aria-pressed={on}
              onClick={() => {
                if (q.m) {
                  const arr = (cur as string[] | undefined) ?? [];
                  const none = /^None/.test(o);
                  setA(key, arr.includes(o) ? arr.filter((x) => x !== o) : none ? [o] : [...arr.filter((x) => !/^None/.test(x)), o]);
                } else setA(key, on ? undefined : o);
              }}
            >
              {o}
            </button>
          );
        })}
      </div>
    );
  };
  let body;
  if (q.txt || q.num) {
    body = (
      <input
        type={q.num ? 'number' : 'text'}
        disabled={readOnly}
        aria-label={q.t}
        value={(a[q.id] as string | number | undefined) ?? ''}
        onChange={(e) => setA(q.id, q.num ? (e.target.value === '' ? undefined : Number(e.target.value)) : e.target.value)}
        style={{ maxWidth: q.num ? 140 : 420, width: '100%' }}
      />
    );
  } else if (q.side) {
    body = (
      <div className="stack" style={{ gap: 6 }}>
        {(['R', 'L'] as const).map((s) => (
          <div className="row" key={s} style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <span className={`ear-tag ${s === 'R' ? 'ear-r' : 'ear-l'}`}>{s}</span>
            {chips(`${q.id}_${s}`, `${q.t}, ${s === 'R' ? 'right' : 'left'}`)}
          </div>
        ))}
      </div>
    );
  } else if (q.grid) {
    body = (
      <div className="stack" style={{ gap: 6 }}>
        {q.grid.map(([k, l]) => (
          <div key={k} className="grid-row">
            <span className="small muted">{l}</span>
            {chips(`${q.id}_${k}`, `${q.t}: ${l}`)}
          </div>
        ))}
      </div>
    );
  } else if (q.bp) {
    body = (
      <table className="list compact">
        <thead>
          <tr>
            <th />
            <th>Pulse</th>
            <th>Systolic</th>
            <th>Diastolic</th>
          </tr>
        </thead>
        <tbody>
          {q.bp.map(([k, l]) => (
            <tr key={k}>
              <th scope="row">{l}</th>
              {(['p', 's', 'd'] as const).map((f) => (
                <td key={f}>
                  <input
                    className="cell wide"
                    type="number"
                    disabled={readOnly}
                    aria-label={`${l} ${f === 'p' ? 'pulse' : f === 's' ? 'systolic' : 'diastolic'}`}
                    value={(a[`obp_${k}_${f}`] as number | undefined) ?? ''}
                    onChange={(e) => setA(`obp_${k}_${f}`, e.target.value === '' ? undefined : Number(e.target.value))}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  } else body = chips(q.id, q.t);

  return (
    <div className={big ? 'stack' : 'field'} style={big ? { gap: 10 } : undefined}>
      <span>
        {big ? <h3 style={{ margin: 0 }}>{q.t}</h3> : q.t}
        {q.help && (
          <button type="button" className="linkish" aria-expanded={help} onClick={() => setHelp(!help)}>
            {help ? 'Hide help' : 'How / why'}
          </button>
        )}
        {help && q.help && <small className="hint">{q.help}</small>}
      </span>
      {body}
      {q.id === 'obp' && (() => {
        const o = pf.pfOBP(a);
        return o ? <p className="small" style={{ margin: 0 }}><b>{o.txt}</b>{o.neuro ? ' · pulse rose under 10/min: neurogenic pattern' : ''}</p> : null;
      })()}
    </div>
  );
}

const URG_ORDER: pf.Urgency[] = ['em', 'sd', 'hr72', 'wk', 'rt'];

export function ProformaResult({ data }: { data: VisitData }) {
  const p = data.proforma;
  if (!p) return <p className="muted small">Choose a complaint to start the proforma.</p>;
  const a = p.a as A;
  const sc = pf.pfScore(p.cx, a);
  const tests = pf.pfTests(p.cx, a, sc);
  const central = p.cx === 'avs' ? pf.pfCentral(a).filter((c) => c.w >= 3) : [];
  const top = sc.filter((r) => r.s >= 4).slice(0, 3);
  return (
    <>
      {central.length > 0 && (
        <div className="banner bad" role="alert">
          <b>Central signs: emergency stroke pathway</b>
          <span className="small">{central.map((c) => c.t).join('; ')}. No positional tests or maneuvers.</span>
        </div>
      )}
      <div className="card">
        <h3>Proforma result</h3>
        {sc.length === 0 ? (
          <p className="muted small">Answer the questions to see the likely conditions.</p>
        ) : (
          <ol className="ddx">
            {sc.slice(0, 6).map((r) => {
              const c = pf.PFC[r.id]!;
              const lvl = pf.pfLevel(r.s);
              return (
                <li key={r.id} className={c.u === 'em' && r.s >= 4 ? 'urg' : ''}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <b>{c.n}</b>
                    <span className={`tag ${lvl === 'Probable' ? (c.u === 'em' ? 'bad' : 'ok') : lvl === 'Possible' ? 'warn' : ''}`}>{lvl}</span>
                  </div>
                  <small>{r.why.join(' · ')}</small>
                  <small className="muted">
                    {pf.PFW[c.who].n} · {pf.PFU[c.u].n} · {c.bc}
                  </small>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {tests.length > 0 && (
        <div className="card">
          <h3>Tests and actions</h3>
          {URG_ORDER.filter((u) => tests.some((t) => t.u === u)).map((u) => (
            <div key={u} style={{ marginBottom: 8 }}>
              <span className={`tag ${pf.PFU[u].c === 'ok' ? 'ok' : pf.PFU[u].c}`}>{pf.PFU[u].n}</span>
              <ul className="tight small">
                {tests
                  .filter((t) => t.u === u)
                  .map((t) => (
                    <li key={t.t}>
                      <b>{pf.PFW[t.who].n}:</b> {t.t} <span className="muted">· {t.why}</span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {top.length > 0 && (
        <div className="card">
          <h3>Management by profession</h3>
          {top.map((r) => {
            const m = pf.PFM[r.id];
            if (!m) return null;
            return (
              <details key={r.id} open={r === top[0]}>
                <summary>
                  <b>{pf.PFC[r.id]!.n}</b>
                </summary>
                {(Object.keys(pf.PFW) as Who[])
                  .filter((w) => (m[w] ?? []).some((x) => x !== '—'))
                  .map((w) => (
                    <div key={w} className="small" style={{ margin: '4px 0' }}>
                      <b>{pf.PFW[w].n}</b>
                      <ul className="tight">
                        {m[w]!.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </details>
            );
          })}
        </div>
      )}
    </>
  );
}
