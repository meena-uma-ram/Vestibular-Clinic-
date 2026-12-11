import { useEffect, useState } from 'react';
import { ABC_ITEMS, DHI_ITEMS, DHI_MCID, scoreAbc, scoreDhi, type DhiAnswer, type OutcomeChange } from '@vcp/engine';
import { api } from '../api.ts';

export interface OutcomeItem {
  id: string;
  measure: 'DHI' | 'ABC';
  value: number;
  taken_on: string;
}
export interface OutcomesResp {
  items: OutcomeItem[];
  change: { DHI: OutcomeChange | null; ABC: OutcomeChange | null };
}

/** Line chart of one measure over time, with severity bands for DHI. */
function Trend({ points, max, bands, lowerIsBetter, label }: { points: OutcomeItem[]; max: number; bands?: [number, number, string][]; lowerIsBetter: boolean; label: string }) {
  if (!points.length) return null;
  const W = 420;
  const H = 150;
  const L = 34;
  const B = 22;
  const t = points.map((p) => new Date(p.taken_on).getTime());
  const t0 = Math.min(...t);
  const t1 = Math.max(...t);
  const x = (v: number) => L + (t1 === t0 ? (W - L - 10) / 2 : ((v - t0) / (t1 - t0)) * (W - L - 16));
  const y = (v: number) => 8 + (1 - v / max) * (H - B - 8);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label} over time`} style={{ width: '100%', height: 'auto' }}>
      {bands?.map(([a, b, c]) => <rect key={a} x={L} width={W - L - 6} y={y(b)} height={y(a) - y(b)} fill={c} />)}
      {[0, max / 2, max].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - 6} y1={y(v)} y2={y(v)} stroke="#e3e8ed" />
          <text x={L - 6} y={y(v) + 4} fontSize="10" textAnchor="end" fill="#5b6b7a">
            {v}
          </text>
        </g>
      ))}
      <polyline fill="none" stroke="#0d6e8a" strokeWidth="2" points={points.map((p, i) => `${x(t[i]!)},${y(p.value)}`).join(' ')} />
      {points.map((p, i) => (
        <g key={p.id}>
          <circle cx={x(t[i]!)} cy={y(p.value)} r="4" fill="#0d6e8a" />
          <text x={x(t[i]!)} y={y(p.value) - 8} fontSize="10.5" textAnchor="middle" fill="#15202b">
            {p.value}
          </text>
          <text x={x(t[i]!)} y={H - 6} fontSize="9.5" textAnchor="middle" fill="#5b6b7a">
            {p.taken_on.slice(5)}
          </text>
        </g>
      ))}
      <text x={W - 6} y={12} fontSize="10" textAnchor="end" fill="#5b6b7a">
        {lowerIsBetter ? 'lower is better' : 'higher is better'}
      </text>
    </svg>
  );
}

function ChangeLine({ c, unit, mcid }: { c: OutcomeChange | null; unit: string; mcid: number }) {
  if (!c) return <p className="muted small">Record a second score to see change from baseline.</p>;
  return (
    <p className="small" style={{ margin: '4px 0' }}>
      {c.baseline.value} → {c.latest.value}
      {unit} ({c.change > 0 ? '+' : ''}
      {Math.round(c.change * 10) / 10}){' '}
      {c.meaningfulImprovement ? (
        <span className="tag ok">Meaningful improvement</span>
      ) : c.meaningfulWorsening ? (
        <span className="tag bad">Meaningful worsening</span>
      ) : (
        <span className="tag warn">Below the {mcid}{unit} threshold</span>
      )}
    </p>
  );
}

/** Where outcomes are read from and saved to: the server, or the record held by the standalone file. */
export interface OutcomeStore {
  id: string;
  load(): Promise<OutcomesResp>;
  save(measure: 'DHI' | 'ABC', takenOn: string, answers: unknown): Promise<unknown>;
}
export const apiOutcomes = (patientId: string): OutcomeStore => ({
  id: patientId,
  load: () => api.get<OutcomesResp>(`/api/patients/${patientId}/outcomes`),
  save: (measure, takenOn, answers) => api.post(`/api/patients/${patientId}/outcomes`, { measure, takenOn, answers }),
});

export function Outcomes({ patientId, store: given, canWrite }: { patientId?: string; store?: OutcomeStore; canWrite: boolean }) {
  const store = given ?? apiOutcomes(patientId!);
  const [data, setData] = useState<OutcomesResp | null>(null);
  const [form, setForm] = useState<'DHI' | 'ABC' | null>(null);
  const load = () => store.load().then(setData);
  useEffect(() => {
    load();
  }, [store.id, given]);
  const dhi = data?.items.filter((i) => i.measure === 'DHI') ?? [];
  const abc = data?.items.filter((i) => i.measure === 'ABC') ?? [];

  return (
    <div className="card stack">
      <div className="row">
        <h2 style={{ margin: 0 }}>Outcomes</h2>
        {canWrite && (
          <div className="row" style={{ marginLeft: 'auto' }}>
            <button className="btn small" onClick={() => setForm('DHI')}>
              + DHI
            </button>
            <button className="btn small" onClick={() => setForm('ABC')}>
              + ABC
            </button>
          </div>
        )}
      </div>
      {form === 'DHI' && <DhiForm onDone={() => (setForm(null), load())} store={store} />}
      {form === 'ABC' && <AbcForm onDone={() => (setForm(null), load())} store={store} />}
      <div>
        <h3>Dizziness Handicap Inventory</h3>
        {dhi.length ? (
          <>
            <Trend points={dhi} max={100} lowerIsBetter label="DHI" bands={[[54, 100, '#fdecea'], [36, 54, '#fff4dc'], [16, 36, '#fffbe8']]} />
            <ChangeLine c={data!.change.DHI} unit="" mcid={DHI_MCID} />
          </>
        ) : (
          <p className="muted small">No DHI recorded.</p>
        )}
      </div>
      <div>
        <h3>Activities-specific Balance Confidence</h3>
        {abc.length ? (
          <>
            <Trend points={abc} max={100} lowerIsBetter={false} label="ABC" bands={[[0, 67, '#fdecea']]} />
            <ChangeLine c={data!.change.ABC} unit="%" mcid={10} />
          </>
        ) : (
          <p className="muted small">No ABC recorded.</p>
        )}
      </div>
    </div>
  );
}

const today = () => new Date().toISOString().slice(0, 10);

function DhiForm({ store, onDone }: { store: OutcomeStore; onDone: () => void }) {
  const [a, setA] = useState<Record<number, DhiAnswer>>({});
  const [date, setDate] = useState(today());
  const s = scoreDhi(a);
  return (
    <div className="stack" style={{ background: '#f7f9fb', padding: 12, borderRadius: 8 }}>
      <div className="row">
        <b>DHI</b>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
        <span className="muted small" style={{ marginLeft: 'auto' }}>
          {s.answered}/25 · total {s.total} ({s.severity}) · P {s.physical} · E {s.emotional} · F {s.functional}
        </span>
      </div>
      <div style={{ maxHeight: 320, overflow: 'auto' }}>
        {DHI_ITEMS.map((it) => (
          <div key={it.n} className="field">
            <span>
              {it.n}. {it.text}
            </span>
            <div className="chips">
              {(['yes', 'sometimes', 'no'] as const).map((v) => (
                <button key={v} type="button" className="chip" aria-pressed={a[it.n] === v} onClick={() => setA({ ...a, [it.n]: v })}>
                  {v}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="row">
        <button className="btn primary" disabled={!s.complete} onClick={() => store.save('DHI', date, a).then(onDone)}>
          Save DHI
        </button>
        <button className="btn" onClick={onDone}>
          Cancel
        </button>
        {!s.complete && <span className="muted small">Answer all 25 items to save.</span>}
      </div>
    </div>
  );
}

function AbcForm({ store, onDone }: { store: OutcomeStore; onDone: () => void }) {
  const [a, setA] = useState<(number | null)[]>(Array(16).fill(null));
  const [date, setDate] = useState(today());
  const s = scoreAbc(a);
  return (
    <div className="stack" style={{ background: '#f7f9fb', padding: 12, borderRadius: 8 }}>
      <div className="row">
        <b>ABC</b>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
        <span className="muted small" style={{ marginLeft: 'auto' }}>
          {s.answered}/16 · {s.percent}% {s.fallRisk && s.answered ? '· below 67%: fall risk' : ''}
        </span>
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        How confident are you that you will not lose your balance or become unsteady when you… (0–100%)
      </p>
      <div style={{ maxHeight: 320, overflow: 'auto' }}>
        {ABC_ITEMS.map((t, i) => (
          <div key={i} className="field">
            <span>
              {i + 1}. {t}
            </span>
            <input
              type="number"
              min={0}
              max={100}
              step={10}
              value={a[i] ?? ''}
              onChange={(e) => {
                const n = [...a];
                n[i] = e.target.value === '' ? null : Math.max(0, Math.min(100, Number(e.target.value)));
                setA(n);
              }}
              aria-label={`ABC item ${i + 1}`}
              style={{ width: 90 }}
            />
          </div>
        ))}
      </div>
      <div className="row">
        <button className="btn primary" disabled={!s.complete} onClick={() => store.save('ABC', date, a).then(onDone)}>
          Save ABC
        </button>
        <button className="btn" onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}
