/**
 * Nystagmus analysis from an eye-position trace (video-oculography).
 *
 * Input: eye position over time, in degrees, in the PATIENT's head frame:
 *   +x = toward the patient's right, +y = up (toward the forehead).
 * A webcam faces the patient, so the patient's right is on the image's left: the caller
 * converts image coordinates (see ratioToDegrees and the web capture module).
 *
 * Method
 * 1. Noise level from the median absolute second difference (robust to drift and beats).
 * 2. Per analysis window, the slow-phase velocity is the median one-frame velocity
 *    (fast phases are a minority of frames). Frames whose displacement departs from that
 *    drift by more than a threshold are fast phases; consecutive frames in the same
 *    direction form one beat.
 * 3. A window shows nystagmus when the slow-phase velocity reaches minSpv and at least one
 *    beat runs against the slow drift. Onset = first of two consecutive active windows;
 *    end = last active window (gaps of one window bridged).
 *
 * Limits: the iris centre does not show torsion, so torsional components (posterior and
 * anterior canal BPPV) must be judged by the clinician from the video. A webcam at
 * 30 frames/s under-samples fast phases; amplitudes and frequencies are estimates.
 * This is a measurement aid, not a diagnostic device.
 */

import type { DhDir, Duration, RollFinding, Side, Strength, YesNo } from './bppv.ts';

export interface EyeSample {
  /** seconds */
  t: number;
  /** degrees, + = patient's right; NaN for a blink / lost tracking */
  x: number;
  /** degrees, + = up (toward the forehead); NaN for a blink / lost tracking */
  y: number;
}

export interface AnalysisOptions {
  /** time (s) at which the test position was reached; latency is measured from here */
  stimulusAt?: number;
  /** analysis window length (s) */
  windowSec?: number;
  /** minimum slow-phase velocity (deg/s) for nystagmus to count */
  minSpv?: number;
  /** minimum fast-phase displacement in one frame (deg) above the drift */
  minBeatDeg?: number;
}

export type BeatDir = 'R' | 'L' | 'up' | 'down';

export interface Beat {
  t: number;
  /** fast-phase direction of the dominant component of this beat */
  dir: BeatDir;
  dx: number;
  dy: number;
}

export interface SpvWindow {
  t0: number;
  t1: number;
  /** slow-phase velocity, deg/s (+ = toward right / up) */
  h: number;
  v: number;
  beats: number;
  active: boolean;
}

export interface NystagmusAnalysis {
  present: boolean;
  /** fast-phase direction of each component, when that component carries the nystagmus */
  horizontal: 'R' | 'L' | null;
  vertical: 'up' | 'down' | null;
  dominant: 'horizontal' | 'vertical' | null;
  /** peak slow-phase speed of the dominant component, deg/s */
  peakSpv: number;
  /** s from stimulusAt to onset */
  latencySec: number | null;
  durationSec: number | null;
  /** still beating at the end of the recording: duration is a lower bound */
  ongoingAtEnd: boolean;
  /** beats per second while active */
  beatRate: number;
  beats: Beat[];
  windows: SpvWindow[];
  quality: {
    sampleRate: number;
    lostFraction: number;
    noiseDeg: number;
    beatThresholdDeg: number;
    warnings: string[];
  };
}

const median = (a: number[]) => {
  if (!a.length) return 0;
  const s = [...a].sort((p, q) => p - q);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

const ok = (s: EyeSample | undefined): s is EyeSample => !!s && Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.t);

/** Convert the iris-centre offset (as a fraction of eye width, + = image right) to degrees. */
export function ratioToDegrees(offsetFractionOfEyeWidth: number, radiusFraction = 0.4): number {
  const s = Math.max(-1, Math.min(1, offsetFractionOfEyeWidth / radiusFraction));
  return (Math.asin(s) * 180) / Math.PI;
}

