import { useMemo } from 'react';
import { carePlan, plan as px, type VisitEvaluation } from '@vcp/engine';
import type { VisitData } from '../visitTypes.ts';
import { ShareProgram } from './HomeProgram.tsx';

type Props = { visitId?: string; data: VisitData; set: (d: VisitData) => void; readOnly: boolean; ev: VisitEvaluation };

const LEVEL = { bad: 'bad', warn: 'warn', info: '', ok: 'ok' } as const;

export function PlanPanel({ visitId, data, set, readOnly, ev }: Props) {
  const cp = useMemo(() => carePlan(data, ev), [data, ev]);
  const rehab = data.rehab ?? {};
  const setRehab = (r: NonNullable<VisitData['rehab']>) => set({ ...data, rehab: r });
  const toggleExercise = (k: string, on: boolean) => {
    const suggested = cp.rehab.suggested.includes(k);
    const add = new Set(rehab.add ?? []);
    const remove = new Set(rehab.remove ?? []);
    if (on) {
      remove.delete(k);
      if (!suggested) add.add(k);
    } else {
      add.delete(k);
      if (suggested) remove.add(k);
    }
    setRehab({ ...rehab, add: [...add], remove: [...remove] });
  };
  const cats = [...new Set(Object.values(px.EXERCISES).map((e) => e.cat))];

  return (
    <div className="stack">
      <section className="card">
        <h3>Rehabilitation problems</h3>
        <p className="muted small" style={{ marginTop: 0 }}>
          Found from the history, tests and differential. Switch off a problem that does not apply; the program follows.
        </p>
        {cp.rehab.problems.length === 0 ? (
          <p className="muted small">No rehabilitation problems found yet. Fill in the case history and tests first.</p>
        ) : (
          <ul className="problems">
            {cp.rehab.problems.map((p) => (
              <li key={p.id} className={p.off ? 'off' : ''}>
                <label className="row" style={{ gap: 8, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                  <input
                    type="checkbox"
                    checked={!p.off}
                    disabled={readOnly}
                    onChange={(e) => setRehab({ ...rehab, off: { ...(rehab.off ?? {}), [p.id]: !e.target.checked } })}
                  />
                  <span>
                    <b>{p.label}</b>
                    {p.severity === 'high' && <span className="tag warn" style={{ marginLeft: 6 }}>marked</span>}
                    <br />
                    <small className="muted">{p.evidence.join(' · ')}</small>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      <MsqCard data={data} setRehab={setRehab} readOnly={readOnly} msq={cp.rehab.msq} />

      <section className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>Home exercise program</h3>
          <span className="small muted">{cp.rehab.exercises.length} chosen</span>
        </div>
        {(cp.rehab.gaze || cp.rehab.balance) && (
          <div className="dose small">
            {cp.rehab.gaze && (
              <div>
                <b>Gaze stabilisation:</b> {cp.rehab.gaze.frequency}, {cp.rehab.gaze.total}, {cp.rehab.gaze.weeks}.
              </div>
            )}
            {cp.rehab.balance && (
              <div>
                <b>Balance and gait:</b> {cp.rehab.balance.total}, {cp.rehab.balance.weeks}.
              </div>
            )}
            <div className="muted">Doses: APTA vestibular hypofunction guideline (Hall et al. 2022).</div>
          </div>
        )}
        {cats.map((cat) => (
          <div key={cat} className="excat">
            <span className="eyebrow">{cat}</span>
            {Object.entries(px.EXERCISES)
              .filter(([, e]) => e.cat === cat)
              .map(([k, e]) => {
                const on = cp.rehab.exercises.includes(k);
                return (
                  <div key={k} className={`ex${on ? ' on' : ''}`}>
                    {/* the checkbox sits beside the expandable row, not inside its summary */}
                    <input type="checkbox" checked={on} disabled={readOnly} onChange={(ev) => toggleExercise(k, ev.target.checked)} aria-label={`Include ${e.name}`} />
                    <details>
                      <summary>
                        <span>{e.name}</span>
                        {cp.rehab.suggested.includes(k) && <span className="tag ok">suggested</span>}
                      </summary>
                      <ol className="tight small">
                        {(k === 'hab' && cp.rehab.habituationMoves.length ? [...e.how, `Movements: ${cp.rehab.habituationMoves.join('; ')}.`] : e.how).map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ol>
                      {e.safety && <p className="small warn" style={{ margin: '4px 0' }}>Safety: {e.safety}</p>}
                      <p className="small muted" style={{ margin: '4px 0' }}>Make it harder: {e.progress.join(' → ')}</p>
                    </details>
                  </div>
                );
              })}
          </div>
        ))}
      </section>

      {visitId && <ShareProgram visitId={visitId} exercises={cp.rehab.exercises.length} readOnly={readOnly} />}

      <section className="card">
        <h3>Review</h3>
        <label className="field">
          <span>Review date</span>
          <input type="date" value={data.reviewDate ?? ''} disabled={readOnly} onChange={(e) => set({ ...data, reviewDate: e.target.value || undefined })} style={{ maxWidth: 200 }} />
        </label>
      </section>
    </div>
  );
}

function MsqCard({ data, setRehab, readOnly, msq }: { data: VisitData; setRehab: (r: NonNullable<VisitData['rehab']>) => void; readOnly: boolean; msq: ReturnType<typeof px.msqScore> }) {
  const rehab = data.rehab ?? {};
  const m = rehab.msq ?? {};
  const setCell = (i: number, f: 'i' | 'd', v: string) => {
    const row = { ...(m[String(i)] ?? {}) };
    if (v === '') delete row[f];
    else row[f] = Number(v);
    const next = { ...m };
    if (row.i == null && row.d == null) delete next[String(i)];
    else next[String(i)] = row;
    setRehab({ ...rehab, msq: next });
  };
  return (
    <details className="card" open={msq.any}>
      <summary>
        <h3 style={{ display: 'inline' }}>Motion Sensitivity Quotient</h3>
        {msq.any && (
          <span className={`tag ${msq.band === 'severe' ? 'bad' : msq.band === 'moderate' ? 'warn' : 'ok'}`} style={{ marginLeft: 8 }}>
            MSQ {msq.msq.toFixed(1)} · {msq.band}
          </span>
        )}
      </summary>
      <p className="muted small">Intensity 0–5 and duration 0 (&lt; 5 s), 1 (5–10 s), 2 (11–30 s), 3 (&gt; 30 s) for each movement. The most provoking movements become the habituation exercises.</p>
      <table className="list compact">
        <thead>
          <tr>
            <th>Movement</th>
            <th>Intensity</th>
            <th>Duration</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {px.MSQ_POSITIONS.map((pos, i) => (
            <tr key={pos}>
              <td className="small">{pos}</td>
              {(['i', 'd'] as const).map((f) => (
                <td key={f}>
                  <select disabled={readOnly} aria-label={`${pos}: ${f === 'i' ? 'intensity' : 'duration'}`} value={m[String(i)]?.[f] ?? ''} onChange={(e) => setCell(i, f, e.target.value)}>
                    <option value="">–</option>
                    {Array.from({ length: f === 'i' ? 6 : 4 }, (_, n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </td>
              ))}
              <td>{msq.scores[i] || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** compact: each section folds to one line with a count (the guided summary). */
export function PlanResult({ data, ev, compact = false }: { data: VisitData; ev: VisitEvaluation; compact?: boolean }) {
  const cp = useMemo(() => carePlan(data, ev), [data, ev]);
  const top = ev.history.differential.slice(0, 3).filter((c) => px.MANAGEMENT[c.id]);
  const Section = ({ title, count, open, children }: { title: string; count: number; open?: boolean; children: React.ReactNode }) =>
    compact ? (
      <details className="fold" open={open}>
        <summary>
          <b>{title}</b> <span className="muted small">{count || 'none'}</span>
        </summary>
        {children}
      </details>
    ) : (
      <div className="card">
        <h3>{title}</h3>
        {children}
      </div>
    );
  return (
    <>
      <Section title="Refer to" count={cp.referrals.length} open={cp.referrals.some((r) => px.URGENCY[r.urgency].level === 'bad')}>
        {cp.referrals.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            No referral indicated by the information so far.
          </p>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            {cp.referrals.map((r) => (
              <div key={r.to} className={`ref ${px.URGENCY[r.urgency].level}`}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <b>{r.to}</b>
                  <span className={`tag ${LEVEL[px.URGENCY[r.urgency].level]}`}>{px.URGENCY[r.urgency].label}</span>
                </div>
                <small>{r.why.join(' · ')}</small>
              </div>
            ))}
          </div>
        )}
      </Section>
      {cp.rehab.cautions.length > 2 && (
        <Section title="Rehabilitation cautions" count={cp.rehab.cautions.length}>
          <ul className="tight small">
            {cp.rehab.cautions.map((c) => (
              <li key={c.text} className={c.level === 'info' ? '' : c.level}>
                {c.text}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Recommendations" count={cp.recommendations.length}>
        {px.REC_GROUPS.filter((g) => cp.recommendations.some((r) => r.group === g)).map((g) => (
          <div key={g} style={{ marginBottom: 6 }}>
            <span className="eyebrow">{g}</span>
            <ul className="tight small">
              {cp.recommendations
                .filter((r) => r.group === g)
                .map((r) => (
                  <li key={r.id}>{r.text}</li>
                ))}
            </ul>
          </div>
        ))}
      </Section>
      {cp.rehab.measures.length > 0 && (
        <Section title="Outcome measures" count={cp.rehab.measures.length}>
          <p className="muted small" style={{ marginTop: 0 }}>Record at baseline; re-test at 4–6 weeks.</p>
          <ul className="tight small">
            {cp.rehab.measures.map((m) => (
              <li key={m.key}>
                <b>{m.name}</b> <span className="muted">· {m.note}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {top.length > 0 && (
        <Section title="Management" count={top.length}>
          <ul className="tight small">
            {top.map((c) => (
              <li key={c.id}>
                <b>{c.name}:</b> {px.MANAGEMENT[c.id]}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
