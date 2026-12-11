// Guided visit: a short, adaptive workflow instead of every form at once.
// Triage places the patient in a syndrome; the workflow then shows only the steps and questions
// that can still change the result (packages/engine/src/workflow.ts decides which).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { history as hx, workflow as wfx, visitWorkflow, type StepId, type VisitEvaluation } from '@vcp/engine';
type HistoryField = hx.HistoryField;
import type { VisitData } from '../visitTypes.ts';
import { HintsPanel, HintsResult } from '../components/HintsPanel.tsx';
import { PositionalPanel, BppvResult, evaluateBppv, nextText } from '../components/PositionalPanel.tsx';
import { TestsPanel } from '../components/TestsPanel.tsx';
import { PlanPanel, PlanResult } from '../components/PlanPanel.tsx';

type H = hx.CaseHistory;

const FIELD_LABEL = new Map<HistoryField, string>(hx.HISTORY_SECTIONS.flatMap((s) => s.fields.map((f) => [f.field, f.label] as const)));
const labelFor = (f: HistoryField) => FIELD_LABEL.get(f) ?? f;
const valueOf = (h: H, f: HistoryField): string[] => {
  const v = (h as Record<string, unknown>)[f];
  return Array.isArray(v) ? (v as string[]) : typeof v === 'string' ? [v] : [];
};
const BAND: Record<hx.RankedCondition['band'], string> = {
  urgent: 'bad',
  strong: 'ok',
  likely: '',
  possible: 'warn',
};
const BAND_LABEL: Record<hx.RankedCondition['band'], string> = {
  urgent: 'Urgent',
  strong: 'Strong fit',
  likely: 'Likely',
  possible: 'Possible',
};

export interface GuidedProps {
  data: VisitData;
  set: (d: VisitData) => void;
  readOnly: boolean;
  ev: VisitEvaluation;
  /** Shown in the summary step: report, print, sign… */
  actions?: ReactNode;
  visitId?: string;
}