export function analyzeNystagmus(samples: readonly EyeSample[], opts: AnalysisOptions = {}): NystagmusAnalysis {
  const windowSec = opts.windowSec ?? 1;
  const minSpv = opts.minSpv ?? 2;
  const warnings: string[] = [];
  const all = [...samples].sort((a, b) => a.t - b.t);
  const good = all.filter(ok);
  const lostFraction = all.length ? 1 - good.length / all.length : 1;
  const empty = (): NystagmusAnalysis => ({
    present: false,
    horizontal: null,
    vertical: null,
    dominant: null,
    peakSpv: 0,
    latencySec: null,
    durationSec: null,
    ongoingAtEnd: false,
    beatRate: 0,
    beats: [],
    windows: [],
    quality: { sampleRate: 0, lostFraction, noiseDeg: 0, beatThresholdDeg: 0, warnings },
  });
  if (good.length < 10) {
    warnings.push('Too few usable frames to analyse.');
    return empty();
  }
  const span = good[good.length - 1]!.t - good[0]!.t;
  const sampleRate = (good.length - 1) / span;
  if (sampleRate < 20) warnings.push(`Low frame rate (${sampleRate.toFixed(0)} /s): fast phases may be missed.`);
  if (lostFraction > 0.2) warnings.push(`${Math.round(lostFraction * 100)}% of frames lost (blinks, lid, lighting): check the video.`);

  // one-frame steps between consecutive usable frames (no step across a gap)
  type Step = { t: number; dt: number; dx: number; dy: number };
  const steps: Step[] = [];
  for (let i = 1; i < all.length; i++) {
    const a = all[i - 1];
    const b = all[i];
    if (!ok(a) || !ok(b)) continue;
    const dt = b.t - a.t;
    if (dt <= 0 || dt > 3 / sampleRate) continue;
    steps.push({ t: (a.t + b.t) / 2, dt, dx: b.x - a.x, dy: b.y - a.y });
  }

  // noise from second differences: for white noise σ, Δ² has σ·√6; MAD → σ via 1.4826
  const d2: number[] = [];
  for (let i = 1; i < steps.length; i++) {
    d2.push(Math.abs(steps[i]!.dx - steps[i - 1]!.dx), Math.abs(steps[i]!.dy - steps[i - 1]!.dy));
  }
  const noiseDeg = (1.4826 * median(d2)) / Math.sqrt(6);
  const beatThresholdDeg = Math.max(opts.minBeatDeg ?? 1, 5 * noiseDeg);
  if (noiseDeg > 0.6) warnings.push(`Noisy eye trace (≈${noiseDeg.toFixed(1)}°): small nystagmus may be missed. Improve lighting and hold the camera still.`);

  const t0 = good[0]!.t;
  const nWin = Math.max(1, Math.ceil(span / windowSec));
  const windows: SpvWindow[] = [];
  const beats: Beat[] = [];
  let fastSteps = 0;

  for (let w = 0; w < nWin; w++) {
    const a = t0 + w * windowSec;
    const b = a + windowSec;
    const ws = steps.filter((s) => s.t >= a && s.t < b);
    if (ws.length < 4) {
      windows.push({ t0: a, t1: b, h: 0, v: 0, beats: 0, active: false });
      continue;
    }
    const vxMed = median(ws.map((s) => s.dx / s.dt));
    const vyMed = median(ws.map((s) => s.dy / s.dt));
    // residual displacement above the drift
    const res = ws.map((s) => ({ s, rx: s.dx - vxMed * s.dt, ry: s.dy - vyMed * s.dt }));
    const isFast = res.map((r) => Math.hypot(r.rx, r.ry) > beatThresholdDeg);
    fastSteps += isFast.filter(Boolean).length;
    // slow-phase velocity: mean over slow frames not next to a fast frame
    const slow = res.filter((_, i) => !isFast[i] && !isFast[i - 1] && !isFast[i + 1]);
    const h = slow.length >= 3 ? slow.reduce((p, r) => p + r.s.dx, 0) / slow.reduce((p, r) => p + r.s.dt, 0) : vxMed;
    const v = slow.length >= 3 ? slow.reduce((p, r) => p + r.s.dy, 0) / slow.reduce((p, r) => p + r.s.dt, 0) : vyMed;
    // group consecutive fast frames into beats
    let winBeats = 0;
    for (let i = 0; i < res.length; i++) {
      if (!isFast[i]) continue;
      let dx = 0;
      let dy = 0;
      const start = i;
      while (i < res.length && isFast[i]) {
        dx += res[i]!.rx;
        dy += res[i]!.ry;
        i++;
      }
      // a beat runs against the slow drift (sign check on the dominant component)
      const horiz = Math.abs(dx) >= Math.abs(dy);
      const against = horiz ? Math.sign(dx) !== Math.sign(h) || Math.abs(h) < minSpv / 2 : Math.sign(dy) !== Math.sign(v) || Math.abs(v) < minSpv / 2;
      if (!against) continue;
      winBeats++;
      beats.push({ t: res[start]!.s.t, dir: horiz ? (dx > 0 ? 'R' : 'L') : dy > 0 ? 'up' : 'down', dx, dy });
    }
    const spv = Math.hypot(h, v);
    windows.push({ t0: a, t1: b, h, v, beats: winBeats, active: spv >= minSpv && winBeats >= 1 });
  }

  // onset: first of two consecutive active windows (or a single active window if recording is short)
  let first = -1;
  for (let i = 0; i < windows.length; i++) {
    if (windows[i]!.active && (windows[i + 1]?.active || windows[i + 2]?.active || windows.length <= 2)) {
      first = i;
      break;
    }
  }
  if (first < 0) {
    const r = empty();
    r.windows = windows;
    r.beats = beats;
    r.quality = { sampleRate, lostFraction, noiseDeg, beatThresholdDeg, warnings };
    return r;
  }
  let last = first;
  for (let i = first + 1; i < windows.length; i++) {
    if (windows[i]!.active) last = i;
    else if (!windows[i + 1]?.active) break;
  }
  const act = windows.slice(first, last + 1).filter((w) => w.active);
  const hMed = median(act.map((w) => w.h));
  const vMed = median(act.map((w) => w.v));
  const hPeak = Math.max(...act.map((w) => Math.abs(w.h)));
  const vPeak = Math.max(...act.map((w) => Math.abs(w.v)));
  const dominant = hPeak >= vPeak ? 'horizontal' : 'vertical';
  // a component counts if it carries at least 35% of the dominant speed
  const hasH = hPeak >= minSpv && hPeak >= 0.35 * Math.max(hPeak, vPeak);
  const hasV = vPeak >= minSpv && vPeak >= 0.35 * Math.max(hPeak, vPeak);
  // fast phase is opposite to the slow drift
  const horizontal = hasH ? (hMed < 0 ? 'R' : 'L') : null;
  const vertical = hasV ? (vMed < 0 ? 'up' : 'down') : null;
  const onset = windows[first]!.t0;
  const end = windows[last]!.t1;
  const stim = opts.stimulusAt ?? t0;
  const ongoingAtEnd = last >= windows.length - 1;
  const activeBeats = beats.filter((b) => b.t >= onset && b.t < end);
  if (fastSteps / Math.max(1, steps.length) > 0.3) warnings.push('Many fast frames: the trace may be jittery rather than nystagmus. Review the video.');
  if (ongoingAtEnd) warnings.push('Still beating when the recording stopped: the duration is a minimum.');
  return {
    present: true,
    horizontal,
    vertical,
    dominant,
    peakSpv: dominant === 'horizontal' ? hPeak : vPeak,
    latencySec: Math.max(0, onset - stim),
    durationSec: end - onset,
    ongoingAtEnd,
    beatRate: activeBeats.length / Math.max(windowSec, end - onset),
    beats,
    windows,
    quality: { sampleRate, lostFraction, noiseDeg, beatThresholdDeg, warnings },
  };
}

