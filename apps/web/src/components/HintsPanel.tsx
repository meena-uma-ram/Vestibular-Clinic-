import { hintsGate, interpretHints, type GateAnswers, type HintsExam } from '@vcp/engine';
import { Chips } from './Chips.tsx';
import type { VisitData } from '../visitTypes.ts';

const GATE: [keyof GateAnswers, string, readonly (readonly [string, string])[]][] = [
  ['continuous', 'Continuous dizziness right now?', [['yes', 'Yes: continuous, still dizzy'], ['no', 'No: spells, or gone now']]],
  ['sinceOnset', 'Time since onset', [['lt24h', 'Under 24 h'], ['1to7d', '1–7 days'], ['1to2w', '1–2 weeks'], ['gt2w', 'Over 2 weeks']]],
  ['nystagmus', 'Nystagmus (fixation removed)', [['spontaneous', 'Spontaneous / gaze-evoked'], ['none', 'None seen'], ['positionalOnly', 'Only on position change'], ['cannotAssess', 'Cannot assess']]],
  ['redFlags', 'Neurological red flags', [['none', 'None'], ['yes', 'Yes']]],
  ['neckSafe', 'Neck safe for head impulses?', [['yes', 'Yes'], ['no', 'No']]],
];

const EXAM: [keyof HintsExam, string, readonly (readonly [string | number, string])[]][] = [
  ['nystagmus', 'Spontaneous nystagmus', [['unidirectional', 'Horizontal, same direction in every gaze'], ['directionChanging', 'Changes direction with gaze'], ['verticalTorsional', 'Vertical or pure torsional'], ['none', 'None now']]],
  ['nystagmusDir', 'Fast phase toward', [['R', "Patient's right"], ['L', "Patient's left"]]],
  ['skew', 'Test of skew', [['none', 'No vertical correction'], ['present', 'Vertical refixation (skew)'], ['notDone', 'Not done']]],
  ['headImpulseR', 'Head impulse to the RIGHT', [['abnormal', 'Corrective saccade'], ['normal', 'No saccade'], ['notDone', 'Not done']]],
  ['headImpulseL', 'Head impulse to the LEFT', [['abnormal', 'Corrective saccade'], ['normal', 'No saccade'], ['notDone', 'Not done']]],
  ['hearing', 'Hearing (finger rub)', [['normal', 'Equal, no new loss'], ['newLoss', 'New loss one side'], ['oldLoss', 'Long-standing loss only'], ['notDone', 'Not done']]],
  ['gait', 'Truncal / gait grade', [[0, '0 · normal'], [1, '1 · mild–moderate'], [2, '2 · cannot walk unaided'], [3, '3 · cannot stand / sit unaided'], ['notDone', 'Not done']]],
];

const SIGNS: [keyof HintsExam, string][] = [
  ['verticalGazeEvoked', 'Vertical gaze-evoked nystagmus'],
  ['saccadicPursuit', 'Saccadic pursuit / abnormal saccades'],
  ['limbAtaxia', 'Limb ataxia'],
  ['faceSigns', 'Facial numbness / weakness'],
  ['bulbarSigns', 'Palate / voice / swallow'],
  ['horner', 'Horner (ptosis, small pupil)'],
  ['drowsy', 'Drowsy / confused'],
  ['headTiltOrEyesNotStraight', 'Head tilt / eyes not straight'],
];

export function HintsPanel({ data, set, readOnly }: { data: VisitData; set: (d: VisitData) => void; readOnly: boolean }) {
  const h = data.hints ?? { gate: {}, exam: {} };
  const setH = (n: typeof h) => set({ ...data, hints: n });
  const gate = hintsGate(h.gate);
  const put = <O extends object>(obj: O, k: keyof O, v: unknown): O => {
    const n = { ...obj } as Record<PropertyKey, unknown>;
    if (v === undefined) delete n[k];
    else n[k] = v;
    return n as O;
  };
  return (
    <div className="stack">
      <div className="card">
        <h3>Step 1 · Is HINTS+ valid for this patient?</h3>
        {GATE.map(([k, l, opts]) => (
          <div key={k} className="field">
            <span>{l}</span>
            <Chips label={l} disabled={readOnly} options={opts} value={h.gate[k] as string | undefined} onChange={(v) => setH({ ...h, gate: put(h.gate, k, v) as GateAnswers })} />
          </div>
        ))}
        <div className={`banner ${gate.level}`} style={{ marginTop: 8 }}>
          <b>{gate.title}</b>
          <span className="small">{gate.detail}</span>
        </div>
      </div>
      {(gate.kind === 'do' || Object.keys(h.exam).length > 0) && (
        <div className="card">
          <h3>Step 2 · HINTS+ examination</h3>
          {EXAM.filter(([k]) => k !== 'nystagmusDir' || h.exam.nystagmus === 'unidirectional').map(([k, l, opts]) => (
            <div key={k} className="field">
              <span>{l}</span>
              <Chips label={l} disabled={readOnly} options={opts} value={h.exam[k] as string | number | undefined} onChange={(v) => setH({ ...h, exam: put(h.exam, k, v) as HintsExam })} />
            </div>
          ))}
          <div className="field">
            <span>Other bedside signs</span>
            <div className="chips">
              {SIGNS.map(([k, l]) => (
                <button key={k} type="button" disabled={readOnly} className="chip" aria-pressed={!!h.exam[k]} onClick={() => setH({ ...h, exam: put(h.exam, k, h.exam[k] ? undefined : true) as HintsExam })}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function HintsResult({ data }: { data: VisitData }) {
  if (!data.hints) return null;
  const gate = hintsGate(data.hints.gate);
  const r = interpretHints(data.hints.exam);
  if (r.kind === 'notStarted')
    return (
      <div className="card">
        <h3>Acute dizziness</h3>
        <div className={`banner ${gate.level} small`}>
          <b>{gate.title}</b>
        </div>
      </div>
    );
  return (
    <div className="card stack">
      <h3 style={{ margin: 0 }}>HINTS+</h3>
      {r.kind === 'central' && (
        <div className="banner bad">
          <b>Central pattern: emergency stroke pathway, MRI with diffusion</b>
          <ul className="tight small">
            {r.central.map(([a, b]) => (
              <li key={a}>
                <b style={{ display: 'inline' }}>{a}:</b> {b}
              </li>
            ))}
          </ul>
        </div>
      )}
      {r.kind === 'peripheral' && (
        <div className="banner ok">
          <b>Peripheral pattern ({r.side === 'R' ? 'right' : 'left'} side)</b>
          <span className="small">Consistent with vestibular neuritis when every element fits. Clinical concern still overrides.</span>
        </div>
      )}
      {r.kind === 'incomplete' && (
        <div className="banner warn">
          <b>Incomplete or inconclusive: HINTS+ cannot rule out stroke</b>
          {r.missing.length > 0 && <span className="small">Missing: {r.missing.join(', ')}</span>}
        </div>
      )}
      {r.warnings.length > 0 && (
        <ul className="tight small">
          {r.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
