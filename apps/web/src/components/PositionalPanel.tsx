import { useState } from 'react';
import { PRECAUTIONS, TESTS, flagsOf, findCanal, planFor, visibleFields, type Candidate, type FinderResult, type PositionalFindings, type TestKey, type TreatmentPlan } from '@vcp/engine';
import { Chips, MultiChips } from './Chips.tsx';
import { RED_FLAGS, type VisitData } from '../visitTypes.ts';

const canalClass = (c: Candidate) => (c.refer ? 'refer' : c.canal);

export function evaluateBppv(d: VisitData) {
  const pf = {
    precautions: d.precautions,
    ...(d.age != null ? { age: d.age } : {}),
    ...(d.severeFalls ? { severeFalls: true } : {}),
  };
  const flags = flagsOf(pf);
  const finder = findCanal(d.positional, { neck: flags.neck }, d.chosenCandidate);
  const plans = d.redFlags.length ? [] : finder.working.map((c) => ({ c, plan: planFor(c, pf) }));
  return { flags, finder, plans };
}

/** compact: the guided workflow's version: age comes from triage, the safety screen folds away, and only
 *  the tests done so far plus the most useful next one are shown until the clinician asks for all. */
export function PositionalPanel({ data, set, readOnly, compact = false }: { data: VisitData; set: (d: VisitData) => void; readOnly: boolean; compact?: boolean }) {
  const { flags, finder } = evaluateBppv(data);
  const [all, setAll] = useState(!compact);
  const f = data.positional;
  const setF = (p: PositionalFindings) => set({ ...data, positional: p });
  const order = flags.neck ? TESTS.filter((t) => t.key !== 'dhR' && t.key !== 'dhL') : TESTS;
  const next = finder.next;

  return (
    <div className="stack">
      <Fold compact={compact} title="Safety screen" count={data.redFlags.length + data.precautions.length}>
        {!compact && <h3>Safety screen</h3>}
        {!compact && (
          <div className="field">
            <span>Age</span>
            <input
              type="number"
              min={0}
              max={120}
              disabled={readOnly}
              value={data.age ?? ''}
              onChange={(e) => {
                const { age: _old, ...rest } = data;
                set(e.target.value === '' ? rest : { ...rest, age: Number(e.target.value) });
              }}
              style={{ width: 90 }}
              aria-label="Age"
            />
          </div>
        )}
        <div className="field">
          <span>Red flags: refer first</span>
          <MultiChips label="Red flags" disabled={readOnly} options={RED_FLAGS.map((r) => [r, r] as const)} value={data.redFlags} onChange={(v) => set({ ...data, redFlags: v })} />
        </div>
        <div className="field">
          <span>Precautions (change the tests and maneuvers)</span>
          <MultiChips label="Precautions" disabled={readOnly} options={PRECAUTIONS} value={data.precautions} onChange={(v) => set({ ...data, precautions: v })} />
        </div>
        {flags.neck && <div className="banner info small">Neck precaution: side-lying tests replace the Dix-Hallpike; the roll test becomes a log-roll.</div>}
      </Fold>

      {data.redFlags.length > 0 && (
        <div className="banner bad">
          <b>Red flags recorded: medical assessment before positional testing.</b>
        </div>
      )}

      <div className="card">
        <h3>Positional tests</h3>
        <p className="muted small" style={{ marginTop: 0 }}>
          Record what the eyes do. The dashed outline marks the most useful next finding.{!compact && ' Use the Video tab to measure nystagmus with a camera.'}
        </p>
        {order
          .filter((t) => all || f.performed.includes(t.key) || (next && 'test' in next && next.test === t.key) || (!next && f.performed.length === 0))
          .map((t) => {
            const done = f.performed.includes(t.key);
            const isNext = next && 'test' in next && next.test === t.key;
            const tf = (f[t.key] ?? {}) as Record<string, string | undefined>;
            return (
              <div
                key={t.key}
                style={{
                  borderTop: '1px solid var(--line)',
                  padding: '10px 0',
                }}
              >
                <div className="row">
                  <label className="row" style={{ gap: 6, fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      disabled={readOnly}
                      checked={done}
                      onChange={() => {
                        if (done) {
                          const n: PositionalFindings = {
                            ...f,
                            performed: f.performed.filter((k) => k !== t.key),
                          };
                          delete n[t.key];
                          setF(n);
                        } else setF({ ...f, performed: [...f.performed, t.key] });
                      }}
                    />
                    {t.name}
                  </label>
                  <span className="muted small">{t.sub}</span>
                  {isNext && next.kind === 'test' && <span className="tag">Do next</span>}
                  {t.neckRisk && flags.neck && !t.modified && <span className="tag warn">Neck: use the modified version</span>}
                </div>
                {done &&
                  visibleFields(f, t.key).map((fd) => (
                    <div key={fd.field} className="field">
                      <span>{fd.label}</span>
                      <Chips
                        label={`${t.name}: ${fd.label}`}
                        disabled={readOnly}
                        options={fd.options}
                        value={tf[fd.field]}
                        next={!!(next && next.kind === 'field' && next.test === t.key && next.field === fd.field)}
                        onChange={(v) =>
                          setF({
                            ...f,
                            [t.key]: { ...tf, [fd.field]: v },
                          } as PositionalFindings)
                        }
                      />
                    </div>
                  ))}
              </div>
            );
          })}
        {(f.performed.length > 0 || next?.kind === 'vertigo') && (
          <div className="field" style={{ borderTop: '1px solid var(--line)' }}>
            <span>Vertigo in any position?</span>
            <Chips
              label="Vertigo in any position"
              disabled={readOnly}
              options={[
                ['yes', 'Yes'],
                ['no', 'No'],
              ]}
              value={f.vertigo}
              next={next?.kind === 'vertigo'}
              onChange={(v) => {
                const n = { ...f };
                if (v) n.vertigo = v;
                else delete n.vertigo;
                setF(n);
              }}
            />
          </div>
        )}
        {!all && (
          <button type="button" className="btn small ghost" onClick={() => setAll(true)}>
            Show all {order.length} tests
          </button>
        )}
      </div>
    </div>
  );
}

/** A card, or in compact mode a folded section that shows how many items it holds. */
function Fold({ compact, title, count, children }: { compact: boolean; title: string; count: number; children: React.ReactNode }) {
  if (!compact) return <div className="card">{children}</div>;
  return (
    <details className="card fold">
      <summary>
        <b>{title}</b> <span className="muted small">{count ? `${count} recorded` : 'red flags and precautions: none recorded'}</span>
      </summary>
      {children}
    </details>
  );
}

export const nextText = (finder: FinderResult) => {
  const n = finder.next;
  if (!n) return null;
  if (n.kind === 'test') return `Do the ${TESTS.find((t) => t.key === n.test)!.name}.`;
  if (n.kind === 'vertigo') return 'Ask: any vertigo in the test positions?';
  const t = TESTS.find((x) => x.key === n.test)!;
  return `Record "${n.field === 'tor' ? 'torsion' : n.field === 'lat' ? 'latency' : n.field === 'dur' ? 'duration' : n.field === 'str' ? 'which side is stronger' : n.field}" for the ${t.name}.`;
};

function Plan({ c, plan }: { c: Candidate; plan: TreatmentPlan }) {
  return (
    <div className="stack" style={{ gap: 6 }}>
      {plan.refer && <div className="banner bad small">{plan.notes[0]}</div>}
      {plan.primary && (
        <div>
          <b>
            {plan.primary.name}
            {plan.primary.side ? ` (${plan.primary.side === 'R' ? 'right' : 'left'})` : ''}
          </b>
          <div className="small">{plan.primary.why}</div>
        </div>
      )}
      {plan.alternatives.length > 0 && (
        <div className="small">
          <span className="muted">Alternatives: </span>
          {plan.alternatives.map((a) => `${a.name}${a.side ? ` (${a.side})` : ''}`).join(' · ')}
        </div>
      )}
      {plan.avoid.length > 0 && (
        <ul className="tight small">
          {plan.avoid.map((a) => (
            <li key={a.what}>
              <span className="tag warn">Avoid</span> {a.what}: {a.why}
            </li>
          ))}
        </ul>
      )}
      {plan.modifications.length > 0 && (
        <ul className="tight small">
          {plan.modifications.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      {!plan.refer && plan.notes.length > 0 && (
        <details className="small">
          <summary className="muted">After-care notes</summary>
          <ul className="tight">
            {plan.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </details>
      )}
      <div className="muted small">Key features: {c.keyFeatures.join(' · ')}</div>
    </div>
  );
}

export function BppvResult({ data, set, readOnly }: { data: VisitData; set: (d: VisitData) => void; readOnly: boolean }) {
  const { finder, plans } = evaluateBppv(data);
  if (!data.positional.performed.length)
    return (
      <div className="card">
        <h3>BPPV</h3>
        <p className="muted small">No positional tests recorded. {nextText(finder)}</p>
      </div>
    );
  return (
    <div className="card stack">
      <h3 style={{ margin: 0 }}>BPPV {finder.multiCanal && <span className="tag warn">Multi-canal</span>}</h3>
      {finder.unexplained && <div className="banner warn small">The findings fit no single canal pattern. Check the recordings and consider a central cause.</div>}
      {finder.working.length === 0 && finder.remaining.length > 1 && (
        <div className="small">
          <b>Still possible ({finder.remaining.length}):</b>
          <div className="chips" style={{ marginTop: 6 }}>
            {finder.remaining.map((c) => (
              <button key={c.id} className="chip" disabled={readOnly} onClick={() => set({ ...data, chosenCandidate: c.id })} title="Choose as working diagnosis">
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {nextText(finder) && <div className="banner info small">Next: {nextText(finder)}</div>}
      {finder.working.map((c) => {
        const p = plans.find((x) => x.c.id === c.id);
        return (
          <div key={c.id} className={`dx ${canalClass(c)}`}>
            <div className="row" style={{ gap: 6 }}>
              <b>{c.label}</b>
              <span className={`tag ${c.refer ? 'bad' : c.canal}`}>{c.code}</span>
              <span className="tag">{c.status}</span>
              {data.chosenCandidate === c.id && (
                <button className="btn small ghost" disabled={readOnly} onClick={() => set({ ...data, chosenCandidate: undefined } as VisitData)}>
                  clear choice
                </button>
              )}
            </div>
            {p ? <Plan c={c} plan={p.plan} /> : <p className="small bad">Red flags recorded: no maneuver until medically assessed.</p>}
            {p?.plan.primary && !readOnly && (
              <button
                className="btn small"
                style={{ marginTop: 6 }}
                onClick={() =>
                  set({
                    ...data,
                    treatmentLog: [
                      ...data.treatmentLog,
                      {
                        at: new Date().toISOString(),
                        maneuver: p.plan.primary!.key,
                        side: p.plan.primary!.side,
                        result: '',
                      },
                    ],
                  })
                }
              >
                Log: {p.plan.primary.name} done
              </button>
            )}
          </div>
        );
      })}
      {data.treatmentLog.length > 0 && (
        <div className="small">
          <b>Treatment log</b>
          <ul className="tight">
            {data.treatmentLog.map((t, i) => (
              <li key={i} className="row" style={{ gap: 6 }}>
                <span>
                  {new Date(t.at).toLocaleTimeString()} · {t.maneuver}
                  {t.side ? ` (${t.side})` : ''} · retest:
                </span>
                <span className="chips" role="group" aria-label={`Retest after ${t.maneuver}`}>
                  {(['resolved', 'improved', 'same'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      className="chip"
                      disabled={readOnly}
                      aria-pressed={t.result === r}
                      onClick={() =>
                        set({
                          ...data,
                          treatmentLog: data.treatmentLog.map((x, j) => (j === i ? { ...x, result: x.result === r ? '' : r } : x)),
                        })
                      }
                    >
                      {r === 'resolved' ? 'Resolved' : r === 'improved' ? 'Improved' : 'No change'}
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export type { TestKey };