export interface SuggestedDhFinding {
  dir: DhDir;
  lat?: YesNo;
  dur?: Duration;
  latencySec?: number;
  durationSec?: number;
  /** what the clinician still has to confirm from the video */
  confirm: string[];
}

/** Map an analysis of a Dix-Hallpike / side-lying / head-hanging recording onto the finder's fields. */
export function suggestDhFinding(a: NystagmusAnalysis): SuggestedDhFinding {
  if (!a.present) return { dir: 'none', confirm: ['No nystagmus measured: check the video and ask about vertigo.'] };
  const confirm: string[] = [];
  let dir: DhDir;
  if (a.dominant === 'vertical' && a.vertical === 'up') {
    dir = 'upT';
    confirm.push('Torsion cannot be measured from the iris centre: confirm the torsional component and which ear the upper pole beats toward.');
  } else if (a.dominant === 'vertical' && a.vertical === 'down') {
    dir = 'downT';
    confirm.push(
      'Downbeat measured. Torsion cannot be measured from the iris centre: if there is NO torsion, record "pure downbeat" (central warning sign).',
    );
  } else {
    dir = 'horiz';
  }
  const out: SuggestedDhFinding = { dir, confirm };
  if (a.latencySec != null) {
    out.latencySec = Math.round(a.latencySec * 10) / 10;
    out.lat = a.latencySec >= 1 ? 'yes' : 'no';
  }
  if (a.durationSec != null) {
    out.durationSec = Math.round(a.durationSec * 10) / 10;
    if (a.durationSec >= 60) out.dur = 'gt60';
    else if (!a.ongoingAtEnd) out.dur = 'lt60';
    else confirm.push('Recording stopped before the nystagmus ended: record for at least 60 s to judge the duration.');
  }
  return out;
}

/**
 * Supine roll test: combine the recordings with the head turned right and left.
 * Geotropic = fast phase toward the lower (floor-side) ear; apogeotropic = toward the upper ear.
 */
export function suggestRollFinding(right: NystagmusAnalysis, left: NystagmusAnalysis): RollFinding & { confirm: string[] } {
  const kind = (a: NystagmusAnalysis, down: Side): 'geo' | 'apo' | 'none' => {
    if (!a.present || !a.horizontal || a.dominant !== 'horizontal') return 'none';
    return a.horizontal === down ? 'geo' : 'apo';
  };
  const kr = kind(right, 'R');
  const kl = kind(left, 'L');
  const confirm: string[] = [];
  if (kr === 'none' && kl === 'none') return { dir: 'none', confirm };
  if (kr !== kl) {
    confirm.push('The two sides do not show the same pattern (geotropic vs apogeotropic): review both videos; this does not fit lateral canal BPPV.');
    return { confirm };
  }
  const dir = kr;
  const pr = right.peakSpv;
  const pl = left.peakSpv;
  const str: Strength = Math.abs(pr - pl) / Math.max(pr, pl) < 0.2 ? 'eq' : pr > pl ? 'R' : 'L';
  const longest = Math.max(right.durationSec ?? 0, left.durationSec ?? 0);
  const ongoing = right.ongoingAtEnd || left.ongoingAtEnd;
  const dur: Duration | undefined = longest >= 60 ? 'gt60' : ongoing ? undefined : 'lt60';
  if (!dur) confirm.push('Record for at least 60 s to judge the duration.');
  if (str === 'eq') confirm.push('Both sides within 20% of each other: use bow-and-lean and the history to find the side.');
  return { dir, str, ...(dur ? { dur } : {}), confirm };
}
