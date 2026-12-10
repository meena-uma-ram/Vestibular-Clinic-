import { describe, expect, it } from 'vitest';
import { analyzeNystagmus, suggestDhFinding, suggestRollFinding, ratioToDegrees, type EyeSample } from '../src/nystagmus.ts';

/** deterministic pseudo-random noise */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

interface Synth {
  fps?: number;
  seconds: number;
  /** slow-phase velocity envelope, deg/s, signed per axis: returns [vx, vy] */
  spv: (t: number) => [number, number];
  /** reset (fast phase) when drift from centre exceeds this, deg */
  amp?: number;
  noise?: number;
  seed?: number;
  blinkEvery?: number;
}

/** Sawtooth nystagmus: slow drift at spv, instant reset to centre (fast phase). */
function synth(o: Synth): EyeSample[] {
  const fps = o.fps ?? 30;
  const r = rng(o.seed ?? 1);
  const out: EyeSample[] = [];
  let x = 0;
  let y = 0;
  const amp = o.amp ?? 3;
  for (let i = 0; i <= o.seconds * fps; i++) {
    const t = i / fps;
    const [vx, vy] = o.spv(t);
    x += vx / fps;
    y += vy / fps;
    if (Math.hypot(x, y) > amp) {
      x = 0;
      y = 0;
    }
    const blink = o.blinkEvery && i % Math.round(o.blinkEvery * fps) < 4 && i > 0;
    out.push({ t, x: blink ? NaN : x + (o.noise ?? 0.15) * gauss(r), y: blink ? NaN : y + (o.noise ?? 0.15) * gauss(r) });
  }
  return out;
}

/** crescendo–decrescendo envelope: 0 before on, peak at on+rise, 0 at off */
const env = (on: number, peakAt: number, off: number, peak: number) => (t: number) =>
  t < on || t > off ? 0 : t < peakAt ? (peak * (t - on)) / (peakAt - on) : (peak * (off - t)) / (off - peakAt);

describe('nystagmus analysis', () => {
  it('no nystagmus in a still, noisy trace', () => {
    const a = analyzeNystagmus(synth({ seconds: 30, spv: () => [0, 0], noise: 0.2 }));
    expect(a.present).toBe(false);
  });

  it('posterior canal pattern: upbeat, latency ≈ 3 s, lasts ≈ 20 s, fades', () => {
    // slow phase drifts DOWN (negative y), fast phase beats UP
    const e = env(3, 8, 23, 15);
    const s = synth({ seconds: 45, spv: (t) => [0, -e(t)], seed: 7 });
    const a = analyzeNystagmus(s, { stimulusAt: 0 });
    expect(a.present).toBe(true);
    expect(a.dominant).toBe('vertical');
    expect(a.vertical).toBe('up');
    expect(a.latencySec!).toBeGreaterThanOrEqual(2);
    expect(a.latencySec!).toBeLessThanOrEqual(5);
    expect(a.durationSec!).toBeGreaterThan(14);
    expect(a.durationSec!).toBeLessThan(24);
    expect(a.peakSpv).toBeGreaterThan(10);
    expect(a.ongoingAtEnd).toBe(false);
    const f = suggestDhFinding(a);
    expect(f).toMatchObject({ dir: 'upT', lat: 'yes', dur: 'lt60' });
    expect(f.confirm.join(' ')).toMatch(/[Tt]orsion/);
  });

  it('immediate, persistent downbeat: no latency, still beating at the end', () => {
    const s = synth({ seconds: 40, spv: (t) => [0, t > 0.2 ? 6 : 0], seed: 3 });
    const a = analyzeNystagmus(s, { stimulusAt: 0 });
    expect(a.vertical).toBe('down');
    expect(a.latencySec!).toBeLessThan(1);
    expect(a.ongoingAtEnd).toBe(true);
    const f = suggestDhFinding(a);
    expect(f.dir).toBe('downT');
    expect(f.lat).toBe('no');
    expect(f.dur).toBeUndefined(); // recording under 60 s and still going
    expect(f.confirm.join(' ')).toMatch(/pure downbeat/);
  });

  it('survives blinks', () => {
    const e = env(2, 6, 20, 12);
    const a = analyzeNystagmus(synth({ seconds: 30, spv: (t) => [-e(t), 0], blinkEvery: 3, seed: 11 }), { stimulusAt: 0 });
    expect(a.present).toBe(true);
    expect(a.horizontal).toBe('R'); // slow drift to the left → fast phase to the right
    expect(a.quality.lostFraction).toBeGreaterThan(0.03);
  });

  it('roll test: geotropic both sides, stronger turning right', () => {
    // head right (right ear down): geotropic = beats RIGHT → slow drift LEFT (negative x)
    const right = analyzeNystagmus(synth({ seconds: 40, spv: (t) => [-env(1, 5, 30, 20)(t), 0], seed: 5 }));
    const left = analyzeNystagmus(synth({ seconds: 40, spv: (t) => [env(1, 5, 25, 9)(t), 0], seed: 6 }));
    const r = suggestRollFinding(right, left);
    expect(r).toMatchObject({ dir: 'geo', str: 'R', dur: 'lt60' });
  });

  it('roll test: apogeotropic both sides', () => {
    // head right: apogeotropic = beats LEFT (toward the upper ear) → drift RIGHT
    const right = analyzeNystagmus(synth({ seconds: 80, spv: (t) => [env(0.5, 10, 75, 8)(t), 0], seed: 8 }));
    const left = analyzeNystagmus(synth({ seconds: 80, spv: (t) => [-env(0.5, 10, 75, 16)(t), 0], seed: 9 }));
    const r = suggestRollFinding(right, left);
    expect(r).toMatchObject({ dir: 'apo', str: 'L', dur: 'gt60' });
  });

  it('converts iris offset to degrees', () => {
    expect(ratioToDegrees(0)).toBe(0);
    expect(ratioToDegrees(0.2)).toBeCloseTo(30, 0);
    expect(ratioToDegrees(-0.2)).toBeCloseTo(-30, 0);
  });
});
