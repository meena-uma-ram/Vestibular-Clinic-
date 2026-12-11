import { useEffect, useRef, useState } from 'react';

// Animated nystagmus patterns (ported from v85 "Reading the eyes"). V = vertical (+ up),
// T = torsion (+ upper poles toward the patient's right ear), H = horizontal (+ toward the right).
interface Pattern {
  id: string;
  c: 'pc' | 'lc' | 'ac' | 'bad';
  name: string;
  sub: string;
  V: number;
  T: number;
  H: number;
  lat: number;
  dur: number;
  amp?: number;
  persist?: boolean;
  info: string;
}
export const PATTERNS: Pattern[] = [
  { id: 'pcR', c: 'pc', name: 'Right posterior canal', sub: 'Right Dix-Hallpike', V: 1, T: 1, H: 0, lat: 3, dur: 24, info: "Upbeat (fast phase toward the forehead) + torsion with the upper poles beating toward the patient's RIGHT ear, the ear that is down. Starts after a few seconds, builds, then fades within a minute." },
  { id: 'pcL', c: 'pc', name: 'Left posterior canal', sub: 'Left Dix-Hallpike', V: 1, T: -1, H: 0, lat: 3, dur: 24, info: "Upbeat + upper poles beating toward the patient's LEFT ear. Mirror image of the right side." },
  { id: 'pcRrev', c: 'pc', name: 'Reversal on sitting up', sub: 'After right Dix-Hallpike', V: -1, T: -1, H: 0, lat: 1.5, dur: 12, amp: 0.55, info: 'Coming back up, debris falls the other way: a weaker nystagmus in the opposite direction (downbeat, torsion toward the left). Supports posterior canal BPPV.' },
  { id: 'pcRcu', c: 'pc', name: 'Right posterior cupulolithiasis', sub: 'Right Dix-Hallpike', V: 1, T: 1, H: 0, lat: 0, dur: 0, persist: true, info: 'Same direction as canalolithiasis, but starts at once and keeps going for more than a minute while the position is held.' },
  { id: 'acR', c: 'ac', name: 'Right anterior canal', sub: 'Head-hanging / Dix-Hallpike', V: -1, T: 0.35, H: 0, lat: 2, dur: 20, info: 'Downbeat (toward the chin) with only a small torsion toward the affected (right) ear. The torsion is often too small to see with the naked eye.' },
  { id: 'lcGeoR', c: 'lc', name: 'Lateral geotropic, head RIGHT', sub: 'Supine roll test', V: 0, T: 0, H: 1, lat: 1, dur: 30, info: "Horizontal, beating toward the floor (here toward the patient's right ear, which is down). In geotropic BPPV it is stronger with the affected ear down." },
  { id: 'lcGeoL', c: 'lc', name: 'Lateral geotropic, head LEFT', sub: 'Supine roll test', V: 0, T: 0, H: -1, lat: 1, dur: 30, amp: 0.6, info: 'Turned the other way, the nystagmus changes direction and still beats toward the floor (now the left ear). Here it is weaker, so the right side would be affected.' },
  { id: 'lcApoR', c: 'lc', name: 'Lateral apogeotropic, head RIGHT', sub: 'Supine roll test', V: 0, T: 0, H: -1, lat: 0, dur: 0, persist: true, info: 'Horizontal, beating toward the ceiling (away from the lower right ear), persisting while the position is held: typical of cupulolithiasis. Affected side = weaker side.' },
  { id: 'central', c: 'bad', name: 'Warning: pure downbeat', sub: 'Any position', V: -1, T: 0, H: 0, lat: 0, dur: 0, persist: true, info: 'Pure vertical downbeat, no torsion, no latency, does not fade. Does not fit a single canal: think central (cerebellar) cause and refer.' },
];

const env = (p: Pattern, t: number) => {
  if (p.persist) return t < p.lat ? 0 : Math.min(1, (t - p.lat) / 1.2);
  if (t < p.lat) return 0;
  const u = (t - p.lat) / p.dur;
  if (u > 1) return 0;
  return u < 0.22 ? u / 0.22 : Math.max(0, 1 - (u - 0.22) / 0.78);
};
const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#333';

