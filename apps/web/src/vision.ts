import { FaceLandmarker, FilesetResolver, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { ratioToDegrees, type EyeSample } from '@vcp/engine';

/**
 * Webcam eye tracking with MediaPipe Face Landmarker (iris landmarks).
 * Runs entirely in the browser: video frames never leave the device.
 * Model and WASM files are served by this app (see scripts/fetch-vision-assets.mjs),
 * so no third-party request is made during an examination.
 */

let landmarker: Promise<FaceLandmarker> | null = null;

export function getLandmarker(): Promise<FaceLandmarker> {
  landmarker ??= (async () => {
    const files = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    return FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: '/mediapipe/face_landmarker.task', delegate: 'GPU' },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
    });
  })();
  landmarker.catch(() => {
    landmarker = null;
  });
  return landmarker;
}

// Face mesh indices. "A" = the eye on the image's left (patient's right), "B" = image right (patient's left).
const EYES = [
  { outer: 33, inner: 133, iris: 468, blink: 'eyeBlinkRight' },
  { outer: 263, inner: 362, iris: 473, blink: 'eyeBlinkLeft' },
] as const;

export interface TrackResult {
  sample: EyeSample;
  /** landmark points to draw, in pixels */
  points: { x: number; y: number }[];
  face: boolean;
}

/**
 * One frame → eye position in degrees, PATIENT frame (+x = patient's right, +y = up).
 * The iris offset is measured along and across the line between the eye corners, so head roll
 * (as in the Dix-Hallpike position) does not leak into the horizontal and vertical channels.
 */
export function track(lm: FaceLandmarker, video: HTMLVideoElement, tMs: number, mirrored: boolean): TrackResult {
  const W = video.videoWidth;
  const H = video.videoHeight;
  const r = lm.detectForVideo(video, tMs);
  const face = r.faceLandmarks[0];
  const t = tMs / 1000;
  if (!face) return { sample: { t, x: NaN, y: NaN }, points: [], face: false };
  const px = (p: NormalizedLandmark) => ({ x: p.x * W, y: p.y * H });
  const blend = new Map((r.faceBlendshapes?.[0]?.categories ?? []).map((c) => [c.categoryName, c.score]));
  const hs: number[] = [];
  const vs: number[] = [];
  const points: { x: number; y: number }[] = [];
  for (const e of EYES) {
    const o = px(face[e.outer]!);
    const i = px(face[e.inner]!);
    const c = px(face[e.iris]!);
    points.push(o, i, c);
    if ((blend.get(e.blink) ?? 0) > 0.5) continue; // eye closed
    const mx = (o.x + i.x) / 2;
    const my = (o.y + i.y) / 2;
    const w = Math.hypot(i.x - o.x, i.y - o.y);
    if (w < 8) continue;
    // unit vector along the eye axis, pointing to image-right
    let ux = (i.x - o.x) / w;
    let uy = (i.y - o.y) / w;
    if (ux < 0) {
      ux = -ux;
      uy = -uy;
    }
    // perpendicular, pointing image-down
    const nx = -uy;
    const ny = ux;
    const dx = c.x - mx;
    const dy = c.y - my;
    hs.push((dx * ux + dy * uy) / w);
    vs.push((dx * nx + dy * ny) / w);
  }
  if (!hs.length) return { sample: { t, x: NaN, y: NaN }, points, face: true };
  const h = hs.reduce((a, b) => a + b, 0) / hs.length;
  const v = vs.reduce((a, b) => a + b, 0) / vs.length;
  // image right = patient's left for a camera facing the patient (unless the feed is mirrored)
  const xImgDeg = ratioToDegrees(h);
  const yImgDeg = ratioToDegrees(v, 0.3);
  return { sample: { t, x: mirrored ? xImgDeg : -xImgDeg, y: -yImgDeg }, points, face: true };
}

/** Synthetic recording for teaching and for checking the pipeline without a camera. */
export function demoRecording(kind: 'pcR' | 'lcGeoStrong' | 'lcGeoWeak' | 'downbeat' | 'none', seconds = 45, fps = 30): EyeSample[] {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const env = (on: number, pk: number, off: number, peak: number) => (t: number) => (t < on || t > off ? 0 : t < pk ? (peak * (t - on)) / (pk - on) : (peak * (off - t)) / (off - pk));
  const drift: (t: number) => [number, number] =
    kind === 'pcR'
      ? (t) => [0, -env(3, 8, 24, 14)(t)] // torsion is not visible to the iris tracker
      : kind === 'lcGeoStrong'
        ? (t) => [-env(1, 5, 30, 20)(t), 0]
        : kind === 'lcGeoWeak'
          ? (t) => [env(1, 5, 25, 9)(t), 0]
          : kind === 'downbeat'
            ? (t) => [0, t > 0.3 ? 6 : 0]
            : () => [0, 0];
  const out: EyeSample[] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i <= seconds * fps; i++) {
    const t = i / fps;
    const [vx, vy] = drift(t);
    x += vx / fps;
    y += vy / fps;
    if (Math.hypot(x, y) > 3) x = y = 0;
    const blink = i % (4 * fps) < 4 && i > 0;
    out.push({ t, x: blink ? NaN : x + 0.15 * gauss(), y: blink ? NaN : y + 0.15 * gauss() });
  }
  return out;
}