export function Guided({ data, set, readOnly, ev, actions, visitId }: GuidedProps) {
  const wf = useMemo(() => visitWorkflow(data, ev), [data, ev]);
  const [step, setStep] = useState<StepId>(wf.current);
  // The clinician moves on with Next; the step changes by itself only if it leaves the workflow.
  useEffect(() => {
    if (!wf.steps.some((s) => s.id === step)) setStep(wf.current);
  }, [wf, step]);

  const go = (s: StepId) => {
    setStep(s);
    window.scrollTo?.({ top: 0 });
  };
  const idx = wf.steps.findIndex((s) => s.id === step);
  const nextStep = wf.steps[idx + 1]?.id;
  const setH = (h: H) => set({ ...data, history: h });

  return (
    <div className="guided">
      <nav className="stepper" aria-label="Workflow steps">
        {wf.steps.map((s, i) => (
          <button key={s.id} type="button" className={`step ${s.status}`} aria-current={s.id === step ? 'step' : undefined} onClick={() => go(s.id)} title={s.why}>
            <span className="num" aria-hidden>
              {s.status === 'done' ? '✓' : i + 1}
            </span>
            {s.title}
            {s.status === 'optional' && <span className="sr-only"> (optional)</span>}
          </button>
        ))}
      </nav>
      <div className="split">
        <section className="stack" aria-label={wf.steps[idx]?.title}>
          <p className="muted small why">{wf.steps[idx]?.why}</p>
          {step === 'triage' && <Triage data={data} set={set} readOnly={readOnly} />}
          {step === 'urgent' && <Urgent ev={ev} h={data.history} />}
          {step === 'hints' && <HintsPanel data={data} set={set} readOnly={readOnly} />}
          {step === 'positional' && <PositionalPanel data={data} set={set} readOnly={readOnly} compact />}
          {step === 'questions' && <Questions h={data.history} setH={setH} readOnly={readOnly} ddx={ev.history.differential} />}
          {step === 'tests' && (
            <>
              <div className="card compact">
                <b>Suggested by the list of conditions</b>
                <ul className="tight small">
                  {wf.areas.map((a) => (
                    <li key={a.area}>
                      <b>{AREA_NAME[a.area]}</b> <span className="muted">for {a.for.slice(0, 4).join(', ')}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <TestsPanel data={data} set={set} readOnly={readOnly} ev={ev} only={wf.areas.map((a) => a.area)} />
            </>
          )}
          {step === 'summary' && <Summary data={data} set={set} readOnly={readOnly} ev={ev} arrange={wf.arrange} actions={actions} visitId={visitId} />}
          {nextStep && (
            <div className="row">
              <button type="button" className="btn primary" onClick={() => go(nextStep)}>
                Next: {wf.steps[idx + 1]!.title} →
              </button>
              {wf.steps[idx]?.status === 'optional' && <span className="muted small">Optional: skip if not needed.</span>}
            </div>
          )}
        </section>
        <aside className="sticky" aria-live="polite">
          <Live data={data} set={set} readOnly={readOnly} ev={ev} path={wf.path} />
        </aside>
      </div>
    </div>
  );
}

const AREA_NAME = {
  audio: 'Audiology',
  vest: 'Vestibular & balance',
  fn: 'Functional tests & questionnaires',
  img: 'Imaging',
} as const;

// ---------------------------------------------------------------------------

/** One question: a compact answered line, or its options. Single choices close on click; multiple choices on Done. */
function Question({ field, h, setH, readOnly, label, autoOpen = false }: { field: HistoryField; h: H; setH: (h: H) => void; readOnly: boolean; label?: string; autoOpen?: boolean }) {
  const v = valueOf(h, field);
  const single = hx.isSingleField(field);
  const [open, setOpen] = useState(autoOpen || v.length === 0);
  const opts = hx.HISTORY_OPTIONS[field] as readonly (readonly [string, string])[];
  if (!open && v.length)
    return (
      <div className="qline">
        <span className="q">{label ?? labelFor(field)}</span>
        <span className="a">{v.map((id) => hx.labelOf(field, id)).join(' · ')}</span>
        {!readOnly && (
          <button type="button" className="btn small ghost" onClick={() => setOpen(true)} aria-label={`Change: ${label ?? labelFor(field)}`}>
            Change
          </button>
        )}
      </div>
    );
  return (
    <div className="qopen">
      <div className="q">{label ?? labelFor(field)}</div>
      <div className="chips" role="group" aria-label={label ?? labelFor(field)}>
        {opts.map(([id, l]) => (
          <button
            key={id}
            type="button"
            className="chip"
            disabled={readOnly}
            aria-pressed={v.includes(id)}
            onClick={() => {
              const n = hx.toggleAnswer(h, field, id as never);
              setH(n);
              const nv = valueOf(n, field);
              // a single choice, or an exclusive answer such as "None of these", closes the question
              if (nv.length && (single || nv.every((x) => hx.EXCLUSIVE_IDS.includes(x)))) setOpen(false);
            }}
          >
            {l}
          </button>
        ))}
      </div>
      {!single && v.length > 0 && (
        <button type="button" className="btn small" onClick={() => setOpen(false)}>
          Done
        </button>
      )}
    </div>
  );
}

function Triage({ data, set, readOnly }: { data: VisitData; set: (d: VisitData) => void; readOnly: boolean }) {
  const h = data.history;
  const setH = (n: H) => set({ ...data, history: n });
  const open = new Set(wfx.triageOpen(h));
  // Progressive: each question appears once the one before it is answered.
  const order: HistoryField[] = [
    'neuro',
    'course',
    ...(h.course === 'single' || h.course === 'chronic' ? [] : (['dur'] as HistoryField[])),
    ...(h.course === 'recurrent' ? (['trig'] as HistoryField[]) : []),
  ];
  const firstOpen = order.findIndex((f) => open.has(f));
  const shown = firstOpen === -1 ? order : order.slice(0, firstOpen + 1);
  const syn = hx.syndrome({
    ...h,
    ...(data.age != null ? { age: data.age } : {}),
  });
  return (
    <div className="card stack compact">
      <div className="qline">
        <label className="q" htmlFor="g-age">
          Age
        </label>
        <input
          id="g-age"
          type="number"
          min={0}
          max={120}
          disabled={readOnly}
          value={data.age ?? ''}
          onChange={(e) => {
            const { age: _a, ...rest } = data;
            set(e.target.value === '' ? rest : { ...rest, age: Number(e.target.value) });
          }}
          style={{ width: 80 }}
        />
        <label className="q" htmlFor="g-cx" style={{ marginLeft: 12 }}>
          Complaint
        </label>
        <input
          id="g-cx"
          disabled={readOnly}
          value={data.complaint}
          placeholder="In the patient's words (optional)"
          onChange={(e) => set({ ...data, complaint: e.target.value })}
          style={{ flex: 1, minWidth: 160 }}
        />
      </div>
      {shown.map((f) => (
        <Question key={f} field={f} h={h} setH={setH} readOnly={readOnly} label={f === 'neuro' ? 'Neurological symptoms with the dizziness?' : undefined} />
      ))}
      {syn && syn !== 'episodic' && (
        <div className={`banner ${syn === 'red' ? 'bad' : 'info'} small`}>
          <b>{syn === 'red' ? 'Neurological red flag: treat as central until proven otherwise' : hx.SYNDROMES[syn].name}</b>
          {syn !== 'red' && <span>Think: {hx.SYNDROMES[syn].think}</span>}
        </div>
      )}
      {data.age == null && shown.length === order.length && firstOpen === -1 && <div className="muted small">Enter the age to continue.</div>}
    </div>
  );
}

function Urgent({ ev, h }: { ev: VisitEvaluation; h: H }) {
  const neuro = valueOf(h, 'neuro').filter((x) => x !== 'none');
  return (
    <div className="banner bad stack" style={{ gap: 8 }}>
      <b>Arrange urgent medical assessment</b>
      {neuro.length > 0 && <span>Neurological symptoms: {neuro.map((x) => hx.labelOf('neuro', x)).join(', ')}.</span>}
      <ul className="tight small">
        {ev.alerts.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
      <span className="small">No positional tests or repositioning maneuvers until a doctor has cleared the patient. You can keep documenting below.</span>
    </div>
  );
}

const SKIP = '__skipped';

function Questions({ h, setH, readOnly, ddx }: { h: H; setH: (h: H) => void; readOnly: boolean; ddx: hx.RankedCondition[] }) {
  const [skipped, setSkipped] = useState<HistoryField[]>([]);
  // Skipped questions count as answered only for choosing the next one; nothing is stored.
  const probe = { ...h } as Record<string, unknown>;
  for (const f of skipped) if (!valueOf(h, f).length) probe[f] = [SKIP];
  const next = hx.askNext(probe as H, ddx);
  const asked = TRIAGE_FIELDS;
  const answered = hx.HISTORY_SECTIONS.flatMap((s) => s.fields.map((f) => f.field)).filter((f) => !asked.includes(f) && valueOf(h, f).length > 0);
  return (
    <div className="stack">
      {next ? (
        <div className="card stack compact">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="eyebrow">
              Ask next · {next.answered} of {next.of} key questions
            </span>
            <button type="button" className="btn small ghost" onClick={() => setSkipped([...skipped, next.field])}>
              Skip
            </button>
          </div>
          <Question key={next.field} field={next.field} h={h} setH={setH} readOnly={readOnly} label={next.question} autoOpen />
        </div>
      ) : (
        <div className="banner ok small">
          <b>No more questions would change the list.</b>
          {skipped.length > 0 && (
            <button type="button" className="btn small ghost" onClick={() => setSkipped([])}>
              Ask the {skipped.length} skipped again
            </button>
          )}
        </div>
      )}
      {answered.length > 0 && (
        <div className="card compact">
          <span className="eyebrow">Answered</span>
          {answered.map((f) => (
            <Question key={f} field={f} h={h} setH={setH} readOnly={readOnly} />
          ))}
        </div>
      )}
    </div>
  );
}
const TRIAGE_FIELDS: HistoryField[] = ['neuro', 'course', 'dur', 'trig'];

function Summary({
  data,
  set,
  readOnly,
  ev,
  arrange,
  actions,
  visitId,
}: {
  data: VisitData;
  set: (d: VisitData) => void;
  readOnly: boolean;
  ev: VisitEvaluation;
  arrange: { label: string; for: string[] }[];
  actions?: ReactNode;
  visitId?: string;
}) {
  const top = ev.history.differential.slice(0, 3);
  const plan = ev.bppv.plans[0]?.plan;
  return (
    <div className="stack">
      {ev.alerts.map((a) => (
        <div key={a} className="banner bad small">
          {a}
        </div>
      ))}
      <div className="card stack compact">
        <h3 style={{ margin: 0 }}>Working diagnosis</h3>
        {ev.bppv.working.length > 0 && (
          <div>
            <b>{ev.bppv.working.map((w) => w.label).join(' + ')}</b>
            {plan?.primary && (
              <div className="small">
                Treat with <b>{plan.primary.name}</b>
                {plan.primary.side ? ` (${plan.primary.side === 'R' ? 'right' : 'left'})` : ''}: {plan.primary.why}
              </div>
            )}
          </div>
        )}
        {ev.hints && ev.hints.result.kind !== 'notStarted' && <div className="small">HINTS+: {ev.hints.result.kind}</div>}
        {top.length === 0 ? (
          <span className="muted small">Not enough information yet: complete triage and the key questions.</span>
        ) : ev.bppv.working.length > 0 && top.length === 1 && top[0]!.id === 'bppv' ? null : (
          <ol className="tight">
            {top.map((c) => (
              <li key={c.id}>
                {c.name} <span className={`tag ${BAND[c.band]}`}>{BAND_LABEL[c.band]}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      {arrange.length > 0 && (
        <div className="card compact">
          <h3>Arrange</h3>
          <ul className="tight small">
            {arrange.map((t) => (
              <li key={t.label}>
                {t.label} <span className="muted">· {t.for.slice(0, 3).join(', ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="card compact folds">
        <PlanResult data={data} ev={ev} compact />
        <details className="fold">
          <summary>
            <b>Rehabilitation program builder</b> <span className="muted small">exercises, review date, home program</span>
          </summary>
          <PlanPanel visitId={visitId} data={data} set={set} readOnly={readOnly} ev={ev} />
        </details>
      </div>
      {actions && <div className="row">{actions}</div>}
    </div>
  );
}

/** Live result beside the workflow: syndrome, top conditions and safety alerts, nothing else. */
function Live({ data, set, readOnly, ev, path }: { data: VisitData; set: (d: VisitData) => void; readOnly: boolean; ev: VisitEvaluation; path: hx.Syndrome }) {
  const top = ev.history.differential.slice(0, 3);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="card compact">
        <span className="eyebrow">Pattern</span>
        <div>
          <b>{path === 'red' ? 'Neurological red flag' : path && path !== 'episodic' ? hx.SYNDROMES[path].name : path === 'episodic' ? 'Episodic (triggers unclear)' : 'Not yet known'}</b>
        </div>
        <span className="eyebrow" style={{ marginTop: 8, display: 'block' }}>
          Most likely
        </span>
        {top.length ? (
          <ol className="tight small">
            {top.map((c) => (
              <li key={c.id}>
                {c.name.split(' (')[0]} <span className={`tag ${BAND[c.band]}`}>{BAND_LABEL[c.band]}</span>
              </li>
            ))}
          </ol>
        ) : (
          <div className="muted small">Answer triage to see the list.</div>
        )}
        {ev.alerts.length > 0 && (
          <div className="banner bad small" style={{ marginTop: 8 }}>
            {ev.alerts.length === 1 ? ev.alerts[0] : `${ev.alerts.length} alerts: see Result & plan`}
          </div>
        )}
      </div>
      <HintsResult data={data} />
      {data.positional.performed.length > 0 && <PositionalLive data={data} set={set} readOnly={readOnly} ev={ev} />}
    </div>
  );
}

/** Until the positional findings narrow to a few patterns, a count and the next step say enough. */
function PositionalLive({ data, set, readOnly, ev }: { data: VisitData; set: (d: VisitData) => void; readOnly: boolean; ev: VisitEvaluation }) {
  if (ev.bppv.working.length || ev.bppv.unexplained || ev.bppv.remaining.length <= 4) return <BppvResult data={data} set={set} readOnly={readOnly} />;
  const t = nextText(evaluateBppv(data).finder);
  return (
    <div className="card compact">
      <span className="eyebrow">Positional tests</span>
      <div className="small">{ev.bppv.remaining.length} canal patterns still possible.</div>
      {t && <div className="banner info small" style={{ marginTop: 6 }}>Next: {t}</div>}
    </div>
  );
}