export function EyesPlayer() {
  const [id, setId] = useState('pcR');
  const [slow, setSlow] = useState(false);
  const [run, setRun] = useState(0);
  const eyeRef = useRef<HTMLCanvasElement>(null);
  const trRef = useRef<HTMLCanvasElement>(null);
  const p = PATTERNS.find((x) => x.id === id)!;

  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let t0 = performance.now();
    let trace: { t: number; v: number; tr: number; h: number }[] = [];
    let raf = 0;
    const frame = (now: number) => {
      const sp = slow ? 0.3 : 1;
      let t = ((now - t0) / 1000) * sp;
      const cyc = p.persist ? 20 : p.lat + p.dur + 4;
      if (t > cyc) {
        t0 = now;
        t = 0;
        trace = [];
      }
      const e = env(p, t) * (p.amp ?? 1);
      const ph = (t * 2.3) % 1;
      const sl = 0.84;
      const pos = ph < sl ? 0.5 - ph / sl : -0.5 + (ph - sl) / (1 - sl);
      const q = reduce ? 0.5 * e : pos * e;
      if (eyeRef.current) drawEyes(eyeRef.current, p, q, e);
      trace.push({ t, v: p.V * q, tr: p.T * q, h: p.H * q });
      while (trace.length && trace[0]!.t < t - 6.5) trace.shift();
      if (trRef.current) drawTrace(trRef.current, trace, t);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [p, slow, run]);

  const fast = [p.V > 0 ? 'UP (toward forehead)' : p.V < 0 ? 'DOWN (toward chin)' : '', p.T > 0 ? "upper poles toward patient's RIGHT ear" : p.T < 0 ? "upper poles toward patient's LEFT ear" : '', p.H > 0 ? "toward patient's RIGHT" : p.H < 0 ? "toward patient's LEFT" : '']
    .filter(Boolean)
    .join(' + ');

  return (
    <div className="eyes-grid">
      <div className="pat" role="listbox" aria-label="Nystagmus patterns">
        {PATTERNS.map((x) => (
          <button key={x.id} type="button" role="option" aria-selected={x.id === id} className={x.id === id ? 'on' : ''} onClick={() => setId(x.id)}>
            <i className="dot" style={{ background: `var(--${x.c})` }} aria-hidden="true" />
            <span>
              <b>{x.name}</b>
              <br />
              <small className="muted">{x.sub}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="stack">
        <div className="row">
          <button type="button" className={`btn small${slow ? ' primary' : ''}`} aria-pressed={slow} onClick={() => setSlow(!slow)}>
            Slow motion
          </button>
          <button type="button" className="btn small" onClick={() => setRun(run + 1)}>
            Replay
          </button>
        </div>
        <canvas ref={eyeRef} width={900} height={300} className="eyecv" aria-label={`Animated eyes: ${p.name}`} role="img" />
        <canvas ref={trRef} width={900} height={200} className="eyecv" aria-label="Eye position trace" role="img" />
        <div className="card">
          <h3 style={{ margin: 0 }}>
            {p.name} <small className="muted">· {p.sub}</small>
          </h3>
          <p style={{ margin: '6px 0 0' }}>{p.info}</p>
          <p className="muted small" style={{ margin: '6px 0 0' }}>
            Fast phase: {fast}. {p.persist ? 'Persists while the position is held.' : `Latency about ${p.lat} s, lasts about ${p.dur} s.`}
          </p>
        </div>
        <div className="grid2">
          <div className="tip">
            <b>Direction is named by the fast phase.</b> The eye drifts slowly one way (the ear's signal), then snaps back quickly. The quick jerk names the nystagmus.
          </div>
          <div className="tip">
            <b>Directions are relative to the patient's head.</b> "Upbeat" = fast phase toward the forehead. In the Dix-Hallpike position the forehead points toward the floor behind the couch, not the sky.
          </div>
          <div className="tip">
            <b>Torsion is named by the upper pole</b> (12 o'clock of the iris). In posterior canal BPPV it jerks toward the lower (affected) ear.
          </div>
          <div className="tip">
            <b>Mirror image.</b> Facing the patient, their right ear is on your left. Upper pole toward their right ear looks counter-clockwise to you.
          </div>
        </div>
      </div>
    </div>
  );
}

function drawEyes(cv: HTMLCanvasElement, p: Pattern, q: number, e: number) {
  const c = cv.getContext('2d')!;
  const W = cv.width;
  const H = cv.height;
  c.clearRect(0, 0, W, H);
  const ink = css('--ink');
  const mut = css('--muted');
  const acc = css('--accent');
  c.fillStyle = mut;
  c.font = '600 15px system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText("Patient's RIGHT eye", W * 0.32, H - 16);
  c.fillText("Patient's LEFT eye", W * 0.68, H - 16);
  c.fillText('↑ forehead', W / 2, 24);
  c.fillStyle = css('--bad');
  c.fillText("◀ patient's right ear", 120, H / 2 - 80);
  c.fillStyle = mut;
  c.fillText("patient's left ear ▶", W - 120, H / 2 - 80);
  for (const x of [W * 0.32, W * 0.68]) {
    const y = H / 2 + 4;
    c.save();
    c.beginPath();
    c.ellipse(x, y, 118, 70, 0, 0, Math.PI * 2);
    c.fillStyle = css('--skin');
    c.fill();
    c.beginPath();
    c.moveTo(x - 105, y);
    c.quadraticCurveTo(x, y - 112, x + 105, y);
    c.quadraticCurveTo(x, y + 100, x - 105, y);
    c.closePath();
    c.fillStyle = css('--sclera');
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = ink;
    c.stroke();
    c.clip();
    c.translate(x - p.H * q * 26, y - p.V * q * 20);
    c.rotate(-p.T * q * 0.42);
    c.strokeStyle = 'rgba(190,40,40,.55)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(-90, -8);
    c.quadraticCurveTo(-70, -20, -52, -12);
    c.moveTo(70, 10);
    c.quadraticCurveTo(80, 0, 95, 4);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 40, 0, Math.PI * 2);
    c.fillStyle = css('--iris');
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.25)';
    c.lineWidth = 1.2;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      c.beginPath();
      c.moveTo(Math.cos(a) * 17, Math.sin(a) * 17);
      c.lineTo(Math.cos(a) * 38, Math.sin(a) * 38);
      c.stroke();
    }
    c.beginPath();
    c.arc(0, 0, 15, 0, Math.PI * 2);
    c.fillStyle = '#111';
    c.fill();
    // upper-pole marker
    c.fillStyle = '#ffd447';
    c.beginPath();
    c.arc(0, -30, 5.5, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#7a5d00';
    c.lineWidth = 1;
    c.stroke();
    c.restore();
  }
  if (e > 0.05) {
    c.strokeStyle = acc;
    c.fillStyle = acc;
    c.lineWidth = 3.5;
    const ax = W / 2;
    const ay = H / 2 + 4;
    const arrow = (x1: number, y1: number, x2: number, y2: number) => {
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
      const a = Math.atan2(y2 - y1, x2 - x1);
      c.beginPath();
      c.moveTo(x2, y2);
      c.lineTo(x2 - 12 * Math.cos(a - 0.45), y2 - 12 * Math.sin(a - 0.45));
      c.lineTo(x2 - 12 * Math.cos(a + 0.45), y2 - 12 * Math.sin(a + 0.45));
      c.fill();
    };
    if (p.V) arrow(ax, ay + 28 * p.V, ax, ay - 28 * p.V);
    if (p.H) arrow(ax + 28 * p.H, ay + (p.V ? 50 : 0), ax - 28 * p.H, ay + (p.V ? 50 : 0));
    if (p.T) {
      const r = 26;
      const ox = ax;
      const oy = ay - 60;
      const a0 = p.T > 0 ? -Math.PI / 2 + 0.9 : -Math.PI / 2 - 0.9;
      const a1 = p.T > 0 ? -Math.PI / 2 - 0.9 : -Math.PI / 2 + 0.9;
      c.beginPath();
      c.arc(ox, oy, r, a0, a1, p.T > 0);
      c.stroke();
      const ex = ox + r * Math.cos(a1);
      const ey = oy + r * Math.sin(a1);
      const tg = a1 + (p.T > 0 ? -Math.PI / 2 : Math.PI / 2);
      c.beginPath();
      c.moveTo(ex, ey);
      c.lineTo(ex - 12 * Math.cos(tg - 0.45), ey - 12 * Math.sin(tg - 0.45));
      c.lineTo(ex - 12 * Math.cos(tg + 0.45), ey - 12 * Math.sin(tg + 0.45));
      c.fill();
    }
    c.font = '600 13px ui-monospace, monospace';
    c.fillText('fast phase', ax, ay + 92);
  }
}

function drawTrace(cv: HTMLCanvasElement, trace: { t: number; v: number; tr: number; h: number }[], t: number) {
  const c = cv.getContext('2d')!;
  const W = cv.width;
  const H = cv.height;
  c.clearRect(0, 0, W, H);
  const mut = css('--muted');
  const ln = css('--line');
  const L = 70;
  const R = W - 20;
  const span = 6;
  const x = (tt: number) => L + ((tt - (t - span)) / span) * (R - L);
  const lanes: [string, 'v' | 'tr' | 'h', string][] = [
    ['Vertical (+ up)', 'v', css('--accent')],
    ['Torsional (+ toward R ear)', 'tr', css('--pc')],
    ['Horizontal (+ toward R)', 'h', css('--lc')],
  ];
  lanes.forEach(([lab, k, col], i) => {
    const y0 = 30 + i * 58;
    c.strokeStyle = ln;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(L, y0);
    c.lineTo(R, y0);
    c.stroke();
    c.fillStyle = mut;
    c.font = '12px system-ui, sans-serif';
    c.textAlign = 'left';
    c.fillText(lab, L, y0 - 14);
    c.strokeStyle = col;
    c.lineWidth = 2;
    c.beginPath();
    trace.forEach((s, j) => {
      const X = x(s.t);
      const Y = y0 - s[k] * 36;
      if (j) c.lineTo(X, Y);
      else c.moveTo(X, Y);
    });
    c.stroke();
  });
  c.fillStyle = mut;
  c.textAlign = 'right';
  c.font = '11px ui-monospace, monospace';
  c.fillText('last 6 s →', R, H - 6);
  c.textAlign = 'left';
  c.fillText('Sawtooth: slow drift, quick reset (the fast phase)', L, H - 6);
}
