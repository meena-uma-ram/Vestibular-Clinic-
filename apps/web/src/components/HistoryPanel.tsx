import { useEffect, useRef } from 'react';
import { history as hx } from '@vcp/engine';
import type { VisitData } from '../visitTypes.ts';

type H = hx.CaseHistory;

const historyOf = (d: VisitData): H => ({ ...(d.history as H), ...(d.age != null ? { age: d.age } : {}) });

export function evaluateHistory(d: VisitData, extra: readonly hx.ExtraEvidence[] = []) {
  const h = historyOf(d);
  const ddx = hx.differential(h, extra);
  return { h, ddx, syndrome: hx.syndrome(h), next: hx.askNext(h, ddx), plan: hx.testPlan(ddx) };
}

const fieldId = (f: string) => `hq-${f}`;

export function HistoryPanel({ data, set, readOnly, focus }: { data: VisitData; set: (d: VisitData) => void; readOnly: boolean; focus?: string | null }) {
  const h = data.history as H;
  const na = hx.notApplicable(h);
  const toggle = (f: hx.HistoryField, id: string) => {
    const { age: _a, ...next } = hx.toggleAnswer(h, f, id);
    set({ ...data, history: next as Record<string, unknown> });
  };
  const anchor = useRef<string | null>(null);
  useEffect(() => {
    if (!focus || anchor.current === focus) return;
    anchor.current = focus;
    const el = document.getElementById(fieldId(focus));
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.querySelector('button')?.focus({ preventScroll: true });
  }, [focus]);

  return (
    <div className="stack">
      <div className="card stack">
        <div className="grid2">
          <label className="f">
            Age (years)
            <input
              type="number"
              min={0}
              max={120}
              disabled={readOnly}
              value={data.age ?? ''}
              onChange={(e) => {
                const { age: _old, ...rest } = data;
                const v = Number(e.target.value);
                set(e.target.value === '' || !Number.isFinite(v) ? rest : { ...rest, age: Math.max(0, Math.min(120, Math.round(v))) });
              }}
            />
          </label>
          <label className="f">
            Complaint, in the patient's own words
            <input
              disabled={readOnly}
              value={data.complaint}
              placeholder={'e.g. "The room spins when I turn over in bed"'}
              onChange={(e) => set({ ...data, complaint: e.target.value })}
            />
          </label>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          The complaint stays in the encrypted record. Only the structured answers below are used by the rule engine and the AI assistant.
        </p>
      </div>
      {hx.HISTORY_SECTIONS.map((s, i) => (
        <section className="card" key={s.title} aria-labelledby={`hs-${i}`}>
          <h3 id={`hs-${i}`}>
            {i + 1} · {s.title}
          </h3>
          {s.fields.map(({ field, label, hint }) => {
            const multi = !hx.isSingleField(field);
            const value = (h as Record<string, unknown>)[field];
            const sel = (id: string) => (multi ? ((value as string[] | undefined) ?? []).includes(id) : value === id);
            const isNa = na[field] !== undefined;
            return (
              <div className={`field${isNa ? ' na' : ''}${focus === field ? ' flash' : ''}`} id={fieldId(field)} key={field}>
                <span>
                  {label}
                  {hint && <small className="hint">{hint}</small>}
                  {isNa && <small className="hint">Not applicable from earlier answers</small>}
                </span>
                <div className={`chips${field === 'neuro' ? ' red' : ''}`} role="group" aria-label={label}>
                  {hx.HISTORY_OPTIONS[field].map(([id, l]) => (
                    <button key={id} type="button" className="chip" disabled={readOnly} aria-pressed={sel(id)} onClick={() => toggle(field, id)}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

const BAND: Record<hx.RankedCondition['band'], [string, string]> = {
  urgent: ['URGENT', 'bad'],
  strong: ['Strong fit', 'ok'],
  likely: ['Likely', 'warn'],
  possible: ['Possible', ''],
};

export function HistoryResult({
  data,
  extra,
  onAsk,
  onOpenPositional,
}: {
  data: VisitData;
  extra?: readonly hx.ExtraEvidence[];
  onAsk?: (field: string) => void;
  onOpenPositional?: () => void;
}) {
  const { ddx, syndrome, next, plan } = evaluateHistory(data, extra);
  const urgent = ddx.filter((c) => c.urgent && c.score >= 4);
  return (
    <>
      {urgent.length > 0 && (
        <div className="banner bad" role="alert">
          <b>Red flag: {urgent.map((c) => c.name).join(' / ')}</b>
          <span className="small">{urgent[0]?.pro.join('; ')}. Arrange urgent medical assessment before any positional testing or maneuver.</span>
        </div>
      )}
      {next && (
        <div className="card guide">
          <span className="eyebrow">
            Ask next · {next.answered} of {next.of} key questions answered
          </span>
          <h3 style={{ margin: '4px 0 8px' }}>{next.question}</h3>
          {onAsk && (
            <button type="button" className="btn small primary" onClick={() => onAsk(next.field)}>
              Go to this question
            </button>
          )}
        </div>
      )}
      <div className="card">
        <h3>Syndrome pattern</h3>
        <div className="syn">
          {(['avs', 'tevs', 'sevs', 'cvs'] as const).map((k) => (
            <div key={k} className={`syn-b${syndrome === k ? ' on' : ''}`} aria-current={syndrome === k}>
              <b>{hx.SYNDROMES[k].name}</b>
              <small>{hx.SYNDROMES[k].what}</small>
              <span>{hx.SYNDROMES[k].think}</span>
            </div>
          ))}
        </div>
        <p className="muted small" style={{ margin: '8px 0 0' }}>
          {syndrome === 'red'
            ? 'Neurological symptoms override the pattern: treat as central until proven otherwise.'
            : syndrome === 'episodic'
              ? 'Episodic: answer "What brings it on?" to tell triggered from spontaneous episodes.'
              : syndrome === null
                ? 'Answer the pattern and timing questions to place the patient.'
                : ''}
        </p>
      </div>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>Possible conditions</h3>
          <span className="tag">{ddx.length} shown</span>
        </div>
        {ddx.length === 0 ? (
          <p className="muted">Click the patient's answers to see likely conditions.</p>
        ) : (
          <ol className="ddx">
            {ddx.slice(0, 7).map((c) => {
              const [b, cls] = BAND[c.band];
              return (
                <li key={c.id} className={c.urgent ? 'urg' : ''}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <b>{c.name}</b>
                    <span className={`tag ${cls}`}>{b}</span>
                  </div>
                  <div className="meter" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, (c.score / 14) * 100)}%` }} />
                  </div>
                  <small>{c.pro.join(' · ')}</small>
                  {c.con.length > 0 && <small className="against">Against: {c.con.join(' · ')}</small>}
                  {c.note && <small className="against">{c.note}</small>}
                  {c.opensPositional && onOpenPositional && (
                    <button type="button" className="btn small primary" style={{ marginTop: 6 }} onClick={onOpenPositional}>
                      Open the positional protocol
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {plan.length > 0 && (
        <div className="card">
          <h3>Test plan</h3>
          <ul className="tight small">
            {plan.map((t) => (
              <li key={t.id}>
                {t.label} <span className="muted">· for {t.for.join(', ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="muted small" style={{ margin: 0 }}>
        A pattern-matching aid based on the history. It does not diagnose; examination and tests decide.
      </p>
    </>
  );
}
