import { useEffect, useRef, useState } from 'react';
import { analyzeNystagmus, suggestDhFinding, suggestRollFinding, type EyeSample, type NystagmusAnalysis, type PositionalFindings } from '@vcp/engine';
import { demoRecording, getLandmarker, track } from '../vision.ts';
import { runtime } from '../runtime.ts';
import type { VisitData, VogRecord, VogTest } from '../visitTypes.ts';

const TESTS: [VogTest, string][] = [
  ['dhR', 'Dix-Hallpike right'],
  ['dhL', 'Dix-Hallpike left'],
  ['slR', 'Side-lying right'],
  ['slL', 'Side-lying left'],
  ['rollR', 'Roll test: head right'],
  ['rollL', 'Roll test: head left'],
  ['hang', 'Head-hanging'],
  ['spontaneous', 'Spontaneous (sitting)'],
];
const WINDOW_S = 20;

/** Live / final eye-position trace: horizontal (teal) and vertical (orange), degrees. */
function drawTrace(cv: HTMLCanvasElement, s: EyeSample[], live: boolean) {
  const dpr = devicePixelRatio || 1;
  const W = cv.clientWidth;
  const H = cv.clientHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  g.clearRect(0, 0, W, H);
  if (!s.length) return;
  const tEnd = s[s.length - 1]!.t;
  const t0 = live ? tEnd - WINDOW_S : s[0]!.t;
  const span = Math.max(1, tEnd - t0);
  const range = 12;
  const x = (t: number) => ((t - t0) / span) * W;
  const y = (d: number, mid: number) => mid - (d / range) * (H / 4);
  g.font = '11px system-ui';
  for (const [mid, label] of [
    [H / 4, 'horizontal (+ right)'],
    [(3 * H) / 4, 'vertical (+ up)'],
  ] as const) {
    g.strokeStyle = '#e3e8ed';
    g.beginPath();
    g.moveTo(0, mid);
    g.lineTo(W, mid);
    g.stroke();
    g.fillStyle = '#5b6b7a';
    g.fillText(label, 6, mid - H / 4 + 14);
  }
  for (const [key, mid, color] of [
    ['x', H / 4, '#0f766e'],
    ['y', (3 * H) / 4, '#c2410c'],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = 1.3;
    g.beginPath();
    let pen = false;
    for (const p of s) {
      if (p.t < t0) continue;
      const v = p[key];
      if (!Number.isFinite(v)) {
        pen = false;
        continue;
      }
      const px = x(p.t);
      const py = y(Math.max(-range * 2, Math.min(range * 2, v)), mid);
      if (pen) g.lineTo(px, py);
      else g.moveTo(px, py);
      pen = true;
    }
    g.stroke();
  }
}

function SpvChart({ a }: { a: NystagmusAnalysis }) {
  const w = a.windows;
  if (!w.length) return null;
  const W = 520;
  const H = 120;
  const max = Math.max(5, ...w.map((x) => Math.max(Math.abs(x.h), Math.abs(x.v))));
  const t0 = w[0]!.t0;
  const t1 = w[w.length - 1]!.t1;
  const X = (t: number) => ((t - t0) / (t1 - t0)) * W;
  const Y = (v: number) => H / 2 - (v / max) * (H / 2 - 8);
  const line = (k: 'h' | 'v') => w.map((x) => `${X((x.t0 + x.t1) / 2)},${Y(x[k])}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%' }} role="img" aria-label="Slow-phase velocity over time">
      {w.map((x, i) => (x.active ? <rect key={i} x={X(x.t0)} width={X(x.t1) - X(x.t0)} y={0} height={H} fill="#e8f2f7" /> : null))}
      <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="#d9e0e7" />
      <polyline points={line('h')} fill="none" stroke="#0f766e" strokeWidth="1.6" />
      <polyline points={line('v')} fill="none" stroke="#c2410c" strokeWidth="1.6" />
      <text x={4} y={12} fontSize="10" fill="#5b6b7a">
        slow-phase velocity, ±{Math.round(max)}°/s (shaded = nystagmus)
      </text>
    </svg>
  );
}

export function VideoPanel({ data, set, readOnly }: { data: VisitData; set: (d: VisitData) => void; readOnly: boolean }) {
  const [test, setTest] = useState<VogTest>('dhR');
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'recording'>('idle');
  const [msg, setMsg] = useState('');
  const [samples, setSamples] = useState<EyeSample[]>([]);
  const [analysis, setAnalysis] = useState<NystagmusAnalysis | null>(null);
  const [mirrored, setMirrored] = useState(false);
  const [faceOk, setFaceOk] = useState(false);
  const mirroredRef = useRef(mirrored);
  mirroredRef.current = mirrored;
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const traceRef = useRef<HTMLCanvasElement>(null);
  const rec = useRef<{ on: boolean; t0: number; buf: EyeSample[]; raf: number; stream: MediaStream | null }>({ on: false, t0: 0, buf: [], raf: 0, stream: null });
  // keep the latest analyses per test for the roll test, which needs both sides
  const analyses = useRef<Partial<Record<VogTest, NystagmusAnalysis>>>({});

  useEffect(
    () => () => {
      cancelAnimationFrame(rec.current.raf);
      rec.current.stream?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const startCamera = async () => {
    setStatus('loading');
    setMsg('Loading the eye tracker…');
    try {
      const [lm, stream] = await Promise.all([getLandmarker(), navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, frameRate: { ideal: 60 }, facingMode: 'user' }, audio: false })]);
      rec.current.stream = stream;
      const v = videoRef.current!;
      v.srcObject = stream;
      await v.play();
      setStatus('ready');
      setMsg('');
      let last = -1;
      const loop = () => {
        rec.current.raf = requestAnimationFrame(loop);
        if (v.readyState < 2 || v.currentTime === last) return;
        last = v.currentTime;
        const now = performance.now();
        const r = track(lm, v, now, mirroredRef.current);
        setFaceOk(r.face && Number.isFinite(r.sample.x));
        const ov = overlayRef.current;
        if (ov) {
          ov.width = v.videoWidth;
          ov.height = v.videoHeight;
          const g = ov.getContext('2d')!;
          g.clearRect(0, 0, ov.width, ov.height);
          g.fillStyle = '#22d3ee';
          for (const p of r.points) g.fillRect(p.x - 2, p.y - 2, 4, 4);
        }
        if (rec.current.on) {
          rec.current.buf.push({ ...r.sample, t: (now - rec.current.t0) / 1000 });
          if (rec.current.buf.length % 6 === 0 && traceRef.current) drawTrace(traceRef.current, rec.current.buf, true);
        }
      };
      loop();
    } catch (e) {
      setStatus('idle');
      setMsg(e instanceof DOMException && e.name === 'NotAllowedError' ? 'Camera permission was refused.' : `Could not start the eye tracker: ${(e as Error).message}`);
    }
  };

  const finish = (buf: EyeSample[]) => {
    setSamples(buf);
    const a = analyzeNystagmus(buf, { stimulusAt: 0 });
    analyses.current[test] = a;
    setAnalysis(a);
    if (traceRef.current) drawTrace(traceRef.current, buf, false);
  };

  const startRec = () => {
    rec.current.buf = [];
    rec.current.t0 = performance.now();
    rec.current.on = true;
    setAnalysis(null);
    setStatus('recording');
  };
  const stopRec = () => {
    rec.current.on = false;
    setStatus('ready');
    finish(rec.current.buf);
  };

  const applyToFindings = () => {
    if (!analysis) return;
    const recd: VogRecord = {
      test,
      recordedAt: new Date().toISOString(),
      present: analysis.present,
      horizontal: analysis.horizontal,
      vertical: analysis.vertical,
      peakSpv: Math.round(analysis.peakSpv * 10) / 10,
      latencySec: analysis.latencySec,
      durationSec: analysis.durationSec,
      spv: analysis.windows.slice(0, 1200).map((w) => [Math.round(w.t0 * 10) / 10, Math.round(w.h * 10) / 10, Math.round(w.v * 10) / 10]),
    };
    let p: PositionalFindings = { ...data.positional };
    const perform = (k: PositionalFindings['performed'][number]) => (p.performed.includes(k) ? p.performed : [...p.performed, k]);
    if (test === 'rollR' || test === 'rollL') {
      const r = analyses.current.rollR;
      const l = analyses.current.rollL;
      if (r && l) {
        const { confirm: _c, ...roll } = suggestRollFinding(r, l);
        p = { ...p, performed: perform('roll'), roll };
      }
    } else if (test !== 'spontaneous') {
      const s = suggestDhFinding(analysis);
      const { confirm: _c, latencySec, durationSec, ...fields } = s;
      p = { ...p, performed: perform(test), [test]: { ...fields, ...(latencySec != null ? { latencySec } : {}), ...(durationSec != null ? { durationSec } : {}) } };
    }
    set({ ...data, positional: p, vog: [...data.vog.filter((v) => v.test !== test), recd] });
  };

  const suggestion = analysis && test !== 'spontaneous' && !test.startsWith('roll') ? suggestDhFinding(analysis) : null;
  const rollReady = test.startsWith('roll') && analyses.current.rollR && analyses.current.rollL ? suggestRollFinding(analyses.current.rollR, analyses.current.rollL) : null;

  return (
    <div className="stack">
      <div className="banner info small">
        <b>Video nystagmus measurement</b>
        The camera image is analysed on this device and never uploaded; only the measured numbers are saved. A webcam does not remove visual fixation (which can suppress peripheral nystagmus) and cannot see torsion: confirm the torsional component by eye, and use video goggles when available.
      </div>
      <div className="grid2">
        <div className="stack">
          <div className="video-wrap">
            <video ref={videoRef} playsInline muted style={{ transform: mirrored ? 'scaleX(-1)' : undefined }} />
            <canvas ref={overlayRef} className="overlay" style={{ transform: mirrored ? 'scaleX(-1)' : undefined }} />
            {status === 'idle' || status === 'loading' ? (
              <div className="vid-msg">
                <div className="stack" style={{ alignItems: 'center' }}>
                  <span>{msg || (runtime.standalone ? 'Camera tracking needs the full app. Use a demo recording to see the analysis.' : 'Camera off')}</span>
                  {status === 'idle' && !readOnly && !runtime.standalone && (
                    <button className="btn primary" onClick={startCamera}>
                      Start camera
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
          <div className="row small">
            {status !== 'idle' && status !== 'loading' && <span className={`tag ${faceOk ? 'ok' : 'warn'}`}>{faceOk ? 'Eyes tracked' : 'Eyes not found'}</span>}
            <label className="row" style={{ gap: 4 }}>
              <input type="checkbox" checked={mirrored} onChange={(e) => setMirrored(e.target.checked)} /> Camera image is mirrored
            </label>
          </div>
        </div>
        <div className="stack">
          <label className="f">
            Test being recorded
            <select value={test} onChange={(e) => (setTest(e.target.value as VogTest), setAnalysis(analyses.current[e.target.value as VogTest] ?? null))} disabled={status === 'recording'}>
              {TESTS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                  {data.vog.some((v) => v.test === k) ? ' ✓' : ''}
                </option>
              ))}
            </select>
          </label>
          <ol className="tight small muted">
            <li>Camera at eye level, 30–50 cm away, face evenly lit.</li>
            <li>Bring the patient into the test position.</li>
            <li>Press Record the moment the position is reached (latency is timed from here).</li>
            <li>Record for at least 60 s, or until the nystagmus stops.</li>
          </ol>
          <div className="row">
            {status === 'ready' && (
              <button className="btn primary" onClick={startRec}>
                ● Record
              </button>
            )}
            {status === 'recording' && (
              <button className="btn danger" onClick={stopRec}>
                ■ Stop
              </button>
            )}
            {!readOnly && status !== 'recording' && (
              <select
                aria-label="Load a demonstration recording"
                value=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  const kind = e.target.value as Parameters<typeof demoRecording>[0];
                  finish(demoRecording(kind));
                }}
              >
                <option value="">Demo recording…</option>
                <option value="pcR">Posterior canal pattern (upbeat, fatiguing)</option>
                <option value="lcGeoStrong">Geotropic, strong (use with Roll right)</option>
                <option value="lcGeoWeak">Geotropic, weak (use with Roll left)</option>
                <option value="downbeat">Persistent downbeat</option>
                <option value="none">No nystagmus</option>
              </select>
            )}
          </div>
          <canvas ref={traceRef} className="trace" aria-label="Eye position trace" />
        </div>
      </div>

      {analysis && (
        <div className="card stack">
          <div className="row">
            <h3 style={{ margin: 0 }}>Result: {TESTS.find((t) => t[0] === test)?.[1]}</h3>
            {analysis.present ? <span className="tag pc">Nystagmus</span> : <span className="tag">No nystagmus measured</span>}
          </div>
          <div className="kpis">
            <div className="kpi">
              <b>{analysis.present ? [analysis.vertical === 'up' ? 'Upbeat' : analysis.vertical === 'down' ? 'Downbeat' : null, analysis.horizontal ? `beats ${analysis.horizontal === 'R' ? 'right' : 'left'}` : null].filter(Boolean).join(' + ') : '—'}</b>
              <small>fast phase (patient's frame)</small>
            </div>
            <div className="kpi">
              <b>{analysis.present ? `${analysis.peakSpv.toFixed(1)}°/s` : '—'}</b>
              <small>peak slow-phase velocity</small>
            </div>
            <div className="kpi">
              <b>{analysis.latencySec != null ? `${analysis.latencySec.toFixed(1)} s` : '—'}</b>
              <small>latency</small>
            </div>
            <div className="kpi">
              <b>{analysis.durationSec != null ? `${analysis.ongoingAtEnd ? '≥ ' : ''}${analysis.durationSec.toFixed(0)} s` : '—'}</b>
              <small>duration</small>
            </div>
          </div>
          <SpvChart a={analysis} />
          {analysis.quality.warnings.length > 0 && (
            <ul className="tight small" style={{ color: 'var(--warn)' }}>
              {analysis.quality.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          {suggestion && (
            <div className="banner info small">
              <b>
                Suggested finding: {suggestion.dir}
                {suggestion.lat ? ` · latency ${suggestion.lat}` : ''}
                {suggestion.dur ? ` · duration ${suggestion.dur === 'lt60' ? '< 1 min' : '> 1 min'}` : ''}
              </b>
              {suggestion.confirm.map((c) => (
                <div key={c}>{c}</div>
              ))}
            </div>
          )}
          {test.startsWith('roll') && !rollReady && <div className="banner info small">Record both roll sides (head right and head left) to compare them.</div>}
          {rollReady && (
            <div className="banner info small">
              <b>
                Roll test: {rollReady.dir ?? 'mixed pattern'}
                {rollReady.str ? ` · stronger turning ${rollReady.str === 'eq' ? 'equal' : rollReady.str === 'R' ? 'right' : 'left'}` : ''}
              </b>
              {rollReady.confirm.map((c) => (
                <div key={c}>{c}</div>
              ))}
            </div>
          )}
          {!readOnly && test !== 'spontaneous' && (
            <div className="row">
              <button className="btn primary" onClick={applyToFindings} disabled={test.startsWith('roll') && !rollReady}>
                Apply to positional findings
              </button>
              <span className="muted small">Review the suggested values in the Positional tests tab; your entries there are final.</span>
            </div>
          )}
          <p className="muted small" style={{ margin: 0 }}>
            {samples.length} frames · {analysis.quality.sampleRate.toFixed(0)} frames/s · noise ≈ {analysis.quality.noiseDeg.toFixed(2)}° · {Math.round(analysis.quality.lostFraction * 100)}% frames lost. Webcam degrees are estimates.
          </p>
        </div>
      )}
    </div>
  );
}
